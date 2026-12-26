import { Mail, Plus } from "lucide-react";
import { useState } from "react";
import { add, inZone, overlaps } from "../../../shared/calendar";
import { type EventAction, type Letter, stale } from "../../../shared/events";
import { cast, type SocialView } from "../../../shared/social";
import { publicApp } from "../lib/api";
import { loadCalendar } from "../lib/schedule";
import { useSocial } from "../lib/social";
import { Preview } from "./EventEditor";
import "./events.css";

const tabs = ["Upcoming", "Hosted", "Invitations", "Past", "History"] as const;
type Tab = (typeof tabs)[number];
function status(e: Letter, m: Letter["self"]) {
  if (e.cancelled) return "Cancelled";
  if (!m) return "Hosting";
  return stale(e, m) ? "Reconfirm · previously " + m.response : m.response;
}
function includes(e: Letter, tab: Tab, now: number) {
  const m = e.self;
  if (tab === "Hosted") return !m && !e.cancelled;
  if (tab === "History") return e.cancelled || m?.response === "Declined";
  if (e.cancelled || m?.response === "Declined") return false;
  if (tab === "Past") return e.end <= now;
  if (e.end <= now) return false;
  if (tab === "Invitations") return m && (m.response === "Pending" || stale(e, m));
  return m?.response !== "Pending";
}
type Props = { zone: string; go: (path: string) => void };
function Conflict({ event: e }: { event: Letter }) {
  const [message, set] = useState("");
  async function check() {
    set("Checking…");
    try {
      const date = (ms: number) => inZone(ms, e.zone).toPlainDate().toString();
      const cal = await loadCalendar(
        { zone: e.zone, start: date(e.start), end: add(date(e.end), 1) },
        new AbortController().signal,
      );
      set(
        !cal.availability
          ? "Availability unknown."
          : cal.slots.some(
                (s) => s.id !== "shared:" + e.id && s.item.status !== "Free" && overlaps(s, e),
              )
            ? "Overlaps your calendar. You can still respond."
            : "No conflicts found on your calendar.",
      );
    } catch {
      set("Availability unknown. You can still respond.");
    }
  }
  return (
    <div>
      <button className="text" type="button" onClick={check}>
        Check my calendar
      </button>
      <p role="status">{message}</p>
    </div>
  );
}
export default function Events({ zone, go }: Props) {
  const { query, mutation, message } = useSocial();
  const d = query.data;
  if (!d || query.isError)
    return (
      <p role="status">
        {query.isError ? "Events unavailable. Reload to retry." : "Loading events…"}
      </p>
    );
  return (
    <Dashboard
      key={d.actor.id}
      zone={zone}
      go={go}
      d={d}
      goRole={(who) => mutation.mutate({ action: "switch", who })}
      run={(event) => mutation.mutate({ action: "event", event })}
      busy={mutation.isPending}
      message={message}
    />
  );
}
function Dashboard({
  zone,
  go,
  d,
  goRole,
  run,
  busy,
  message,
}: Props & {
  d: SocialView;
  goRole: (who: string) => void;
  run: (e: EventAction) => void;
  busy: boolean;
  message: string;
}) {
  const now = Date.now();
  const name = (id: string) =>
    (publicApp ? d.friends : cast).find((p) => p.id === id)?.name ?? "Former friend";
  const [tab, select] = useState<Tab | "All">(() =>
    new URLSearchParams(location.search).get("tab") === "invites" ? "Invitations" : "All",
  );
  const [editor, set] = useState<{ revision: number; event?: Letter } | undefined>(() =>
    new URLSearchParams(location.search).get("new") === "1" ? { revision: d.revision } : undefined,
  );
  const [page, show] = useState(10);
  const list = d.events.filter((e) => tab === "All" || includes(e, tab, now));
  const existing = editor?.event;
  const close = () => {
    set(undefined);
    if (location.search.includes("new=1")) history.replaceState(null, "", "/events");
  };
  return (
    <div className="finder events">
      <header>
        <div>
          <span className="kicker">
            {!publicApp && "Fictional demo · "}
            {d.actor.name}
          </span>
          <h1 tabIndex={-1}>Events</h1>
        </div>
        <button type="button" className="primary" onClick={() => set({ revision: d.revision })}>
          <Plus size={18} />
          New event
        </button>
      </header>
      <div className="eventTools">
        {!publicApp && (
          <label>
            Viewing as
            <select value={d.actor.id} disabled={busy} onChange={(e) => goRole(e.target.value)}>
              {cast.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          <input
            type="checkbox"
            checked={d.reminders}
            disabled={busy}
            onChange={() => run({ kind: "reminders", enabled: !d.reminders })}
          />{" "}
          Show 24-hour reminders here on refresh
        </label>
      </div>
      <div className="eventTabs">
        {(["All", ...tabs] as const).map((t) => (
          <button
            type="button"
            className="outline"
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              select(t);
              show(10);
            }}
          >
            {t}
            {t === "Invitations"
              ? " (" + d.events.filter((e) => includes(e, t, now)).length + ")"
              : ""}
          </button>
        ))}
      </div>
      {message && <p role="alert">{message}</p>}
      {editor && editor.revision !== d.revision && (
        <p role="status">Events changed. Reopen the editor for the latest details.</p>
      )}
      {!list.length && (
        <div className="findEmpty">
          <Mail size={44} />
          <h2>No events here yet</h2>
          <p>New invitations and plans will appear here.</p>
        </div>
      )}
      {list.slice(0, page).map((e) => {
        const active = !e.cancelled && e.end > now;
        const sameDay = inZone(e.start, e.zone)
          .toPlainDate()
          .equals(inZone(e.end, e.zone).toPlainDate());
        const date = (ms: number) =>
          new Intl.DateTimeFormat("en-CA", {
            timeZone: e.zone,
            dateStyle: ms === e.end && sameDay ? undefined : "medium",
            timeStyle: "short",
          }).format(ms) +
          (ms === e.start && inZone(ms, e.zone).offset === inZone(e.end, e.zone).offset
            ? ""
            : " GMT" + inZone(ms, e.zone).offset);
        return (
          <article key={e.id}>
            <div className="letterTop">
              <span>{e.self ? `Invitation from ${name(e.host)}` : "Hosted by you"}</span>
              <strong>{status(e, e.self)}</strong>
            </div>
            <h2>{e.title}</h2>
            <p>
              {date(e.start)} – {date(e.end)} · {e.zone}
            </p>
            <small>
              Invitation version {e.revision}
              {active && now >= e.start ? " · In progress" : e.end <= now ? " · Ended" : ""}
              {e.reminder ? " · Starts within 24 hours" : ""}
            </small>
            {e.place && (
              <p>
                <b>Where</b> · {e.place}
              </p>
            )}
            {e.description && <p className="letterBody">{e.description}</p>}
            {!e.self && (
              <div>
                {e.members.map((m) => (
                  <p key={m.id}>
                    {name(m.id)} · {status(e, m)}
                  </p>
                ))}
              </div>
            )}
            {active && e.self && <Conflict key={d.revision + e.id} event={e} />}
            {active && (
              <div className="eventTabs">
                {e.self ? (
                  (["Accepted", "Maybe", "Declined"] as const).map((response, i) => (
                    <button
                      key={response}
                      type="button"
                      className="outline"
                      disabled={busy}
                      aria-pressed={status(e, e.self) === response}
                      onClick={() => run({ kind: "reply", id: e.id, response })}
                    >
                      {["Accept", "Maybe", "Decline"][i]}
                    </button>
                  ))
                ) : (
                  <>
                    <button
                      type="button"
                      className="outline"
                      disabled={busy}
                      onClick={() => set({ revision: d.revision, event: e })}
                    >
                      Edit event &amp; guests
                    </button>
                    <button
                      type="button"
                      className="bare"
                      disabled={busy}
                      onClick={() => {
                        if (confirm("Cancel this event for everyone?"))
                          run({ kind: "cancel", id: e.id });
                      }}
                    >
                      Cancel event
                    </button>
                  </>
                )}
              </div>
            )}
            {!e.cancelled && (!e.self || ["Accepted", "Maybe"].includes(e.self.response)) && (
              <button
                type="button"
                className="text"
                onClick={() =>
                  go("/calendar?date=" + inZone(e.start, zone).toPlainDate().toString())
                }
              >
                View in calendar →
              </button>
            )}
          </article>
        );
      })}
      {list.length > page && (
        <button type="button" className="outline" onClick={() => show(page + 10)}>
          Show more events
        </button>
      )}
      {editor && editor.revision === d.revision && (
        <div className="findGrid">
          <Preview
            d={d}
            existing={existing}
            close={close}
            done={() => {
              close();
              select("All");
              show(50);
            }}
            initial={{
              schemaVersion: 1,
              source: "manual",
              title: existing?.title ?? "",
              description: existing?.description ?? "",
              place: existing?.place ?? "",
              zone: existing?.zone ?? zone,
              start: existing?.start ?? null,
              end: existing?.end ?? null,
              participantIds: existing?.members.map((m) => m.id) ?? [],
              comparisonCheckedAt: null,
            }}
          />
        </div>
      )}
    </div>
  );
}
