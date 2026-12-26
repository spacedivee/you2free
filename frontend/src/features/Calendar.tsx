import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Repeat2 } from "lucide-react";
import { useEffect, useState } from "react";
import {
  add,
  categories,
  date,
  inZone,
  midnight,
  overlaps,
  type RecordItem,
  type Slot,
  type Span,
  today,
} from "../../../shared/calendar";
import { useOnline } from "../lib/cache";
import { local } from "../lib/preview";
import { loadCalendar } from "../lib/schedule";
import { ClassOccurrence } from "./ClassOccurrence";
import { Editor, type Selection } from "./Editor";
import "./calendar.css";

const views = ["Day", "Week", "Month", "Agenda"] as const;
type View = (typeof views)[number];
const monday = (d: string) => add(d, 1 - date(d).dayOfWeek);
const label = (d: string, opts: Intl.DateTimeFormatOptions) =>
  date(d).toLocaleString("en-US", opts);
const time = (ms: number, z: string) =>
  inZone(ms, z).toPlainTime().toString({ smallestUnit: "minute" });
const token = (s: Slot) => s.id + s.key;
export const categoryName = (s: string) => s.replace(".", " · ");
function lanes(slots: Slot[]) {
  const rows: { slot: Slot; lane: number; total: number }[] = [];
  let ends: number[] = [],
    first = 0;
  for (const slot of slots) {
    if (ends.every((t) => t <= slot.start)) {
      first = rows.length;
      ends = [];
    }
    let lane = ends.findIndex((t) => t <= slot.start);
    if (lane === -1) lane = ends.length;
    ends[lane] = slot.end;
    rows.push({ slot, lane, total: ends.length });
    if (lane === ends.length - 1)
      for (let i = first; i < rows.length; i++) rows[i].total = ends.length;
  }
  return rows;
}
export default function Calendar({
  zone,
  dirty,
  go,
}: {
  go: (path: string) => void;
  zone: string;
  dirty: { current: boolean };
}) {
  const now = today(zone);
  const requested = new URLSearchParams(location.search).get("date");
  const firstDay =
    requested &&
    /^\d{4}-\d{2}-\d{2}$/.test(requested) &&
    requested >= "1901" &&
    requested < "2200" &&
    !Number.isNaN(Date.parse(requested)) &&
    new Date(requested).toISOString().startsWith(requested)
      ? requested
      : now;
  const [selected, select] = useState(firstDay);
  const [view, setView] = useState<View>(() =>
    window.innerWidth < 740 ? "Agenda" : requested ? "Week" : "Month",
  );
  const [filter, show] = useState("");
  const [editing, edit] = useState<Selection | undefined>(() =>
    new URLSearchParams(location.search).get("new") === "1" ? { day: selected } : undefined,
  );
  useEffect(() => {
    const begin = () => edit({ day: selected });
    window.addEventListener("yf-new-event", begin);
    return () => window.removeEventListener("yf-new-event", begin);
  }, [selected]);
  const client = useQueryClient();
  const online = useOnline() || !local;
  const month = selected.slice(0, 7) + "-01";
  const start = view === "Month" ? monday(month) : view === "Week" ? monday(selected) : selected;
  const length = view === "Day" ? 1 : view === "Week" ? 7 : view === "Month" ? 42 : 14;
  const dates = Array.from({ length }, (_, i) => add(start, i));
  const r = { start, end: add(start, length), zone };
  const q = useQuery({
    queryKey: ["calendar", r],
    queryFn: ({ signal }) => loadCalendar(r, signal),
    staleTime: 0,
    retry: false,
    networkMode: local ? "online" : "always",
  });
  useEffect(() => {
    if (!local) return;
    const channel = new BroadcastChannel("yf-calendar");
    channel.onmessage = () => void client.invalidateQueries({ queryKey: ["calendar"] });
    return () => channel.close();
  }, [client]);
  const data = online && !q.isError ? q.data : undefined;
  const records = new Map(data?.records.map((x) => [x.id, x]));
  const items = data?.slots.filter((s) => s.item.category.startsWith(filter)) ?? [];
  function navigate(n: number) {
    select(
      view === "Month" ? date(selected).add({ months: n }).toString() : add(selected, n * length),
    );
  }
  function day(d: string) {
    select(d);
    setView("Day");
  }
  function open(s: Slot) {
    if (s.id.startsWith("shared:")) return go("/events");
    edit({ record: records.get(s.id), slot: s, day: selected });
  }
  function segment(s: Span, b: Span) {
    return (
      time(Math.max(s.start, b.start), zone) + "–" + (s.end >= b.end ? "24:00" : time(s.end, zone))
    );
  }
  function renderDay(d: string) {
    const bounds = { start: midnight(d, zone), end: midnight(add(d, 1), zone) };
    const list = items.filter((s) =>
      s.item.from ? overlaps(s, bounds) : s.item.start <= d && d < s.item.end,
    );
    const title = label(d, { weekday: "short", month: "short", day: "numeric" });
    const entry = (s: Slot, compact = false) => {
      const hours = s.item.from ? segment(s, bounds) : "All day";
      const name =
        hours + " " + s.item.title + " · " + categoryName(s.item.category) + " · " + s.item.status;
      return (
        <button
          type="button"
          key={token(s)}
          title={name}
          aria-label={
            s.id.startsWith("class:") ? name + " · " + s.item.notes + " " + s.item.location : name
          }
          data-group={s.item.category.split(".")[0]}
          className="event-chip"
          onClick={() => open(s)}
        >
          <span>{hours}</span> {s.id.startsWith("shared:") && <small>Shared · </small>}
          <strong>{s.item.title}</strong>
          {s.id.startsWith("class:") && (
            <small>
              {s.item.notes} · {s.item.location}
            </small>
          )}
          {!compact && (
            <small>
              {categoryName(s.item.category)} · {s.item.status}
              {records.get(s.id)?.base.rule && " · Repeats"}
            </small>
          )}
        </button>
      );
    };
    if (view === "Month")
      return (
        <div key={d} className="month-cell" data-outside={d.slice(0, 7) !== month.slice(0, 7)}>
          <button
            className="date-number"
            type="button"
            aria-label={title}
            aria-current={now === d ? "date" : undefined}
            onClick={() => day(d)}
          >
            {date(d).day}
          </button>
          {list.slice(0, 2).map((s) => entry(s, true))}
          {list.length > 2 && (
            <button type="button" className="more" onClick={() => day(d)}>
              +{list.length - 2} more
            </button>
          )}
        </div>
      );
    const coverage = data?.availability?.filter((s) => overlaps(s, bounds));
    if (view === "Agenda")
      return list.length ? (
        <section key={d} className="agenda-day">
          <h2>{title}</h2>
          <div>{list.map((s) => entry(s))}</div>
        </section>
      ) : null;
    const scale = 100 / (bounds.end - bounds.start);
    const timed = list.filter((s) => s.item.from);
    return (
      <div key={d} className="day-column">
        <button type="button" className="day-link" onClick={() => day(d)}>
          {title}
        </button>
        <div className="all-day">{list.filter((s) => !s.item.from).map((s) => entry(s, true))}</div>
        {view === "Day" && (
          <section className="availability">
            <h2>Your availability</h2>
            <p>Includes hidden categories · {zone}</p>
            <div>
              {coverage?.map((s) => (
                <span key={s.start} data-status={s.status}>
                  {segment(s, bounds)} · {s.status}
                </span>
              ))}
            </div>
          </section>
        )}
        <div className="timeline">
          {Array.from(
            { length: Math.ceil((bounds.end - bounds.start) / 3600000) },
            (_, i) => i,
          ).map((i) => {
            const instant = bounds.start + i * 3600000;
            if (instant >= bounds.end) return null;
            return (
              <span key={i} style={{ top: (instant - bounds.start) * scale + "%" }}>
                {time(instant, zone)}
                {bounds.end - bounds.start > 86400000 && (
                  <small> {inZone(instant, zone).offset}</small>
                )}
              </span>
            );
          })}
          {lanes(timed).map(({ slot, lane, total }) => (
            <div
              className="block"
              key={token(slot)}
              style={{
                top: (Math.max(slot.start, bounds.start) - bounds.start) * scale + "%",
                height:
                  (Math.min(slot.end, bounds.end) - Math.max(slot.start, bounds.start)) * scale +
                  "%",
                left: (100 * lane) / total + "%",
                width: 100 / total + "%",
              }}
            >
              {entry(slot, true)}
            </div>
          ))}
        </div>
        {view === "Day" && (
          <>
            <h2>Day’s events</h2>
            {list.map((s) => entry(s))}
          </>
        )}
      </div>
    );
  }
  const exceptions =
    data?.records.filter((x) => !x.id.startsWith("class:") && Object.keys(x.exceptions).length) ??
    [];
  return (
    <div className="calendar">
      <div className="cal-flex">
        <div>
          <h1 tabIndex={-1}>Calendar</h1>
          <p>{zone.replaceAll("_", " ")} · Private</p>
        </div>
        <button
          type="button"
          className="primary"
          disabled={!data}
          onClick={() => edit({ day: selected })}
        >
          <Plus size={18} />
          New event
        </button>
      </div>
      <div className="cal-flex tools">
        <div className="cal-nav">
          <button type="button" aria-label="Previous" onClick={() => navigate(-1)}>
            <ChevronLeft />
          </button>
          <h2 aria-live="polite">{label(selected, { month: "long", year: "numeric" })}</h2>
          <button type="button" aria-label="Next" onClick={() => navigate(1)}>
            <ChevronRight />
          </button>
          <button type="button" onClick={() => select(now)}>
            Today
          </button>
        </div>
        <div className="view-switch">
          {views.map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="cal-flex filters">
        <label>
          <CalendarDays size={17} />
          <input
            type="date"
            aria-label="Selected date"
            value={selected}
            onChange={(e) => {
              if (
                e.target.value &&
                Number.isFinite(e.target.valueAsNumber) &&
                e.target.value >= "1901" &&
                e.target.value < "2200"
              )
                select(e.target.value);
            }}
          />
        </label>
        <select
          aria-label="Filter categories"
          value={filter}
          onChange={(e) => show(e.target.value)}
        >
          <option value="">All categories</option>
          {["academic", "social", "personal"].map((g) => (
            <optgroup label={g} key={g}>
              <option value={g}>All {g}</option>
              {categories
                .filter((x) => x.startsWith(g))
                .map((x) => (
                  <option key={x} value={x}>
                    {categoryName(x)}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <span>
          {view === "Agenda" ? "14 days · " : ""}
          {data ? items.length + " events" : ""}
        </span>
      </div>
      {!data ? (
        <p role="status">
          {!online
            ? "Offline. Availability unknown."
            : q.isError
              ? "Calendar unavailable. Try a shorter range."
              : "Loading calendar…"}
          {q.isError && (
            <button type="button" className="text" onClick={() => q.refetch()}>
              Retry
            </button>
          )}
        </p>
      ) : (
        <>
          {data.warnings.length > 0 && (
            <p role="alert">
              Some local times were skipped. Availability unknown. {data.warnings.join(", ")}
            </p>
          )}
          {q.isFetching && <p role="status">Refreshing…</p>}
          <div className="cal-scroll">
            <div className={view.toLowerCase()}>
              {view === "Month" &&
                ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <b key={d}>{d}</b>)}
              {dates.map(renderDay)}
            </div>
          </div>
          {!items.length && (
            <p className="empty">No {filter ? "matching " : ""}events in this range.</p>
          )}
          {!!exceptions.length && (
            <details>
              <summary>
                <Repeat2 size={16} /> Series exceptions
              </summary>
              {exceptions.map((x) => (
                <Exceptions key={x.id} record={x} edit={edit} />
              ))}
            </details>
          )}
        </>
      )}
      {editing?.slot && editing.record?.id.startsWith("class:") ? (
        <ClassOccurrence
          slot={editing.slot}
          version={editing.record.version}
          go={go}
          close={() => edit(undefined)}
          dirty={dirty}
        />
      ) : (
        editing && (
          <Editor
            selection={editing}
            changed={dirty}
            zone={zone}
            close={(d) => {
              edit(undefined);
              dirty.current = false;
              requestAnimationFrame(() => {
                if (document.activeElement === document.body)
                  document
                    .querySelector<HTMLElement>(".calendar h1")
                    ?.focus({ preventScroll: true });
              });
              if (d) {
                select(d);
                show("");
                client.invalidateQueries({ queryKey: ["calendar"] });
                if (local) {
                  const ch = new BroadcastChannel("yf-calendar");
                  ch.postMessage("refresh");
                  ch.close();
                }
              }
            }}
          />
        )
      )}
    </div>
  );
}
function Exceptions({ record, edit }: { record: RecordItem; edit: (s: Selection) => void }) {
  return (
    <div>
      {Object.entries(record.exceptions).map(([key, patch]) => (
        <button
          type="button"
          className="text"
          key={key}
          onClick={() => edit({ record, day: key, original: key })}
        >
          {record.base.title} · {key} · {patch ? "Changed" : "Cancelled"}
        </button>
      ))}
    </div>
  );
}
