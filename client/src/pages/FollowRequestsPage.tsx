import { Inbox, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Page } from "@/components/Page";
import { EmptyState, ErrorState, UserListSkeleton } from "@/components/states";
import { UserRow } from "@/components/UserRow";
import { useRequestCount } from "@/components/request-count";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import {
  acceptFollowRequest,
  cancelFollowRequest,
  declineFollowRequest,
  fetchIncomingRequests,
  fetchOutgoingRequests,
  type PendingRequest,
} from "@/lib/follows";
import { useRetry } from "@/lib/use-retry";

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; incoming: PendingRequest[]; outgoing: PendingRequest[] };

/** Follow Requests: incoming ones to accept or decline, and outgoing ones to cancel. */
export function FollowRequestsPage() {
  const { refreshRequestCount } = useRequestCount();
  const [state, setState] = useState<State>({ status: "loading" });
  const { attempt, retry } = useRetry(() => setState({ status: "loading" }));

  useEffect(() => {
    let current = true;
    Promise.all([fetchIncomingRequests(), fetchOutgoingRequests()])
      .then(([incoming, outgoing]) => current && setState({ status: "loaded", incoming, outgoing }))
      .catch((error: unknown) => {
        console.error(error);
        if (current) setState({ status: "error" });
      });
    return () => {
      current = false;
    };
  }, [attempt]);

  function remove(list: "incoming" | "outgoing", username: string) {
    setState((previous) =>
      previous.status === "loaded"
        ? { ...previous, [list]: previous[list].filter((request) => request.user.username !== username) }
        : previous,
    );
    if (list === "incoming") refreshRequestCount();
  }

  return (
    <Page title="Follow Requests" className="gap-8">
      {state.status === "loading" && <UserListSkeleton count={3} />}
      {state.status === "error" && <ErrorState message="Couldn't load your Follow Requests." onRetry={retry} />}
      {state.status === "loaded" && (
        <>
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">Asking to follow you</h2>
            {state.incoming.length === 0 ? (
              <EmptyState icon={Inbox} title="No one is waiting on you">
                When someone asks to follow you, you'll accept or decline them here.
              </EmptyState>
            ) : (
              <ul>
                {state.incoming.map((request) => (
                  <UserRow key={request.user.username} user={request.user}>
                    <RequestAction
                      label="Accept"
                      run={() => acceptFollowRequest(request.user.username)}
                      onDone={() => remove("incoming", request.user.username)}
                    />
                    <RequestAction
                      label="Decline"
                      variant="outline"
                      run={() => declineFollowRequest(request.user.username)}
                      onDone={() => remove("incoming", request.user.username)}
                    />
                  </UserRow>
                ))}
              </ul>
            )}
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">You've asked to follow</h2>
            {state.outgoing.length === 0 ? (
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
                {state.outgoing.map((request) => (
                  <UserRow key={request.user.username} user={request.user}>
                    <RequestAction
                      label="Cancel"
                      variant="outline"
                      run={() => cancelFollowRequest(request.user.username)}
                      onDone={() => remove("outgoing", request.user.username)}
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
  /** Called once `run` succeeds, or when the request turns out to be gone already. */
  onDone: () => void;
};

function RequestAction({ label, variant = "default", run, onDone }: RequestActionProps) {
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    setBusy(true);
    try {
      await run();
      onDone();
    } catch (error) {
      // 404: the other User cancelled, or this was handled in another tab. Either way it's no longer pending.
      if (error instanceof ApiError && error.status === 404) {
        onDone();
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
