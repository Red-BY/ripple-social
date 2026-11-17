# Per-visitor Guests whose content outlives them

"Try as guest" creates a fresh Guest User for each visitor, pre-wired with Follows and incoming Follow Requests so every flow is demoable, instead of sharing one guest account (where visitors would see and vandalise each other's changes). A Guest's session lasts 24 hours and cannot be resumed, but the Guest User and its Posts, Comments, and Likes are kept forever: deleting them would leave holes in conversations and make the site look abandoned. We rejected deleting expired Guests (or reassigning their content to a "deleted user") for that reason.

## Consequences

- Guests accumulate, so they are hidden from the Users index; their profiles stay reachable from their Posts.
- Anonymous visitors can publish permanent content, so all user text goes through an aggressive profanity filter, content creation is rate-limited, and an admin CLI script can delete any Post, Comment, or User.
- Guest creation is rate-limited per IP since it is an unauthenticated endpoint that writes to the database.
