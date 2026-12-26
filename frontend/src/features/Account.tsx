import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  GraduationCap,
  Mail,
  Menu,
  MessageCircle,
  Plus,
  PlusCircle,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useState } from "react";
import { add, date, inZone, today } from "../../../shared/calendar";
import type { Snapshot } from "../../../shared/setup";
import { Avatar } from "../components/Photo";
import { publicApp } from "../lib/api";
import { loadCalendar } from "../lib/schedule";
import { useSocial } from "../lib/social";

type Props = { s: Snapshot; go: (p: string) => void };
function Agenda({ s, go }: Props) {
  const zone = s.timezone ?? "UTC";
  const [week, change] = useState(false);
  const start = today(zone);
  const range = { start, end: add(start, week ? 7 : 1), zone };
  const q = useQuery({
    queryKey: ["calendar", range],
    queryFn: ({ signal }) => loadCalendar(range, signal),
    staleTime: 0,
  });
  const fmt = (day: string) =>
    date(day).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return (
    <>
      <div className="switcher">
        <button type="button" aria-pressed={!week} onClick={() => change(false)}>
          Today
        </button>
        <button type="button" aria-pressed={week} onClick={() => change(true)}>
          Next 7 days
        </button>
      </div>
      <div className="lineUp">
        <b>{fmt(start)}</b>
        <button type="button" onClick={() => go("/calendar")}>
          Edit schedule <Plus size={17} />
        </button>
      </div>
      {q.isError ? (
        <button type="button" className="text" onClick={() => q.refetch()}>
          Retry schedule
        </button>
      ) : !q.data ? (
        <p>Loading schedule…</p>
      ) : !q.data.slots.length ? (
        <div className="nothing">
          <CalendarDays size={32} />
          <h2>Nothing scheduled</h2>
          <p>{week ? "Your next seven days are open." : "Your day is open."}</p>
          <button type="button" className="cream" onClick={() => go("/calendar")}>
            Open calendar
          </button>
        </div>
      ) : (
        q.data.slots.map((x) => {
          const local = inZone(x.start, zone);
          const day = local.toPlainDate().toString();
          return (
            <button
              key={x.id + x.key}
              type="button"
              className="friendTile"
              onClick={() => go("/calendar?date=" + (day < start ? start : day))}
            >
              <CalendarDays />
              <span>
                <b>{x.item.title}</b>
                <small>
                  {fmt(day)} ·{" "}
                  {x.item.from
                    ? local.toPlainTime().toString({ smallestUnit: "minute" })
                    : "All day"}
                </small>
              </span>
              <ChevronRight />
            </button>
          );
        })
      )}
    </>
  );
}
export function Account({ s, go, settings }: Props & { settings: boolean }) {
  const { query } = useSocial();
  const count = query.data?.friends.length;
  const handle = publicApp
    ? query.data
      ? "@" + query.data.actor.username
      : "…"
    : "@" + s.name.toLowerCase().replace(/\s+/g, "");
  if (settings)
    return (
      <div className="account">
        <div className="pageHeading">
          <button aria-label="Back to profile" type="button" onClick={() => go("/profile")}>
            <ChevronLeft />
          </button>
          <h1 tabIndex={-1}>
            Settings<span>.</span>
          </h1>
        </div>
        <button type="button" className="profileLine" onClick={() => go("/profile/edit")}>
          <Avatar id={s.avatar} />
          <span>
            <b>{s.name}</b>
            <small>{handle}</small>
          </span>
          <ChevronRight />
        </button>
        <div className="connect">
          <h2 className="minor">Connections</h2>
          <div>
            {(
              [
                ["Friends", UserPlus, "/friends"],
                ["Groups", Users, "/groups"],
                ["Messages", MessageCircle, "/messages"],
              ] as const
            ).map(([label, Icon, url]) => (
              <button key={url} type="button" onClick={() => go(url)}>
                <Icon />
                {label}
              </button>
            ))}
          </div>
        </div>
        <h2 className="minor">Preferences</h2>
        {(
          [
            ["Notifications & time zone", Bell, "/settings/preferences"],
            ["Privacy", ShieldCheck, "/settings/privacy"],
            ["Student status", GraduationCap, "/settings/academics"],
            ["Calendar", CalendarDays, "/calendar"],
            ["Classes", GraduationCap, "/academics"],
            ["Find Time", Clock3, "/plan"],
            ["Events", Mail, "/events"],
            ["Manage sections", PlusCircle, "/add"],
          ] as const
        ).map(([label, Icon, url]) => (
          <button type="button" className="pref" key={url} onClick={() => go(url)}>
            <Icon />
            {label}
            <ChevronRight size={17} />
          </button>
        ))}
      </div>
    );
  return (
    <div className="account">
      <div className="pageHeading">
        <strong>{handle}</strong>
        <button type="button" aria-label="Account menu" onClick={() => go("/settings")}>
          <Menu />
        </button>
      </div>
      <div className="profileLine">
        <Avatar id={s.avatar} />
        <span>
          <h1 tabIndex={-1}>{s.name}</h1>
          <small>{s.bio}</small>
        </span>
        <button type="button" onClick={() => go("/friends")}>
          <b>{count ?? "–"}</b>
          <small>{count === 1 ? "Friend" : "Friends"}</small>
        </button>
      </div>
      <div className="shortcuts">
        <button type="button" onClick={() => go("/profile/edit")}>
          Edit profile
        </button>
        <button type="button" className="gold" onClick={() => go("/friends")}>
          Add friends
        </button>
      </div>
      <Agenda s={s} go={go} />
    </div>
  );
}
