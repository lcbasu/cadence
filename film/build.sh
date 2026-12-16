#!/bin/bash
# Cadence film build (pipeline copied from the Leapfrog film): footage -> timings -> timeline -> picture -> score + effects -> mix -> captions.
#   ./build.sh draft [workers]   1080p30, NO voice: estimated timings -> out/cadence-draft-1080p.mp4
#   ./build.sh voice [workers]   1080p30 with the ElevenLabs voice (PAID API, tts11.py) -> out/cadence-demo-1080p.mp4
# Needs: node + Playwright (repo node_modules), Chrome, ffmpeg, numpy + faster-whisper (~/.demo-video-tts/.venv).
# Footage: run `npm run preview` in the repo root, then `node capture/capture.mjs` (writes capture/shots/*.png).
# After editing scenes, delete out/chunks* so stale chunks are not reused.
set -e
cd "$(dirname "$0")"
PY=~/.demo-video-tts/.venv/bin/python
MODE=${1:-draft}; WK=${2:-4}
[ -n "$(ls capture/shots/*.png 2>/dev/null)" ] || { echo "no footage: run capture/capture.mjs"; exit 1; }
if [ "$MODE" = draft ]; then
  rm -f vo/*.wav
  python3 estimate_vo.py
else
  $PY tts11.py              # PAID: ElevenLabs. Cached per line in vo11/lines.
  $PY whisper_check.py
fi
mkdir -p out
node -e "
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => { const b = await chromium.launch({ channel: 'chrome', headless: true }); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('console', m => console.log('page:', m.text()));
await p.goto('file://' + path.resolve('film.html')); await p.evaluate(() => window.READY);
for (const [k, f] of [['TIMELINE','timeline'],['EVENTS','events'],['DIEGETIC','diegetic']]) fs.writeFileSync('out/'+f+'.json', JSON.stringify(await p.evaluate((k) => window[k], k), null, 1));
await b.close(); })();"
$PY audio.py
node render4k.mjs $WK 1
python3 mix.py out/video-1080p.mp4 "out/cadence-$([ "$MODE" = draft ] && echo draft || echo demo)-1080p.mp4"
python3 srt.py
echo BUILD-DONE
