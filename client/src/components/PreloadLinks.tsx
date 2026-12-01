import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { Link, type LinkProps } from "react-router";
import { createIntent } from "@/lib/intent";
import { postPath } from "@/lib/posts";
import { preloadPost, preloadProfile } from "@/lib/preload";
import { profilePath } from "@/lib/profiles";

type PreloadLinkProps = Omit<LinkProps, "to" | "onPointerEnter" | "onPointerLeave" | "onFocus">;

/**
 * A link to a User's Profile inside page content, which starts loading the Profile when someone looks likely to open
 * it (ADR-0004). The navigation bar's links don't preload.
 */
export function ProfileLink({ username, ...props }: PreloadLinkProps & { username: string }) {
  const intent = usePreloadOnIntent((client) => preloadProfile(client, username));
  return <Link to={profilePath(username)} {...props} {...intent} />;
}

/** A link to a Post inside page content, which starts loading the Post's page when someone looks likely to open it. */
export function PostLink({ postId, ...props }: PreloadLinkProps & { postId: string }) {
  const intent = usePreloadOnIntent((client) => preloadPost(client, postId));
  return <Link to={postPath(postId)} {...props} {...intent} />;
}

/** A link's handlers that call `preload` on intent to open it (`createIntent`): resting on it, focus, or a touch. */
function usePreloadOnIntent(preload: (client: QueryClient) => void) {
  const client = useQueryClient();
  const latest = useRef(() => preload(client));
  useEffect(() => {
    latest.current = () => preload(client);
  });
  const [intent] = useState(() => createIntent(() => latest.current()));
  useEffect(() => () => intent.dispose(), [intent]);
  return {
    onPointerEnter: (event: PointerEvent) => intent.pointerEntered(event.pointerType),
    onPointerLeave: () => intent.pointerLeft(),
    onFocus: () => intent.focused(),
  };
}
