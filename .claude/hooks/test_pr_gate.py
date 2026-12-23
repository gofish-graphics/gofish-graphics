#!/usr/bin/env python3
"""Tests for pr-gate.py on synthetic transcripts. Run: python3 .claude/hooks/test_pr_gate.py"""
import contextlib
import importlib.util
import io
import json
import os
import tempfile
import unittest
from datetime import datetime, timedelta

spec = importlib.util.spec_from_file_location(
    "pr_gate", os.path.join(os.path.dirname(os.path.abspath(__file__)), "pr-gate.py"))
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)

OURS = ("{owner}/{repo}", "o/r")
BRANCHES = {"1261": "visual-review-warnings", "1220": "worktree-layout-engine-1176"}


def fetch(repo, number):
    """A stand-in for the REST lookup."""
    return BRANCHES.get(number) if repo in OURS else None


class Transcript:
    """Builds a transcript, one JSON entry per line, as Claude Code writes them."""

    def __init__(self):
        self.lines = []
        self.n = 0
        self.agents = {}  # path under subagents/ -> Transcript, or None if unreadable
        self.at("09:00")

    def at(self, time):
        """Set the clock for the next lines; each line then takes a second."""
        self.clock = datetime.fromisoformat("2026-12-21T%s:00" % time)
        return self

    def _entry(self, kind, **fields):
        self.clock += timedelta(seconds=1)
        self.lines.append(dict(
            fields, type=kind, timestamp=self.clock.isoformat() + ".000Z"))

    def _message(self, role, content, **fields):
        self._entry(role, message={"role": role, "content": content}, **fields)

    def _tool(self, name, inp, error=False, result=None):
        self.n += 1
        tid = "toolu_%d" % self.n
        self._message("assistant", [
            {"type": "tool_use", "id": tid, "name": name, "input": inp}])
        self._message("user", [
            {"type": "tool_result", "tool_use_id": tid, "is_error": error, "content": "ok"}],
            toolUseResult=result or {})
        return self

    def skill(self, name, args="", error=False, background=False):
        result = {"status": "forked", "background": True} if background else None
        return self._tool("Skill", {"skill": name, "args": args}, error, result)

    def bash(self, command, error=False):
        return self._tool("Bash", {"command": command}, error)

    def slash(self, name, args):
        self._message("user", "<command-message>%s</command-message>\n"
                      "<command-name>/%s</command-name>\n"
                      "<command-args>%s</command-args>" % (name, name, args))
        return self

    def notice(self, status="completed", attachment=False, origin="task-notification"):
        """The task notification for the last tool call."""
        text = ("<task-notification>\n<task-id>a1</task-id>\n"
                "<tool-use-id>toolu_%d</tool-use-id>\n<output-file>/tmp/a1</output-file>\n"
                "<status>%s</status>\n<result>ok</result>\n</task-notification>"
                % (self.n, status))
        origin = {"kind": origin}
        if attachment:
            self._entry("attachment", attachment={
                "type": "queued_command", "prompt": text, "origin": origin})
        else:
            self._message("user", "[SYSTEM NOTIFICATION - NOT USER INPUT]\n\n" + text,
                          origin=origin)
        return self

    def copied(self, start, stop):
        """Copies of earlier lines, as `api-request-blob` lines hold them."""
        self.lines += [{"type": "api-request-blob", "message": line["message"]}
                       for line in self.lines[start:stop]]
        return self

    def unfinished(self):
        """Drop the last tool call's result."""
        self.lines.pop()
        return self

    def agent(self, transcript, path="agent-a1.jsonl"):
        self.agents[path] = transcript
        return self

    def write(self, path):
        with open(path, "w") as f:
            for line in self.lines:
                f.write(json.dumps(line) + "\n")
        for name, transcript in self.agents.items():
            agent_path = os.path.join(path[:-len(".jsonl")], "subagents", name)
            os.makedirs(os.path.dirname(agent_path), exist_ok=True)
            if transcript:
                transcript.write(agent_path)
            else:
                os.symlink("missing", agent_path)

    @contextlib.contextmanager
    def on_disk(self):
        """The path of the written session transcript, for the length of the block."""
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "session.jsonl")
            self.write(path)
            yield path


def decide(transcript, command):
    """The hook's decision for command: "allow" or the deny reason."""
    out = io.StringIO()
    with transcript.on_disk() as path, contextlib.redirect_stdout(out):
        payload = {"transcript_path": path, "tool_input": {"command": command}}
        try:
            gate.check(payload, fetch)
        except SystemExit:
            pass
    text = out.getvalue()
    return json.loads(text)["hookSpecificOutput"]["permissionDecisionReason"] if text else "allow"


class GateTest(unittest.TestCase):
    def test_review_for_another_pr_does_not_count(self):
        t = (Transcript().skill("simplify", "Scope: draft PR #1220")
             .skill("code-review", "high 1220"))
        self.assertIn("missing: simplify, code-review", decide(t, "gh pr ready 1261"))
        self.assertEqual(decide(t, "gh pr ready 1220"), "allow")

    def test_review_naming_number_counts(self):
        t = Transcript().skill("simplify", "PR #1261 diff").skill("code-review", "high 1261")
        self.assertEqual(decide(t, "gh pr ready 1261"), "allow")
        self.assertEqual(decide(t, "gh pr ready #1261"), "allow")
        self.assertEqual(decide(
            t, "gh pr ready https://github.com/o/r/pull/1261"), "allow")

    def test_review_naming_branch_counts(self):
        t = (Transcript().skill("simplify", "branch visual-review-warnings")
             .skill("code-review", "high visual-review-warnings"))
        self.assertEqual(decide(t, "gh pr ready 1261"), "allow")
        # A longer branch name that contains it is another branch.
        t2 = (Transcript().skill("simplify", "visual-review-warnings-2")
              .skill("code-review", "visual-review-warnings-2"))
        self.assertIn("missing", decide(t2, "gh pr ready 1261"))

    def test_ready_then_undo(self):
        t = (Transcript().skill("simplify", "#1261").skill("code-review", "#1261")
             .bash("gh pr ready 1261").bash("gh pr ready 1261 --undo"))
        # The reviews were spent on the first ready; undo does not give them back.
        self.assertIn("missing", decide(t, "gh pr ready 1261"))
        # A ready of another PR is not a reset for this one.
        t2 = (Transcript().skill("simplify", "#1261").skill("code-review", "#1261")
              .bash("gh pr ready 1220"))
        self.assertEqual(decide(t2, "gh pr ready 1261"), "allow")
        # A failed ready is not a reset either.
        t3 = (Transcript().skill("simplify", "#1261").skill("code-review", "#1261")
              .bash("gh pr ready 1261", error=True))
        self.assertEqual(decide(t3, "gh pr ready 1261"), "allow")
        # New reviews after the ready count again.
        t.skill("simplify", "#1261").skill("code-review", "#1261")
        self.assertEqual(decide(t, "gh pr ready 1261"), "allow")

    def test_slash_command_with_args(self):
        t = Transcript().slash("simplify", "PR #1261").slash("code-review", "high 1261")
        self.assertEqual(decide(t, "gh pr ready 1261"), "allow")
        t2 = Transcript().slash("simplify", "PR #1220").slash("code-review", "high 1220")
        self.assertIn("missing", decide(t2, "gh pr ready 1261"))

    def test_subagent_review_counts(self):
        t = (Transcript().agent(Transcript().skill("simplify", "#1261"))
             .agent(Transcript().skill("code-review", "high 1261"), "nested/agent-b2.jsonl"))
        self.assertEqual(decide(t, "gh pr ready 1261"), "allow")
        # They name #1261, so they do not count for another PR.
        self.assertIn("missing: simplify, code-review", decide(t, "gh pr ready 1220"))

    def test_failed_or_unfinished_subagent_review_does_not_count(self):
        t = Transcript().agent(Transcript().skill("simplify", "#1261", error=True)
                               .skill("code-review", "#1261").unfinished())
        self.assertIn("missing: simplify, code-review", decide(t, "gh pr ready 1261"))

    def test_subagent_review_and_ready_order_by_time(self):
        def session(ready, review):
            # The two `ls` calls make the line numbers disagree with the times.
            main = Transcript().bash("ls").bash("ls").at(ready).bash("gh pr ready 1261")
            return main.agent(Transcript().at(review).skill("simplify", "#1261")
                              .skill("code-review", "#1261"))
        self.assertEqual(decide(session("10:00", "11:00"), "gh pr ready 1261"), "allow")
        self.assertIn("missing: simplify, code-review",
                      decide(session("11:00", "10:00"), "gh pr ready 1261"))
        # A ready made by a subagent resets the session's own earlier reviews.
        t = (Transcript().bash("ls").at("10:00").skill("simplify", "#1261")
             .skill("code-review", "#1261")
             .agent(Transcript().at("11:00").bash("gh pr ready 1261")))
        self.assertIn("missing: simplify, code-review", decide(t, "gh pr ready 1261"))

    def test_same_file_keeps_file_order(self):
        # The timestamps go back between the ready and the reviews.
        t = (Transcript().at("11:00").bash("gh pr ready 1261")
             .at("10:00").skill("simplify", "#1261").skill("code-review", "#1261"))
        self.assertEqual(decide(t, "gh pr ready 1261"), "allow")

    def test_copied_lines_are_ignored(self):
        # Copies of reviews made before the ready do not renew them.
        t = (Transcript().skill("simplify", "#1261").skill("code-review", "#1261")
             .bash("gh pr ready 1261").copied(0, 4))
        self.assertIn("missing: simplify, code-review", decide(t, "gh pr ready 1261"))
        # A copy of a ready made before the reviews does not spend them.
        t = (Transcript().bash("gh pr ready 1261")
             .skill("simplify", "#1261").skill("code-review", "#1261").copied(0, 2))
        self.assertEqual(decide(t, "gh pr ready 1261"), "allow")

    def test_background_review_counts_once_completed(self):
        def launched():
            return (Transcript().skill("simplify", "#1261")
                    .skill("code-review", "#1261", background=True))
        missing = "(missing: code-review)"
        self.assertIn(missing, decide(launched(), "gh pr ready 1261"))
        for attachment in (False, True):
            with self.subTest(attachment=attachment):
                def after(status):
                    return launched().notice(status, attachment)
                self.assertEqual(decide(after("completed"), "gh pr ready 1261"), "allow")
                self.assertIn(missing, decide(after("failed"), "gh pr ready 1261"))
                self.assertIn(missing, decide(after("stopped"), "gh pr ready 1261"))
        # A prompt that quotes a notice is not one.
        self.assertIn(missing, decide(
            launched().notice(origin="coordinator"), "gh pr ready 1261"))

    def test_background_review_is_dated_by_its_launch(self):
        t = (Transcript().skill("simplify", "#1261")
             .skill("code-review", "#1261", background=True))
        review = t.n
        t.bash("gh pr ready 1261")
        t.n = review
        self.assertIn("missing: simplify, code-review",
                      decide(t.notice(), "gh pr ready 1261"))

    def test_slash_command_in_subagent_does_not_count(self):
        t = Transcript().agent(
            Transcript().slash("simplify", "#1261").slash("code-review", "#1261"))
        self.assertIn("missing: simplify, code-review", decide(t, "gh pr ready 1261"))

    def test_unreadable_subagent_file_is_skipped(self):
        t = Transcript().agent(None, "agent-a0.jsonl")
        self.assertIn("missing: simplify, code-review", decide(t, "gh pr ready 1261"))
        t.agent(Transcript().skill("simplify", "#1261").skill("code-review", "#1261"))
        self.assertEqual(decide(t, "gh pr ready 1261"), "allow")

    def test_number_must_be_written_out(self):
        rest = "gh api -X POST repos/o/r/pulls/%s/ccr/ready_for_review"
        self.assert_decisions("Write out the number", [
            "gh pr ready", "gh pr ready -R o/r", 'gh pr ready ""', 'gh pr ready "$N"',
            "gh pr ready visual-review-warnings", "gh pr ready 1261/fix",
            rest % "", rest % "$N", rest % "${N}"])

    def test_branch_is_looked_up_in_the_prs_repo(self):
        t = (Transcript().skill("simplify", "visual-review-warnings")
             .skill("code-review", "visual-review-warnings"))
        for command in ("gh pr ready 1261 -R %s",
                        "gh pr ready https://github.com/%s/pull/1261/files",
                        "gh api -X POST repos/%s/pulls/1261/ccr/ready_for_review"):
            with self.subTest(command=command):
                self.assertEqual(decide(t, command % "o/r"), "allow")
                self.assertIn("missing", decide(t, command % "o/other"))

    def test_undo_and_other_commands_pass(self):
        self.assertEqual(decide(Transcript(), "gh pr ready 1261 --undo"), "allow")
        self.assertEqual(decide(Transcript(), "gh pr view 1261"), "allow")

    def assert_decisions(self, expected, commands):
        """Every command's decision contains expected, in a session with no reviews."""
        for command in commands:
            with self.subTest(command=command):
                self.assertIn(expected, decide(Transcript(), command))

    def test_create_needs_draft(self):
        self.assert_decisions("re-run with --draft", [
            "gh pr create --fill", "gh pr create --draft=false", "gh pr create -t x -b --draft",
            "cd x && gh pr create -t x"])
        self.assert_decisions("allow", [
            "gh pr create --draft --fill", "gh pr create -t x -b y -d",
            "gh pr create -F body.md --draft", "gh pr create -fd"])

    def test_rest_create_needs_draft(self):
        self.assert_decisions("add `-F draft=true`", [
            "gh api repos/o/r/pulls -f title=x -f head=b -f base=main",
            "gh api /repos/{owner}/{repo}/pulls -ftitle=x",
            "gh api https://api.github.com/repos/o/r/pulls --raw-field title=x",
            "gh api -XPOST repos/o/r/pulls", "gh api --method=post repos/o/r/pulls",
            'gh api "repos/$REPO/pulls" --field=title=x',
            "gh api $R/pulls -f title=x", 'gh api "$API/repos/o/r/pulls" -f title=x',
            "gh api repos/o/r/pulls \\\n  -f title=x \\\n  -f body='add -F draft=true'",
            "gh api repos/o/r/pulls -f draft=true", "gh api repos/o/r/pulls -F draft=false"])
        self.assert_decisions("--input", [
            "gh api repos/o/r/pulls --input body.json",
            "gh api repos/o/r/pulls --input=- -F draft=true <<'EOF'\n{\"draft\": true}\nEOF"])
        self.assert_decisions("allow", [
            "gh api repos/o/r/pulls -f title=x -F draft=true",
            "gh api repos/o/r/pulls -Fdraft=true -f title=x",
            "gh api -X POST repos/o/r/pulls --field=draft=true",
            "gh api repos/o/r/pulls -f title=x --field draft=true --jq .number"])

    def test_rest_reads_and_edits_pass(self):
        self.assert_decisions("allow", [
            "gh api repos/o/r/pulls", "gh api 'repos/o/r/pulls?state=open' --paginate",
            "gh api -X GET repos/o/r/pulls -f state=open",
            "gh api repos/o/r/pulls --method GET -f state=open",
            "gh api repos/o/r/pulls/1261", "gh api repos/o/r/pulls/1261/files",
            "gh api repos/o/r/pulls/1261/comments -f body=x",
            "gh api -X PATCH repos/o/r/pulls/1261 -F body=@b.md",
            "gh api repos/o/r/issues -f title=x",
            "gh api -X POST repos/o/r/pulls/1261/ccr/convert_to_draft"])

    def test_rest_ready(self):
        ready = "gh api -X POST repos/o/r/pulls/1261/ccr/ready_for_review"
        self.assertIn("missing: simplify, code-review", decide(Transcript(), ready))
        t = (Transcript().skill("simplify", "#1261")
             .skill("code-review", "high visual-review-warnings"))
        self.assertEqual(decide(t, ready), "allow")
        self.assertEqual(decide(
            Transcript().skill("simplify", "#1261").skill("code-review", "#1261"),
            'gh api -X POST "$R/pulls/1261/ccr/ready_for_review"'), "allow")
        # A failed ready does not spend the reviews; a successful one does, for both spellings.
        self.assertEqual(decide(t.bash(ready, error=True), ready), "allow")
        t.bash(ready)
        self.assertIn("missing: simplify, code-review", decide(t, ready))
        self.assertIn("missing: simplify, code-review", decide(t, "gh pr ready 1261"))

    def test_mentions_pass(self):
        ready = "gh api -X POST repos/o/r/pulls/7/ccr/ready_for_review"
        for text in ("gh pr create", "gh pr ready 7", "gh api repos/o/r/pulls -f title=x", ready):
            self.assert_decisions("allow", [
                "gh api repos/o/r/pulls -F draft=true -f body='Run\n%s\n'" % text,
                "git commit -m \"$(cat <<'EOF'\nDon't run\n%s\nEOF\n)\"" % text,
                "cat > body.md <<'EOF'\nDon't run\n%s\nEOF\ngh pr view 7" % text])
        # What follows the heredoc is still a command.
        self.assert_decisions("missing", ["cat > b.md <<EOF\nDon't\nEOF\n" + ready])

    def test_unparseable_command(self):
        self.assert_decisions("add `-F draft=true`", [
            "# the PR's text\ngh api 'repos/o/r/pulls' -f title=x -f body='-F draft=true'"])
        self.assert_decisions("allow", [
            "# the PR's text\ngh api 'repos/o/r/pulls' -F draft=true -f title=x -f body=y",
            "# the PR's text\ngh api repos/o/r/pulls\ngh api repos/o/r/issues -f title=x"])

    def test_failed_lookup_falls_back_to_number(self):
        t = Transcript().skill("simplify", "#77").skill("code-review", "77")
        self.assertEqual(decide(t, "gh pr ready 77"), "allow")


if __name__ == "__main__":
    unittest.main()
