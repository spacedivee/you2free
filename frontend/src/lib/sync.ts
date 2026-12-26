import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { z } from "zod";
import { request } from "./api";

export function useSync(enabled: boolean, dirty: { current: boolean }) {
  const client = useQueryClient();
  const [paused, pause] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let last = "",
      pending = false;
    const check = async () => {
      if (document.hidden || pending || dirty.current || client.isMutating()) return;
      pending = true;
      try {
        const { stamp } = await request(
          "preview/sync",
          z.object({ stamp: z.string() }),
          controller.signal,
        );
        if (controller.signal.aborted || dirty.current || client.isMutating()) return;
        if (stamp !== last) {
          await client.invalidateQueries({}, { throwOnError: true });
          if (controller.signal.aborted) return;
          if (last) {
            window.dispatchEvent(new Event("yf-message-refresh"));
            for (const name of ["yf-calendar", "yf-social"]) {
              const channel = new BroadcastChannel(name);
              channel.postMessage("changed");
              channel.close();
            }
          }
          last = stamp;
        }
        pause(false);
      } catch {
        if (!controller.signal.aborted) pause(true);
      } finally {
        pending = false;
      }
    };
    void check();
    const timer = setInterval(check, 20000);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [enabled, client, dirty]);
  return paused;
}
