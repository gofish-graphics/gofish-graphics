"""Build the stroke bounds page (index.html, proposal.md) from page.html and snippets.md.

- snippets.md holds every code block, each named by an `<!-- id: name -->`
  comment above its fence.
- page.html is the page, written by hand. It places a block with
  `{{code:name}}`.
- index.html is the published artifact. Its head (fonts, highlight.js,
  styles) comes from the Voronoi treemap proposal page so the proposal pages
  look alike. It is one scrolling page with no tabs.
- proposal.md is the same content as one linear document, made from the page
  with pandoc.

Run: python3 proposals/stroke-bounds/build.py

Every js block is formatted with prettier and every python block with black
before it is placed.
"""

import html
import pathlib
import re
import subprocess

here = pathlib.Path(__file__).parent
snippets = (here / "snippets.md").read_text()
page = (here / "page.html").read_text()
base = (here.parent / "voronoi-treemap" / "index.html").read_text()

LANG = {
    "ts": "typescript",
    "js": "javascript",
    "python": "python",
    "text": "plaintext",
    "swift": "swift",
    "kotlin": "kotlin",
    "dart": "dart",
    "typ": "plaintext",
    "css": "css",
    "haskell": "haskell",
    "jsx": "javascript",
    "json": "json",
    "r": "r",
}
HLJS = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages"
blocks = {
    name: (lang, code)
    for name, lang, code in re.findall(
        r"<!-- id: ([\w-]+) -->\s*```(\w+)\n(.*?)\n```", snippets, re.S
    )
}
used = set(re.findall(r"\{\{code:([\w-]+)\}\}", page))
missing = used - set(blocks)

PRETTIER = here.parent.parent / "node_modules" / ".bin" / "prettier"


def fmt(lang, code):
    if lang == "js":
        return subprocess.run(
            [str(PRETTIER), "--parser", "babel", "--print-width", "62"],
            input=code, text=True, capture_output=True, check=True,
        ).stdout.rstrip("\n")
    if lang == "python":
        return subprocess.run(
            ["uvx", "black", "-q", "-l", "62", "-"],
            input=code, text=True, capture_output=True, check=True,
        ).stdout.rstrip("\n")
    return code


blocks = {name: (lang, fmt(lang, code)) for name, (lang, code) in blocks.items()}
assert not missing, f"page.html uses unknown code blocks: {missing}"

# ----------------------------------------------------------------- index.html


def code_html(match):
    lang, text = blocks[match.group(1)]
    return (
        f'<pre><code class="language-{LANG[lang]}">{html.escape(text)}</code></pre>'
    )


body = re.sub(r"\{\{code:([\w-]+)\}\}", code_html, page)

links = "\n".join(re.findall(r"<link\b[^>]*?/>", base, re.S))
scripts = re.findall(r'<script src="[^"]+"></script>', base)
# Languages outside highlight.js's common bundle, from the same CDN.
scripts += [f'<script src="{HLJS}/{lang}.min.js"></script>' for lang in ("dart", "haskell", "r")]
scripts = "\n".join(scripts)
style = re.search(r"<style>(.*?)</style>", base, re.S).group(1)

# The base page's code-line script without its tab handling.
line_script = """
(function () {
  document.querySelectorAll("pre code").forEach(function (el) {
    try {
      if (window.hljs) hljs.highlightElement(el);
    } catch (e) {}
    el.innerHTML = el.innerHTML
      .split("\\n")
      .map(function (line) {
        return '<span class="ln">' + (line || " ") + "</span>";
      })
      .join("");
  });
})();
"""

extra = """
main {
  padding: 0;
  padding-block: 32px 80px;
  padding-left: max(16px, env(safe-area-inset-left, 0px));
  padding-right: max(16px, env(safe-area-inset-right, 0px));
  max-width: 1040px;
}
main > pre { max-width: 820px; margin: 12px 0; }
.toc {
  background: var(--surface); border: 1px solid var(--line);
  border-radius: 8px; padding: 12px 18px; margin: 20px 0 8px; max-width: 72ch;
}
.toc ol { margin: 0; padding-left: 22px; columns: 2; column-gap: 32px; }
.toc li { margin: 2px 0; }
@media (max-width: 600px) { .toc ol { columns: 1; } }
blockquote {
  margin: 12px 0; padding: 2px 16px; max-width: 72ch;
  background: var(--accent-soft); border-left: 3px solid var(--accent);
  border-radius: 0 6px 6px 0;
}
.natural { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-start; margin: 12px 0; }
.natural figure {
  margin: 0; background: #fff; border: 1px solid var(--line);
  border-radius: 6px; padding: 6px; max-width: 100%;
}
.natural img { display: block; max-width: 100%; height: auto; margin: 0; }
.natural figcaption {
  font-size: 0.8rem; color: #444; padding: 4px 2px 0;
  width: 0; min-width: 100%; box-sizing: border-box;
}
.natural figcaption code { background: #f1f3f7; color: #1d2430; }
.pgrid {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px; margin: 12px 0 8px;
}
@media (max-width: 760px) { .pgrid { grid-template-columns: minmax(0, 1fr); } }
.pgrid .pc {
  background: var(--surface); border: 1px solid var(--line);
  border-radius: 8px; padding: 12px 14px; min-width: 0;
  display: flex; flex-direction: column; gap: 8px;
}
.pgrid h4 { margin: 0; font: 600 0.98rem var(--body); }
.pgrid p { margin: 0; font-size: 0.88rem; }
.pgrid p.src { margin-top: auto; }
.pgrid pre { font-size: 12px; }
.pgrid ul { margin: 0; padding-left: 18px; font-size: 0.88rem; }
.pgrid li { margin: 2px 0; }
.tablewrap { max-width: 900px; margin: 12px 0; }
table th { text-transform: none; letter-spacing: 0; font-size: 0.85rem; }
table.spell details.history { border-top: 1px solid var(--line); margin-top: 12px; padding-top: 8px; }
details.history > summary { cursor: pointer; font-weight: 600; margin: 6px 0 12px; }
td.y { background: var(--add); }
table.spell td.n { background: var(--del); }
.decisions li { max-width: 72ch; }
.pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: start; margin: 12px 0 18px; }
@media (max-width: 860px) { .pair { grid-template-columns: minmax(0, 1fr); } }
.pair figure { margin: 0; background: #fff; border: 1px solid var(--line); border-radius: 6px; padding: 6px; }
.pair img { display: block; width: 100%; height: auto; }
.pair figcaption { font-size: 0.8rem; color: #444; padding: 4px 2px 0; }
.pair pre { margin: 0 0 8px; font-size: 12px; }
.terms dt { font-weight: 600; margin-top: 8px; }
.terms dd { margin: 2px 0 0 0; max-width: 72ch; }
.origin { font-size: 0.92rem; color: #444; }
.new {
  display: inline-block; font: 600 0.72rem var(--body); color: #8a4b00;
  background: #fff4e0; border: 1px solid #f0c987; border-radius: 4px;
  padding: 1px 6px; margin-left: 6px; vertical-align: middle;
}
.decided {
  display: inline-block; font: 600 0.72rem var(--body); color: #1f6b35;
  background: #e6f5ea; border: 1px solid #9fd3ad; border-radius: 4px;
  padding: 1px 6px; margin-left: 6px; vertical-align: middle;
}
.trio { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 12px 0 18px; }
@media (max-width: 860px) { .trio { grid-template-columns: minmax(0, 1fr); } }
.trio figure { margin: 0; background: #fff; border: 1px solid var(--line); border-radius: 6px; padding: 6px; }
.trio img { display: block; width: 100%; height: auto; }
.trio figcaption { font-size: 0.8rem; color: #444; padding: 4px 2px 0; }
.trio pre { margin: 6px 0 0; font-size: 11px; }
.trio > div > figure { margin-top: 6px; }
.ex { max-width: 680px; margin: 12px 0 18px; }
.ex pre { margin: 12px 0 6px; font-size: 12px; }
.ex figure { margin: 0 0 8px; background: #fff; border: 1px solid var(--line); border-radius: 6px; padding: 6px; }
.ex img { display: block; max-width: 100%; height: auto; }
.ex figcaption { font-size: 0.8rem; color: #444; padding: 4px 2px 0; }
.ex p.same { margin: 10px 0 4px; font-size: 0.88rem; color: #444; }
.pair figure pre { margin: 0 0 6px; }
.grid2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; margin: 12px 0 18px; }
@media (max-width: 860px) { .grid2 { grid-template-columns: minmax(0, 1fr); } }
.grid2 > div { min-width: 0; }
.grid2 pre { margin: 0 0 6px; font-size: 11px; }
.grid2 figure { margin: 0; background: #fff; border: 1px solid var(--line); border-radius: 6px; padding: 6px; }
.grid2 img { display: block; width: 100%; height: auto; }
.grid2 figcaption { font-size: 0.8rem; color: #444; padding: 4px 2px 0; }
td.y { background: var(--add); }
td.n { background: var(--del); }
"""

# The same shape as the other proposal pages: the artifact host supplies the
# document around it.
index = f"""<title>Stroke Bounds</title>
<meta name="claude:viewport-fit-sides" content="cover" />
{links}
{scripts}
<style>{style}{extra}</style>
{body}
<script>{line_script}</script>
"""
(here / "index.html").write_text(index)

# ---------------------------------------------------------------- proposal.md
# One linear document, with the images beside it in img/.


def code_md(match):
    lang, text = blocks[match.group(1)]
    return f'<pre class="{lang}"><code>{html.escape(text)}</code></pre>'


def sub(pattern, repl, text):
    return re.sub(pattern, repl, text, flags=re.S)


# prettier wraps long inline code in page.html; pandoc would keep the
# indentation as spaces, so collapse it first.
m = sub(r"<code\s*>([^<]*)</code\s*>", lambda c: f"<code>{' '.join(c.group(1).split())}</code>", page)
m = sub(r"\{\{code:([\w-]+)\}\}", code_md, m)
m = sub(r"<nav.*?</nav>", "", m)
m = sub(
    r"<figure>\s*<img\s+src=\"([^\"]+)\"\s+alt=\"([^\"]*)\"\s*/>\s*<figcaption>(.*?)</figcaption>\s*</figure>",
    r'<p><img src="\1" alt="\2" /></p><p><em>\3</em></p>',
    m,
)
m = sub(
    r"<figure>\s*<img\s+src=\"([^\"]+)\"\s+alt=\"([^\"]*)\"\s*/>\s*</figure>",
    r'<p><img src="\1" alt="\2" /></p>',
    m,
)
m = sub(r'<p class="src">\s*<a href="([^"]+)">source</a>\s*</p>', r'<p><a href="\1">source</a></p>', m)

md = subprocess.run(
    ["pandoc", "-f", "html", "-t", "gfm", "--wrap=none"],
    input=m,
    text=True,
    capture_output=True,
    check=True,
).stdout
md = re.sub(r"^</?div[^>]*>\n", "", md, flags=re.M)
md = re.sub(r"\n{3,}", "\n\n", md)
md = re.sub(r"^``` (\w+)$", r"```\1", md, flags=re.M)
(here / "proposal.md").write_text(md)

print(
    "blocks:", len(blocks), "used:", len(used),
    "bytes:", len(index), "md lines:", md.count("\n"),
)
