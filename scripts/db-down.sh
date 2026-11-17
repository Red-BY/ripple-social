#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if ! docker compose version >/dev/null 2>&1; then
	echo '`docker compose` is not available; nothing to stop.' >&2
	exit 1
fi

docker compose down
