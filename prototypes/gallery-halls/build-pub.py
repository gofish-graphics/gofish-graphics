#!/usr/bin/env python3
"""Build the hosted copy of the gallery halls prototype into pub/.

Run from anywhere (after prepare.sh has filled thumbs/):

    python3 prototypes/gallery-halls/build-pub.py

pub/ holds a handful of files instead of one image per work:

  index.html     this folder's page with THUMB_PACKS flipped to true
  halls.json     copied as is
  manifest.json  copied as is
  teasers.json   {"teasers": {id: data URI}, "packs": {hall: [file, ...]},
                 "corridor": {hall: file}}: small corridor teasers
                 (TEASER_PX), loaded at boot
  corr-<hall>.json
                 {id: data URI} for the same teasers, sharp (CORRIDOR_PX),
                 fetched as the visitor nears that hall's door
  pack-<hall>-<n>.json
                 {id: data URI} for one hall's frames (FULL_PX, at most
                 PACK_SIZE per file), fetched only while a hall needs them

Images are WebP (near-lossless, which keeps chart lines and text crisp) when
cwebp is on the PATH, else PNG. Resizing uses sips (macOS) when present, else
PIL when it is installed.
"""

import base64
import json
import math
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
PUB = HERE / "pub"
THUMBS = HERE / "thumbs"
TEASER_PX = 240  # longest side of a corridor teaser
TEASERS_PER_HALL = 4  # the corridor shows at most 3, picking from the first few
CORRIDOR_PX = 800  # the sharp corridor teasers: up to ~780 device px on screen
FULL_PX = 900  # longest side of a frame in a hall (the thumbnails' own size)
PACK_SIZE = 18  # at most this many images per pack file
FLAG_OFF = "const THUMB_PACKS = false;"
FLAG_ON = "const THUMB_PACKS = true;"


def resize(src: Path, px: int, out: Path) -> None:
    if shutil.which("sips"):
        subprocess.run(
            ["sips", "-Z", str(px), "-s", "format", "png", str(src), "--out", str(out)],
            check=True,
            capture_output=True,
        )
        return
    try:
        from PIL import Image
    except ImportError:
        sys.exit("Need sips (macOS) or Python PIL to resize thumbnails.")
    im = Image.open(src)
    im.thumbnail((px, px), Image.LANCZOS)
    im.save(out, "PNG")


def encode(src: Path, px: int, tmp: Path) -> str:
    """Resize src to fit px and return it as a data URI."""
    png = tmp / f"{src.stem}-{px}.png"
    resize(src, px, png)
    if shutil.which("cwebp"):
        webp = png.with_suffix(".webp")
        subprocess.run(
            ["cwebp", "-quiet", "-near_lossless", "60", "-z", "6", str(png), "-o", str(webp)],
            check=True,
        )
        data, mime = webp.read_bytes(), "image/webp"
    else:
        data, mime = png.read_bytes(), "image/png"
    return f"data:{mime};base64," + base64.b64encode(data).decode("ascii")


def main() -> None:
    halls = json.loads((HERE / "halls.json").read_text())
    manifest = json.loads((HERE / "manifest.json").read_text())
    page = (HERE / "index.html").read_text()
    if page.count(FLAG_OFF) != 1:
        sys.exit(f"index.html must contain exactly one line `{FLAG_OFF}`")
    if not THUMBS.is_dir():
        sys.exit("No thumbs/ folder; run prepare.sh first.")

    if PUB.exists():
        shutil.rmtree(PUB)
    PUB.mkdir()
    (PUB / "index.html").write_text(page.replace(FLAG_OFF, FLAG_ON))
    shutil.copy(HERE / "halls.json", PUB / "halls.json")
    shutil.copy(HERE / "manifest.json", PUB / "manifest.json")

    # the page shows a thumbnail only for pieces with a manifest entry
    by_hall = {h["id"]: [] for h in halls["halls"]}
    missing = []
    for p in halls["pieces"]:
        if p["id"] not in manifest:
            continue
        if not (THUMBS / f"{p['id']}.png").is_file():
            missing.append(p["id"])
            continue
        by_hall.setdefault(p["hall"], []).append(p["id"])

    teasers, packs, corridor = {}, {}, {}
    with tempfile.TemporaryDirectory() as t:
        tmp = Path(t)
        for hall, ids in by_hall.items():
            for pid in ids[:TEASERS_PER_HALL]:
                teasers[pid] = encode(THUMBS / f"{pid}.png", TEASER_PX, tmp)
            if ids:
                name = f"corr-{hall}.json"
                sharp = {pid: encode(THUMBS / f"{pid}.png", CORRIDOR_PX, tmp) for pid in ids[:TEASERS_PER_HALL]}
                (PUB / name).write_text(json.dumps(sharp, separators=(",", ":")))
                corridor[hall] = name
            files = []
            for n in range(math.ceil(len(ids) / PACK_SIZE)):
                chunk = ids[n * PACK_SIZE : (n + 1) * PACK_SIZE]
                name = f"pack-{hall}-{n + 1}.json"
                pack = {pid: encode(THUMBS / f"{pid}.png", FULL_PX, tmp) for pid in chunk}
                (PUB / name).write_text(json.dumps(pack, separators=(",", ":")))
                files.append(name)
            packs[hall] = files
    (PUB / "teasers.json").write_text(
        json.dumps({"teasers": teasers, "packs": packs, "corridor": corridor}, separators=(",", ":"))
    )

    files = sorted(PUB.iterdir())
    total = sum(f.stat().st_size for f in files)
    for f in files:
        print(f"{f.stat().st_size / 1024:9.0f} KB  {f.name}")
    print(f"{len(files)} files, {total / 1048576:.1f} MB in {PUB}")
    if missing:
        print(f"missing thumbnails: {', '.join(missing)}", file=sys.stderr)


if __name__ == "__main__":
    main()
