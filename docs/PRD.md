# PRD: Ripple

| Field | Value |
| --- | --- |
| Status | Draft |
| Product | Ripple, a Twitter-style social website |
| Spec | [The Odin Project: Odin-Book](https://www.theodinproject.com/lessons/node-path-nodejs-odin-book) |
| Stack reference | [Red-BY/simple-messaging-app](https://github.com/Red-BY/simple-messaging-app) |
| Deploy reference | [Red-BY/waldo-game](https://github.com/Red-BY/waldo-game) |
| Domain language | [`GLOSSARY.md`](../GLOSSARY.md) |
| Decisions | [`docs/adr/`](adr/) |

## 1. Problem

A portfolio needs a deployed, full-stack project that demonstrates a non-trivial relational data model (follow requests, follows, two feeds, likes on two kinds of content), authentication, image handling, and production deployment. It has to be usable by a recruiter in one click, without registering.

## 2. Goals

1. Meet every core requirement of the Odin-Book spec **and** all four extra-credit items (images on Posts, avatar upload, guest sign-in, visual polish).
2. Be instantly explorable: a visitor clicks "Try as guest" and lands in a busy Discover Feed with a populated account.
3. Stay inside free tiers (Render, Neon, Cloudinary) indefinitely without manual cleanup.
4. Reuse the stack of simple-messaging-app and the deployment of waldo-game.

## 3. Non-goals

- Realtime anything (WebSockets, SSE, live notifications). Data refreshes on page load and after the User's own actions.
- Private accounts: Follows never restrict who can see a Post ([ADR-0001](adr/0001-follows-shape-the-feed-not-visibility.md)).
- Editing Posts or Comments, threaded replies, reposts, hashtags, mentions, direct messages.
- Blocking or reporting Users; in-app moderation UI (an admin CLI script covers takedowns).
- OAuth / social login; email collection; Gravatar.
- Registered Users deleting their own account; converting a Guest into a registered User.

## 4. Personas

| Persona | Need |
| --- | --- |
| Portfolio reviewer | One-click Guest access to every feature with realistic content already present |
| Registered User | Post, follow, like, comment; keep a persistent identity |
| Repo owner (admin) | Remove abusive content from the CLI; never have to babysit storage quotas |

## 5. Product language

See [`GLOSSARY.md`](../GLOSSARY.md): **User**, **Guest**, **Username**, **Profile**, **Post**, **Comment**, **Like**, **Follow Request**, **Follow**, **Feed**, **Following Feed**, **Discover Feed**. "Ripple" is the product name only, never a name for content.

## 6. User journeys

### 6.1 Sign in

1. A signed-out visitor sees only the sign-in page (with register and "Try as guest").
2. Register with Username + password, or sign in, or click "Try as guest".
3. "Try as guest" creates a new Guest that already Follows several seeded Users and has a couple of incoming Follow Requests, then signs it in.

### 6.2 Browse and discover

1. After sign-in the **Discover Feed** tab is shown by default; the **Following Feed** is one click away.
2. Both Feeds load 20 Posts at a time, newest first, with infinite scroll.
3. Each Post card shows author, text, image (or an "Image removed to free up space" note), like count, comment count, and the latest 2 Comments.
4. Clicking a Post opens its page with all Comments.
5. The **Users index** lists registered Users (not Guests), paginated and searchable by Username, each with a Follow / Requested / Following button.

### 6.3 Follow

1. Clicking Follow sends a Follow Request; the button becomes "Requested" and can cancel it.
2. The recipient sees a pending-request badge in the navigation and a requests page where they accept or decline.
3. Accepting creates a Follow; declining deletes the request silently, and the requester may ask again.
4. A follower can unfollow; a followee can remove a follower.

### 6.4 Post, comment, like

1. Compose a Post with text (≤ 280 characters), one image, or both.
2. Comment on any Post (text only, ≤ 280 characters).
3. Like or unlike any Post or Comment.
4. Delete your own Posts and Comments.

### 6.5 Profile

1. A Profile page shows avatar, display name, Username, bio, follower and following counts, Follow button, and the User's Posts (newest first, paginated).
2. A User edits their display name, bio, and avatar (upload). Without an uploaded avatar, an initials avatar is shown.

## 7. Functional requirements

### 7.1 Authentication and access

| ID | Requirement |
| --- | --- |
| A1 | Every page and API except sign-in, register, and guest creation requires a signed-in User |
| A2 | Username: 3–20 characters of letters, digits, underscore; unique case-insensitively; immutable |
| A3 | Password: at least 8 characters; stored as a bcrypt hash; never returned by the API |
| A4 | Session-cookie auth (Passport local + express-session), sessions stored in Postgres |
| A5 | Sign-in, register, and guest creation are rate-limited per IP (guest creation ~10/hour/IP) |

### 7.2 Guests ([ADR-0002](adr/0002-per-visitor-ephemeral-guests.md))

| ID | Requirement |
| --- | --- |
| GU1 | Each "Try as guest" creates a new Guest with a generated Username and no password |
| GU2 | A new Guest Follows several seeded Users and has incoming Follow Requests from others |
| GU3 | A Guest session lasts 24 hours and cannot be resumed once it ends |
| GU4 | Guests and their content are never deleted automatically |
| GU5 | Guests have full feature access, except they cannot include links in Posts or Comments |
| GU6 | Guests are excluded from the Users index; their Profiles remain reachable from their Posts |

### 7.3 Profile

| ID | Requirement |
| --- | --- |
| P1 | Display name, bio, avatar are editable by their owner |
| P2 | Any signed-in User can view any Profile and its Posts |
| P3 | Initials avatar fallback when no avatar is uploaded |
| P4 | Profile shows follower and following counts |

### 7.4 Posts, Comments, Likes

| ID | Requirement |
| --- | --- |
| C1 | A Post has text (≤ 280 chars), one image, or both; at least one is required |
| C2 | A Comment is text only, ≤ 280 chars, on one Post; Comments are a flat list |
| C3 | Posts and Comments are deletable by their author, never editable |
| C4 | Deleting a Post deletes its Comments and Likes and its image |
| C5 | A User can Like a Post or Comment at most once, and can remove the Like |
| C6 | Each User may create at most ~30 Posts + Comments per 10 minutes |

### 7.5 Follow Requests and Follows

| ID | Requirement |
| --- | --- |
| F1 | A User can send a Follow Request to any User they don't Follow and have no pending request to; not to themselves |
| F2 | The requester can cancel a pending request |
| F3 | The recipient can accept (creates a Follow) or decline (deletes the request silently) |
| F4 | A declined requester may send a new request |
| F5 | A follower can unfollow; a followee can remove a follower |
| F6 | A pending-request count is visible in the navigation |

### 7.6 Feeds

| ID | Requirement |
| --- | --- |
| FD1 | Following Feed: Posts by the current User and Users they Follow |
| FD2 | Discover Feed: Posts by Users the current User does not Follow, excluding their own |
| FD3 | Both newest first, 20 per page, cursor-paginated (no duplicates when new Posts arrive) |
| FD4 | Discover is the default tab |
| FD5 | Feed cards show like count, comment count, and the latest 2 Comments with their like counts |

### 7.7 Images ([ADR-0003](adr/0003-compress-locally-evict-oldest-images.md))

| ID | Requirement |
| --- | --- |
| I1 | Accept JPEG, PNG, WebP, GIF up to 10 MB |
| I2 | Compress on the server with sharp before upload: auto-rotate, strip metadata, WebP; Post images fit 1280×1280, avatars 400×400; animated GIFs become animated WebP |
| I3 | Store on Cloudinary; serve the stored file as-is (no Cloudinary transformations); DB stores URL, provider id, and byte size |
| I4 | Replacing an avatar or deleting a Post deletes the old image; failures are logged, not surfaced |
| I5 | Storage budget (~5 GB): an upload that would exceed it first evicts the oldest Post images; the Post shows "Image removed to free up space". Avatars are never evicted |
| I6 | Image storage sits behind an interface with a fake implementation for tests |

### 7.8 Moderation

| ID | Requirement |
| --- | --- |
| M1 | Usernames, display names, bios, Posts, and Comments are checked with `obscenity` (English dataset + recommended transformers + a repo blocklist file); matches are rejected with an error |
| M2 | Admin CLI script can delete any Post, Comment, or User |

### 7.9 Seed data

| ID | Requirement |
| --- | --- |
| S1 | Faker generates ~30 Users with Profiles, Posts, Comments, Likes, Follows, and pending Follow Requests, deterministically (fixed seed) |
| S2 | Seed runs only when the database has no Users (safe on every deploy) |
| S3 | Seeded avatars and Post images are external stock-photo URLs, not Cloudinary uploads |

## 8. Screens

1. Sign in / Register / Try as guest
2. Home: Discover and Following Feed tabs, Post composer
3. Post page: Post with all Comments
4. Profile page (own Profile has an edit action)
5. Profile edit
6. Users index with search
7. Follow Requests (incoming, with accept/decline; outgoing, with cancel)

Built with React, React Router, Tailwind, and shadcn/ui; responsive down to phone width.

## 9. Technical approach

### 9.1 Stack

| Layer | Choice |
| --- | --- |
| Repo shape | pnpm workspace: `client/` + `server/` |
| Client | React 19, Vite, React Router, Tailwind 4, shadcn/ui |
| Server | Express 5, TypeScript (tsx), ESM |
| Data | PostgreSQL + Prisma 7 (`@prisma/adapter-pg`); Docker Postgres locally |
| Auth | Passport local + express-session + connect-pg-simple + bcryptjs |
| Images | multer (memory) → sharp → Cloudinary |
| Moderation | `obscenity`; express-rate-limit |
| Tests | Vitest + supertest integration tests against a real test Postgres; fake image storage |

### 9.2 Deployment (as waldo-game)

- One Render free web service builds the client and serves it from Express alongside `/api/*`.
- Neon Postgres: pooled `DATABASE_URL` for the app, `DATABASE_URL_UNPOOLED` for `prisma migrate deploy`.
- Build runs migrations then the seed (no-op when Users exist).
- Secrets: `SESSION_SECRET`, `CLOUDINARY_URL`.

### 9.3 Data model (conceptual)

- **User**: username (+ lowercase unique), password hash (null for Guests), isGuest, isSeeded (seed data; the only Users a new Guest is wired to), display name, bio, avatar image, timestamps
- **Image**: provider id, URL, byte size, kind (post | avatar), width and height (so the client reserves its space; unset for images stored before they were recorded), createdAt
- **Post**: author, text?, image?, imageRemovedAt?, createdAt
- **Comment**: Post, author, text, createdAt
- **PostLike** / **CommentLike**: unique (User, target)
- **FollowRequest**: unique (requester, recipient)
- **Follow**: unique (follower, followee)

All child rows cascade from their Post or User.

## 10. Success criteria

Deployed on Render, a reviewer can:

1. Click "Try as guest" and see a full Discover Feed with images.
2. Accept a pre-made incoming Follow Request and see the Following Feed change.
3. Post text and an image, comment, like a Post and a Comment, delete their own content.
4. Edit their Profile and upload an avatar.
5. Find a User in the Users index and send a Follow Request.

## 11. References

- Spec: https://www.theodinproject.com/lessons/node-path-nodejs-odin-book
- Stack: https://github.com/Red-BY/simple-messaging-app
- Deploy: https://github.com/Red-BY/waldo-game
