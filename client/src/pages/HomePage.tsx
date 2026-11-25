import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { FeedPosts } from "@/components/FeedPosts";
import { Page } from "@/components/Page";
import { PostComposer } from "@/components/PostComposer";
import { openedFeeds } from "@/lib/opened-feeds";
import { FEEDS, fetchFeed, type Feed, type Post } from "@/lib/posts";
import { useFeedScroll } from "@/lib/use-feed-scroll";
import { type PagedList, usePagedList } from "@/lib/use-paged-list";
import { cn } from "@/lib/utils";

const TAB_LABELS: Record<Feed, string> = { discover: "Discover", following: "Following" };

/** One Feed's Posts, fetched only once `opened`; kept for as long as the home page is, so a Load more still lands after switching tabs. */
function useFeedList(feed: Feed, opened: boolean) {
  const fetchPage = useCallback(
    (cursor?: string) => fetchFeed(feed, cursor).then(({ posts, nextCursor }) => ({ items: posts, nextCursor })),
    [feed],
  );
  return usePagedList(fetchPage, { enabled: opened });
}

/** The home page: Discover Feed (the default) and Following Feed tabs, with the Post composer heading the Feed. */
export function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const feed: Feed = searchParams.get("feed") === "following" ? "following" : "discover";
  // Each Feed loads on its first visit and stays rendered, hidden while its tab is inactive, so switching back is instant.
  const [openedSoFar, setOpenedSoFar] = useState<readonly Feed[]>([]);
  const opened = openedFeeds(openedSoFar, feed);
  if (opened !== openedSoFar) setOpenedSoFar(opened);
  const lists = {
    discover: useFeedList("discover", opened.includes("discover")),
    following: useFeedList("following", opened.includes("following")),
  } satisfies Record<Feed, PagedList<Post>>;
  // The Feed on screen now: a Post arrives after an await, by which time the reader may have switched tabs.
  const currentFeed = useRef(feed);
  useLayoutEffect(() => {
    currentFeed.current = feed;
  });

  // Each Feed's own scroll position while the reader stays on the home page, restored on switching back to it.
  const scroll = useFeedScroll(feed);

  function showFeed(next: Feed) {
    setSearchParams(next === "discover" ? {} : { feed: next });
  }

  function handlePosted(post: Post) {
    // Your own Posts appear only in the Following Feed: add it to the top there (if Following is still loading, or
    // never opened, its first page will include it), then go there, at its top where the Post shows.
    lists.following.addItem(post, (listed) => listed.id === post.id);
    if (currentFeed.current !== "following") {
      scroll.forget("following");
      showFeed("following");
    }
  }

  return (
    <Page>
      <h1 className="sr-only">Home</h1>
      {/* No gaps: the tabs, composer, and Feed read as one column, like Posts in a Feed. */}
      <div ref={scroll.column}>
        <div ref={scroll.tabs} role="tablist" aria-label="Feeds" className="sticky top-14 z-[5] -mx-4 flex border-b bg-background/85 px-4 backdrop-blur">
          {FEEDS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`feed-tab-${tab}`}
              aria-selected={feed === tab}
              aria-controls={`feed-panel-${tab}`}
              onClick={() => showFeed(tab)}
              className={cn(
                "-mb-px flex-1 border-b-2 px-4 py-2 text-sm font-medium transition-colors",
                feed === tab
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {TAB_LABELS[tab]}
            </button>
          ))}
        </div>
        <PostComposer onPosted={handlePosted} />
        {FEEDS.map((tab) => (
          <section key={tab} id={`feed-panel-${tab}`} role="tabpanel" aria-labelledby={`feed-tab-${tab}`} hidden={tab !== feed}>
            {opened.includes(tab) && <FeedPosts feed={tab} list={lists[tab]} active={tab === feed} />}
          </section>
        ))}
      </div>
    </Page>
  );
}
