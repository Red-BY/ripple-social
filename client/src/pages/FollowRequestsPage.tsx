import { Inbox, Send } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Page } from "@/components/Page";
import { EmptyState, ErrorState, UserListSkeleton } from "@/components/states";
import { UserRow } from "@/components/UserRow";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { acceptFollowRequest, cancelFollowRequest, declineFollowRequest } from "@/lib/follows";
import { followRequestAccepted, followRequestDeclined, followRequestGone, followRequestsQuery, followRequestsQueryKey, relationshipChanged } from "@/lib/remembered";
import { useArrivalStaleTime } from "@/lib/use-arrival-stale-time";
import { useLoadingDisplay } from "@/lib/use-loading-display";

/** How many User-shaped rows stand in for each section's Follow Requests while they load. */
const REQUESTS_SKELETON_COUNT = 3;

/**
 * Follow Requests: incoming ones to accept or decline, and outgoing ones to cancel. Remembered for the session: coming
 * back shows them at once and refreshes them quietly.
 */
export function FollowRequestsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // A preload from the nav bar is the arrival's own load (ADR-0004).
  const staleTime = useArrivalStaleTime(followRequestsQueryKey);
  const query = useQuery({ ...followRequestsQuery(), staleTime });

  // Both sections reveal together, under the title and headings already on screen; the skeleton shows only when slow.
  // Remembered Requests are content from the first frame.
  const display = useLoadingDisplay(query.status === "pending");
  // While loading, only the render React discards when the load starts is "content"; it shows the skeleton too.
  const loaded = display === "content" ? (query.data ?? null) : null;
  const skeleton = <UserListSkeleton count={REQUESTS_SKELETON_COUNT} visible={display !== "nothing"} />;
  // The Requests page is only shown to a signed-in User.
  const me = user!;

  return (
    <Page title="Follow Requests" className="gap-8">
      {display === "content" && query.data === undefined && query.status === "error" ? (
        <ErrorState message="Couldn't load your Follow Requests." onRetry={() => void query.refetch()} />
      ) : (
        <>
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">Asking to follow you</h2>
            {!loaded ? (
              skeleton
            ) : loaded.incoming.length === 0 ? (
              <EmptyState icon={Inbox} title="No one is waiting on you">
                When someone asks to follow you, you'll accept or decline them here.
              </EmptyState>
            ) : (
              <ul>
                {loaded.incoming.map((request) => (
                  <UserRow key={request.user.username} user={request.user}>
                    <RequestAction
                      label="Accept"
                      run={() => acceptFollowRequest(request.user.username)}
                      onDone={(gone) =>
                        gone
                          ? followRequestGone(queryClient, request.user.username)
                          : followRequestAccepted(queryClient, { me: me.username, requester: request.user })
                      }
                    />
                    <RequestAction
                      label="Decline"
                      variant="outline"
                      run={() => declineFollowRequest(request.user.username)}
                      onDone={(gone) => (gone ? followRequestGone : followRequestDeclined)(queryClient, request.user.username)}
                    />
                  </UserRow>
                ))}
              </ul>
            )}
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">You've asked to follow</h2>
            {!loaded ? (
              skeleton
            ) : loaded.outgoing.length === 0 ? (
              <EmptyState
                icon={Send}
                title="No pending requests"
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link to="/users">Find people to follow</Link>
                  </Button>
                }
              />
            ) : (
              <ul>
                {loaded.outgoing.map((request) => (
                  <UserRow key={request.user.username} user={request.user}>
                    <RequestAction
                      label="Cancel"
                      variant="outline"
                      run={() => cancelFollowRequest(request.user.username)}
                      onDone={() =>
                        relationshipChanged(queryClient, { me, user: request.user, before: "requested", after: "none" })
                      }
                    />
                  </UserRow>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </Page>
  );
}

type RequestActionProps = {
  label: string;
  variant?: "default" | "outline";
  run: () => Promise<void>;
  /** Called once `run` succeeds, or with `gone` when the request turns out to be gone already. */
  onDone: (gone: boolean) => void;
};

function RequestAction({ label, variant = "default", run, onDone }: RequestActionProps) {
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    setBusy(true);
    try {
      await run();
      onDone(false);
    } catch (error) {
      // 404: the other User cancelled, or this was handled in another tab. Either way it's no longer pending.
      if (error instanceof ApiError && error.status === 404) {
        onDone(true);
        return;
      }
      console.error(error);
      window.alert("Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  return (
    <Button size="sm" variant={variant} disabled={busy} onClick={() => void handleClick()}>
      {label}
    </Button>
  );
}
