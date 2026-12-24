import { CalendarDays, Clock3, PenLine, Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { add, inZone, type Span, today, wall } from "../../../shared/calendar";
import { allowedHours, comparison, type Draft, type Report } from "../../../shared/planner";
import type { Snapshot } from "../../../shared/setup";
import type { SocialView } from "../../../shared/social";
import { Landscape } from "../components/Landscape";
import { compare } from "../lib/compare";
import { useSocial } from "../lib/social";
import "./findTime.css";

type Props = { s: Snapshot; go: (path: string) => void };
const toggle = <T,>(items: T[], v: T) =>
  items.includes(v) ? items.filter((x) => x !== v) : [...items, v];
const stamp = (ms: number, zone: string) =>
  inZone(ms, zone).toPlainDateTime().toString({ smallestUnit: "minute" });
function label(span: Span, zone: string) {
  const format = (ms: number, day: boolean) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      ...(day ? { weekday: "short", month: "short", day: "numeric" } : {}),
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "shortOffset",
    }).format(ms);
  return (
    format(span.start, true) +
    " – " +
    format(span.end, stamp(span.start, zone).slice(0, 10) !== stamp(span.end, zone).slice(0, 10))
  );
}
export default function FindTime({ s, go }: Props) {
  const { query } = useSocial();
  const d = query.data;
  return (
    <div className="finder">
      <div className="findHero">
        <Landscape />
        <span className="kicker">Welcome, {s.name}</span>
        <h1 tabIndex={-1}>Find Time</h1>
        <p>Compare schedules and pick a time together.</p>
      </div>
      {d && !query.isError ? (
        <Planner key={d.actor.id + d.revision + s.version} d={d} zone={s.timezone ?? "UTC"} />
      ) : (
        <p role="status">
          {query.isError ? "Couldn’t load your demo. Reload to try again." : "Loading friends…"}
        </p>
      )}
      <footer>
        <button type="button" className="outline" onClick={() => go("/calendar")}>
          <CalendarDays size={17} />
          Open calendar
        </button>
        {s.school === "cegep" && (
          <button type="button" className="outline" onClick={() => go("/academics")}>
            Set up classes
          </button>
        )}
        <button type="button" className="text" onClick={() => go("/profile/edit")}>
          Edit profile
        </button>
      </footer>
    </div>
  );
}

function Planner({ d, zone }: { d: SocialView; zone: string }) {
  const friends = d.friends.filter((f) => f.sharesWithMe);
  const [ids, setIds] = useState<string[]>([]);
  const [group, setGroup] = useState("");
  const [start, setStart] = useState(() => today(zone));
  const [end, setEnd] = useState(() => add(start, 6));
  const [duration, setDuration] = useState("60");
  const [weekdays, setDays] = useState([1, 2, 3, 4, 5, 6, 7]);
  const [from, setFrom] = useState("09:00"),
    [to, setTo] = useState("17:00");
  const [hours, setHours] = useState(true),
    [flex, setFlex] = useState(false);
  const [result, setResult] = useState<Report>();
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft>();
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const reset = useCallback(() => {
    pending.current?.abort();
    setBusy(false);
    setResult(undefined);
    setError("");
  }, []);
  useEffect(() => {
    const changed = () => {
      reset();
      setDraft(undefined);
    };
    const channels = ["yf-calendar", "yf-social"].map((n) => new BroadcastChannel(n));
    for (const channel of channels) channel.onmessage = changed;
    window.addEventListener("offline", changed);
    window.addEventListener("focus", reset);
    document.addEventListener("visibilitychange", reset);
    return () => {
      pending.current?.abort();
      for (const channel of channels) channel.close();
      window.removeEventListener("offline", changed);
      window.removeEventListener("focus", reset);
      document.removeEventListener("visibilitychange", reset);
    };
  }, [reset]);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => {
      setResult(undefined);
      setError("Results expired. Check again for current times.");
    }, 120000);
    return () => clearTimeout(timer);
  }, [result]);
  function plan(r?: Report, slot?: Span) {
    reset();
    setDraft({
      schemaVersion: 1,
      source: r ? "find-time" : "manual",
      participantIds: r?.ids ?? [],
      start: slot?.start ?? null,
      end: slot?.end ?? null,
      zone,
      title: "",
      place: "",
      description: "",
      comparisonCheckedAt: r?.checkedAt ?? null,
    });
  }
  async function check(slot?: Span) {
    reset();
    if (!group && !ids.length) return setError("Choose a friend or group to compare.");
    const controller = new AbortController();
    pending.current = controller;
    let valid = false;
    try {
      const q = comparison.parse({
        schemaVersion: 1,
        revision: d.revision,
        range: { start, end: add(end, 1), zone },
        selection: group ? { groupId: group } : { participantIds: ids },
        duration: Number(duration),
        mode: flex ? "flexible" : "strict",
        hours: hours ? { from, to } : null,
        weekdays,
      });
      allowedHours(q, Date.now());
      valid = true;
      setBusy(true);
      if (!navigator.onLine) throw Error();
      const r = await compare(q, controller.signal);
      if (controller.signal.aborted) return;
      if (
        slot &&
        r.complete &&
        r.slots.some(
          (x) =>
            x.start === slot.start &&
            x.end === slot.end &&
            x.states.join() === result?.slots.find((y) => y.start === slot.start)?.states.join(),
        ) &&
        r.ids.join() === result?.ids.join()
      )
        return plan(r, slot);
      setResult(r);
      if (slot) setError("That time changed. Review the latest results.");
    } catch {
      if (!controller.signal.aborted)
        setError(
          valid
            ? "Couldn’t check availability. Try a shorter range or check your connection."
            : "Choose 1–31 days, at least one weekday and valid hours. Avoid skipped or repeated clock times.",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  const name = (id: string) => friends.find((f) => f.id === id)?.name ?? "Friend";
  return (
    <div className="findGrid">
      <form
        onChange={reset}
        onSubmit={(e) => {
          e.preventDefault();
          void check();
        }}
      >
        <h2>Who’s joining?</h2>
        <p>
          Your calendar + fictional friends of {d.actor.name}. Only shared demo schedules are
          included.
        </p>
        <label>
          Compare with
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">Individual friends</option>
            {d.groups
              .filter((g) => !g.invited && !g.restricted)
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
          </select>
        </label>
        {!group && (
          <div className="findChecks">
            {friends.length ? (
              friends.map((f) => (
                <label key={f.id}>
                  <input
                    type="checkbox"
                    checked={ids.includes(f.id)}
                    onChange={() => setIds(toggle(ids, f.id))}
                  />
                  {f.name}
                </label>
              ))
            ) : (
              <p>No shared schedules yet. Manage demo sharing in Friends.</p>
            )}
          </div>
        )}
        <div className="findPair">
          <label>
            First day
            <input required type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label>
            Last day
            <input required type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
        <label>
          Duration (minutes)
          <input
            required
            type="number"
            min="15"
            max="720"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          />
        </label>
        <div className="findChecks">
          <label>
            <input type="checkbox" checked={hours} onChange={() => setHours(!hours)} />
            Limit daily hours
          </label>
        </div>
        {hours && (
          <div className="findPair">
            <label>
              From
              <input type="time" required value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label>
              Until
              <input type="time" required value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>
        )}
        <details>
          <summary>Weekdays &amp; tentative times</summary>
          <div className="findChecks">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day, i) => (
              <label key={day}>
                <input
                  type="checkbox"
                  checked={weekdays.includes(i + 1)}
                  onChange={() => setDays(toggle(weekdays, i + 1))}
                />
                {day}
              </label>
            ))}
            <label>
              <input type="checkbox" checked={flex} onChange={() => setFlex(!flex)} />
              Include tentative alternatives
            </label>
          </div>
        </details>
        <button type="submit" className="primary" disabled={busy}>
          <Search size={18} />
          {busy ? "Checking…" : result ? "Refresh times" : "Check availability"}
        </button>
      </form>
      <section className="findResults" aria-label="Comparison results">
        <div className="findHead">
          <h2>Suggested times</h2>
          <button type="button" className="outline" onClick={() => plan()}>
            <PenLine size={16} />
            Plan manually
          </button>
        </div>
        <p>
          {zone} · {flex ? "Flexible" : "Strict"} · {duration} min
        </p>
        <div role="status">
          {error ||
            (busy
              ? "Checking schedules…"
              : result && !result.complete
                ? "Comparison unavailable. Check sharing or choose another selection."
                : result
                  ? "Checked " +
                    new Date(result.checkedAt).toLocaleTimeString() +
                    " · Availability can change."
                  : "")}
        </div>
        {!result && !busy && !error && (
          <div className="findEmpty">
            <Clock3 size={50} strokeWidth={1.4} />
            <h3>Start with a friend or group</h3>
            <p>
              Choose who to compare and check availability. Times when everyone is free for the
              whole meeting appear first.
            </p>
          </div>
        )}
        {result?.complete && (
          <>
            {!result.windows.length && (
              <p>No common free time fits. Try a shorter meeting or plan manually.</p>
            )}
            {result.slots.map((slot, i) => {
              const n = slot.states.filter((x) => x === "Free").length;
              return (
                <article key={slot.start}>
                  <strong>
                    {n === slot.states.length
                      ? "Everyone free"
                      : n + " of " + slot.states.length + " free"}
                  </strong>
                  <h3>{label(slot, zone)}</h3>
                  <p>
                    {slot.states
                      .map((x, j) => (j ? name(result.ids[j - 1]) : "You") + " · " + x)
                      .join(" / ")}
                  </p>
                  <button
                    type="button"
                    className="text"
                    aria-label={"Preview time " + (i + 1)}
                    onClick={() => check(slot)}
                  >
                    Preview draft →
                  </button>
                </article>
              );
            })}
            {result.limited && <p>Showing a selection of times. Narrow the dates to see more.</p>}
            {!!result.windows.length && (
              <details>
                <summary>Common free windows</summary>
                {result.windows.map((w) => (
                  <p key={w.start}>{label(w, zone)}</p>
                ))}
              </details>
            )}
          </>
        )}
      </section>
      {draft && <Preview initial={draft} friends={friends} close={() => setDraft(undefined)} />}
    </div>
  );
}

function Preview({
  initial,
  friends,
  close,
}: {
  initial: Draft;
  friends: SocialView["friends"];
  close: () => void;
}) {
  const [item, set] = useState(initial);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="draftHeading" onCancel={close}>
      <h2 id="draftHeading">Unsaved draft</h2>
      <p>Planning preview only. Nothing will be saved or sent.</p>
      <label>
        Title
        <input value={item.title} onChange={(e) => set({ ...item, title: e.target.value })} />
      </label>
      <p>
        {item.zone} ·{" "}
        {item.comparisonCheckedAt
          ? "Based on an earlier check. Changes aren’t rechecked."
          : "Manual plan"}
      </p>
      {(["start", "end"] as const).map((k) => {
        const value = item[k];
        return (
          <label key={k}>
            {k === "start" ? "Start" : "End"} {value !== null && inZone(value, item.zone).offset}
            <input
              type="datetime-local"
              defaultValue={value === null ? "" : stamp(value, item.zone)}
              onChange={(e) => {
                const [d, t] = e.target.value.split("T");
                try {
                  set({ ...item, [k]: wall(d, t, item.zone, "ask") });
                } catch {
                  set({ ...item, [k]: null });
                }
              }}
            />
          </label>
        );
      })}
      {(item.start === null || item.end === null || item.start >= item.end) && (
        <p>Choose valid, unambiguous times with the end after the start.</p>
      )}
      <div className="findChecks">
        {friends.map((f) => (
          <label key={f.id}>
            <input
              type="checkbox"
              checked={item.participantIds.includes(f.id)}
              onChange={() => set({ ...item, participantIds: toggle(item.participantIds, f.id) })}
            />
            {f.name}
          </label>
        ))}
      </div>
      <label>
        Place
        <input value={item.place} onChange={(e) => set({ ...item, place: e.target.value })} />
      </label>
      <label>
        Description
        <textarea
          value={item.description}
          onChange={(e) => set({ ...item, description: e.target.value })}
        />
      </label>
      <button type="button" className="outline" onClick={close}>
        Discard draft
      </button>
    </dialog>
  );
}
