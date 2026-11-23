import { useCallback, useState } from "react";
import { useSearchParams } from "react-router";
import { FeedPosts } from "@/components/FeedPosts";
import { Page } from "@/components/Page";
import { PostComposer } from "@/components/PostComposer";
import { FEEDS, type Feed, type Post } from "@/lib/posts";
import { cn } from "@/lib/utils";

const TAB_LABELS: Record<Feed, string> = { discover: "Discover", following: "Following" };

/** The home page: Discover Feed (the default) and Following Feed tabs, with the Post composer heading the Feed. */
export function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const feed: Feed = searchParams.get("feed") === "following" ? "following" : "discover";
  const [justPosted, setJustPosted] = useState<Post | null>(null);
  const clearJustPosted = useCallback(() => setJustPosted(null), []);

  function showFeed(next: Feed) {
    setSearchParams(next === "discover" ? {} : { feed: next });
  }

  function handlePosted(post: Post) {
    setJustPosted(post);
    // Your own Posts appear only in the Following Feed, so go there to show it.
    if (feed !== "following") showFeed("following");
  }

  return (
    <Page>
      <h1 className="sr-only">Home</h1>
      {/* No gaps: the tabs, composer, and Feed read as one column, like Posts in a Feed. */}
      <div>
        <div role="tablist" aria-label="Feeds" className="sticky top-14 z-[5] -mx-4 flex border-b bg-background/85 px-4 backdrop-blur">
          {FEEDS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`feed-tab-${tab}`}
              aria-selected={feed === tab}
              aria-controls="feed-panel"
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
        <section id="feed-panel" role="tabpanel" aria-labelledby={`feed-tab-${feed}`}>
          {/* Your own Posts belong only in the Following Feed. */}
          <FeedPosts
            key={feed}
            feed={feed}
            justPosted={feed === "following" ? justPosted : null}
            onJustPostedShown={clearJustPosted}
          />
        </section>
      </div>
    </Page>
  );
}
