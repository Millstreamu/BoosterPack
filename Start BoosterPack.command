#!/bin/zsh
# Double-click to start BoosterPack. Keep this window open while you work; close it to stop.
cd "$(dirname "$0")"
if [ ! -d node_modules ]; then
  echo "First run: installing dependencies…"
  npm install || { echo "npm install failed"; read; exit 1; }
fi
(sleep 2 && open "http://localhost:5178") &
npm run dev
