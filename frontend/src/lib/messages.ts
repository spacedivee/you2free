import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { type Action, response } from "../../../shared/messages";
import { request } from "./api";
import { chat, local } from "./preview";
import { current } from "./social";

export async function exchange(q: Action, signal: AbortSignal) {
  signal.throwIfAborted();
  if (!navigator.onLine) throw Error("Offline");
  if (!local) return chat.run(current(), q, Date.now());
  return request("preview/messages", response, signal, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-YouFree-Preview": "local" },
    body: JSON.stringify(q),
  });
}
export const hint = "yf-message-refresh";
export function changed() {
  window.dispatchEvent(new Event(hint));
  if (local) {
    const channel = new BroadcastChannel(hint);
    channel.postMessage("refresh");
    channel.close();
  }
}
export function useHints() {
  const client = useQueryClient();
  useEffect(() => {
    const refresh = () => void client.invalidateQueries({ queryKey: ["unread"] });
    window.addEventListener(hint, refresh);
    const channel = local ? new BroadcastChannel(hint) : null;
    if (channel) channel.onmessage = () => window.dispatchEvent(new Event(hint));
    return () => {
      channel?.close();
      window.removeEventListener(hint, refresh);
    };
  }, [client]);
}
export function useCounts(revision?: number) {
  const query = useQuery({
    queryKey: ["unread", revision],
    enabled: revision !== undefined,
    queryFn: ({ signal }) => exchange({ kind: "counts", revision: revision ?? -1 }, signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (q) => {
      const data = q.state.data;
      return data?.next ? Math.max(1000, Math.min(2147483647, data.next - data.now)) : false;
    },
  });
  const counts = query.isError ? {} : (query.data?.counts ?? {});
  return { counts, total: Object.values(counts).reduce((sum, n) => sum + n, 0) };
}
