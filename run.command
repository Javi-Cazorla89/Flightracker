#!/bin/zsh
# Double-click in Finder to start Flightracker and open it in the browser. Close the window (or Ctrl+C) to stop.
cd "$(dirname "$0")" || exit 1

[ -d node_modules ] || npm install || exit 1

LOG=$(mktemp -t flightracker)
# Open the browser at whatever address Vite reports (it moves off 5173 if that port is busy).
(
  for i in {1..90}; do
    url=$(sed 's/\x1b\[[0-9;]*m//g' "$LOG" | grep -o 'Local: *http://localhost:[0-9]*' | grep -o 'http.*' | head -1)
    [ -n "$url" ] && { open "$url"; exit 0; }
    sleep 1
  done
) &

npm run dev 2>&1 | tee "$LOG"
