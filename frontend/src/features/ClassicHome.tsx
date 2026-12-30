import { useQueries, useQuery } from "@tanstack/react-query";
import {
  Bell,
  CalendarDays,
  GraduationCap,
  LayoutGrid,
  LogOut,
  Menu,
  MessageCircle,
  Plus,
  Search,
  Settings,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { add, date, inZone, wall } from "../../../shared/calendar";
import type { Snapshot } from "../../../shared/setup";
import { request } from "../lib/api";
import { loadCalendar } from "../lib/schedule";
import { useSocial } from "../lib/social";
import { useEnabledSections } from "./Add";
import { SignIn } from "./SignIn";
import "./classic.css";

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const spans = z
  .array(
    z.object({ start: z.number(), end: z.number(), status: z.enum(["Free", "Busy", "Tentative"]) }),
  )
  .nullable();
type Go = (url: string) => void;
function Links({ go, leave }: { go: Go; leave: () => void }) {
  const modules = useEnabledSections();
  const { query } = useSocial();
  const count = query.data?.inbox.filter((n) => !n.read).length;
  return (
    <>
      {modules.map(([id, label, , url, Icon]) => (
        <a key={id} href={url}>
          <Icon />
          {label}
        </a>
      ))}
      {(
        [
          ["Calendar", "/calendar", CalendarDays],
          ["Classes", "/academics", GraduationCap],
          ["Friends", "/friends", Users],
          ["Groups", "/groups", LayoutGrid],
          ["Activity", "/inbox", Bell],
          ["Messages", "/messages", MessageCircle],
          ["Profile", "/profile", UserRound],
          ["Settings", "/settings", Settings],
        ] as const
      )
        .filter(([, url]) => !modules.some((m) => m[3] === url))
        .map(([label, url, Icon]) => (
          <button key={url} type="button" onClick={() => go(url)}>
            <Icon />
            {label}
            {url === "/inbox" && count ? " (" + count + ")" : ""}
          </button>
        ))}
      <button type="button" onClick={() => go("/add")}>
        <Plus />
        Add
      </button>

      <button type="button" onClick={leave}>
        <LogOut />
        Sign out
      </button>
    </>
  );
}
export function ClassicHome({
  account,
  go,
  leave,
  error,
}: {
  account?: Snapshot;
  go?: Go;
  leave?: () => void;
  error?: string;
}) {
  const zone = account?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [now, tick] = useState(Date.now);
  const [manual, setManual] = useState<{ day: string; time: string }>();
  const [register, mode] = useState(true);
  const [attempt, restart] = useState(0);
  const auth = useRef<HTMLDialogElement>(null),
    drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 10000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (
      !account &&
      location.search === "?start=classic" &&
      sessionStorage.getItem("classicMeetings")
    ) {
      mode(false);
      auth.current?.showModal();
    }
  }, [account]);
  const clock = inZone(now, zone);
  const current = clock.toPlainDate().toString();
  const day = manual?.day && manual.day >= current ? manual.day : current;
  const time = manual?.time ?? clock.toPlainTime().toString().slice(0, 5);
  let instant: number | undefined = now;
  if (manual) {
    try {
      instant = wall(day, time, zone, "earlier");
    } catch {
      instant = undefined;
    }
  }
  function login(create: boolean, action?: string) {
    drawer.current?.close();
    if (action) sessionStorage.setItem("scheduleAction", action);
    else sessionStorage.removeItem("scheduleAction");
    restart((v) => v + 1);
    mode(create);
    auth.current?.showModal();
  }
  function schedule(kind: string) {
    if (go) go("/academics?start=" + kind);
    else location.assign("/classic/?start=" + kind);
  }
  return (
    <div className="original">
      <main className="og-shell">
        <header>
          <h1 tabIndex={-1}>
            <img src="/ufree.svg" alt="" />
            UFree?
          </h1>
          <div className="og-tools">
            {!account && (
              <button type="button" onClick={() => login(false)}>
                Sign in
              </button>
            )}
            <button
              type="button"
              aria-label="Open main menu"
              onClick={() => drawer.current?.showModal()}
            >
              <Menu />
            </button>
          </div>
        </header>
        <p className="og-intro">Find who's free now, or check any time during the week.</p>
        <div className="og-controls">
          <select
            aria-label="Day"
            value={day}
            onChange={(e) => setManual({ day: e.target.value, time })}
          >
            {days.map((name, i) => {
              const value = add(current, (8 + i - date(current).dayOfWeek) % 7);
              return (
                <option key={name} value={value}>
                  {name}
                </option>
              );
            })}
          </select>
          <input
            aria-label="Time"
            type="time"
            value={time}
            onChange={(e) => setManual({ day, time: e.target.value })}
          />
        </div>
        {error && <p role="alert">{error}</p>}
        <Board
          key={account ? "member" : "visitor"}
          zone={zone}
          day={day}
          instant={instant}
          go={go}
          register={() => login(true)}
          schedule={schedule}
          live={!manual}
          toggle={() => setManual(manual ? undefined : { day, time })}
        />
        <dialog
          ref={drawer}
          className="og-menu"
          aria-label="Main menu"
          onKeyDown={(e) => {
            if (e.key === "Escape") drawer.current?.close();
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) drawer.current?.close();
          }}
        >
          <section>
            <header>
              <h2>Main menu</h2>
              <button type="button" aria-label="Close menu" onClick={() => drawer.current?.close()}>
                <X />
              </button>
            </header>
            <a href="/classic/">
              <CalendarDays />
              Original schedule tools
            </a>
            {go && leave ? (
              <Links go={go} leave={leave} />
            ) : (
              <>
                <button type="button" onClick={() => login(true)}>
                  Create account
                </button>
                <button type="button" onClick={() => login(false)}>
                  Sign in
                </button>
                <a href="/existing">Original YouFree account</a>
              </>
            )}
          </section>
        </dialog>
        <dialog
          ref={auth}
          aria-label="Account"
          className="og-auth"
          onClose={() => sessionStorage.removeItem("scheduleAction")}
        >
          <button
            className="og-close"
            type="button"
            aria-label="Close"
            onClick={() => auth.current?.close()}
          >
            <X />
          </button>
          <SignIn key={attempt} register={register} />
        </dialog>
      </main>
    </div>
  );
}

type BoardProps = {
  register: () => void;
  zone: string;
  day: string;
  instant?: number;
  go?: Go;
  schedule: (kind: string) => void;
  live: boolean;
  toggle: () => void;
};
function Board(props: BoardProps) {
  return props.go ? (
    <Members {...props} go={props.go} />
  ) : (
    <View {...props} people={[]} groups={[]} first />
  );
}
type Person = {
  name: string;
  id: string;
  username: string;
  periods?: z.infer<typeof spans>;
  pending?: boolean;
  entries?: { start: number; end: number; item: { title: string } }[];
};
type Group = { name: string; id: string; members: { id: string }[] };
function Members(props: BoardProps & { go: Go }) {
  const { query } = useSocial();
  const friends = query.data?.friends ?? [];
  const r = { zone: props.zone, start: props.day, end: add(props.day, 1) };
  const own = useQuery<Awaited<ReturnType<typeof loadCalendar>>>({
    queryKey: ["calendar", r],
    placeholderData: (previous) => previous,
    queryFn: ({ signal }) => loadCalendar(r, signal),
  });
  const checks = useQueries({
    queries: friends.map((p) => ({
      queryKey: ["calendar", "shared-day", r, p.id, query.data?.revision],
      enabled: p.sharesWithMe,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        request(
          "preview/availability/day?" + new URLSearchParams({ ...r, person: p.id }),
          spans,
          signal,
        ),
      retry: false,
      refetchInterval: 60000,
    })),
  });
  const people: Person[] = friends.map((p, i) => ({
    ...p,
    periods: !p.sharesWithMe ? undefined : checks[i].isError ? null : checks[i].data,
    pending: p.sharesWithMe && checks[i].isPending,
  }));
  if (query.isError || own.isError)
    return (
      <p role="alert">
        Couldn’t load schedules.{" "}
        <button type="button" onClick={() => location.reload()}>
          Retry
        </button>
      </p>
    );
  if (!query.data || !own.data) return <p role="status">Loading schedules…</p>;
  const groups = query.data.groups.filter((g) => !g.invited && !g.restricted);
  const first =
    own.data.revision === 0 &&
    !people.length &&
    !groups.length &&
    !own.data.slots.length &&
    !own.data.records.length;
  people.unshift({
    name: "My schedule",
    id: query.data.actor.id,
    username: query.data.actor.username,
    entries: own.isPlaceholderData ? [] : own.data.slots,
    pending: own.isPlaceholderData,
    periods: own.isPlaceholderData ? undefined : own.data.availability,
  });
  return <View {...props} first={first} people={people} groups={groups} />;
}
function View({
  register,
  zone,
  day,
  instant,
  go,
  schedule,
  live,
  toggle,
  people,
  groups,
  first,
}: BoardProps & { people: Person[]; groups: Group[]; first: boolean }) {
  const [all, everyone] = useState(false),
    [grouped, group] = useState(false),
    [searching, search] = useState(false);
  const [term, filter] = useState(""),
    [id, select] = useState("");
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    hour: "numeric",
    minute: "2-digit",
  });
  const at = (p: Person) =>
    p.periods?.find((s) => instant !== undefined && s.start <= instant && instant < s.end);
  const matches = people.filter((p) =>
    (p.name + " " + p.username).toLowerCase().includes(term.trim().toLowerCase()),
  );
  const shown = matches.filter((p) => all || p.pending || at(p)?.status === "Free");
  const selected = shown.find(
    (p) => p.id === id && (!grouped || groups.some((g) => g.members.some((m) => m.id === id))),
  );
  const own = selected && selected === people[0];
  const periodsLabel = (p: Person, end: number) =>
    p.periods?.length === 1 ? "All day" : "Until " + fmt.format(end);
  const row = (p: Person) => {
    const period = at(p);
    return (
      <button
        type="button"
        className="og-person"
        key={p.id}
        aria-pressed={id === p.id}
        onClick={() => select(p.id)}
      >
        <i data-state={period?.status} />
        <span>
          <b>{p.name}</b>
          <small>
            {p.pending
              ? "Checking…"
              : period
                ? periodsLabel(p, period.end)
                : p.periods === undefined
                  ? "Schedule private"
                  : "Unavailable"}
          </small>
        </span>
        <strong data-state={period?.status}>{period?.status}</strong>
      </button>
    );
  };
  return (
    <div className="og-grid">
      <section>
        <div className="og-toolbar">
          <h2>
            {first
              ? "Schedules"
              : grouped
                ? "Groups"
                : all
                  ? "Everyone"
                  : live
                    ? "Free now"
                    : "Free"}
          </h2>
          <label>
            <input type="checkbox" checked={live} onChange={toggle} />
            Current time
          </label>
          <button
            type="button"
            aria-label={all ? "Show only free" : "Show everyone"}
            disabled={first}
            aria-pressed={all}
            onClick={() => everyone(!all)}
          >
            <Users />
            {all ? "Free" : "All"}
          </button>
          <button
            type="button"
            disabled={first}
            aria-label="Show groups"
            aria-pressed={grouped}
            onClick={() => {
              group(!grouped);
              select("");
            }}
          >
            <LayoutGrid />
            GROUP
          </button>
          <button
            type="button"
            disabled={first}
            aria-label="Search people"
            aria-pressed={searching}
            onClick={() => {
              search(!searching);
              filter("");
            }}
          >
            <Search />
          </button>
        </div>
        {searching && (
          <input
            type="search"
            placeholder="Search people…"
            aria-label="Search people by name"
            value={term}
            onChange={(e) => filter(e.target.value)}
          />
        )}
        {instant === undefined ? (
          <p role="alert">Choose a valid time.</p>
        ) : first ? (
          <div className="og-first">
            <button type="button" aria-label="Add schedule" onClick={() => schedule("scan")}>
              <Plus />
            </button>
            <h3>Add your first schedule</h3>
            <div>
              <button type="button" onClick={() => schedule("scan")}>
                Add schedule picture
              </button>
              <button type="button" onClick={() => schedule("manual")}>
                Create manually
              </button>
            </div>
            {go ? (
              <button type="button" className="og-link" onClick={() => go("/friends")}>
                Add friends
              </button>
            ) : (
              <button type="button" className="og-link" onClick={register}>
                Create account
              </button>
            )}
          </div>
        ) : grouped ? (
          <>
            {groups.map((g) => (
              <section key={g.id} className="og-group">
                <h3>{g.name}</h3>
                {shown.filter((p) => g.members.some((m) => m.id === p.id)).map(row)}
              </section>
            ))}
            <button type="button" onClick={() => go?.("/groups")}>
              Manage groups
            </button>
          </>
        ) : (
          <>
            {shown.map(row)}
            {!shown.length && (
              <p className="og-none">{term ? "No matching people" : "Nobody is free"}</p>
            )}
          </>
        )}
        {go && !first && (
          <button
            type="button"
            aria-label="Quick actions"
            className="og-plus"
            onClick={() => go("/add")}
          >
            <Plus />
          </button>
        )}
      </section>
      <section aria-live="polite">
        {selected && instant !== undefined ? (
          <div className="og-detail">
            <h2>{selected.name}</h2>
            <p>
              {date(day).toLocaleString("en-CA", {
                weekday: "long",
                month: "short",
                day: "numeric",
              })}
            </p>
            {selected.entries?.map((e) => (
              <div key={e.start + e.item.title}>
                <b>{e.item.title}</b>
                <span>
                  {fmt.format(e.start)} – {fmt.format(e.end)}
                </span>
              </div>
            ))}
            {selected.periods?.map((s) => (
              <div key={s.start} aria-current={at(selected) === s ? "time" : undefined}>
                <span>
                  {fmt.format(s.start)} – {fmt.format(s.end)}
                </span>
                <strong data-state={s.status}>{s.status}</strong>
              </div>
            )) ?? (
              <p>
                {selected.pending
                  ? "Checking…"
                  : selected.periods === null
                    ? "Availability unavailable"
                    : "Schedule private"}
              </p>
            )}
            <button
              type="button"
              onClick={() =>
                go?.(
                  own
                    ? "/calendar?date=" + day
                    : selected.periods
                      ? "/plan?friend=" + selected.id
                      : "/friends",
                )
              }
            >
              {own ? "Open calendar" : selected.periods ? "Find time" : "Manage friends"}
            </button>
          </div>
        ) : (
          <div className="og-empty">
            <span aria-hidden="true">◎</span>
            <h2>Select someone</h2>
            <p>Choose a person to see their day.</p>
          </div>
        )}
      </section>
    </div>
  );
}
