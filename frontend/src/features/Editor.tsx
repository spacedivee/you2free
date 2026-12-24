import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  add,
  at,
  type Change,
  categories,
  date,
  days,
  type Entry,
  overlaps,
  type RecordItem,
  resolveCalendar,
  type Slot,
  update,
  validate,
} from "../../../shared/calendar";
import { ApiError } from "../lib/api";
import { commitCalendar, loadCalendar } from "../lib/schedule";
export type Selection = { day: string; record?: RecordItem; slot?: Slot; original?: string };
function blank(start: string, zone: string): Entry {
  return {
    title: "",
    notes: "",
    location: "",
    zone,
    start,
    end: start,
    from: "09:00",
    to: "10:00",
    rule: null,
    category: "personal.other",
    status: "Busy",
    startFold: "ask",
    endFold: "ask",
  };
}
export function Editor({
  selection,
  changed,
  zone,
  close,
}: {
  selection: Selection;
  changed: { current: boolean };
  zone: string;
  close: (date?: string) => void;
}) {
  const { record, slot, day, original } = selection;
  const id = useRef(record?.id ?? crypto.randomUUID()).current;
  const single = record?.base.rule ? (original ?? slot?.key) : null;
  const instance =
    slot?.item ??
    (record && original
      ? { ...at(record.base, original), ...record.exceptions[original] }
      : undefined);
  const [key, scope] = useState(single ?? null);
  const [e, set] = useState(instance ?? record?.base ?? blank(day, zone));
  const [error, warn] = useState("");
  const [conflicts, preview] = useState("");
  const [busy, wait] = useState(false);

  const dialog = useRef<HTMLDialogElement>(null);
  const r = e.rule;
  const all = e.from === null;
  function patch(fields: Partial<Entry>) {
    changed.current = true;
    set({ ...e, ...fields });
    warn("");
  }
  function discard() {
    return !busy && (!changed.current || confirm("Discard your unsaved event changes?"));
  }
  useEffect(() => {
    const d = dialog.current;
    d?.showModal();

    return () => {
      d?.close();
    };
  }, []);
  useEffect(() => {
    preview("");
    try {
      validate(e);
    } catch {
      return;
    }
    if (e.status === "Free") return;
    const ctrl = new AbortController();
    preview("Checking for conflicts…");
    const handle = setTimeout(async () => {
      const range = {
        start: e.start,
        end: add(e.start, r ? 31 : days(e.start, e.end) + 1),
        zone: e.zone,
      };
      try {
        const data = await loadCalendar(range, ctrl.signal);
        const item = update(record, {
          action: "save",
          value: e,
          id,
          key,
          version: record?.version ?? 0,
        });
        if (!item) return;
        const proposed = resolveCalendar([item], range, 0);
        if (!data.availability || !proposed.availability) throw Error();
        const hits = data.slots.filter(
          (s) =>
            s.item.status !== "Free" &&
            (s.id !== id || (key && key !== s.key)) &&
            proposed.slots.some(
              (p) => (!key || p.key === key) && p.item.status !== "Free" && overlaps(s, p),
            ),
        );
        const note = r ? " · First 31 days" : "";
        if (!ctrl.signal.aborted)
          preview(
            hits.length
              ? "Overlap with " +
                  hits
                    .slice(0, 3)
                    .map(
                      (s) =>
                        s.item.title +
                        " (" +
                        s.item.status +
                        ", " +
                        s.item.start +
                        " " +
                        (s.item.from ? s.item.from + " " + s.item.zone : "all day") +
                        ")",
                    )
                    .join(", ") +
                  note
              : "No conflicts found" + note,
          );
      } catch {
        if (!ctrl.signal.aborted) preview("Conflict check unavailable. You can still save.");
      }
    }, 280);
    return () => {
      clearTimeout(handle);
      ctrl.abort();
    };
  }, [e, id, key, record, r]);
  async function submit(action: Change["action"]) {
    if (busy) return;
    if (
      action === "remove" &&
      !confirm(
        key
          ? "Cancel just this occurrence?"
          : record?.base.rule
            ? "Delete the entire series and all its exceptions?"
            : "Delete this event?",
      )
    )
      return;
    const input: Change = {
      id,
      key,
      action,
      version: record?.version ?? 0,
      value: action === "save" ? e : null,
    };
    try {
      update(record, input);
    } catch (err) {
      warn(String(err).replace("Error: ", ""));
      return;
    }
    wait(true);
    try {
      await commitCalendar(input);
      changed.current = false;
      close(action === "save" ? e.start : day);
    } catch (err) {
      wait(false);
      warn(
        err instanceof ApiError && [412, 409].includes(err.status)
          ? "This event changed. Close and reopen the latest version before editing."
          : "Couldn’t confirm this change. Check the calendar or retry.",
      );
    }
  }
  function field(side: "start" | "end") {
    const time = side === "start" ? "from" : "to";
    const fold = side === "start" ? "startFold" : "endFold";
    const title = side === "start" ? "Start" : "End";
    return (
      <div className="pair">
        <label>
          {title} date{all && side === "end" ? " (exclusive)" : ""}
          <input
            type="date"
            required
            value={e[side]}
            onChange={(ev) => {
              const d = ev.target.value;
              if (d && side === "start") {
                const span =
                  e.start && e.end ? Math.max(all ? 1 : 0, days(e.start, e.end)) : all ? 1 : 0;
                patch({ start: d, end: add(d, span) });
              } else patch({ [side]: d });
            }}
          />
        </label>
        {!all && (
          <label>
            {title} time
            <input
              type="time"
              required
              value={e[time] ?? ""}
              onChange={(ev) => patch({ [time]: ev.target.value })}
            />
          </label>
        )}
        {!all && error.includes("twice") && (
          <label>
            {title} clock
            <select value={e[fold]} onChange={(ev) => set({ ...e, [fold]: ev.target.value })}>
              <option value="ask">Choose offset</option>
              <option value="earlier">Earlier</option>
              <option value="later">Later</option>
            </select>
          </label>
        )}
      </div>
    );
  }
  const restore = key && record && key in record.exceptions;
  const overlap = conflicts.startsWith("Overlap");
  return (
    <dialog
      className="editor"
      ref={dialog}
      aria-labelledby="event-heading"
      onCancel={(ev) => {
        ev.preventDefault();
        if (discard()) close();
      }}
    >
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          void submit("save");
        }}
      >
        <div className="cal-flex">
          <h2 id="event-heading">{record ? "Edit event" : "New event"}</h2>
          <button
            aria-label="Close editor"
            className="bare"
            type="button"
            onClick={() => {
              if (discard()) close();
            }}
          >
            <X />
          </button>
        </div>
        <fieldset disabled={busy}>
          {single && record && instance && (
            <label>
              Apply changes to
              <select
                value={key ? "one" : "all"}
                onChange={(ev) => {
                  const one = ev.target.value === "one";
                  if (discard()) {
                    scope(one ? single : null);
                    set(one ? instance : record.base);
                    changed.current = false;
                    warn("");
                  }
                }}
              >
                <option value="one">This occurrence</option>
                <option value="all">Entire series</option>
              </select>
            </label>
          )}
          <label>
            Event title
            <input
              required
              maxLength={120}
              value={e.title}
              placeholder="What’s planned?"
              onChange={(ev) => patch({ title: ev.target.value })}
            />
          </label>
          <div className="pair">
            <label>
              Category
              <select
                value={e.category}
                onChange={(ev) => patch({ category: ev.target.value as Entry["category"] })}
              >
                {categories.map((c) => (
                  <option value={c} key={c}>
                    {c.replace(".", " · ")}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Show as
              <select
                value={e.status}
                onChange={(ev) => patch({ status: ev.target.value as Entry["status"] })}
              >
                {["Busy", "Tentative", "Free"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={all}
              onChange={() =>
                patch(
                  all
                    ? { from: "09:00", to: "10:00", end: e.start }
                    : { from: null, to: null, end: add(e.start || day, 1) },
                )
              }
            />
            All day
          </label>
          {field("start")}
          {field("end")}
          <div className="pair">
            <label>
              Time zone
              <select value={e.zone} onChange={(ev) => patch({ zone: ev.target.value })}>
                {Array.from(
                  new Set([zone, "UTC", e.zone, ...Intl.supportedValuesOf("timeZone")]),
                ).map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </select>
            </label>
            {!key && (
              <label>
                Repeat
                <select
                  value={r?.freq ?? ""}
                  onChange={(ev) => {
                    const freq = ev.target.value as NonNullable<Entry["rule"]>["freq"];
                    patch({
                      rule: freq
                        ? {
                            freq,
                            interval: 1,
                            count: null,
                            until: null,
                            weekdays: freq === "weekly" ? [date(e.start || day).dayOfWeek] : [],
                          }
                        : null,
                    });
                  }}
                >
                  <option value="">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </label>
            )}
          </div>
          {r && (
            <>
              {r.freq === "weekly" && (
                <div className="weekdays">
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
                    <button
                      type="button"
                      key={d}
                      aria-pressed={r.weekdays.includes(i + 1)}
                      onClick={() =>
                        patch({
                          rule: {
                            ...r,
                            weekdays: r.weekdays.includes(i + 1)
                              ? r.weekdays.filter((x) => x !== i + 1)
                              : [...r.weekdays, i + 1],
                          },
                        })
                      }
                    >
                      {d}
                    </button>
                  ))}
                </div>
              )}
              <div className="pair">
                <label>
                  Every ({r.freq === "weekly" ? "weeks" : r.freq === "daily" ? "days" : "months"})
                  <input
                    type="number"
                    required
                    min={1}
                    max={52}
                    value={r.interval || ""}
                    onChange={(ev) => patch({ rule: { ...r, interval: Number(ev.target.value) } })}
                  />
                </label>
                <label>
                  Ends
                  <select
                    value={r.count !== null ? "count" : r.until !== null ? "until" : "never"}
                    onChange={(ev) =>
                      patch({
                        rule: {
                          ...r,
                          count: ev.target.value === "count" ? 10 : null,
                          until: ev.target.value === "until" ? add(e.start || day, 30) : null,
                        },
                      })
                    }
                  >
                    <option value="never">Never</option>
                    <option value="until">On date</option>
                    <option value="count">After count</option>
                  </select>
                </label>
              </div>
              {r.until !== null && (
                <label>
                  Last date
                  <input
                    required
                    type="date"
                    value={r.until}
                    onChange={(ev) => patch({ rule: { ...r, until: ev.target.value } })}
                  />
                </label>
              )}
              {r.count !== null && (
                <label>
                  Occurrences
                  <input
                    required
                    type="number"
                    min={1}
                    max={1000}
                    value={r.count || ""}
                    onChange={(ev) => patch({ rule: { ...r, count: Number(ev.target.value) } })}
                  />
                </label>
              )}
            </>
          )}
          <label>
            Location
            <input
              maxLength={200}
              value={e.location}
              onChange={(ev) => patch({ location: ev.target.value })}
            />
          </label>
          <label>
            Notes
            <textarea
              maxLength={2000}
              value={e.notes}
              onChange={(ev) => patch({ notes: ev.target.value })}
            />
          </label>
          {conflicts && (
            <p role="status" className={overlap ? "warning" : ""}>
              {conflicts}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="cal-flex">
            {record && (
              <button type="button" className="bare danger" onClick={() => submit("remove")}>
                {key ? "Cancel occurrence" : record.base.rule ? "Delete series" : "Delete event"}
              </button>
            )}
            {restore && (
              <button type="button" className="text" onClick={() => submit("restore")}>
                Restore occurrence
              </button>
            )}
            <button type="submit" className="primary">
              {busy ? "Saving…" : overlap ? "Save anyway" : "Save event"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
