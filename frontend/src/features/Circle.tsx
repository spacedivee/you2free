import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Search,
  SlidersHorizontal,
  UserPlus,
  UsersRound,
} from "lucide-react";
import { useState } from "react";
import { add, today } from "../../../shared/calendar";
import type { SocialView } from "../../../shared/social";
import { compare } from "../lib/compare";

type Person = SocialView["actor"];
export function Portrait({ person }: { person: Person }) {
  const i = Number(person.id.slice(1)) || 0;
  const [sky, sun, hill, base] = [
    ["#8fbdda", "#ffe4a6", "#62748b", "#263445"],
    ["#e1af91", "#fff4cb", "#925668", "#402c49"],
    ["#ffcb9c", "#fff6b5", "#db7264", "#713552"],
    ["#91c7d2", "#ffeda6", "#538a8a", "#1c4852"],
    ["#bfb3ea", "#ffe7bc", "#8674ae", "#493868"],
    ["#facd80", "#fff8bb", "#d78a42", "#833f34"],
    ["#a3d7c4", "#fff1aa", "#5f9678", "#194e49"],
  ][i % 7];
  return (
    <svg className="portrait" aria-hidden="true" viewBox="0 0 64 64">
      <path fill={sky} d="M0 0h64v64H0z" />
      <circle fill={sun} cx={i % 2 ? 21 : 42} cy="21" r="10" />
      <path fill={hill} d="M0 37 13 25l14 13 14-10 23 12v24H0z" />
      <path fill={base} d="M0 32q16 3 29 12 13-11 35-13v33H0z" />
      <path fill={sky} d="M27 44h12l-9 4 14 5-17 11H14l23-10-12-5 8-4z" />
      <path
        stroke={base}
        fill="none"
        strokeWidth="1.6"
        strokeLinecap="round"
        d="M16 14q3 0 5 3 1-4 5-5M29 9q3 0 4 2 2-3 4-3"
      />
    </svg>
  );
}
type Props = {
  d: SocialView;
  zone: string;
  go: (p: string) => void;
  plan: (id?: string, group?: string) => void;
};
function useWindowFor(d: SocialView, id: string, zone: string, enabled: boolean) {
  const start = today(zone);
  return useQuery({
    queryKey: ["calendar", "common", d.revision, id, zone, start],
    enabled,
    retry: false,
    refetchInterval: 60000,
    queryFn: ({ signal }) =>
      compare(
        {
          schemaVersion: 1,
          revision: d.revision,
          range: { start, end: add(start, 1), zone },
          selection: { participantIds: [id] },
          duration: 30,
          mode: "strict",
          hours: null,
          weekdays: [1, 2, 3, 4, 5, 6, 7],
        },
        signal,
      ),
  });
}
function Friend({ p, d, zone, plan, go }: { p: SocialView["friends"][number] } & Props) {
  const { data, isError } = useWindowFor(d, p.id, zone, p.sharesWithMe);
  const slot = data?.complete && !isError ? data.slots[0] : undefined;
  const time = (ms: number) =>
    new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(
      ms,
    );
  return (
    <button
      type="button"
      className="friendTile"
      onClick={() => (p.sharesWithMe ? plan(p.id) : go("/friends"))}
    >
      <Portrait person={p} />
      <span>
        <b>{p.name}</b>
        <small>
          {!p.sharesWithMe
            ? "Schedule private"
            : slot
              ? slot.start <= Date.now() + 60000
                ? "Both free now"
                : "Both free at " + time(slot.start)
              : isError || (data && !data.complete)
                ? "Time unavailable"
                : data
                  ? "No shared time today"
                  : "Checking today…"}
        </small>
      </span>
      {slot ? <em>30 min</em> : <ChevronRight size={18} />}
    </button>
  );
}
export function Circle(props: Props) {
  const { d, go, plan } = props;
  const [groups, tab] = useState(false),
    [term, search] = useState(""),
    [filter, show] = useState(false),
    [shared, limit] = useState(false);
  const match = (value: string) => value.toLowerCase().includes(term.trim().toLowerCase());
  const friends = d.friends.filter(
    (p) => match(p.name + " " + p.username) && (!shared || p.sharesWithMe),
  );
  const list = d.groups.filter(
    (g) =>
      !g.restricted &&
      !g.invited &&
      (match(g.name) || g.members.some((p) => match(p.name))) &&
      (!shared || g.owner),
  );
  const requests = d.requests.filter((p) => p.relation === "incoming" && match(p.name));
  return (
    <section className="circleHome" aria-label="Connections">
      <div className="switcher">
        {["Friends", "Groups"].map((label, i) => (
          <button
            type="button"
            key={label}
            aria-pressed={groups === !!i}
            onClick={() => {
              tab(!!i);
              search("");
              show(false);
              limit(false);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="searchLine">
        <label>
          <Search size={20} />
          <input
            aria-label={groups ? "Search group members" : "Search friends"}
            type="search"
            placeholder={groups ? "Search group members" : "Search friends"}
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <button
          type="button"
          aria-label="Filters"
          aria-expanded={filter}
          data-active={shared}
          onClick={() => show(!filter)}
        >
          <SlidersHorizontal size={20} />
        </button>
      </div>
      {filter && (
        <div className="filters">
          {["All", groups ? "Groups I own" : "Shared schedules"].map((v, i) => (
            <button
              type="button"
              key={v}
              aria-pressed={shared === !!i}
              onClick={() => {
                limit(!!i);
                show(false);
              }}
            >
              {shared === !!i && <Check size={15} />}
              {v}
            </button>
          ))}
        </div>
      )}
      <div className="lineUp">
        <button type="button" onClick={() => show(!filter)}>
          {shared
            ? groups
              ? "My groups"
              : "Sharing with me"
            : groups
              ? "All groups"
              : "All friends"}{" "}
          <ChevronDown size={15} />
        </button>
        <button type="button" onClick={() => go(groups ? "/groups" : "/friends")}>
          {groups ? "Manage groups" : "Add friends"}
          {!groups && <UserPlus size={16} />}
        </button>
      </div>
      {groups ? (
        list.length ? (
          list.map((g) => (
            <button
              className="groupTile"
              type="button"
              key={g.id}
              onClick={() => (g.members.length > 1 ? plan(undefined, g.id) : go("/groups"))}
            >
              <b>{g.name}</b>
              <span>
                {
                  g.members.filter(
                    (m) =>
                      m.id === d.actor.id || d.friends.some((p) => p.id === m.id && p.sharesWithMe),
                  ).length
                }
                /{g.members.length} schedules
              </span>
              <div>
                {g.members.map((p) => (
                  <span key={p.id} title={p.name}>
                    <Portrait person={p} />
                    <small>{p.name.split(" ")[0]}</small>
                  </span>
                ))}
              </div>
            </button>
          ))
        ) : (
          <div className="nothing">
            <UsersRound size={32} />
            <h2>{term || shared ? "No matching groups" : "Your groups"}</h2>
            <p>
              {term || shared
                ? "Try a different search or filter."
                : "Bring friends together and find a time that works."}
            </p>
            <button className="cream" type="button" onClick={() => go("/groups")}>
              Create a group
            </button>
          </div>
        )
      ) : (
        <>
          {friends.map((p) => (
            <Friend key={p.id} p={p} {...props} />
          ))}
          {!friends.length && (
            <p className="nothing">
              {term || shared ? "No matching friends" : "Add a friend to compare schedules."}
            </p>
          )}
          {!shared && !!requests.length && (
            <>
              <h2 className="minor">Friend requests</h2>
              {requests.map((p) => (
                <button
                  type="button"
                  className="friendTile"
                  key={p.id}
                  onClick={() => go("/requests")}
                >
                  <Portrait person={p} />
                  <span>
                    <b>{p.name}</b>
                    <small>@{p.username}</small>
                  </span>
                  <strong>Review</strong>
                </button>
              ))}
            </>
          )}
        </>
      )}
      <h2 className="minor">Plan together</h2>
      <div className="shortcuts">
        <button type="button" onClick={() => plan()}>
          <Clock3 />
          Find a time
        </button>
        <button type="button" onClick={() => go("/calendar")}>
          <CalendarDays />
          My calendar
        </button>
      </div>
      <p className="sampleNote">Sample profiles · {d.actor.name}’s connections</p>
    </section>
  );
}
