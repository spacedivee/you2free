import { BookOpen, CalendarDays, ChevronRight, GraduationCap, Plus } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  type Academic,
  anchor,
  type Course,
  type Meeting,
  projectAcademic,
  rollover,
  stateOf,
  type Term,
  termName,
  validateTerm,
  zoneOf,
} from "../../../shared/academic";
import { add, date, overlaps, resolveCalendar, today } from "../../../shared/calendar";
import { campus } from "../../../shared/catalog";
import { School } from "../components/School";
import { useAcademic } from "../lib/academic";
import { publicApp } from "../lib/api";
import { Scan } from "./Scan";
import "./calendar.css";
import "./academics.css";

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const uid = () => crypto.randomUUID();
function newMeeting(t: Term): Meeting {
  return {
    id: uid(),
    weekday: 1,
    kind: "Lecture",
    location: "Campus",
    room: "",
    from: "09:00",
    to: "10:00",
    interval: 1,
    start: t.start,
    end: t.end,
    changes: {},
  };
}
type Draft = { snapshot: Academic; term: Term; index: number; course?: Course };
function preview(t: Term, c: Course) {
  try {
    const term = { ...t, confirmed: true, courses: [...t.courses.filter((x) => x.id !== c.id), c] };
    validateTerm(term);
    const start = anchor(c.meetings[0]);
    const r = { start, end: add(start, 7), zone: zoneOf(t) };
    const records = projectAcademic({ terms: [term], version: 1, catalog: "qc-preview-1" }, r);
    const { slots } = resolveCalendar(records, r, 1);
    const sample = slots.filter((s) => c.meetings.some((m) => s.id === "class:" + m.id));
    return (
      <div className="sample">
        <b>Sample week from {start}</b>
        {sample.map((s) => (
          <p key={s.id + s.key}>
            {s.item.start} · {s.item.from}–{s.item.to}{" "}
            {slots.some((x) => x !== s && overlaps(x, s)) && " · Overlap"}
          </p>
        ))}
        <small>
          Overlaps in this week are advisory. Check Calendar for other dates and personal events.
        </small>
      </div>
    );
  } catch {
    return null;
  }
}
export default function Academics({
  initial,
  go,
  dirty,
}: {
  initial: string | null;
  go: (s: string) => void;
  dirty: { current: boolean };
}) {
  const { data, query, busy, message, save, notify } = useAcademic();
  const [selected, select] = useState("");
  const [draft, set] = useState<Draft>();
  const [adjust, setAdjust] = useState("");
  const [pattern, choose] = useState(0);
  const [successor, pick] = useState("");
  const [error, warn] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const opened = !!draft;
  useEffect(() => {
    const d = modal.current;
    if (opened) d?.showModal();
    return () => d?.close();
  }, [opened]);
  const t = data?.terms.find((x) => x.id === selected) ?? data?.terms.at(-1);
  const [intent, started] = useState(() =>
    publicApp ? new URLSearchParams(location.search).get("start") : null,
  );
  const beginSemester = useEffectEvent(() => create());
  const [creating, creatingNow] = useState(false);
  useEffect(() => {
    if (!data || !intent || draft) return;
    sessionStorage.removeItem("scheduleAction");
    history.replaceState(null, "", "/academics");
    if (!t) {
      if (!creating) {
        creatingNow(true);
        beginSemester();
      } else started(null);
      return;
    }
    const target = document.querySelector<HTMLElement>(
      intent === "classic"
        ? "[data-review-classic]"
        : intent === "scan"
          ? ".scan label"
          : "[data-new-class]",
    );
    if (target) {
      target.scrollIntoView({ block: "center" });
      if (intent === "manual" || intent === "classic") target.click();
      else target.querySelector("input")?.focus();
    }
    started(null);
  }, [data, intent, draft, t, creating]);
  function begin(d: Draft) {
    notify("");
    warn("");
    set(d);
  }
  function cancel() {
    if (!busy && (!dirty.current || confirm("Discard your changes?"))) {
      dirty.current = false;
      set(undefined);
      notify("");
    }
  }
  if (!data)
    return (
      <div className="calendar" role="status">
        {query.isError ? (
          <button type="button" className="text" onClick={() => query.refetch()}>
            Retry loading classes
          </button>
        ) : (
          "Loading classes…"
        )}
      </div>
    );
  const board = data;
  function create() {
    if (!data) return;
    const start = today("America/Toronto"),
      month = date(start).month;
    begin({
      snapshot: data,
      index: -1,
      term: {
        id: uid(),
        campus: initial ?? "",
        start,
        end: add(start, 110),
        confirmed: false,
        season: month < 5 ? "Winter" : month < 8 ? "Summer" : "Fall",
        courses: [],
        adjustments: {},
        successor: null,
      },
    });
  }
  async function replace(term: Term, a = board) {
    const terms = a.terms.some((x) => x.id === term.id)
      ? a.terms.map((x) => (x.id === term.id ? term : x))
      : [...a.terms, term];
    if (await save({ ...a, terms })) {
      dirty.current = false;
      set(undefined);
      select(term.id);
      setAdjust("");
      pick("");
      return true;
    }
    return false;
  }
  function editor(d: Draft) {
    const { term, course: c } = d;
    function patch(fields: Partial<Term>) {
      dirty.current = true;
      set({ ...d, term: { ...term, ...fields } });
    }
    function change(fields: Partial<Course>) {
      if (c) {
        dirty.current = true;
        set({ ...d, course: { ...c, ...fields } });
      }
    }
    function row(i: number, fields: Partial<Meeting>) {
      if (c) change({ meetings: c.meetings.map((m, j) => (i === j ? { ...m, ...fields } : m)) });
    }
    async function submit() {
      const next = structuredClone(term);
      if (c) {
        if (d.index === -1) next.courses.push(c);
        else next.courses[d.index] = c;
      }
      try {
        validateTerm(next);
      } catch (e) {
        warn(String(e).replace("Error: ", ""));
        return;
      }
      if (
        d.index >= 0 &&
        c &&
        !confirm(
          "Apply changes to this class for the entire semester? Existing exceptions must still fit.",
        )
      )
        return;
      await replace(next, d.snapshot);
    }
    return (
      <dialog
        ref={modal}
        className="editor class-editor"
        aria-labelledby="class-title"
        onCancel={(e) => {
          e.preventDefault();
          cancel();
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="cal-flex">
            <h2 id="class-title">
              {c ? (d.index < 0 ? "Add class" : "Edit class") : "New semester"}
            </h2>
            <button type="button" className="bare" onClick={cancel}>
              Cancel
            </button>
          </div>
          <fieldset disabled={busy}>
            {!c ? (
              <>
                <School value={term.campus || null} choose={(v) => patch({ campus: v ?? "" })} />
                <label>
                  Term
                  <select
                    value={term.season}
                    onChange={(e) => patch({ season: e.target.value as Term["season"] })}
                  >
                    {["Winter", "Summer", "Fall"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <div className="pair">
                  <label>
                    First teaching day
                    <input
                      type="date"
                      required
                      value={term.start}
                      onChange={(e) => patch({ start: e.target.value })}
                    />
                  </label>
                  <label>
                    Last teaching day
                    <input
                      type="date"
                      required
                      value={term.end ? add(term.end, -1) : ""}
                      onChange={(e) => patch({ end: e.target.value ? add(e.target.value, 1) : "" })}
                    />
                  </label>
                </div>
                <small>
                  Check these dates against your school calendar. They define this semester and are
                  fixed after creation. A draft stays off your personal calendar until confirmed.
                </small>
              </>
            ) : (
              <>
                <p>
                  {termName(term)} · {campus(term.campus)?.display} · {zoneOf(term)}
                </p>
                <label>
                  Class name
                  <input
                    required
                    maxLength={100}
                    value={c.title}
                    onChange={(e) => change({ title: e.target.value })}
                    placeholder="e.g. Chemistry"
                  />
                </label>
                <div className="pair">
                  <label>
                    Course code (optional)
                    <input
                      maxLength={32}
                      value={c.code}
                      onChange={(e) => change({ code: e.target.value })}
                    />
                  </label>
                  <label>
                    Section (optional)
                    <input
                      maxLength={24}
                      value={c.section}
                      onChange={(e) => change({ section: e.target.value })}
                    />
                  </label>
                </div>
                {c.meetings.map((m, i) => (
                  <div className="meeting-form" key={m.id}>
                    <div className="cal-flex">
                      <b>Meeting {i + 1}</b>
                      {c.meetings.length > 1 && (
                        <button
                          type="button"
                          className="text"
                          onClick={() => {
                            if (confirm("Remove this pattern and its occurrence changes?"))
                              change({ meetings: c.meetings.filter((x) => x.id !== m.id) });
                          }}
                        >
                          Remove meeting
                        </button>
                      )}
                    </div>
                    <div className="pair">
                      <label>
                        Meeting type
                        <select
                          value={m.kind}
                          onChange={(e) => row(i, { kind: e.target.value as Meeting["kind"] })}
                        >
                          {["Lecture", "Lab", "Tutorial", "Other"].map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Weekday
                        <select
                          value={m.weekday}
                          onChange={(e) => row(i, { weekday: Number(e.target.value) })}
                        >
                          {weekdays.map((v, j) => (
                            <option key={v} value={j + 1}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="pair">
                      <label>
                        Start time
                        <input
                          type="time"
                          required
                          value={m.from}
                          onChange={(e) => row(i, { from: e.target.value })}
                        />
                      </label>
                      <label>
                        End time
                        <input
                          type="time"
                          required
                          value={m.to}
                          onChange={(e) => row(i, { to: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="pair">
                      <label>
                        Location type
                        <select
                          value={m.location}
                          onChange={(e) =>
                            row(i, { location: e.target.value as Meeting["location"], room: "" })
                          }
                        >
                          {["Campus", "Online", "Off campus", "Unknown"].map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                      {m.location === "Campus" && (
                        <label>
                          Room (optional)
                          <input
                            maxLength={80}
                            value={m.room}
                            placeholder="D-209"
                            onChange={(e) => row(i, { room: e.target.value })}
                          />
                        </label>
                      )}
                    </div>
                    <label>
                      Repeats
                      <select
                        value={m.interval}
                        onChange={(e) => row(i, { interval: Number(e.target.value) as 1 | 2 })}
                      >
                        <option value={1}>Every week</option>
                        <option value={2}>Every other week</option>
                      </select>
                    </label>
                    <details>
                      <summary>Meeting dates</summary>
                      <div className="pair">
                        <label>
                          From
                          <input
                            type="date"
                            value={m.start}
                            required
                            onChange={(e) => row(i, { start: e.target.value })}
                          />
                        </label>
                        <label>
                          Through
                          <input
                            type="date"
                            value={m.end ? add(m.end, -1) : ""}
                            required
                            onChange={(e) =>
                              row(i, { end: e.target.value ? add(e.target.value, 1) : "" })
                            }
                          />
                        </label>
                      </div>
                    </details>
                    <small>
                      {m.start && "First meeting " + anchor(m)} · {Object.keys(m.changes).length}{" "}
                      individual changes
                    </small>
                  </div>
                ))}
                <button
                  type="button"
                  className="outline"
                  disabled={c.meetings.length >= 8}
                  onClick={() => change({ meetings: [...c.meetings, newMeeting(term)] })}
                >
                  + Add meeting
                </button>
                {c.title && preview(term, c)}
              </>
            )}
            {(message || error) && <p role="alert">{message || error}</p>}
            <button className="primary" disabled={!term.campus} type="submit">
              {busy ? "Saving…" : c ? "Save class" : "Save draft"}
            </button>
          </fieldset>
        </form>
      </dialog>
    );
  }
  const state = t && stateOf(t);
  const locked = !!t?.successor;
  const options =
    t && state === "Ended"
      ? board.terms.filter((x) => x.start >= t.end && stateOf(x) === "Active")
      : [];
  const next = options.find((x) => x.id === successor);
  const plan = t && next ? rollover(t, next) : null;
  return (
    <div className="calendar academics">
      <div className="cal-flex">
        <div>
          <h1 tabIndex={-1}>My classes</h1>
          <p>
            Private CEGEP timetable{" "}
            {!publicApp && (
              <button type="button" className="text" onClick={() => go("/classmates")}>
                Classmates demo
              </button>
            )}
          </p>
        </div>
        <button type="button" className="primary" onClick={create}>
          <Plus size={17} />
          New semester
        </button>
      </div>
      {!t ? (
        <div className="study-empty">
          <GraduationCap size={52} />
          <h2>Start with a semester</h2>
          <p>
            Choose your campus and teaching dates. Scan a timetable image or add classes, then
            confirm the schedule to see them in Calendar.
          </p>
          <button type="button" className="outline" onClick={create}>
            Choose a school <ChevronRight size={16} />
          </button>
        </div>
      ) : (
        <>
          <div className="term-strip">
            {board.terms.map((x) => (
              <button
                type="button"
                key={x.id}
                aria-pressed={x.id === t.id}
                onClick={() => {
                  select(x.id);
                  setAdjust("");
                  pick("");
                  notify("");
                }}
              >
                {termName(x)} ·{" "}
                {campus(x.campus)?.label === "Main campus"
                  ? campus(x.campus)?.name
                  : campus(x.campus)?.label}
              </button>
            ))}
          </div>
          <section className="study-banner">
            <GraduationCap size={40} />
            <div>
              <strong>
                {termName(t)} · {state}
              </strong>
              <h2>{campus(t.campus)?.display}</h2>
              <p>
                {t.start} through {add(t.end, -1)} · {zoneOf(t)}
              </p>
            </div>
            {state === "Planned" && (
              <button
                type="button"
                className="outline"
                onClick={() => go("/calendar?date=" + t.start)}
              >
                View first week
              </button>
            )}
            {!locked && (
              <button
                type="button"
                className="outline"
                onClick={() => {
                  if (!t.confirmed) {
                    if (
                      confirm(
                        "Show this semester’s classes in Calendar and include them in your busy time?",
                      )
                    )
                      void replace({ ...t, confirmed: true });
                  } else if (state === "Planned") void replace({ ...t, confirmed: false });
                  else go("/calendar?date=" + (state === "Ended" ? t.start : today(zoneOf(t))));
                }}
              >
                {!t.confirmed
                  ? "Confirm semester"
                  : state === "Planned"
                    ? "Return to draft"
                    : "Open calendar"}
              </button>
            )}
          </section>
          {!locked && (
            <Scan key={t.id} term={t} dirty={dirty} busy={busy} save={(next) => replace(next)} />
          )}
          {!draft && message && <p role="alert">{message}</p>}
          <div className="cal-flex">
            <h2>Classes ({t.courses.length})</h2>
            {!locked && (
              <button
                type="button"
                className="outline"
                data-new-class
                onClick={() =>
                  begin({
                    snapshot: board,
                    term: t,
                    index: -1,
                    course: {
                      id: uid(),
                      title: "",
                      code: "",
                      section: "",
                      meetings: [newMeeting(t)],
                    },
                  })
                }
              >
                <Plus size={16} />
                Add class
              </button>
            )}
          </div>
          {!t.courses.length && (
            <p className="empty">No classes yet. Add a class with one or more weekly meetings.</p>
          )}
          <div className="courses">
            {t.courses.map((c, i) => (
              <article key={c.id}>
                <div className="cal-flex">
                  <BookOpen size={19} />
                  <h2>{c.title}</h2>
                  {!locked && (
                    <button
                      type="button"
                      className="text"
                      onClick={() => begin({ snapshot: board, term: t, index: i, course: c })}
                    >
                      Edit class
                    </button>
                  )}
                </div>
                <p>{[c.code, c.section && "Section " + c.section].filter(Boolean).join(" · ")}</p>
                {c.meetings.map((m) => (
                  <div className="meeting" key={m.id}>
                    <span>{weekdays[m.weekday - 1].slice(0, 3)}</span>
                    <div>
                      <b>
                        {m.from}–{m.to} · {m.kind}
                      </b>
                      <p>
                        {m.location === "Campus" ? m.room || "Room unknown" : m.location} ·{" "}
                        {m.interval === 1 ? "Weekly" : "Every other week"}
                      </p>
                      {Object.entries(m.changes).map(([d, x]) => (
                        <p key={d}>
                          {d} · {x ? "Changed" : "Cancelled"}{" "}
                          {!locked && (
                            <button
                              type="button"
                              className="text"
                              onClick={() => {
                                const copy = structuredClone(t);
                                const item = copy.courses[i].meetings.find((v) => v.id === m.id);
                                if (item) {
                                  delete item.changes[d];
                                  void replace(copy);
                                }
                              }}
                            >
                              Restore
                            </button>
                          )}
                        </p>
                      ))}
                    </div>
                  </div>
                ))}
                {!locked && (
                  <button
                    type="button"
                    className="bare danger"
                    onClick={() => {
                      if (
                        confirm(
                          "Remove " +
                            c.title +
                            " and all its class meetings and exceptions? Your personal events will stay.",
                        )
                      )
                        void replace({ ...t, courses: t.courses.filter((x) => x.id !== c.id) });
                    }}
                  >
                    Remove class
                  </button>
                )}
              </article>
            ))}
          </div>
          {!locked && (
            <details className="school-days">
              <summary>
                <CalendarDays size={18} />
                School day changes ({Object.keys(t.adjustments).length})
              </summary>
              <p>
                Enter holidays and substitute weekdays from your school calendar. Only this semester
                changes.
              </p>
              <div className="cal-flex">
                <label>
                  School date
                  <input
                    type="date"
                    value={adjust}
                    min={t.start}
                    max={add(t.end, -1)}
                    onChange={(e) => setAdjust(e.target.value)}
                  />
                </label>
                <label>
                  Schedule
                  <select value={pattern} onChange={(e) => choose(Number(e.target.value))}>
                    <option value={0}>No classes</option>
                    {weekdays.map((w, i) => (
                      <option key={w} value={i + 1}>
                        {w} timetable
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="outline"
                  disabled={!adjust || busy}
                  onClick={() =>
                    replace({ ...t, adjustments: { ...t.adjustments, [adjust]: pattern } })
                  }
                >
                  Apply change
                </button>
              </div>
              {Object.entries(t.adjustments)
                .sort()
                .map(([d, w]) => (
                  <p key={d}>
                    {d} · {w ? weekdays[w - 1] : "No classes"}{" "}
                    <button
                      type="button"
                      className="text"
                      onClick={() => {
                        const adjustments = { ...t.adjustments };
                        delete adjustments[d];
                        void replace({ ...t, adjustments });
                      }}
                    >
                      Undo
                    </button>
                  </p>
                ))}
            </details>
          )}
          {!!options.length && (
            <details className="school-days">
              <summary>Review semester transition</summary>
              <p>
                Retire this timetable after checking its successor. Retiring hides its classes from
                Calendar and makes the timetable read only. Nothing is deleted.
              </p>
              <select
                aria-label="Successor"
                value={successor}
                onChange={(e) => pick(e.target.value)}
              >
                <option value="">Choose active term</option>
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {termName(o)} · {campus(o.campus)?.display}
                  </option>
                ))}
              </select>
              {plan && next && (
                <>
                  <p>
                    Dry run · {plan.classes} classes and {plan.meetings} meetings. Proposed cutoff{" "}
                    {add(next.start, 7)}. Personal events stay.
                  </p>
                  <button
                    type="button"
                    className="outline"
                    onClick={() => {
                      if (confirm("Retire this semester? Its records will become read only."))
                        void replace({ ...t, successor: next.id });
                    }}
                  >
                    Retire semester
                  </button>
                </>
              )}
            </details>
          )}
        </>
      )}
      {draft && editor(draft)}
    </div>
  );
}
