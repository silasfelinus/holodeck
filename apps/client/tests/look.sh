#!/bin/sh
# Throwaway branch only: focused checks, their pictures in the log, and what the toys cost before and after.
export HOLODECK_AR_SCENARIO=wall-marks; mkdir -p /tmp/shots; export HOLODECK_SCREENSHOT_DIR=/tmp/shots
serve() { (cd "$1" && npx vite preview --port $2 --strictPort --host 127.0.0.1 > /tmp/vite$2.log 2>&1 &) ; for i in $(seq 40); do curl -sf http://127.0.0.1:$2/ > /dev/null && break; sleep 1; done; }
serve . 5276; code=0
for t in ar-tablet-browser; do echo "== $t"; HOLODECK_AR_TEST_ORIGIN=http://127.0.0.1:5276 timeout 700 node tests/$t.mjs || code=1; done
for f in /tmp/shots/*.png; do [ -f "$f" ] && ffmpeg -loglevel error -y -i "$f" -q:v 6 /tmp/one.jpg && base64 -w 3000 /tmp/one.jpg | sed "s/^/IMG $(basename $f .png) /"; done
exit $code
