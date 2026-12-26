import { useEffect, useRef, useState } from "react";
import { add, inZone, overlaps, wall } from "../../../shared/calendar";
import type { Letter } from "../../../shared/events";
import type { Draft } from "../../../shared/planner";
import { cast, type SocialView } from "../../../shared/social";
import { publicApp } from "../lib/api";
import { loadCalendar } from "../lib/schedule";
import { useSocial } from "../lib/social";
import "./findTime.css";

const toggle = <T,>(items: T[], v: T) =>
  items.includes(v) ? items.filter((x) => x !== v) : [...items, v];
const stamp = (ms: number, zone: string) =>
  inZone(ms, zone).toPlainDateTime().toString({ smallestUnit: "minute" });
export function Preview({
  initial,
  d,
  existing,
  done,
  close,
}: {
  initial: Draft;
  d: SocialView;
  existing?: Letter;
  done: () => void;
  close: () => void;
}) {
  const [item, set] = useState(initial);
  const { mutation, message } = useSocial();
  const [problem, setProblem] = useState("");
  const [conflict, setConflict] = useState("");
  const friends = publicApp
    ? d.friends
    : cast.filter(
        (p) => d.friends.some((f) => f.id === p.id) || initial.participantIds.includes(p.id),
      );
  const { start, end, zone } = item;
  const eventId = existing?.id;
  useEffect(() => {
    setConflict("");
    if (start === null || end === null || end <= start || end - start > 86400000) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadCalendar(
        {
          zone,
          start: stamp(start, zone).slice(0, 10),
          end: add(stamp(end, zone).slice(0, 10), 1),
        },
        controller.signal,
      )
        .then((calendar) => {
          if (controller.signal.aborted) return;
          if (!calendar.availability) setConflict("Availability unknown.");
          else if (
            calendar.slots.some(
              (s) =>
                s.id !== "shared:" + eventId &&
                s.item.status !== "Free" &&
                overlaps(s, { start, end }),
            )
          )
            setConflict("This overlaps your calendar. You can still continue.");
        })
        .catch(() => {
          if (!controller.signal.aborted) setConflict("Availability unknown.");
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [start, end, zone, eventId]);
  async function save() {
    if (
      start === null ||
      end === null ||
      !item.title.trim() ||
      end <= start ||
      end <= Date.now() ||
      end - start > 86400000
    )
      return setProblem("Enter a title and choose up to 24 hours ending in the future.");
    const details = {
      title: item.title,
      place: item.place,
      description: item.description,
      start,
      end,
      zone,
    };
    const guests = item.participantIds;
    const material =
      existing &&
      (start !== existing.start || end !== existing.end || item.place.trim() !== existing.place);
    if (material && !confirm("Changing time or place asks guests to reconfirm. Continue?")) return;
    if (
      existing &&
      existing.members.some((m) => !guests.includes(m.id)) &&
      !confirm("Remove unchecked guests and revoke their access?")
    )
      return;
    setProblem("");
    try {
      await mutation.mutateAsync({
        action: "event",
        event: existing
          ? { kind: "edit", details, guests, id: existing.id, ack: !!material }
          : { kind: "publish", details, guests },
      });
      done();
    } catch {
      setProblem("Couldn’t save. Check guest eligibility and try again.");
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="draftHeading" onCancel={close}>
      <h2 id="draftHeading">{existing ? "Edit event" : "Unsaved draft"}</h2>
      <p>
        Hosting as {d.actor.name}.{" "}
        {publicApp
          ? "Invitations will be sent to the friends you select."
          : "Use fictional details only. Invitations stay in this demo."}
      </p>
      <label>
        Title
        <input
          maxLength={120}
          value={item.title}
          onChange={(e) => set({ ...item, title: e.target.value })}
        />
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
      <p role="status">{conflict}</p>
      <strong>Invite friends</strong>
      {d.groups
        .filter((g) => !g.restricted && !g.invited)
        .map((g) => (
          <button
            type="button"
            className="outline"
            key={g.id}
            onClick={() =>
              set({
                ...item,
                participantIds: [
                  ...new Set([
                    ...item.participantIds,
                    ...g.members.filter((m) => friends.some((f) => f.id === m.id)).map((m) => m.id),
                  ]),
                ],
              })
            }
          >
            Add friends from {g.name}
          </button>
        ))}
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
        <input
          maxLength={200}
          value={item.place}
          onChange={(e) => set({ ...item, place: e.target.value })}
        />
      </label>
      <label>
        Description
        <textarea
          maxLength={2000}
          value={item.description}
          onChange={(e) => set({ ...item, description: e.target.value })}
        />
      </label>
      {(message || problem) && <p role="alert">{message || problem}</p>}
      <button type="button" disabled={mutation.isPending} className="primary" onClick={save}>
        {existing
          ? "Save changes"
          : item.participantIds.length
            ? "Create & invite"
            : "Create event"}
      </button>
      <button type="button" className="outline" onClick={close}>
        Discard draft
      </button>
    </dialog>
  );
}
