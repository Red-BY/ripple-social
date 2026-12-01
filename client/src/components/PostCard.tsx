import { useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { MessageCircle } from "lucide-react";
import { useState, type MouseEvent } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Avatar } from "@/components/Avatar";
import { CommentItem } from "@/components/CommentItem";
import { LikeButton } from "@/components/LikeButton";
import { PostLink, ProfileLink } from "@/components/PreloadLinks";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { postDeleted } from "@/lib/remembered";
import { deletePost, postPath, type Post, type PostImage } from "@/lib/posts";
import { formatCommentCount } from "./comment-count";
import { formatPostTime } from "./post-time";

type PostCardProps = {
  post: Post;
  /** Called once the signed-in author has deleted this Post, which has by then left everything remembered. */
  onDeleted?: (post: Post) => void;
  /**
   * The card is the Post page's own Post: it doesn't open the Post on a click, and leaves Likes, the comment count,
   * and Comments to the rest of the page.
   */
  onPostPage?: boolean;
};

/**
 * A Post with its author and time, text and image (or a note that it was removed); the author can delete it.
 * Outside the Post page, it also shows Likes, comment count, and latest Comments, and clicking the card opens the Post.
 */
export function PostCard({ post, onDeleted, onPostPage = false }: PostCardProps) {
  const { user } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isOwn = post.author.username === user?.username;

  async function handleDelete() {
    if (!window.confirm("Delete this Post? This can't be undone.")) return;
    setError(null);
    setDeleting(true);
    try {
      await deletePost(post.id);
      postDeleted(queryClient, post.id);
      onDeleted?.(post);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Couldn't delete this Post. Please try again.");
      setDeleting(false);
    }
  }

  /**
   * A click on the card away from its links and buttons opens the Post, in a new tab for Cmd/Ctrl- or middle-click.
   * Keyboard and screen reader users reach the Post through its time and Comments links instead.
   */
  function handleCardClick(event: MouseEvent<HTMLElement>) {
    if (onPostPage || (event.button !== 0 && event.button !== 1)) return;
    // Ignore the card's own controls, and clicks that only bubbled here through React from a portal.
    if (!(event.target instanceof Element) || !event.currentTarget.contains(event.target)) return;
    if (event.target.closest("a, button")) return;
    // Selecting text isn't a click on the Post.
    if (window.getSelection()?.toString()) return;
    const path = postPath(post.id);
    if (event.button === 1 || event.metaKey || event.ctrlKey) window.open(path, "_blank", "noopener");
    else void navigate(path);
  }

  return (
    <article
      className={cn(
        "flex gap-3 border-b py-4 last:border-b-0",
        !onPostPage && "-mx-3 cursor-pointer px-3 transition-colors hover:bg-muted/40",
      )}
      onClick={handleCardClick}
      onAuxClick={handleCardClick}
    >
      <ProfileLink username={post.author.username} className="shrink-0">
        <Avatar displayName={post.author.displayName} src={post.author.avatarUrl} />
      </ProfileLink>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <header className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <ProfileLink username={post.author.username} className="min-w-0 font-semibold [overflow-wrap:anywhere] hover:underline">
            {post.author.displayName}
          </ProfileLink>
          <span className="text-muted-foreground">@{post.author.username}</span>
          <span className="text-muted-foreground" aria-hidden>
            ·
          </span>
          <PostLink postId={post.id} className="text-muted-foreground hover:underline">
            <time dateTime={post.createdAt} title={new Date(post.createdAt).toLocaleString()}>
              {formatPostTime(post.createdAt)}
            </time>
          </PostLink>
          {isOwn && (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto h-auto px-2 py-0 text-muted-foreground"
              disabled={deleting}
              onClick={() => void handleDelete()}
            >
              Delete
            </Button>
          )}
        </header>
        {post.text && <p className="whitespace-pre-line break-words">{post.text}</p>}
        {post.image && (
          <PostImageView image={post.image} alt={post.text ? "" : `Image posted by ${post.author.displayName}`} />
        )}
        {post.imageRemovedAt && (
          <p className="mt-1 w-fit rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
            Image removed to free up space
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {!onPostPage && (
          <div className="flex flex-wrap items-center gap-x-4">
            <LikeButton target={{ kind: "post", id: post.id }} initial={post} />
            <Button asChild variant="ghost" size="xs" className="text-muted-foreground">
              <PostLink postId={post.id}>
                <MessageCircle />
                {formatCommentCount(post.commentCount)}
              </PostLink>
            </Button>
          </div>
        )}
        {!onPostPage && post.latestComments.length > 0 && (
          <div className="mt-1 flex flex-col gap-2 border-l-2 pl-3">
            {post.latestComments.map((comment) => (
              <CommentItem key={comment.id} comment={comment} />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

/** The tallest a Post image is shown, in rem. */
const MAX_IMAGE_HEIGHT_REM = 32;

/**
 * A Post's image in a box sized before it loads, so the Feed doesn't jump: from its stored dimensions,
 * no wider than the card, its own width, or what fits the height cap; without them, a fixed 16:9 frame.
 */
function PostImageView({ image, alt }: { image: PostImage; alt: string }) {
  const { url, width, height } = image;
  const sized = width !== null && height !== null && width > 0 && height > 0;
  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      decoding="async"
      width={sized ? width : undefined}
      height={sized ? height : undefined}
      style={
        sized
          ? { aspectRatio: `${width} / ${height}`, width: `min(100%, ${width}px, ${(MAX_IMAGE_HEIGHT_REM * width) / height}rem)` }
          : undefined
      }
      className={cn(
        "mt-1 h-auto rounded-lg border bg-muted",
        sized ? "object-cover" : "aspect-video w-full object-contain",
      )}
    />
  );
}
