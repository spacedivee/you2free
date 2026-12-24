import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { applySocial, type Command, demo, project, viewSchema } from "../../../shared/social";
import { ApiError, request } from "./api";
import { chat, guestSocial, local } from "./preview";

const path = "preview/me/social";
const key = ["social"] as const;
export const current = () => guestSocial.value ?? demo();
export function useSocial() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      local ? request(path, viewSchema, signal) : project(current(), Date.now()),
    networkMode: "always",
    staleTime: 0,
    retry: false,
  });
  const mutation = useMutation({
    mutationKey: key,
    mutationFn: async (command: Command) => {
      const input = {
        operation: crypto.randomUUID(),
        revision: query.data?.revision ?? -1,
        command,
      };
      if (local)
        return request(path, viewSchema, new AbortController().signal, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-YouFree-Preview": "local" },
          body: JSON.stringify(input),
        });
      guestSocial.value = applySocial(current(), input, Date.now());
      chat.purge(guestSocial.value, Date.now());
      return project(guestSocial.value, Date.now());
    },
    onSuccess: async (data) => {
      await client.cancelQueries({ queryKey: key });
      if (client.getQueryState(key)) client.setQueryData(key, data);
      client.removeQueries({ queryKey: ["calendar"], type: "inactive" });
      await client.invalidateQueries({ queryKey: ["calendar"] });
      if (local) {
        const calendar = new BroadcastChannel("yf-calendar");
        calendar.postMessage("refresh");
        calendar.close();
        const c = new BroadcastChannel("yf-social");
        c.postMessage("refresh");
        c.close();
      }
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: key });
    },
  });
  const error = mutation.error;
  const message =
    error instanceof ApiError && error.status === 412
      ? "This demo changed in another tab. Check the updated view."
      : (error instanceof ApiError && error.status === 429) ||
          (error instanceof Error && error.message === "Limited")
        ? "Too many attempts. Wait a minute and try again."
        : error
          ? "That action is no longer available. Check the latest state."
          : "";
  return { query, mutation, message };
}
export function useRefresh() {
  const client = useQueryClient();
  useEffect(() => {
    if (!local) return;
    const c = new BroadcastChannel("yf-social");
    c.onmessage = () => {
      client.removeQueries({ queryKey: ["calendar"], type: "inactive" });
      void client.invalidateQueries({ queryKey: key });
    };
    return () => c.close();
  }, [client]);
}
