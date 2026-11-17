#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

# Apply committed migrations (non-interactive), then regenerate the client.
./node_modules/.bin/prisma migrate deploy
./node_modules/.bin/prisma generate
