import { ScanLine } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type Term, validateTerm } from "../../../shared/academic";

type Cell = {
  day: string;
  start: string;
  end: string;
  course: string | null;
  course_code: string | null;
  section: string | null;
  room: string | null;
  review_warning?: string;
  kind: string;
};
type Reader = {
  parseScheduleImage: (
    file: File,
    opts: { onProgress: (s: string) => void },
  ) => Promise<{ person: { classes: Cell[] } }>;
};
let loading: Promise<void> | undefined;
function script(name: string) {
  return new Promise<void>((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = "/assets/ocr/" + name + ".js";
    tag.onload = () => resolve();
    tag.onerror = () => reject(Error("Reader unavailable. Reconnect and retry."));
    document.head.append(tag);
  });
}
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
type Row = {
  id: string;
  day: number;
  from: string;
  to: string;
  title: string;
  code: string;
  section: string;
  room: string;
  warning: string;
};
export function Scan({
  term,
  save,
  dirty,
  busy,
}: {
  term: Term;
  save: (t: Term) => Promise<boolean>;
  dirty: { current: boolean };
  busy: boolean;
}) {
  const [rows, set] = useState<Row[]>([]),
    [status, tell] = useState(""),
    [error, warn] = useState(""),
    [image, show] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const version = useRef("");
  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image);
    },
    [image],
  );
  function close() {
    dialog.current?.close();
    show("");
    set([]);
    warn("");
    dirty.current = false;
  }
  const [classic, offer] = useState(() => !!sessionStorage.getItem("classicMeetings"));
  function review(cells: Cell[]) {
    if (!cells.length) throw Error("No classes found. Include the full grid and time column.");
    set(
      cells.map((c) => ({
        id: crypto.randomUUID(),
        day: days.indexOf(c.day) + 1,
        from: c.start,
        to: c.end,
        title: c.course ?? "",
        code: c.course_code ?? "",
        section: c.section ?? "",
        room: c.room ?? "",
        warning:
          c.review_warning ||
          (c.kind === "busy_block" ? "Check this unrecognized block or remove it." : ""),
      })),
    );
  }
  function transfer() {
    try {
      const cells = JSON.parse(sessionStorage.getItem("classicMeetings") ?? "null");
      if (!Array.isArray(cells) || cells.length > 200)
        throw Error("Choose a weekly schedule in Original schedule tools.");
      version.current = JSON.stringify(term);
      review(cells);
      warn("");
      dirty.current = true;
      dialog.current?.showModal();
      sessionStorage.removeItem("classicMeetings");
      offer(false);
    } catch {
      warn("Couldn’t read this schedule. Select it again in Original schedule tools.");
    }
  }
  async function read(file: File) {
    warn("");
    if (
      !["image/png", "image/jpeg", "image/gif", "image/webp"].includes(file.type) ||
      file.size > 15 * 1024 * 1024
    )
      return warn("Choose a PNG, GIF, JPEG or WebP under 15 MB.");
    version.current = JSON.stringify(term);
    tell("Starting reader…");
    try {
      loading ??= script("geometry")
        .then(() => script("reader"))
        .catch((e) => {
          loading = undefined;
          throw e;
        });
      await loading;
      const reader = (window as Window & { WhosFreeImageParser?: Reader }).WhosFreeImageParser;
      if (!reader) throw Error("Could not start the schedule reader.");
      const result = await reader.parseScheduleImage(file, { onProgress: tell });
      if (!dialog.current) return;
      const cells = result.person.classes;
      review(cells);
      show(URL.createObjectURL(file));
      dirty.current = true;
      dialog.current.showModal();
    } catch (e) {
      warn(e instanceof Error ? e.message : "Could not read this timetable.");
    } finally {
      tell("");
    }
  }
  async function commit() {
    try {
      if (version.current !== JSON.stringify(term))
        throw Error("This semester changed. Close and scan again.");
      const next = structuredClone(term);
      for (const r of rows) {
        const title = r.title.trim(),
          code = r.code.trim().toUpperCase(),
          section = r.section.trim();
        if (!title) throw Error("Enter a name for each class.");
        let c = next.courses.find(
          (x) =>
            x.section === section &&
            (code ? x.code.toUpperCase() === code : !x.code && x.title === title),
        );
        if (!c) {
          c = { id: crypto.randomUUID(), title, code, section, meetings: [] };
          next.courses.push(c);
        }
        if (c.meetings.some((m) => m.weekday === r.day && m.from === r.from && m.to === r.to))
          throw Error("Duplicate meeting for " + title + ". Remove the repeated row.");
        c.meetings.push({
          id: r.id,
          weekday: r.day,
          kind: "Lecture",
          location: "Campus",
          room: r.room.trim(),
          interval: 1,
          from: r.from,
          to: r.to,
          start: term.start,
          end: term.end,
          changes: {},
        });
      }
      validateTerm(next);
      if (await save(next)) close();
      else warn("Couldn’t save. Review the semester and try again.");
    } catch (e) {
      warn(e instanceof Error ? e.message : "Check the timetable.");
    }
  }
  return (
    <div className="scan">
      {classic && (
        <button
          type="button"
          data-review-classic
          className="outline"
          disabled={busy}
          onClick={transfer}
        >
          Review original schedule
        </button>
      )}
      <label className="outline">
        <ScanLine size={18} />
        Scan schedule image
        <input
          className="sr-only"
          type="file"
          aria-label="Scan schedule image"
          accept="image/png,image/jpeg,image/gif,image/webp"
          disabled={busy || !!status}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void read(file);
          }}
        />
      </label>
      <p role="status">
        {status || "Include the entire grid, weekdays and times. The image stays on this device."}
      </p>
      {!image && error && <p role="alert">{error}</p>}
      <dialog
        ref={dialog}
        aria-label="Review timetable"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) close();
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void commit();
          }}
        >
          <div className="lineUp">
            <h2>Review timetable</h2>
            <button type="button" disabled={busy} onClick={close}>
              Cancel
            </button>
          </div>
          <p>
            Check each weekly meeting. Matching codes and sections are combined. Only reviewed
            fields are saved.
          </p>
          {image && (
            <details>
              <summary>Original picture</summary>
              {image && <img src={image} alt="Timetable for comparison" />}
            </details>
          )}
          {rows.map((r) => {
            const patch = (v: Partial<Row>) => set(rows.map((x) => (x === r ? { ...x, ...v } : x)));
            return (
              <fieldset key={r.id} disabled={busy}>
                {r.warning && <p>{r.warning}</p>}
                {(["title", "code", "section", "room", "from", "to"] as const).map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      type={k === "from" || k === "to" ? "time" : "text"}
                      value={r[k]}
                      required={["title", "from", "to"].includes(k)}
                      onChange={(e) => patch({ [k]: e.target.value })}
                    />
                  </label>
                ))}
                <label>
                  Weekday
                  <select value={r.day} onChange={(e) => patch({ day: Number(e.target.value) })}>
                    {days.map((day, i) => (
                      <option value={i + 1} key={day}>
                        {day}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="text"
                  type="button"
                  onClick={() => set(rows.filter((x) => x !== r))}
                >
                  Remove
                </button>
              </fieldset>
            );
          })}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={!rows.length || busy} type="submit">
            Save {rows.length} {rows.length === 1 ? "meeting" : "meetings"}
          </button>
        </form>
      </dialog>
    </div>
  );
}
