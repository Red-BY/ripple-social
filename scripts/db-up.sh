#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v docker >/dev/null 2>&1; then
	cat >&2 <<'EOF'
Docker is not installed.

Install Docker Desktop (or Colima + docker CLI), or skip Compose and use a local
Postgres that matches server/.env.example (user/password: ripple, databases: ripple + ripple_test).
EOF
	exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
	cat >&2 <<'EOF'
`docker compose` is not available.

The Homebrew `docker` formula is CLI-only. Either:
  • Install Docker Desktop (includes Compose), or
  • brew install docker-compose
    and add to ~/.docker/config.json:
      "cliPluginsExtraDirs": ["/opt/homebrew/lib/docker/cli-plugins"]
  • Or skip Compose — use Postgres.app / local Postgres with DATABASE_URL
    from server/.env.example.
EOF
	exit 1
fi

if ! docker info >/dev/null 2>&1; then
	cat >&2 <<'EOF'
Docker CLI is present but no engine is running (cannot reach docker.sock).

Start Docker Desktop or your container runtime, then re-run: pnpm db:up

Or use a local Postgres instead (Postgres.app is fine) with server/.env.
EOF
	exit 1
fi

# --wait blocks until the healthcheck passes, so `pnpm db:migrate` can run right after.
docker compose up -d --wait
