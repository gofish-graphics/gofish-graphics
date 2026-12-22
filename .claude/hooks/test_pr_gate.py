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

PRS = {"1261": ("1261", "visual-review-warnings"),
       "visual-review-warnings": ("1261", "visual-review-warnings"),
       "1220": ("1220", "worktree-layout-engine-1176")}


def view(target):
    """A stand-in for `gh pr view`."""
    return PRS.get(gate.target_number(target) or target)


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
            targets = gate.ready_targets(command)
            if targets:
                gate.check_ready(payload, targets, view)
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
        self.assertEqual(decide(t, "gh pr ready visual-review-warnings"), "allow")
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

    def test_no_argument_is_denied(self):
        t = Transcript().skill("simplify", "#1261").skill("code-review", "#1261")
        self.assertIn("Name the PR explicitly", decide(t, "gh pr ready"))
        self.assertIn("Name the PR explicitly", decide(t, "gh pr ready -R o/r"))

    def test_undo_and_other_commands_pass(self):
        self.assertEqual(decide(Transcript(), "gh pr ready 1261 --undo"), "allow")
        self.assertEqual(decide(Transcript(), "gh pr view 1261"), "allow")

    def test_gh_failure_falls_back_to_target(self):
        t = Transcript().skill("simplify", "#77").skill("code-review", "77")
        ident = gate.pr_identity("77", view=lambda _t: None)
        self.assertEqual(ident, {"number": "77", "branch": None})
        with t.on_disk() as path:
            self.assertEqual(gate.missing_skills(path, ident), [])


if __name__ == "__main__":
    unittest.main()
