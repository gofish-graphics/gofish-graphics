#!/usr/bin/env python3
"""Tests for pr-gate.py on synthetic transcripts. Run: python3 .claude/hooks/test_pr_gate.py"""
import contextlib
import importlib.util
import io
import json
import os
import shutil
import tempfile
import unittest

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

    def at(self, time):
        """Stamp the last tool call; its result line gets no timestamp."""
        self.lines[-2]["timestamp"] = "2026-12-21T%s:00.000Z" % time
        return self

    def unfinished(self):
        """Drop the last tool call's result."""
        self.lines.pop()
        return self

    def agent(self, transcript, path="agent-a1.jsonl"):
        self.agents[path] = transcript
        return self

    def _tool(self, name, inp, error=False):
        self.n += 1
        tid = "toolu_%d" % self.n
        self.lines.append({"type": "assistant", "message": {"role": "assistant", "content": [
            {"type": "tool_use", "id": tid, "name": name, "input": inp}]}})
        self.lines.append({"type": "user", "message": {"role": "user", "content": [
            {"type": "tool_result", "tool_use_id": tid, "is_error": error, "content": "ok"}]}})
        return self

    def skill(self, name, args="", error=False):
        return self._tool("Skill", {"skill": name, "args": args}, error)

    def bash(self, command, error=False):
        return self._tool("Bash", {"command": command}, error)

    def slash(self, name, args):
        self.lines.append({"type": "user", "message": {"role": "user", "content":
            "<command-message>%s</command-message>\n<command-name>/%s</command-name>\n"
            "<command-args>%s</command-args>" % (name, name, args)}})
        return self

    def write(self, path=None):
        path = path or os.path.join(tempfile.mkdtemp(), "session.jsonl")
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
        return path


def decide(transcript, command):
    """The hook's decision for command: "allow" or the deny reason."""
    payload = {"transcript_path": transcript.write(), "tool_input": {"command": command}}
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        try:
            targets = gate.ready_targets(command)
            if targets:
                gate.check_ready(payload, targets, view)
        except SystemExit:
            pass
    shutil.rmtree(os.path.dirname(payload["transcript_path"]))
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
            main = Transcript().bash("ls").bash("ls").bash("gh pr ready 1261").at(ready)
            return main.agent(Transcript().skill("simplify", "#1261").at(review)
                              .skill("code-review", "#1261"))
        self.assertEqual(decide(session("10:00", "11:00"), "gh pr ready 1261"), "allow")
        self.assertIn("missing: simplify, code-review",
                      decide(session("11:00", "10:00"), "gh pr ready 1261"))
        # A ready made by a subagent resets the session's own earlier reviews.
        t = (Transcript().bash("ls").skill("simplify", "#1261").at("10:00")
             .skill("code-review", "#1261")
             .agent(Transcript().bash("gh pr ready 1261").at("11:00")))
        self.assertIn("missing: simplify, code-review", decide(t, "gh pr ready 1261"))

    def test_same_file_keeps_file_order(self):
        # The timestamps go back between the ready and the reviews.
        t = (Transcript().bash("gh pr ready 1261").at("11:00")
             .skill("simplify", "#1261").at("10:00").skill("code-review", "#1261").at("10:01"))
        self.assertEqual(decide(t, "gh pr ready 1261"), "allow")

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
        payload = {"transcript_path": t.write()}
        ident = gate.pr_identity("77", view=lambda _t: None)
        self.assertEqual(ident, {"number": "77", "branch": None})
        self.assertEqual(gate.missing_skills(payload["transcript_path"], ident), [])
        shutil.rmtree(os.path.dirname(payload["transcript_path"]))


if __name__ == "__main__":
    unittest.main()
