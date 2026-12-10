"""Build proposals/coordinate-transforms/site/index.html from template.html.

Placeholders in the template:
  {{code:N}}            Nth fenced block of proposal.md, formatted and escaped
  {{codepair:N:M}}      JS block N with a JS/Python toggle for Python block M
  {{img:file|caption}}  a figure with the image at its natural size
Inline `code` and **bold** in the template body become HTML.
"""

import html
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(sys.argv[1])
PROP = ROOT / "proposals/coordinate-transforms"
SITE = PROP / "site"
TEMPLATE = Path(__file__).with_name("template.html").read_text()
PRETTIER = ROOT / "node_modules/.bin/prettier"

blocks = re.findall(r"```(\w+)\n(.*?)```", (PROP / "proposal.md").read_text(), re.S)


def fmt(lang, src):
    if lang == "js":
        r = subprocess.run(
            [str(PRETTIER), "--parser", "babel"], input=src, capture_output=True, text=True
        )
        if r.returncode == 0:
            return r.stdout, True
        return src, False
    try:
        r = subprocess.run(
            [sys.executable, "-m", "black", "-q", "-"], input=src, capture_output=True, text=True
        )
        if r.returncode == 0:
            return r.stdout, True
    except Exception:
        pass
    return src, False


formatted = []
for i, (lang, src) in enumerate(blocks):
    out, ok = fmt(lang, src)
    formatted.append((lang, out.rstrip("\n")))
    print(f"block {i} {lang}: {'formatted' if ok else 'kept as written'}"
          + (" (changed)" if ok and out != src else ""), file=sys.stderr)


def pre(i):
    lang, src = formatted[i]
    cls = "javascript" if lang == "js" else "python"
    return f'<div class="code"><pre><code class="language-{cls}">{html.escape(src, quote=False)}</code></pre></div>'


def codepair(m):
    js, py = int(m.group(1)), int(m.group(2))
    return (
        '<div class="codepair" data-lang="js">'
        '<div class="toggle" role="group" aria-label="Code language">'
        '<button type="button" data-set="js" aria-pressed="true">JS</button>'
        '<button type="button" data-set="py" aria-pressed="false">Python</button>'
        "</div>"
        f'<div class="lang-js">{pre(js)}</div><div class="lang-py">{pre(py)}</div></div>'
    )


used = set()


def size(path):
    r = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(path)],
                       capture_output=True, text=True)
    w = re.search(r"pixelWidth: (\d+)", r.stdout).group(1)
    h = re.search(r"pixelHeight: (\d+)", r.stdout).group(1)
    return w, h


def img(m):
    name, cap = m.group(1), m.group(2)
    used.add(name)
    w, h = size(PROP / "img" / name)
    alt = re.sub(r"<[^>]+>", "", cap)
    return (
        f'<figure><button type="button" class="tile" aria-label="Enlarge: {html.escape(alt)}">'
        f'<img src="img/{name}" width="{w}" height="{h}" alt="{html.escape(alt)}" loading="lazy"></button>'
        f"<figcaption>{cap}</figcaption></figure>"
    )


def inline(text):
    text = re.sub(r"`([^`\n]+)`", lambda m: f"<code>{html.escape(m.group(1), quote=False)}</code>", text)
    return re.sub(r"\*\*([^*\n]+)\*\*", r"<strong>\1</strong>", text)


# Inline markdown only in the body, outside script and style.
head, body = TEMPLATE.split("<body>", 1)
parts = re.split(r"(<script[\s\S]*?</script>)", body)
body = "".join(p if p.startswith("<script") else inline(p) for p in parts)
page = head + "<body>" + body

page = re.sub(r"\{\{img:([^|}]+)\|([^}]*)\}\}", img, page)
page = re.sub(r"\{\{codepair:(\d+):(\d+)\}\}", codepair, page)
page = re.sub(r"\{\{code:(\d+)\}\}", lambda m: pre(int(m.group(1))), page)

assert "{{" not in page, re.findall(r"\{\{[^}]*\}\}", page)
bad = [c for c in "—–·" if c in page]
assert not bad, bad

(SITE / "img").mkdir(parents=True, exist_ok=True)
for old in (SITE / "img").iterdir():
    if old.name not in used:
        old.unlink()
for name in sorted(used):
    shutil.copy2(PROP / "img" / name, SITE / "img" / name)
(SITE / "index.html").write_text(page)
print(f"wrote index.html, {len(used)} images", file=sys.stderr)
