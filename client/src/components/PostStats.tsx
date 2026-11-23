import { MessageCircle } from "lucide-react";
import { LikeButton } from "@/components/LikeButton";
import { Button } from "@/components/ui/button";
import { COMMENT_TEXT_ID } from "@/components/CommentComposer";
import type { Post } from "@/lib/posts";
import { formatCommentCount } from "./comment-count";

type PostStatsProps = {
  post: Post;
  /** How many Comments the Post has now, which can change while the page is open. */
  commentCount: number;
};

/** The Post page's strip between the Post and its Comments: Like the Post, or jump to writing a Comment. */
export function PostStats({ post, commentCount }: PostStatsProps) {
  return (
    <div className="-mt-6 flex flex-wrap items-center gap-x-4 border-b py-2">
      <LikeButton target={{ kind: "post", id: post.id }} initial={post} size="sm" />
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground"
        onClick={() => document.getElementById(COMMENT_TEXT_ID)?.focus()}
      >
        <MessageCircle />
        {formatCommentCount(commentCount)}
      </Button>
    </div>
  );
}
