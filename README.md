# Ripple

A Twitter-style social website: Posts, Follow Requests, two Feeds, Likes, and Comments. Built for [The Odin Project's Odin-Book](https://www.theodinproject.com/lessons/node-path-nodejs-odin-book).

- Product scope: [`docs/PRD.md`](docs/PRD.md)
- Domain language: [`GLOSSARY.md`](GLOSSARY.md)
- Decisions: [`docs/adr/`](docs/adr/)

## Stack

pnpm workspace with two packages:

| Package | What |
| --- | --- |
| `client/` | React 19, Vite, React Router, Tailwind 4, shadcn/ui |
| `server/` | Express 5 (TypeScript via tsx), Prisma 7 with `@prisma/adapter-pg`, Vitest + supertest |

Postgres runs in Docker locally.

## Local setup

Requirements: Node 22+, pnpm 11, and Docker with Compose (or a local Postgres; see below).

```sh
pnpm install                          # also generates the Prisma client
cp server/.env.example server/.env
pnpm db:up                            # starts Postgres in Docker, creates `ripple` and `ripple_test`
pnpm db:migrate                       # applies migrations to the dev database
pnpm dev                              # client on http://localhost:5173, server on :8080
```

In development, Vite proxies `/api/*` to the server, so the client calls the API on its own origin. Check that everything is connected at http://localhost:5173/api/health, which should return `{"ok":true}`.

`pnpm db:down` stops the container; data persists in a Docker volume.

### Without Docker

Any Postgres 16+ works (Postgres.app is fine). Create a `ripple` role (password `ripple`, with `CREATEDB` so Prisma can make its shadow database) and two databases it owns, `ripple` and `ripple_test`, or point `DATABASE_URL` and `TEST_DATABASE_URL` in `server/.env` at your own.

## Scripts

Run from the repo root:

| Script | What |
| --- | --- |
| `pnpm dev` | Client and server in watch mode |
| `pnpm test` | Server integration tests, then client tests |
| `pnpm typecheck` | Type-check both packages |
| `pnpm build` | Production build of the client; type-check the server |
| `pnpm db:up` / `pnpm db:down` | Start / stop Docker Postgres |
| `pnpm db:migrate` | Apply committed migrations and regenerate the Prisma client |

Creating a migration after editing `server/prisma/schema.prisma`:

```sh
pnpm --filter server migrate:dev <migration_name>
```

The generated Prisma client lives in `server/generated/` and is not committed; `pnpm install` and the migrate scripts regenerate it.

## Tests

Server tests are integration tests: supertest drives the Express app against a real Postgres. They run against `TEST_DATABASE_URL` (never `DATABASE_URL`; the run refuses to start if the two match), and the test database is migrated automatically before each run.
