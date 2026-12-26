import { ArrowLeft, ChevronLeft, Pencil, Send } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type Bubble, body, bytes, dayMs } from "../../../shared/messages";
import { cast, type SocialView } from "../../../shared/social";
import { ApiError, publicApp } from "../lib/api";
import { useOnline } from "../lib/cache";
import { changed, exchange, hint, useCounts } from "../lib/messages";
import { useSocial } from "../lib/social";
import "./messages.css";

type Friend = SocialView["friends"][number];
type Go = { go: (url: string) => void };
export default function Messages({ go }: Go) {
  const { query, mutation, message } = useSocial();
  const d = query.data;
  const [selected, set] = useState("");
  const online = useOnline();
  const compose = () => {
    const first = d?.friends[0];
    if (!d || !first) return go("/friends");
    if (d.friends.length === 1) set(d.actor.id + first.edge);
    else {
      set("");
      requestAnimationFrame(() =>
        document.querySelector<HTMLButtonElement>(".dm aside button")?.focus(),
      );
    }
  };
  const { counts } = useCounts(d?.revision);
  if (!d || query.isError)
    return (
      <p role="status">
        {query.isError ? "Messages unavailable. Reload to retry." : "Loading friends…"}
      </p>
    );
  const friend = d.friends.find((p) => d.actor.id + p.edge === selected);
  return (
    <div className="dm">
      <header>
        <div>
          <button type="button" aria-label="Back home" onClick={() => go("/")}>
            <ChevronLeft />
          </button>
          <h1 tabIndex={-1}>Messages</h1>
          <button type="button" className="compose" aria-label="Compose message" onClick={compose}>
            <Pencil size={18} />
          </button>
        </div>
        {!publicApp && (
          <label>
            <span>Demo</span>
            <span className="sr-only">Viewing as</span>
            <select
              disabled={mutation.isPending}
              value={d.actor.id}
              onChange={(e) => {
                set("");
                mutation.mutate({ action: "switch", who: e.target.value });
              }}
            >
              {cast.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>
      {message && <p role="alert">{message}</p>}
      {!online && <p role="status">Offline. Reconnect to view or send messages.</p>}
      <div className="dmGrid" data-open={!!friend && online && !mutation.isPending}>
        <aside>
          <h2>Friends</h2>
          {d.friends.map((p) => (
            <button
              type="button"
              key={p.id}
              aria-pressed={p === friend}
              onClick={() => set(d.actor.id + p.edge)}
            >
              <span aria-hidden="true">{p.name[0]}</span>
              {p.name}
              {!!counts[p.id] && <b>{counts[p.id] > 99 ? "99+" : counts[p.id]} unread</b>}
            </button>
          ))}
          {!d.friends.length && <p>Only accepted friends can message each other.</p>}
          <button type="button" className="text" onClick={() => go("/friends")}>
            Manage friends →
          </button>
        </aside>
        {friend && online && !mutation.isPending ? (
          <Thread
            key={selected + d.revision}
            friend={friend}
            revision={d.revision}
            back={() => set("")}
            block={() => {
              if (confirm("Block this friend and remove the conversation for both profiles?"))
                mutation.mutate({ action: "block", who: friend.id });
            }}
            report={() => {
              if (confirm("Flag this profile? No message text is copied."))
                mutation.mutate({ action: "report", who: friend.id });
            }}
          />
        ) : (
          <div className="dmEmpty">
            <Send size={56} />
            <h2>{d.friends.length ? "Start a conversation" : "No friends yet"}</h2>
            <p>
              {publicApp
                ? "Choose a friend to start a private conversation."
                : "Use made-up text in these temporary demo chats."}
            </p>
            <button type="button" onClick={compose} className="cream">
              {d.friends.length ? "New message" : "Add friends"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const time = (ms: number) =>
  new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
function Thread({
  friend,
  revision,
  back,
  block,
  report,
}: {
  friend: Friend;
  revision: number;
  back: () => void;
  block: () => void;
  report: () => void;
}) {
  const peer = friend.id,
    edge = friend.edge;
  const [rows, setRows] = useState<Bubble[]>([]);
  const [more, setMore] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(false);
  const attempt = useRef<{ id: string; at: number } | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const anchor = useRef<number | null>(null);
  const bottom = useRef(true);
  const depth = useRef(1);
  const lifetime = useRef(new AbortController());
  const pending = useRef<AbortController | null>(null);
  const clock = useRef({ now: 0, at: 0, wall: 0 });

  const load = useCallback(
    async (before?: number) => {
      pending.current?.abort();
      if (document.hidden) return;
      const controller = new AbortController();
      pending.current = controller;
      const at = performance.now(),
        wall = Date.now();
      try {
        const result = await exchange(
          { kind: "history", revision, peer, edge, before },
          controller.signal,
        );
        // Refresh the visible history window after a view acknowledgement.
        if (!before) {
          for (let page = 1; page < depth.current && result.more && result.rows.length; page++) {
            const older = await exchange(
              { kind: "history", revision, peer, edge, before: result.rows[0].seq },
              controller.signal,
            );
            result.rows = [...older.rows, ...result.rows];
            result.more = older.more;
          }
        }
        if (controller.signal.aborted) return;
        if (before) depth.current = Math.min(10, depth.current + 1);
        const cutoff = result.now + Math.max(performance.now() - at, Date.now() - wall);
        result.rows = result.rows.filter((m) => m.expires > cutoff);
        clock.current = { now: result.now, at, wall };
        const box = scroll.current;
        if (before && box) anchor.current = box.scrollHeight - box.scrollTop;
        else bottom.current = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 64;
        setRows((old) =>
          before ? [...result.rows, ...old.filter((m) => m.expires > cutoff)] : result.rows,
        );
        setMore(result.more);
        setReady(true);
        setError("");
      } catch {
        if (controller.signal.aborted) return;
        setReady(false);
        setRows([]);
        setText("");
        attempt.current = null;
        setRetry(false);
        setError("Conversation unavailable. Refresh or choose another friend.");
      }
    },
    [peer, edge, revision],
  );
  useLayoutEffect(() => {
    const box = scroll.current;
    if (!box || !rows.length) return;
    if (anchor.current !== null) {
      box.scrollTop = box.scrollHeight - anchor.current;
      anchor.current = null;
    } else if (bottom.current) box.scrollTop = box.scrollHeight;
  }, [rows]);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    const refresh = () => void load();
    const hide = () => {
      pending.current?.abort();
      setReady(false);
      setRows([]);
    };
    const visibility = () => (document.hidden ? hide() : refresh());
    refresh();
    window.addEventListener(hint, refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      controller.abort();
      pending.current?.abort();
      window.removeEventListener(hint, refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [load]);
  useEffect(() => {
    if (!rows.length) return;
    const { now, at, wall } = clock.current;
    const remaining =
      Math.min(...rows.map((m) => m.expires)) -
      now -
      Math.max(performance.now() - at, Date.now() - wall);
    const timer = setTimeout(
      () => {
        setRows([]);
        void load();
      },
      Math.min(2147483647, Math.max(0, remaining)),
    );
    return () => clearTimeout(timer);
  }, [rows, load]);
  const seen = useCallback(
    async (ids: string[]) => {
      const signal = lifetime.current.signal;
      if (signal.aborted || document.hidden) return;
      try {
        await exchange({ kind: "seen", revision, peer, edge, ids }, signal);
        if (!signal.aborted) {
          setNotice("");
          changed();
        }
      } catch {
        if (!signal.aborted) setNotice("View not confirmed. Refresh to retry.");
      }
    },
    [revision, peer, edge],
  );
  useEffect(() => {
    if (
      !rows.some((m) => m.seen === null) ||
      !ready ||
      !scroll.current ||
      !("IntersectionObserver" in window)
    )
      return;
    const visible = new Map<string, number>();
    let timer: ReturnType<typeof setTimeout>;
    const flush = () => {
      const ids = [],
        now = performance.now();
      for (const [id, start] of visible)
        if (now - start >= 500) {
          ids.push(id);
          visible.delete(id);
          if (ids.length === 50) break;
        }
      if (ids.length) void seen(ids);
      if (visible.size) timer = setTimeout(flush, 100);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.getAttribute("data-incoming");
          if (!id) continue;
          if (
            entry.isIntersecting &&
            (entry.intersectionRatio >= 0.5 || entry.intersectionRect.height >= 80) &&
            !document.hidden
          ) {
            if (!visible.has(id)) visible.set(id, performance.now());
          } else visible.delete(id);
        }
        clearTimeout(timer);
        if (visible.size) timer = setTimeout(flush, 510);
      },
      { threshold: Array.from({ length: 101 }, (_, i) => i / 100) },
    );
    for (const node of scroll.current.querySelectorAll("[data-incoming]")) observer.observe(node);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [rows, ready, seen]);
  async function send() {
    if (busy || !ready || document.hidden) return;
    if (!body.safeParse(text).success)
      return setNotice("Enter plain text up to 2,000 UTF-8 bytes.");
    const signal = lifetime.current.signal;
    const operation = attempt.current ?? { id: crypto.randomUUID(), at: Date.now() };
    if (Date.now() - operation.at >= dayMs)
      return setNotice("Retry expired. Edit the draft to start a new send.");
    attempt.current = operation;
    setBusy(true);
    setNotice("");
    try {
      await exchange({ kind: "send", revision, peer, edge, id: operation.id, body: text }, signal);
      if (signal.aborted) return;
      attempt.current = null;
      setRetry(false);
      setText("");
      changed();
    } catch (err) {
      if (signal.aborted) return;
      if (err instanceof ApiError && [401, 403, 404, 412].includes(err.status)) {
        setText("");
        setRows([]);
        setReady(false);
        setError("Conversation unavailable.");
        return;
      }
      setRetry(true);
      setNotice(
        (err instanceof ApiError && err.status === 429) ||
          (err instanceof Error && err.message === "Limited")
          ? "Send limit reached. Wait a minute before retrying."
          : "Send unconfirmed. Retry the same message to check delivery.",
      );
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  return (
    <section aria-label={"Conversation with " + friend.name}>
      <div className="dmTools">
        <button type="button" aria-label="Back to friends" className="bare" onClick={back}>
          <ArrowLeft size={18} />
        </button>
        <h2>{friend.name}</h2>
        <button type="button" className="text" onClick={() => void load()}>
          Refresh
        </button>
        <details>
          <summary>Safety</summary>
          <div>
            <button className="outline" type="button" onClick={report}>
              Flag profile
            </button>
            <button className="outline" type="button" onClick={block}>
              Block
            </button>
          </div>
        </details>
      </div>
      <p className="dmInfo">
        Messages disappear for both profiles 24 hours after the first recorded view, or after 30
        days unseen.
      </p>
      <div
        className="dmLog"
        ref={scroll}
        role="log"
        aria-label="Conversation"
        aria-live="polite"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the scrollable conversation requires keyboard scrolling
        tabIndex={0}
      >
        {error || (!ready ? "Loading conversation…" : !rows.length ? "No messages yet." : "")}
        {more && rows.length > 0 && (
          <button type="button" className="outline" onClick={() => load(rows[0].seq)}>
            Load older messages
          </button>
        )}
        {rows.map((m) => {
          const inbound = m.sender === peer;
          return (
            <article
              key={m.seq}
              data-mine={!inbound}
              data-incoming={inbound && m.seen === null ? m.id : undefined}
            >
              <small>
                {inbound ? friend.name : "You"} · {time(m.sent)}
              </small>
              <p dir="auto">{m.body}</p>
              {m.seen !== null ? (
                <small>View recorded · Expires {time(m.expires)}</small>
              ) : inbound ? (
                <button className="text" type="button" onClick={() => seen([m.id])}>
                  Record view
                </button>
              ) : (
                <small>Awaiting view</small>
              )}
            </article>
          );
        })}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <textarea
          rows={2}
          aria-label="Message"
          autoComplete="off"
          spellCheck={false}
          placeholder={publicApp ? "Write a message…" : "Write a demo message…"}
          value={text}
          disabled={!ready || busy}
          onChange={(e) => {
            setText(e.target.value);
            setNotice("");
            attempt.current = null;
            setRetry(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <div>
          <small>{bytes(text)} / 2,000 bytes</small>
          <button className="primary" type="submit" disabled={!ready || busy || !text.trim()}>
            <Send size={16} />
            {busy ? "Sending…" : retry ? "Retry send" : "Send"}
          </button>
        </div>
        <p role="status">{notice}</p>
      </form>
    </section>
  );
}
