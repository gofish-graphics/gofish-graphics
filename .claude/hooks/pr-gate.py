#!/usr/bin/env python3
"""GoFish PR gate: a PreToolUse hook on Bash (wired up in .claude/settings.json).

It enforces two rules for pull requests opened by Claude in this repo:

1. PRs are always opened as drafts.
2. A PR may be marked ready for review only after both the `simplify` and
   `code-review` skills have run on THAT PR in the current session, after the
   last time that same PR was successfully marked ready. A skill run is a Skill
   tool call (its `args`) or the user typing the slash command (`<command-name>/simplify</command-name>` with its
   `<command-args>`). Skill calls and mark-readys are read from the session
   transcript and from the transcripts of its subagents
   (`<session>/subagents/**/agent-*.jsonl`), ordered by timestamp. A slash
   command counts only in the session transcript: the user text in a
   subagent's is a prompt Claude wrote. A run targets PR N when its args
   contain `#N`, the number N as a word, or the PR's head branch name.
   A skill launched in the background counts only once its completion notice
   is in the same transcript, and is dated by its launch. An inline skill
   (simplify) leaves no record of finishing, so it counts from its launch, as
   does a typed slash command.

Each step has two spellings, since `gh pr` is blocked in Claude cloud sessions:

    open   gh pr create --draft
           gh api repos/<owner>/<repo>/pulls -f title=... -F draft=true
    ready  gh pr ready <n>  (not with --undo)
           gh api -X POST repos/<owner>/<repo>/pulls/<n>/ccr/ready_for_review

The REST draft needs `-F`, which sends a boolean; `-f` sends the string "true".
It cannot come with `--input`: that body is not in the command, and gh then
moves the fields to the query string.

`gh pr ready` must name its PR (a number, a URL or a branch). With no
argument it means the PR of the current branch, but the hook cannot tell
which branch that is: the command may `cd` into another worktree first, and
the hook runs in the session's directory. So it is denied, with a request to
name the PR. The hook asks the REST API for the PR's number and head branch,
so a review that names either counts.

Text that only mentions these commands, in a quoted argument or a heredoc, is
not a call.

Fails open: any error exits 0 with no output. The exception is a subagent
transcript that cannot be read, which is skipped.
"""
import json
import re
import shlex
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote

PUNCTUATION = "();<>|&\n"
# Where the PR body starts in a command that cannot be parsed, per subcommand.
BODY_SPLIT = {
    "pr": re.compile(r"\s(?:--body-file|--body|-b|-F)(?:\s|=|$)"),
    "api": re.compile(r"\s(?:--raw-field|--field|-f|-F)[\s=]?['\"]?body="),
}
# A heredoc: its opening line, then the body up to the line with its delimiter.
HEREDOC_RE = re.compile(
    r"(?<!<)(<<-?[ \t]*\\?(['\"]?)([\w.-]+)\2[^\n]*\n).*?^[ \t]*\3[ \t]*$", re.S | re.M)
# Flags that take a value: of `gh pr create` and `gh pr ready`, and of `gh api`.
PR_VALUE_FLAGS = set("""--assignee -a --base -B --body -b --body-file -F --head -H --label -l
    --milestone -m --project -p --recover --repo -R --reviewer -r --template -T
    --title -t""".split())
API_VALUE_FLAGS = set("""--cache --field -F --header -H --hostname --input --jq -q --method -X
    --preview -p --raw-field -f --template -t""".split())
# The endpoints that open a PR and mark one ready (group 1 is then the PR). The
# repo may be one word, a shell variable that holds `owner/repo`.
API_PULLS_RE = re.compile(
    r"(?:https://api\.github\.com)?/?repos/(?:[^/]+/){1,2}pulls"
    r"(?:/([^/]+)/ccr/ready_for_review)?/?(?:\?.*)?")
SKILLS = ("simplify", "code-review")
SKILL_RE = re.compile(r"^(?:[\w.-]+:)?(%s)$" % "|".join(SKILLS))
SLASH_RE = re.compile(r"<command-name>/(?:[\w.-]+:)?(%s)</command-name>" % "|".join(SKILLS))
SLASH_ARGS_RE = re.compile(r"<command-args>(.*?)</command-args>", re.S)
NOTICE_RE = re.compile(r"<tool-use-id>(.*?)</tool-use-id>.*?<status>(.*?)</status>", re.S)
PR_URL_RE = re.compile(r"/pull/(\d+)")
GH_TIMEOUT_S = 6
# Every skill call, mark-ready and slash command has one of these in its line.
EVENT_MARKS = ('"Skill"', "ready", "<command-name>")


def deny(reason):
    print(json.dumps({"hookSpecificOutput": {
        "hookEventName": "PreToolUse",
        "permissionDecision": "deny",
        "permissionDecisionReason": reason,
    }}))
    sys.exit(0)


def is_separator(tok):
    """A token made only of punctuation: `&&`, `;`, `|`, a newline, `(`, `>`, ..."""
    return tok != "" and not tok.strip(PUNCTUATION)


def shell_tokens(command):
    """Shell words and separators of command; raises ValueError on unbalanced quotes."""
    lex = shlex.shlex(command, posix=True, punctuation_chars=PUNCTUATION)
    lex.whitespace = " \t\r"
    lex.whitespace_split = True
    lex.commenters = ""
    return list(lex)


def args_until_separator(tokens):
    args = []
    for tok in tokens:
        if is_separator(tok):
            break
        args.append(tok)
    return args


def gh_calls(command):
    """Yield ("pr" or "api", argument list) for each such `gh` call in command."""
    # Drop line continuations, or the escaped newline would read as a separator.
    command = HEREDOC_RE.sub(r"\1", command).replace("\\\n", "")
    try:
        tokens = shell_tokens(command)
    except ValueError:
        # Unparseable (e.g. unbalanced quotes): use the line's text before any body.
        for m in re.finditer(r"\bgh\s+(pr|api)\b([^\n]*)", command):
            text = BODY_SPLIT[m.group(1)].split(m.group(2))[0]
            yield m.group(1), args_until_separator(re.sub("['\"]", "", text).split())
        return
    for i in range(len(tokens) - 1):
        if tokens[i] == "gh" and tokens[i + 1] in BODY_SPLIT:
            yield tokens[i + 1], args_until_separator(tokens[i + 2:])


def parse_args(args, value_flags):
    """([(flag, value or None)], [positional]) of args, in the spellings gh accepts:
    `--flag value`, `--flag=value`, `-f value`, `-fvalue`, `-f=value`, `-abf value`."""
    flags, positionals = [], []
    rest = iter(args)
    for tok in rest:
        if tok.startswith("--"):
            name, eq, value = tok.partition("=")
            if not eq:
                value = next(rest, "") if name in value_flags else None
            flags.append((name, value))
        elif tok.startswith("-") and tok != "-":
            for i, letter in enumerate(tok[1:], 2):
                name = "-" + letter
                if name in value_flags:
                    value = tok[i:]
                    value = value[1:] if value.startswith("=") else value
                    flags.append((name, value or next(rest, "")))
                    break
                flags.append((name, None))
        else:
            positionals.append(tok)
    return flags, positionals


def pr_action(args):
    """The gated action of a `gh pr` argument list; see gated_actions."""
    flags, positionals = parse_args(args, PR_VALUE_FLAGS)
    on = {name for name, value in flags if value != "false"}
    if positionals[:1] == ["create"] and not on & {"--draft", "-d"}:
        return "create", "re-run with --draft."
    if positionals[:1] == ["ready"] and "--undo" not in on:
        return "ready", positionals[1] if len(positionals) > 1 else None
    return None


def api_action(args):
    """The gated action of a `gh api` argument list; see gated_actions."""
    flags, positionals = parse_args(args, API_VALUE_FLAGS)
    endpoint = API_PULLS_RE.fullmatch(positionals[0]) if positionals else None
    if not endpoint:
        return None
    options = dict(flags)
    fields = [f for f in flags if f[0] in ("-f", "--raw-field", "-F", "--field")]
    # As gh does: a request with a body is a POST unless the method is given.
    method = [value for name, value in flags if name in ("-X", "--method")] or [
        "POST" if fields or "--input" in options else "GET"]
    if method[-1].upper() != "POST":
        return None
    if endpoint.group(1):
        return "ready", endpoint.group(1)
    if "--input" in options:
        return "create", ("the gate cannot see a body given with --input, so pass its "
                          "fields as flags, with `-F draft=true`.")
    draft = [name for name, value in fields if value == "draft=true"]
    if draft and draft[-1] in ("-F", "--field"):
        return None
    return "create", "add `-F draft=true` (-F, not -f, which sends a string)."


def gated_actions(command):
    """The steps in command that a rule covers, in order.

    Each is ("create", how to open it as a draft instead) or ("ready", the
    number, URL or branch that names the PR, or None).
    """
    actions = [(pr_action if sub == "pr" else api_action)(args)
               for sub, args in gh_calls(command)]
    return [a for a in actions if a]


def ready_targets(command):
    """The target (or None) of each PR that command marks ready."""
    return [target for kind, target in gated_actions(command) if kind == "ready"]


def target_number(target):
    """The PR number a target names directly (a number or a PR URL), or None."""
    if target.lstrip("#").isdigit():
        return target.lstrip("#")
    m = PR_URL_RE.search(target)
    return m.group(1) if m else None


def fetch_pr(target):
    """(number, head branch) of the PR target names, from the REST API; None on failure."""
    number = target_number(target)
    if number:
        query = "/" + number
    else:
        head = target if ":" in target else "{owner}:" + target
        query = "?head=" + quote(head, safe="{}:/")
    try:
        # Not `gh pr view`, which is blocked in Claude cloud sessions.
        out = subprocess.run(
            ["gh", "api", "repos/{owner}/{repo}/pulls" + query],
            # A cloud session with two repositories starts outside both, so name ours.
            cwd=Path(__file__).resolve().parent,
            capture_output=True, text=True, timeout=GH_TIMEOUT_S, check=True).stdout
        data = json.loads(out)
        pr = data if number else data[0]
        return str(pr["number"]), pr["head"]["ref"]
    except Exception:
        return None


def pr_identity(target, view=fetch_pr):
    """The PR's number and head branch: {"number": str|None, "branch": str|None}.

    Whatever `view` cannot supply stays as the target gives it: a
    number from a number or URL, else the target as a branch name.
    """
    number = target_number(target)
    ident = {"number": number, "branch": None if number else target}
    viewed = view(target)
    if viewed:
        ident = {"number": viewed[0], "branch": viewed[1]}
    return ident


def names_pr(text, ident):
    """Whether text (a skill run's args) names the PR: #N, N as a word, or its branch."""
    number, branch = ident.get("number"), ident.get("branch")
    if number and re.search(r"\b%s\b" % re.escape(number), text):
        return True
    return bool(branch) and re.search(
        r"(?<![\w./-])%s(?![\w./-])" % re.escape(branch), text) is not None


def is_same_pr(target, ident):
    """Whether a mark-ready's target from the transcript names the PR."""
    if target is None:
        return False
    number = target_number(target)
    if number is not None:
        return number == ident.get("number")
    return target == ident.get("branch")


def completed_ids(text):
    """The tool_use ids that the task notifications in text report as completed."""
    return [tid for tid, status in NOTICE_RE.findall(text) if status == "completed"]


def is_notice(source):
    """Whether Claude Code wrote it as a task notification, not a prompt quoting one."""
    return (source.get("origin") or {}).get("kind") == "task-notification"


def pr_events(transcript_path, ident, typed):
    """The PR's finished skill runs and successful mark-readys in one transcript.

    Each is (timestamp, line number, skill name or "ready"). A typed slash
    command is a run only if `typed`.
    """
    events = []
    pending = {}  # tool_use_id -> event
    stamp = ""

    def finish(tid):
        if tid in pending:
            events.append(pending.pop(tid))

    with open(transcript_path, encoding="utf-8", errors="replace") as fh:
        for i, line in enumerate(fh):
            # Parsing every line of a long session could outlast the hook's timeout.
            # Results and completion notices hold the id of their pending call.
            if not (any(mark in line for mark in EVENT_MARKS)
                    or any(tid in line for tid in pending)):
                continue
            try:
                entry = json.loads(line)
            except ValueError:
                continue
            # Other types (`api-request-blob`) hold later copies of these entries.
            role = entry.get("type")
            if role not in ("user", "assistant", "attachment"):
                continue
            # The time never goes back, so events in one file keep their file order.
            stamp = max(stamp, str(entry.get("timestamp") or ""))
            if role == "attachment":
                attachment = entry.get("attachment") or {}
                if is_notice(attachment):
                    for tid in completed_ids(str(attachment.get("prompt", ""))):
                        finish(tid)
                continue
            content = (entry.get("message") or {}).get("content")
            if isinstance(content, str):
                content = [{"type": "text", "text": content}]
            if not isinstance(content, list):
                continue
            for block in content:
                if not isinstance(block, dict):
                    continue
                btype = block.get("type")
                if role == "assistant" and btype == "tool_use":
                    name = block.get("name", "")
                    inp = block.get("input") or {}
                    if name == "Skill":
                        m = SKILL_RE.match(str(inp.get("skill", "")))
                        if m and names_pr(str(inp.get("args", "")), ident):
                            pending[str(block.get("id"))] = (stamp, i, m.group(1))
                    elif name == "Bash" and any(
                            is_same_pr(t, ident)
                            for t in ready_targets(str(inp.get("command", "")))):
                        pending[str(block.get("id"))] = (stamp, i, "ready")
                elif role == "user" and btype == "text":
                    text = str(block.get("text", ""))
                    if is_notice(entry):
                        for tid in completed_ids(text):
                            finish(tid)
                    elif typed:
                        args = SLASH_ARGS_RE.search(text)
                        if args and names_pr(args.group(1), ident):
                            for m in SLASH_RE.finditer(text):
                                events.append((stamp, i, m.group(1)))
                elif role == "user" and btype == "tool_result":
                    # A skill run or mark-ready counts only once its result is in and
                    # is not an error, so the pending call (whose tool_use may already
                    # be in the transcript) is ignored. The result of a background
                    # skill only says it launched: that one waits for its notice.
                    tid = str(block.get("tool_use_id"))
                    result = entry.get("toolUseResult")
                    if block.get("is_error"):
                        pending.pop(tid, None)
                    elif not (isinstance(result, dict) and result.get("background") is True):
                        finish(tid)
    return events


def missing_skills(transcript_path, ident):
    """Skills not run on the PR since it was last marked ready in the session."""
    events = pr_events(transcript_path, ident, typed=True)
    for path in (Path(transcript_path).with_suffix("") / "subagents").rglob("agent-*.jsonl"):
        try:
            events += pr_events(path, ident, typed=False)
        except Exception:
            continue
    done = set()
    # In time order; on a tie the ready comes last, so it wins.
    for _, _, kind in sorted(events, key=lambda e: (e[0], e[1], e[2] == "ready")):
        if kind == "ready":
            done.clear()
        else:
            done.add(kind)
    return [s for s in SKILLS if s not in done]


def check_ready(payload, targets, view=fetch_pr):
    for target in targets:
        if target is None:
            deny("Name the PR explicitly: `gh pr ready <number>`. The gate checks "
                 "that /simplify and /code-review ran on that PR.")
        ident = pr_identity(target, view)
        missing = missing_skills(payload["transcript_path"], ident)
        if missing:
            label = "#" + ident["number"] if ident.get("number") else ident.get("branch")
            deny("Before marking %s ready, run /simplify and /code-review on it, naming "
                 "the PR (#N) or its branch in their arguments (missing: %s), then "
                 "retry." % (label, ", ".join(missing)))


def check(payload, view=fetch_pr):
    command = str((payload.get("tool_input") or {}).get("command", ""))
    for kind, fix in gated_actions(command):
        if kind == "create":
            deny("PRs must be opened as drafts: " + fix)
    check_ready(payload, ready_targets(command), view)


def main():
    check(json.load(sys.stdin))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
    sys.exit(0)
