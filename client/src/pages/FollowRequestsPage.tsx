import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Avatar } from "@/components/Avatar";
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
import { profilePath } from "@/lib/profiles";

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; incoming: PendingRequest[]; outgoing: PendingRequest[] };

/** Follow Requests: incoming ones to accept or decline, and outgoing ones to cancel. */
export function FollowRequestsPage() {
  const { refreshRequestCount } = useRequestCount();
  const [state, setState] = useState<State>({ status: "loading" });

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
  }, []);

  function remove(list: "incoming" | "outgoing", username: string) {
    setState((previous) =>
      previous.status === "loaded"
        ? { ...previous, [list]: previous[list].filter((request) => request.user.username !== username) }
        : previous,
    );
    if (list === "incoming") refreshRequestCount();
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-10">
      <h1 className="text-2xl font-semibold">Follow Requests</h1>
      {state.status === "loading" && <p className="text-muted-foreground">Loading…</p>}
      {state.status === "error" && <p role="alert">Couldn't load your Follow Requests. Please try again.</p>}
      {state.status === "loaded" && (
        <>
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">Asking to follow you</h2>
            {state.incoming.length === 0 ? (
              <p className="text-muted-foreground">No one is waiting on you.</p>
            ) : (
              <ul>
                {state.incoming.map((request) => (
                  <RequestRow key={request.user.username} request={request}>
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
                  </RequestRow>
                ))}
              </ul>
            )}
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">You've asked to follow</h2>
            {state.outgoing.length === 0 ? (
              <p className="text-muted-foreground">
                No pending requests. Find people to follow in <Link to="/users" className="underline">Users</Link>.
              </p>
            ) : (
              <ul>
                {state.outgoing.map((request) => (
                  <RequestRow key={request.user.username} request={request}>
                    <RequestAction
                      label="Cancel"
                      variant="outline"
                      run={() => cancelFollowRequest(request.user.username)}
                      onDone={() => remove("outgoing", request.user.username)}
                    />
                  </RequestRow>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}

function RequestRow({ request, children }: { request: PendingRequest; children: ReactNode }) {
  const { username, displayName, avatarUrl } = request.user;
  return (
    <li className="flex flex-wrap items-center gap-3 border-b py-3 last:border-b-0">
      <Link to={profilePath(username)} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar displayName={displayName} src={avatarUrl} />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{displayName}</span>
          <span className="block truncate text-sm text-muted-foreground">@{username}</span>
        </span>
      </Link>
      <span className="flex gap-2">{children}</span>
    </li>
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
