#!/bin/bash
# Mac: double-click to open EGX Desk with your own data
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null; then
  echo "Node.js is missing. Please install version 24 or newer from https://nodejs.org"
  read -r -p "Press Enter to close."
  exit 1
fi
[ -d node_modules ] || npm ci || exit 1
node local/start.ts || read -r -p "Press Enter to close."
