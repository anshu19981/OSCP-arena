#!/usr/bin/env bash
# OSCP Arena launcher — serves the game locally on 127.0.0.1.
set -euo pipefail
cd "$(dirname "$0")"

PORT="${PORT:-8090}"
echo "OSCP Arena starting at http://127.0.0.1:${PORT}"
echo "Press Ctrl+C to stop the server."
exec python3 -m http.server "${PORT}" --bind 127.0.0.1
