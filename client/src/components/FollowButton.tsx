import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { cancelFollowRequest, sendFollowRequest, unfollow, type Relationship } from "@/lib/follows";
import { fetchProfile } from "@/lib/profiles";
import { relationshipChanged } from "@/lib/remembered";

type FollowButtonProps = {
  username: string;
  relationship: Relationship;
  /** Called with the new relationship once the server has made the change, which every remembered Profile shows too. */
  onChange?: (relationship: Relationship) => void;
};

/**
 * Follow / Requested / Following for another User. Follow sends a Follow Request; Requested
 * cancels it; Following unfollows, after a confirmation since following again needs a new request.
 */
export function FollowButton({ username, relationship, onChange }: FollowButtonProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();
  const queryClient = useQueryClient();

  function changedTo(after: Relationship) {
    // FollowButton is only shown to a signed-in User.
    if (user) relationshipChanged(queryClient, { me: user.username, username, before: relationship, after });
    onChange?.(after);
  }

  async function handleClick() {
    if (relationship === "following" && !window.confirm(`Unfollow @${username}? Following again needs a new request.`)) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      if (relationship === "none") {
        await sendFollowRequest(username);
        changedTo("requested");
      } else if (relationship === "requested") {
        await cancelFollowRequest(username);
        changedTo("none");
      } else {
        await unfollow(username);
        changedTo("none");
      }
    } catch (caught) {
      // 404 / 409: the relationship changed elsewhere (accepted, declined, another tab). Show it as it now is.
      if (caught instanceof ApiError && (caught.status === 404 || caught.status === 409)) {
        try {
          const { relationship: current } = await fetchProfile(username);
          if (current) changedTo(current);
          return;
        } catch (resyncError) {
          console.error(resyncError);
        }
      }
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const hoverLabel = { none: null, requested: "Cancel", following: "Unfollow" }[relationship];
  const label = { none: "Follow", requested: "Requested", following: "Following" }[relationship];

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant={relationship === "none" ? "default" : "outline"}
        className="group min-w-24"
        disabled={busy}
        aria-label={hoverLabel ? `${label}: ${hoverLabel.toLowerCase()} for @${username}` : `Follow @${username}`}
        onClick={() => void handleClick()}
      >
        {hoverLabel ? (
          <>
            <span className="group-hover:hidden group-focus-visible:hidden">{label}</span>
            <span className="hidden group-hover:inline group-focus-visible:inline">{hoverLabel}</span>
          </>
        ) : (
          label
        )}
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
