"""Has real Typst break paragraphs of the docs, and prints what typst.mjs reads, one paragraph per line.

    python3 read-typst.py <docs folder> <hyph-en-us.pat.txt> <work folder> <how many>

Kerning, ligatures and hanging punctuation are off, so a word is as wide as its letters."""
import glob, json, random, re, subprocess, sys

docs, patterns, work, count = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
random.seed(4)
SIZE = 10

rules = {}
for p in open(patterns).read().split():
    rules[re.sub(r"\d", "", p)] = [int(d or 0) for d in re.findall(r"(\d?)(?:[^\d]|$)", p)]


def hyphens(word):
    """Where Liang's patterns allow a hyphen, at least 2 letters in and 3 from the end."""
    w = "." + word.lower() + "."
    marks = [0] * (len(w) + 1)
    for i in range(len(w)):
        for j in range(i + 1, len(w) + 1):
            for k, v in enumerate(rules.get(w[i:j], [])):
                marks[i + k] = max(marks[i + k], v)
    return [i for i in range(2, len(word) - 2) if marks[i + 1] % 2]


paras = []
for f in sorted(glob.glob(docs + "/**/*.md", recursive=True)):
    text = re.sub(r"```.*?```", "\n\n", open(f).read(), flags=re.S)
    for p in text.split("\n\n"):
        words = [w for w in p.split() if re.fullmatch(r"[A-Za-z]+[.,;:]?", w)]
        if not re.match(r"\s*[#|>\-*:<]", p) and 25 <= len(words) <= 160:
            paras.append(words)
random.shuffle(paras)
paras = [(random.choice([40, 70, 90, 120, 160, 220, 300, 380]), random.random() < 0.75, w) for w in paras[:count]]

letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.,;: -"
doc = [
    f'#set text(font: "Libertinus Serif", size: {SIZE}pt, kerning: false, ligatures: false, overhang: false, lang: "en")',
    "#set par(justify: true)",
    f'#page[#context [#metadata("{letters}".clusters().map(c => measure(text(c)).width.pt())) <w>]]',
]
for room, hyphenate, words in paras:
    on = "true" if hyphenate else "false"
    doc.append(f"#page(width: {room + 100}pt, height: auto, margin: (left: 0pt, right: 100pt, y: 0pt))[#set text(hyphenate: {on})\n{' '.join(words)}]")
open(f"{work}/t.typ", "w").write("\n".join(doc))
run = lambda *a: subprocess.run(a, capture_output=True, text=True, check=True).stdout
widths = dict(zip(letters, json.loads(run("typst", "query", f"{work}/t.typ", "<w>", "--field", "value", "--one"))))
run("typst", "compile", f"{work}/t.typ", f"{work}/t.pdf")
pages = run("pdftotext", "-layout", f"{work}/t.pdf", "-").split("\f")[1:]

wide = lambda s: round(sum(widths[c] for c in s), 6)
for (room, hyphenate, words), page in zip(paras, pages):
    segs, gaps, pieces = [], [], []
    for i, w in enumerate(words):
        if i:
            gaps.append(0)
        core = re.match(r"[A-Za-z]+", w).group()
        at = 0
        for h in hyphens(core) if hyphenate else []:
            pieces.append(w[at:h])
            gaps.append([h, len(core) - h])
            at = h
        pieces.append(w[at:])
    lines = [re.sub(r"\s+", " ", l).strip().replace("\u00ad", "-") for l in page.split("\n") if l.strip()]
    print(json.dumps(dict(room=room, size=SIZE, space=wide(" "), hyphen=wide("-"), segs=[wide(p) for p in pieces],
                          pieces=pieces, gaps=gaps, lines=lines), separators=(",", ":")))
