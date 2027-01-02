#!/bin/sh
# Throwaway branch only: one focused check and its pictures in the log.
mkdir -p /tmp/shots; export HOLODECK_SCREENSHOT_DIR=/tmp/shots HOLODECK_AR_TEST_ORIGIN=http://127.0.0.1:5276
(npx vite preview --port 5276 --strictPort --host 127.0.0.1 > /tmp/vite.log 2>&1 &)
for i in $(seq 40); do curl -sf http://127.0.0.1:5276/ > /dev/null && break; sleep 1; done
code=0
for t in ${LOOK_TESTS:-toy-contact-browser ar-juggling-browser}; do echo "== $t"; timeout 900 node tests/$t.mjs || code=1; done
for f in /tmp/shots/*.png; do [ -f "$f" ] && ffmpeg -loglevel error -y -i "$f" -q:v 6 /tmp/one.jpg && base64 -w 3000 /tmp/one.jpg | sed "s/^/IMG $(basename $f .png) /"; done
exit $code
