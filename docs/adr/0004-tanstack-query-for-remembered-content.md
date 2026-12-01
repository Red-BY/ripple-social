# TanStack Query remembers loaded content; a return refetches every loaded page

Coming back to a page already loaded this session should show what was loaded at once, then refresh it quietly, rather than fetching from scratch behind an invisible 200ms skeleton (a visible flicker). We use TanStack Query as the in-memory store for this, configured to match the product rules rather than its defaults: remembered content never expires while the app stays open (`gcTime: Infinity`), every return refreshes (`staleTime: 0`), failed loads aren't retried automatically (Try again stays the user's choice), nothing refreshes on window focus or reconnect, and the whole cache is cleared whenever the session is lost (sign out, an expired Guest, a rejected session). The User's own actions update every remembered copy directly, so a return never shows a deleted Post or an outdated Like for a moment.

The skeleton timing and reveal rules (`loadingDisplay`, `pageRevealStatus`) stay our own, fed by whether a query has data yet: remembered content counts as content from the first frame. TanStack replaces the hand-built paged list and per-page fetch hooks.

## A first visit uses what's already loaded

A Post opened from its card (in a Feed or a Profile's Posts) is shown in the first frame from that card's copy, as if it were remembered, then refreshes quietly; only its Comments load with the first-load timing. That makes it possible to show a Post that has since been deleted, so a refresh of a showing Post that finds it gone (404) switches the page to its "doesn't exist" message and forgets the Post everywhere, as deleting your own does.

Profiles, and the Comments under a Post, have no such copy. We preload them on intent instead (#35): a pointer resting on a link to one inside page content for about 80ms, keyboard focus, or a first touch starts its load into the same store, so it's remembered content like any other. Nothing preloads for a page already remembered or loading, and the navigation bar's links never preload. Opening the page while that load is running, or within 30 seconds of it finishing, uses it without refreshing again; anything older, or any later return, refreshes on arrival as usual. A failed preload is only logged, so opening the page runs the normal first load. The window keeps a hover-then-click from loading the same page twice, while still refreshing a page preloaded long before it was opened.

## Considered Options

- **Our own small store** beside the existing paged-list reducer. Its refresh could fetch only the first page and merge newer Posts on top, which costs one request per return and never moves the pages below. Rejected for adopting a maintained library instead.
- **What the trade costs**: TanStack's infinite queries refetch every loaded page on refresh, so returning to a list after several Load mores makes that many requests and can change items further down. We accepted this.
