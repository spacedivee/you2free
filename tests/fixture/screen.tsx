import {
  onlineManager,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";
import { ApiError, request } from "../../frontend/src/lib/api";
import { createCache, discardScope, keys, useOnline } from "../../frontend/src/lib/cache";
import { item, list } from "./contracts";

const filters = { from: 0, to: 1000 };

function Items({ actor, leave }: { actor: string; leave: () => void }) {
  const client = useQueryClient();
  const online = useOnline();
  const headers = { "X-Test-Actor": actor };
  const key = keys.range(actor, "items", filters);
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      request("fixtures?range=" + encodeURIComponent(JSON.stringify(filters)), list, signal, {
        headers,
      }),
  });
  const current = query.data?.data[0];
  const [draft, setDraft] = useState("");
  const [action, setAction] = useState<{ id?: string; version?: number; key: string }>();
  const mutation = useMutation({
    mutationFn: async () => {
      if (!onlineManager.isOnline() || !action) throw new ApiError(0, "network");
      return request(
        "fixtures" + (action.id ? "/" + action.id : ""),
        z.object({ data: item }),
        new AbortController().signal,
        {
          method: action.id ? "PUT" : "POST",
          headers: {
            ...headers,
            "Content-Type": "application/json",
            "Idempotency-Key": action.key,
            "If-Match": '"' + action.version + '"',
          },
          body: JSON.stringify({ label: draft, start: 10, end: 20 }),
        },
      );
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: keys.collection(actor, "items") });
      setDraft("");
      setAction(undefined);
    },
  });
  const error = mutation.error instanceof ApiError ? mutation.error : undefined;
  const conflict = error?.status === 412;
  const uncertain = error?.status === 0 || error?.status === 503;
  const denied = [query.error, mutation.error].some(
    (e) => e instanceof ApiError && [401, 403].includes(e.status),
  );
  useEffect(() => {
    if (denied) {
      discardScope(client);
      setDraft("");
      setAction(undefined);
    }
  }, [denied, client]);
  if (denied)
    return (
      <button type="button" onClick={leave}>
        Access revoked
      </button>
    );
  return (
    <>
      <button type="button" onClick={leave}>
        Sign out
      </button>
      <p role="status">
        {!online
          ? "Offline"
          : query.isPending
            ? "Loading"
            : query.isError
              ? "Read failed"
              : query.isFetching
                ? "Refreshing"
                : current
                  ? "Loaded"
                  : "Empty"}
      </p>
      <p>{current?.label}</p>
      <button
        type="button"
        disabled={!online || query.isFetching}
        onClick={async () => {
          const refreshed = await query.refetch();
          if (refreshed.isSuccess && (conflict || (uncertain && !!action?.id))) {
            mutation.reset();
            setAction(undefined);
          }
        }}
      >
        Reload
      </button>
      <label>
        Label
        <input
          value={draft}
          disabled={mutation.isPending || uncertain || conflict || !query.isSuccess}
          onChange={(e) => {
            setDraft(e.target.value);
            if (!action)
              setAction({ id: current?.id, version: current?.version, key: crypto.randomUUID() });
          }}
        />
      </label>
      <button
        type="button"
        disabled={
          !online ||
          !query.isSuccess ||
          query.isFetching ||
          conflict ||
          mutation.isPending ||
          !draft.length ||
          (uncertain && !!action?.id)
        }
        onClick={() => {
          if (!action) {
            setAction({ id: current?.id, version: current?.version, key: crypto.randomUUID() });
            return;
          }
          mutation.mutate();
        }}
      >
        {!action && draft
          ? "Review changes"
          : mutation.isPending
            ? "Saving"
            : uncertain
              ? "Reconcile"
              : "Save"}
      </button>
      <p>
        {conflict
          ? "Conflict. Reload and review."
          : uncertain
            ? "Outcome unknown"
            : error
              ? "Check input"
              : ""}
      </p>
    </>
  );
}
function Screen() {
  const [session, setSession] = useState(() => ({ actor: "alpha", client: createCache() }));
  function leave() {
    discardScope(session.client);
    setSession({ actor: "beta", client: createCache() });
  }
  return (
    <QueryClientProvider client={session.client}>
      <Items key={session.actor} actor={session.actor} leave={leave} />
    </QueryClientProvider>
  );
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<Screen />);
