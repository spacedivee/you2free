import { onlineManager, QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { ApiError } from "./api";
export const keys = {
  status: (probe: string) => ["public", "status", probe] as const,
  collection: (scope: string, name: string) => [scope, name] as const,
  range: (scope: string, name: string, filters: Readonly<Record<string, unknown>>) =>
    [scope, name, "range", filters] as const,
};
export function createCache() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30000,
        refetchOnReconnect: true,
        refetchOnWindowFocus: true,
        retry: (attempt, error) =>
          attempt < 1 && error instanceof ApiError && [0, 502, 503, 504].includes(error.status),
        retryDelay: () => 250 + Math.floor(Math.random() * 250),
      },
      mutations: { retry: false, networkMode: "always" },
    },
  });
}
export function discardScope(cache: QueryClient) {
  cache.clear();
}

const subscribe = (notify: () => void) => onlineManager.subscribe(notify);
export function useOnline() {
  return useSyncExternalStore(subscribe, () => onlineManager.isOnline());
}
