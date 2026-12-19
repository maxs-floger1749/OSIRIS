#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Keep one launcher for desktop and Termux. The Node launcher checks Ollama
# and starts the web app; it does not start background training or write user data.
exec npm run dev -- "$@"
