import { useEffect, useRef, useState } from "react";
import type { Slot } from "../../../shared/calendar";
import { useAcademic } from "../lib/academic";
export function ClassOccurrence({
  slot,
  version,
  go,
  close,
  dirty,
}: {
  slot: Slot;
  version: number;
  go: (s: string) => void;
  close: () => void;
  dirty: { current: boolean };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  const { data, save, busy, message } = useAcademic();
  const [entry, set] = useState({
    date: slot.item.start,
    from: slot.item.from ?? "",
    to: slot.item.to ?? "",
    room: slot.item.location,
  });
  const find = (a: typeof data) =>
    a?.terms
      .flatMap((t) => t.courses.flatMap((c) => c.meetings))
      .find((m) => "class:" + m.id === slot.id);
  const ready = data?.version === version && !!find(data);
  function cancel() {
    if (!dirty.current || confirm("Discard changes?")) {
      dirty.current = false;
      close();
    }
  }
  async function commit(remove: boolean) {
    if (!ready || !data) return;
    if (remove && !confirm("Cancel only this class meeting?")) return;
    const draft = structuredClone(data);
    const m = find(draft);
    if (!m) return;
    m.changes[slot.key] = remove ? null : entry;
    if (await save(draft)) {
      dirty.current = false;
      close();
    }
  }
  return (
    <dialog
      className="editor"
      ref={dialog}
      aria-labelledby="class-heading"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <h2 id="class-heading">{slot.item.title}</h2>
      <p>
        {slot.item.notes} · {slot.item.zone}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void commit(false);
        }}
      >
        <fieldset disabled={busy || !ready}>
          <label>
            Class date
            <input
              type="date"
              required
              value={entry.date}
              onChange={(e) => {
                dirty.current = true;
                set({ ...entry, date: e.target.value });
              }}
            />
          </label>
          <div className="pair">
            {(["from", "to"] as const).map((k) => (
              <label key={k}>
                {k === "from" ? "Start" : "End"} time
                <input
                  type="time"
                  required
                  value={entry[k]}
                  onChange={(e) => {
                    dirty.current = true;
                    set({ ...entry, [k]: e.target.value });
                  }}
                />
              </label>
            ))}
          </div>
          <label>
            Location
            <input
              maxLength={80}
              value={entry.room}
              onChange={(e) => {
                dirty.current = true;
                set({ ...entry, room: e.target.value });
              }}
            />
          </label>
          <p>Only this occurrence will change. Edit the class to change all meetings.</p>
          <div className="cal-flex">
            <button type="button" className="bare danger" onClick={() => commit(true)}>
              Cancel occurrence
            </button>
            <button className="primary" type="submit">
              Save occurrence
            </button>
          </div>
        </fieldset>
      </form>
      {message && <p role="alert">{message}</p>}
      {!ready && <p role="status">{data ? "Schedule changed. Reopen this class." : "Loading…"}</p>}
      <div className="cal-flex">
        <button className="text" type="button" onClick={() => go("/academics")}>
          Manage classes
        </button>
        <button className="bare" type="button" onClick={cancel}>
          Close
        </button>
      </div>
    </dialog>
  );
}
