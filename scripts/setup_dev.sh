#!/usr/bin/env bash
# Reproducible local setup: backend virtualenv + all Python/npm dependencies.
# Run from the repository root: bash scripts/setup_dev.sh
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

venv="$repo/backend/venv"
if [ ! -d "$venv" ]; then
    python3 -m venv "$venv"
fi
"$venv/bin/python" -m pip install --upgrade pip
"$venv/bin/python" -m pip install -r "$repo/backend/requirements.txt"

(cd "$repo/frontend" && npm install)

echo "Setup complete. Run tests with: backend/venv/bin/python -m pytest -q"
