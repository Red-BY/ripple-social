# Ripple

A Twitter-style social website: Posts, Follow Requests, two Feeds, Likes, and Comments. Built for [The Odin Project's Odin-Book](https://www.theodinproject.com/lessons/node-path-nodejs-odin-book).

**Live:** https://ripple-social-a360.onrender.com (Render free tier; the first request after idling takes ~30 s to wake the service).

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
pnpm seed                             # fills the empty dev database with sample Users and content
pnpm dev                              # client on http://localhost:5173, server on :8080
```

In development, Vite proxies `/api/*` to the server, so the client calls the API on its own origin. Check that everything is connected at http://localhost:5173/api/health, which should return `{"ok":true}`.

`pnpm db:down` stops the container; data persists in a Docker volume.

### Seed data

`pnpm seed` creates about 30 Faker Users with Profiles, Posts (some with images), Comments, Likes, Follows, and pending Follow Requests, spread over the last four weeks. A fixed Faker seed makes the data the same every time. It does nothing if the database has any User, so to reseed, empty the database first. Avatars and Post images are stock-photo URLs (Faker's portraits and Picsum), not uploads, so seeding never touches Cloudinary.

Every seeded User's password is **`ripple-seed`**. To find a Username to sign in with, open the Users index as any User, or run `psql ripple -c 'SELECT username FROM "User"'`.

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
| `pnpm seed` | Fill a database with no Users with seed data (see above); otherwise do nothing |
| `pnpm admin:delete` | Take down a Post, Comment, or User (see [Admin takedowns](#admin-takedowns)) |

Creating a migration after editing `server/prisma/schema.prisma`:

```sh
pnpm --filter server migrate:dev <migration_name>
```

The generated Prisma client lives in `server/generated/` and is not committed; `pnpm install` and the migrate scripts regenerate it.

## Admin takedowns

There is no in-app moderation UI; the repo owner removes abusive content from the command line:

```sh
pnpm admin:delete post <post id>       # the Post, its Comments and Likes, and its image
pnpm admin:delete comment <comment id> # the Comment and its Likes
pnpm admin:delete user <username>      # the User and everything they made, their images, and their sessions
```

Post and Comment ids are the ones in the site's URLs (`/posts/<id>`) and API responses. Stored images are removed from Cloudinary after the database rows go; a failure there is logged, not fatal. The script exits non-zero if nothing matched.

Without `CLOUDINARY_URL` the script warns and leaves uploaded files in Cloudinary; seed images aren't stored there, so the local dev database needs no Cloudinary URL.

It acts on whichever database `DATABASE_URL` names: `server/.env` by default. To take something down in production, set the production variables inline (they take precedence over `server/.env`):

```sh
DATABASE_URL="<Neon pooled connection string>" CLOUDINARY_URL="<cloudinary://… from Render>" pnpm admin:delete user spammer
```

## Tests

Server tests are integration tests: supertest drives the Express app against a real Postgres. Image uploads go to an in-memory fake image storage, never Cloudinary. They run against `TEST_DATABASE_URL` (never `DATABASE_URL`; the run refuses to start if the two match), and the test database is migrated automatically before each run.

## Deployment

One Render free web service (Frankfurt) runs Express, which serves `/api/*` and the built client, answering every other route with `index.html` so client-side routing works on reload. Postgres is on Neon. [`render.yaml`](render.yaml) is the Blueprint.

Each deploy installs the workspace, builds the client, generates the Prisma client, runs `prisma migrate deploy`, then `pnpm seed`, which seeds only the first deploy's empty database. Render pulls the repo again on every push to `main`.

Environment variables (set in the Render dashboard):

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon **pooled** connection string (host contains `-pooler`); used by the running app |
| `DATABASE_URL_UNPOOLED` | Neon **direct** connection string; used by `prisma migrate deploy` |
| `SESSION_SECRET` | Generated by the Blueprint; the server refuses to start without it |
| `NODE_ENV` | `production`: enables `trust proxy` and `Secure` session cookies |
| `CLOUDINARY_URL` | Cloudinary's API environment variable (`cloudinary://key:secret@cloud`); Post images and avatars are stored there |
| `IMAGE_STORAGE_BUDGET_MB` | Optional; megabytes all stored images may take (default 5120, ~5 GB). An upload that would exceed it first evicts the oldest Post images ([ADR-0003](docs/adr/0003-compress-locally-evict-oldest-images.md)) |

First deploy: create a Neon project (region `aws-eu-central-1`, next to Render's Frankfurt), then in Render choose **New > Blueprint**, pick this repo, and paste the two Neon connection strings and the Cloudinary URL when prompted.
