"""Format the code in proposal.md (prettier, black) and build index.html from it.

Run from proposals/legends-and-guides with a Python that has `markdown`:
    python build/build.py
"""
import html
import re
import subprocess
import sys
from pathlib import Path

import markdown

HERE = Path(__file__).resolve().parent.parent
REPO = HERE.parent.parent
BLOB = "https://github.com/gofish-graphics/gofish-graphics/blob/worktree-legends-guides-proposal/"
ISSUE = "https://github.com/gofish-graphics/gofish-graphics/issues/"


def fmt(lang: str, code: str) -> str:
    try:
        if lang == "js":
            out = subprocess.run(
                [str(REPO / "node_modules/.bin/prettier"), "--parser", "babel", "--print-width", "88"],
                input=code, capture_output=True, text=True, check=True,
            ).stdout
        elif lang == "python":
            out = subprocess.run(
                [sys.executable, "-m", "black", "-q", "-l", "88", "-"], input=code, capture_output=True, text=True, check=True
            ).stdout
        else:
            return code
        return out.rstrip("\n") + "\n"
    except subprocess.CalledProcessError as e:
        print("NOT FORMATTED:", code[:60].replace("\n", " "), "|", e.stderr[:120])
        return code


src = (HERE / "proposal.md").read_text()
src = re.sub(
    r"```(js|python)\n(.*?)```",
    lambda m: f"```{m.group(1)}\n{fmt(m.group(1), m.group(2))}```",
    src,
    flags=re.S,
)
(HERE / "proposal.md").write_text(src)

body = markdown.markdown(src, extensions=["fenced_code", "tables", "md_in_html", "toc"])

# Links: repo files go to GitHub, issue numbers get links (outside code).
body = re.sub(r'href="(research/[^"]+|\.\./\.\./[^"]+)"',
              lambda m: f'href="{BLOB}{(Path("proposals/legends-and-guides") / m.group(1)).as_posix()}"', body)
body = body.replace("proposals/legends-and-guides/../../", "")
parts = re.split(r"(<pre>.*?</pre>|<code>.*?</code>|<a .*?</a>)", body, flags=re.S)
for i in range(0, len(parts), 2):
    parts[i] = re.sub(r"(?<![\w&/])#(\d{2,4})\b", rf'<a href="{ISSUE}\1">#\1</a>', parts[i])
body = "".join(parts)
body = body.replace("<table>", '<div class="tablewrap"><table>').replace("</table>", "</table></div>")

css = (HERE / "build/base.css").read_text() + (HERE / "build/extra.css").read_text()
title = "Legends and Guides"
desc = (
    "An API design proposal for GoFish, a visualization library, on extensible legends and guides. "
    "It recommends that a legend be an ordinary small chart of a scale's values, with type-driven defaults "
    "and a key that labels one enlarged example of a custom glyph. The page shows reference legends from "
    "infographics, four approaches with precedent from ggplot2, matplotlib, Vega and Swift Charts, and ten "
    "example cards with rendered prototypes next to the proposed code."
)
page = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>{title}</title>
    <meta name="claude:search" content="{html.escape(desc)}" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&family=Fraunces:opsz,wght@9..144,600&display=swap" rel="stylesheet" />
    <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/python.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/r.min.js"></script>
    <style>{css}</style>
  </head>
  <body>
    <main>
{body}
    </main>
    <script>
      document.querySelectorAll("pre code").forEach((el) => {{
        const m = el.className.match(/language-(\\w+)/);
        if (m) el.classList.add(m[1] === "js" ? "language-javascript" : "language-" + m[1]);
        hljs.highlightElement(el);
      }});
    </script>
  </body>
</html>
"""
(HERE / "index.html").write_text(page)
print("wrote index.html", len(page))
