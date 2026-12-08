#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js was not found on PATH. Install Node.js and try again." >&2
  exit 1
fi

echo "Press Ctrl+C to stop the server."
exec node scripts/server.mjs --open
