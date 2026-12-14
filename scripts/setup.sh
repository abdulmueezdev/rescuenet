#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Ubuntu can provide system pip without the optional ensurepip package.
python3 -m venv --without-pip .venv
python3 -m pip --python .venv install --only-binary=:all: -r apps/api/requirements-dev.txt
python3 -m pip --python .venv check
npm ci --prefix apps/web --ignore-scripts --no-fund
