import { useQueryClient } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { commentLikeChanged, postLikeChanged } from "@/lib/remembered";
import { formatLikeCount, type LikeState, type LikeTarget, setLiked, toggledLike } from "@/lib/likes";

type LikeButtonProps = {
  target: LikeTarget;
  /** The target's LikeState as loaded; when it changes (say, a remembered Feed refreshed), the button shows it. */
  initial: LikeState;
  /** Compact under a Post or Comment in a list; larger in the Post page's strip. */
  size?: "xs" | "sm";
};

/**
 * The target's like count; pressing it Likes or unLikes the target, showing the change before the server confirms it.
 * Once the server confirms it, every remembered copy of the Post or Comment shows it too.
 */
export function LikeButton({ target, initial, size = "xs" }: LikeButtonProps) {
  const [state, setState] = useState(initial);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const queryClient = useQueryClient();

  // A newly loaded LikeState replaces the one shown, unless a Like is on its way, whose answer is newer.
  const [loaded, setLoaded] = useState(initial);
  if (loaded.likeCount !== initial.likeCount || loaded.likedByMe !== initial.likedByMe) {
    setLoaded(initial);
    if (!pending) setState({ likeCount: initial.likeCount, likedByMe: initial.likedByMe });
  }

  async function handleClick() {
    const before = state;
    const next = toggledLike(before);
    setState(next);
    setFailed(false);
    setPending(true);
    try {
      // The server's answer also picks up other Users' Likes since this loaded.
      const confirmed = await setLiked(target, next.likedByMe);
      setState(confirmed);
      if (target.kind === "post") postLikeChanged(queryClient, target.id, confirmed);
      else commentLikeChanged(queryClient, target, confirmed);
    } catch (error) {
      console.error(error);
      setState(before);
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  const noun = target.kind === "post" ? "Post" : "Comment";
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        variant="ghost"
        size={size}
        className={size === "xs" ? "-ml-1.5 text-muted-foreground" : "-ml-2.5 text-muted-foreground"}
        aria-pressed={state.likedByMe}
        // A toggle's label stays fixed; aria-pressed announces whether it's on.
        aria-label={`Like this ${noun} (${formatLikeCount(state.likeCount)})`}
        disabled={pending}
        onClick={() => void handleClick()}
      >
        <Heart className={state.likedByMe ? "fill-red-500 text-red-500" : undefined} />
        {formatLikeCount(state.likeCount)}
      </Button>
      {failed && (
        <span role="alert" className="text-xs text-destructive">
          Couldn't update your Like.
        </span>
      )}
    </span>
  );
}
