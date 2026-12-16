#!/usr/bin/env python3
"""Build the hosted copy of the gallery atrium prototype into pub/.

Run from anywhere, after plan.py and prototype 1's prepare.sh (which fills
prototypes/gallery-halls/thumbs/):

    python3 prototypes/gallery-atrium/build-pub.py

pub/ holds a few dozen files instead of one image per work:

  index.html          atrium.html, with THUMB_PACKS flipped to true
  review.html         the review page (this folder's index.html), likewise
  plan.json, plan-curated.json, plan-operators.json, analysis.json,
  tags.json, gallery-index.json, gallery-index.md
                      copied as is
  halls.json, manifest.json
                      copied from prototype 1
  packs.json          {"packOf": {id: file}, "previewOf": {id: file},
                      "mapOf": {id: file}, "mapThumbs": [file, ...]}: which
                      file holds which image, loaded at boot
  teasers.json        {"teasers": {id: data URI}}: small teasers (TEASER_PX)
                      of the works shown outside the rooms (beside the atrium
                      doors, beside the doors between rooms and on the map,
                      in every grouping), loaded when
                      the museum opens
  preview-<n>.json    {id: data URI}: the same works, and the lobby's
                      candidates, at PREVIEW_PX: the sharp previews on the
                      atrium walls and the lobby's large works
  room-<room>-<n>.json
                      {id: data URI}: one computed room's frames (FULL_PX),
                      fetched only while a room shows them
  map-<n>.json        {id: data URI}: every work small (MAP_PX), for the
                      index and the review page, in index order

No file holds more than PACK_SIZE images. Images are WebP (near-lossless,
which keeps chart lines and text crisp) when cwebp is on the PATH, else PNG.
Resizing uses sips (macOS) when present, else PIL.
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
HALLS = HERE.parent / "gallery-halls"
THUMBS = HALLS / "thumbs"
PUB = HERE / "pub"
TEASER_PX = 240  # the teasers: placeholders on the walls, thumbnails on the map
PREVIEW_PX = 640  # the atrium previews: up to ~560 px drawn into the wall texture
FULL_PX = 900  # a frame in a room (the thumbnails' own size)
MAP_PX = 160  # the review page's thumbnails
PACK_SIZE = 36  # at most this many images per file
PREVIEWS_PER_ROOM = 3  # the atrium hangs at most 3 beside a door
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


def chunks(ids, n=PACK_SIZE):
    """ids split into the fewest files of at most n, of even size."""
    k = math.ceil(len(ids) / n)
    size = math.ceil(len(ids) / k) if k else 0
    return [ids[i * size : (i + 1) * size] for i in range(k)]


def flip(page: str, name: str) -> str:
    if page.count(FLAG_OFF) != 1:
        sys.exit(f"{name} must contain exactly one line `{FLAG_OFF}`")
    return page.replace(FLAG_OFF, FLAG_ON)


def write(name: str, obj) -> None:
    (PUB / name).write_text(json.dumps(obj, separators=(",", ":")))


def main() -> None:
    if not THUMBS.is_dir():
        sys.exit("No prototypes/gallery-halls/thumbs/; run its prepare.sh first.")
    manifest = json.loads((HALLS / "manifest.json").read_text())
    plans = {g: json.loads((HERE / f).read_text()) for g, f in [("computed", "plan.json"), ("curated", "plan-curated.json"), ("operators", "plan-operators.json")]}
    tags = json.loads((HERE / "tags.json").read_text())
    has = lambda pid: pid in manifest and (THUMBS / f"{pid}.png").is_file()

    if PUB.exists():
        shutil.rmtree(PUB)
    PUB.mkdir()

    # the two pages, each with its flag flipped and its links to the other
    atrium = flip((HERE / "atrium.html").read_text(), "atrium.html")
    atrium = atrium.replace('href="./index.html#plan"', 'href="./review.html#plan"')
    review = flip((HERE / "index.html").read_text(), "index.html")
    review = review.replace('href="./atrium.html"', 'href="./index.html"')
    if "./index.html#plan" in atrium or "./atrium.html" in review:
        sys.exit("a cross link was left unfixed")
    (PUB / "index.html").write_text(atrium)
    (PUB / "review.html").write_text(review)
    for f in ["plan.json", "plan-curated.json", "plan-operators.json", "analysis.json", "tags.json", "gallery-index.json", "gallery-index.md"]:
        shutil.copy(HERE / f, PUB / f)
    for f in ["halls.json", "manifest.json"]:
        shutil.copy(HALLS / f, PUB / f)

    # the works shown outside the rooms: the first few with a thumbnail at
    # each end of each room's wall, as the page picks them, in every
    # grouping. The first ones hang beside the room's atrium door; the works
    # at either end hang beside the doors into the room from its neighbors.
    shown = []
    for plan in plans.values():
        for r in plan["rooms"]:
            ids = [pid for pid in r["members"] if has(pid)]
            shown += ids[:PREVIEWS_PER_ROOM] + ids[::-1][:PREVIEWS_PER_ROOM]
    shown = list(dict.fromkeys(shown))
    lobby = [pid for pid in tags["featured"] if has(pid)]

    teasers, pack_of, preview_of, map_files = {}, {}, {}, []
    missing = []
    with tempfile.TemporaryDirectory() as t:
        tmp = Path(t)
        for pid in shown:
            teasers[pid] = encode(THUMBS / f"{pid}.png", TEASER_PX, tmp)
        for n, ids in enumerate(chunks(list(dict.fromkeys(shown + lobby))), 1):
            name = f"preview-{n}.json"
            write(name, {pid: encode(THUMBS / f"{pid}.png", PREVIEW_PX, tmp) for pid in ids})
            for pid in ids:
                preview_of[pid] = name
        # the rooms' frames, packed by computed room
        for r in sorted(plans["computed"]["rooms"], key=lambda r: r["ring_index"]):
            ids = [pid for pid in r["members"] if has(pid)]
            missing += [pid for pid in r["members"] if pid in manifest and not has(pid)]
            for n, part in enumerate(chunks(ids), 1):
                name = f"room-{r['id']}-{n}.json"
                write(name, {pid: encode(THUMBS / f"{pid}.png", FULL_PX, tmp) for pid in part})
                for pid in part:
                    pack_of[pid] = name
        # every work, small, for the index and the review page, in the
        # index's default order so the first file covers its first screens
        groups = {g["lead"]: g["members"] for g in tags["variant_groups"]}
        every = [i for _, ids in tags["index_order"]["operator"] for u in ids for i in [u] + groups.get(u, [])]
        every = [pid for pid in every if has(pid)]
        map_of = {}
        for n, ids in enumerate(chunks(every), 1):
            name = f"map-{n}.json"
            write(name, {pid: encode(THUMBS / f"{pid}.png", MAP_PX, tmp) for pid in ids})
            map_files.append(name)
            for pid in ids:
                map_of[pid] = name
    write("teasers.json", {"teasers": teasers})
    write("packs.json", {"packOf": pack_of, "previewOf": preview_of, "mapOf": map_of, "mapThumbs": map_files})

    files = sorted(PUB.iterdir())
    total = sum(f.stat().st_size for f in files)
    for f in files:
        print(f"{f.stat().st_size / 1024:9.0f} KB  {f.name}")
    print(f"{len(files)} files, {total / 1048576:.1f} MB in {PUB}")
    if missing:
        print(f"missing thumbnails: {', '.join(missing)}", file=sys.stderr)


if __name__ == "__main__":
    main()
