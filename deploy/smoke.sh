#!/usr/bin/env bash
set -euo pipefail

base=${1:?Expected the site URL}
revision=${2:?Expected the Git commit SHA}

curl -fsS --retry 10 --retry-all-errors --retry-delay 1 --max-time 3 "$base/healthz" >/dev/null
[[ $(curl -fsS "$base/revision.txt") == "$revision" ]]
curl -fsS "$base/" | grep -F '超载危机' >/dev/null
curl -fsSI "$base/src/game.mjs" | grep -Ei '^content-type: text/javascript' >/dev/null
for asset in style.css minigame/draw.mjs assets/yard.webp assets/brand/icon-overload-512.png node_modules/matter-js/build/matter.min.js; do
  curl -fsS "$base/$asset" >/dev/null
done
