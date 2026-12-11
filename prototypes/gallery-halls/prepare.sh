#!/bin/sh
# Copy the gallery manifest and downscaled thumbnails next to index.html so the
# prototype folder can be served (or published) on its own.
# Source: apps/docs/docs/public/gallery (written by `pnpm docs:images`).
# Run from anywhere: sh prototypes/gallery-halls/prepare.sh
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
src="$here/../../apps/docs/docs/public/gallery"

if [ ! -f "$src/manifest.json" ]; then
  echo "No manifest at $src; run pnpm docs:images first." >&2
  exit 1
fi

cp "$src/manifest.json" "$here/manifest.json"
rm -rf "$here/thumbs"
mkdir -p "$here/thumbs"

# Only the pieces named in halls.json, longest side capped at 900 px.
ids=$(python3 -c "import json,sys; print('\n'.join(p['id'] for p in json.load(open(sys.argv[1]))['pieces']))" "$here/halls.json")
missing=0
for id in $ids; do
  if [ -f "$src/$id.png" ]; then
    sips -Z 900 -s format png "$src/$id.png" --out "$here/thumbs/$id.png" >/dev/null
  else
    echo "missing thumbnail: $id" >&2
    missing=$((missing + 1))
  fi
done

echo "thumbs: $(ls "$here/thumbs" | wc -l | tr -d ' ') files, $(du -sh "$here/thumbs" | cut -f1); missing: $missing"
