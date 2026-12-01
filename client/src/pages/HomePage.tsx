import { useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useRef } from "react";
import { useSearchParams } from "react-router";
import { FeedPosts } from "@/components/FeedPosts";
import { Page } from "@/components/Page";
import { PostComposer } from "@/components/PostComposer";
import { postWritten } from "@/lib/remembered";
import { FEEDS, type Feed, type Post } from "@/lib/posts";
import { useFeedScroll } from "@/lib/use-feed-scroll";
import { cn } from "@/lib/utils";

const TAB_LABELS: Record<Feed, string> = { discover: "Discover", following: "Following" };

/** The home page: Discover Feed (the default) and Following Feed tabs, with the Post composer heading the Feed. */
export function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const feed: Feed = searchParams.get("feed") === "following" ? "following" : "discover";
  const queryClient = useQueryClient();
  // The Feed on screen now: a Post arrives after an await, by which time the reader may have switched tabs.
  const currentFeed = useRef(feed);
  useLayoutEffect(() => {
    currentFeed.current = feed;
  });

  // Each Feed's own scroll position while the reader stays on the home page, restored on switching back to it.
  const scroll = useFeedScroll(feed);

  // Each switch is a history entry, but scrolls by the Feed's own memory rather than to the top.
  function showFeed(next: Feed) {
    setSearchParams(next === "discover" ? {} : { feed: next }, { preventScrollReset: true });
  }

  function handlePosted(post: Post) {
    // Your own Posts appear only in the Following Feed: add it to the top there (if Following was never loaded, its
    // first page will include it), then go there, at its top where the Post shows.
    postWritten(queryClient, post);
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
            {/* Only the Feed on screen: switching back to the other shows its remembered Posts at once and refreshes them. */}
            {tab === feed && <FeedPosts feed={tab} />}
          </section>
        ))}
      </div>
    </Page>
  );
}
