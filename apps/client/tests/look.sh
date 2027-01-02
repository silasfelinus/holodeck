#!/bin/sh
# Throwaway branch only: focused checks, their pictures in the log, and what the toys cost before and after.
mkdir -p /tmp/shots; export HOLODECK_SCREENSHOT_DIR=/tmp/shots
serve() { (cd "$1" && npx vite preview --port $2 --strictPort --host 127.0.0.1 > /tmp/vite$2.log 2>&1 &) ; for i in $(seq 40); do curl -sf http://127.0.0.1:$2/ > /dev/null && break; sleep 1; done; }
serve . 5276; code=0
for t in ar-room-browser toy-contact-browser ar-tablet-browser; do echo "== $t"; HOLODECK_AR_TEST_ORIGIN=http://127.0.0.1:5276 timeout 700 node tests/$t.mjs || code=1; done
for f in /tmp/shots/*.png; do [ -f "$f" ] && ffmpeg -loglevel error -y -i "$f" -q:v 6 /tmp/one.jpg && base64 -w 3000 /tmp/one.jpg | sed "s/^/IMG $(basename $f .png) /"; done
build() { mkdir -p /tmp/$1; git -C ../.. archive $2 | tar -x -C /tmp/$1; cp tests/toy-cost.mjs /tmp/$1/apps/client/tests/; ln -s "$PWD/node_modules" /tmp/$1/apps/client/node_modules; (cd /tmp/$1/apps/client && sed -i 's/  toolkit.connectToys(toys)/  ;(window as unknown as { __toys: unknown }).__toys = toys; toolkit.connectToys(toys)/' src/main.ts && npx vite build > /tmp/build$1.log 2>&1 || tail -5 /tmp/build$1.log); }
git -C ../.. fetch -q --depth 1 origin 4e1de5606ab74fd8b2019cf3242e10cc1cb50ba0
build before FETCH_HEAD; build after HEAD; serve /tmp/before/apps/client 5281; serve /tmp/after/apps/client 5282
TOY_BUILD=before HOLODECK_AR_TEST_ORIGIN=http://127.0.0.1:5281 timeout 600 node tests/toy-cost.mjs || code=1
TOY_BUILD=after HOLODECK_AR_TEST_ORIGIN=http://127.0.0.1:5282 timeout 600 node tests/toy-cost.mjs || code=1
exit $code
