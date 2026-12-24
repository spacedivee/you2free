import { QueryClientProvider, useIsFetching, useQuery } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { probes } from "../lib/api";
import { createCache, keys, useOnline } from "../lib/cache";
import "./style.css";

const client = createCache();
function App() {
  const health = useQuery({
    queryKey: keys.status("health"),
    queryFn: ({ signal }) => probes.health(signal),
  });
  const ready = useQuery({
    queryKey: keys.status("ready"),
    queryFn: ({ signal }) => probes.ready(signal),
  });
  const pending = useIsFetching() > 0;
  const offline = !useOnline() || health.isPaused || ready.isPaused;
  const result = [health.isSuccess, ready.isSuccess];
  const ok = result.every(Boolean);
  const initial = health.isPending || ready.isPending;
  return (
    <div className="mx-auto flex min-h-svh max-w-5xl flex-col px-6">
      <header className="flex items-center justify-between py-8">
        <div className="flex items-center gap-2 text-2xl font-bold tracking-tighter">
          <svg aria-hidden="true" width="34" height="34" viewBox="0 0 34 34">
            <rect width="34" height="34" rx="11" fill="#214e40" />
            <path
              d="M9 12l8 8 8-8M17 20v5"
              fill="none"
              stroke="#faffbf"
              strokeLinecap="round"
              strokeWidth="4"
            />
          </svg>
          YouFree
        </div>
        <span className="rounded-full border border-stone-300 px-3 py-1 text-xs font-semibold tracking-wide">
          Development
        </span>
      </header>
      <main className="mx-auto my-auto w-full max-w-lg overflow-hidden rounded-[28px] border border-black/10 bg-white shadow-xl shadow-emerald-950/5">
        <svg className="w-full" viewBox="0 0 512 156" aria-hidden="true">
          <rect width="512" height="156" fill="#e1efec" />
          <circle cx="326" cy="83" r="47" fill="#ffbb64" />
          <path fill="#abcbb0" d="M0 83Q108 43 246 100T512 77V156H0Z" />
          <path fill="#72ab8d" d="M0 126C180 73 238 148 366 88Q448 49 512 61V156H0Z" />
          <path fill="#427e69" d="M0 67C183 82 210 150 375 122L512 156H0Z" />
          <path fill="#215847" d="M169 156Q286 138 512 89V156Z" />
          <path
            d="M166 47q7-2 12 5 2-9 10-10m15 22q5-2 8 3 2-6 7-7"
            stroke="#224e43"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
        <section className="p-6 sm:p-9">
          <div role="status">
            <h1 className="text-3xl font-semibold tracking-tight">
              {offline
                ? "Offline"
                : initial
                  ? "Checking services…"
                  : ok
                    ? "All systems ready"
                    : "Connection issue"}
            </h1>
            <p className="mt-2 mb-6 text-sm text-stone-600">
              {offline
                ? "Reconnect to check services."
                : initial
                  ? "Waiting for a response."
                  : ok
                    ? pending
                      ? "Refreshing…"
                      : "The app can reach its API and database."
                    : "One or more checks failed. Try again in a moment."}
            </p>
            {["Worker API", "Database readiness"].map((label, i) => (
              <div
                key={label}
                className="flex items-center justify-between border-t border-stone-200 py-4 text-sm font-medium"
              >
                {label}
                <span className={!initial && !result[i] ? "text-red-800" : "text-emerald-800"}>
                  {offline ? "Offline" : initial ? "Checking" : result[i] ? "✓ Passed" : "Failed"}
                </span>
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={pending || offline}
            onClick={() => {
              void health.refetch();
              void ready.refetch();
            }}
            className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#214e40] py-3.5 text-sm font-semibold text-white hover:bg-emerald-950 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 disabled:opacity-70"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M21 4v6h-6M21 10a9 9 0 1 0 0 5" />
            </svg>
            Check again
          </button>
        </section>
      </main>
      <footer className="py-8 text-center text-xs text-stone-600">
        YouFree 2.0 · System status
      </footer>
    </div>
  );
}
const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
