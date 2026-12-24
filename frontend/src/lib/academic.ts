import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { type Academic, academic, emptyAcademic, transition } from "../../../shared/academic";
import { ApiError, request } from "./api";
import { guestAcademic, local } from "./preview";

const path = "preview/me/academic";
export const memoryAcademic = () => guestAcademic.value ?? emptyAcademic();
export function useAcademic() {
  const client = useQueryClient();
  const [message, notify] = useState("");
  const query = useQuery({
    queryKey: ["academic"],
    queryFn: ({ signal }) => (local ? request(path, academic, signal) : memoryAcademic()),
    staleTime: 0,
    networkMode: "always",
  });
  useEffect(() => {
    if (!local) return;
    const channel = new BroadcastChannel("yf-calendar");
    channel.onmessage = () => void client.invalidateQueries({ queryKey: ["academic"] });
    return () => channel.close();
  }, [client]);
  const mutation = useMutation({
    mutationFn: async (draft: Academic) => {
      const current = local ? query.data : memoryAcademic();
      if (!current) throw Error("Refresh the timetable.");
      const next = transition(current, draft);
      if (local)
        return request(path, academic, new AbortController().signal, {
          method: "PUT",
          headers: { "Content-Type": "application/json", "X-YouFree-Preview": "local" },
          body: JSON.stringify({ draft, operation: crypto.randomUUID() }),
        });
      guestAcademic.value = next;
      return next;
    },
    onSuccess: (data) => {
      client.setQueryData(["academic"], data);
      client.invalidateQueries({ queryKey: ["calendar"] });
      if (local) {
        const c = new BroadcastChannel("yf-calendar");
        c.postMessage("refresh");
        c.close();
      }
    },
  });
  async function save(draft: Academic) {
    notify("");
    try {
      await mutation.mutateAsync(draft);
      return true;
    } catch (e) {
      notify(
        e instanceof ApiError
          ? "Couldn’t confirm this change. Reload the timetable and check the saved version."
          : String(e).replace("Error: ", ""),
      );
      return false;
    }
  }
  return { query, data: query.data, save, busy: mutation.isPending, message, notify };
}
