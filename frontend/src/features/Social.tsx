import {
  Bell,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  Search,
  Shield,
  Shuffle,
  UserPlus,
  Users,
  UsersRound,
} from "lucide-react";
import { useState } from "react";
import { type Command, cast, type SocialView } from "../../../shared/social";
import { publicApp } from "../lib/api";
import { useCounts, useHints } from "../lib/messages";
import { useRefresh, useSocial } from "../lib/social";
import { Portrait } from "./Circle";
import "./social.css";

type Go = { go: (path: string) => void };
type Run = (command: Command) => void;
type Card = SocialView["friends"][number];
type Group = SocialView["groups"][number];
type Person = SocialView["actor"];
const sections = [
  ["/friends", "Friends", Users],
  ["/requests", "Requests", UserPlus],
  ["/classmates", "Classmates", BookOpen],
  ["/suggestions", "Suggestions", Shuffle],
  ["/groups", "Groups", UsersRound],
  ["/inbox", "Inbox", Bell],
] as const;

export function Inbox({ go }: Go) {
  useHints();
  useRefresh();
  const { query } = useSocial();
  const { total } = useCounts(query.data?.revision);
  const count = query.isError ? 0 : total + (query.data?.inbox.filter((n) => !n.read).length ?? 0);
  return (
    <button
      type="button"
      className="inbox-link"
      title={publicApp ? "Activity" : "Fictional demo inbox"}
      aria-label={(publicApp ? "Activity, " : "Demo inbox, ") + count + " unread"}
      onClick={() => go("/inbox")}
    >
      <Bell size={19} />
      {count > 0 && <span>{count > 99 ? "99+" : count}</span>}
    </button>
  );
}
function Identity({ p, reason }: { p: Person; reason?: string }) {
  return (
    <div className="identity">
      <span aria-hidden="true" data-person={p.id}>
        {p.name
          .split(" ")
          .map((n) => n[0])
          .join("")}
      </span>
      <div>
        <b>{p.name}</b>
        <small>{reason || "@" + p.username}</small>
      </div>
    </div>
  );
}
function Safety({ p, run }: { p: Person; run: Run }) {
  return (
    <details className="safe">
      <summary>Safety</summary>
      <button type="button" className="text" onClick={() => run({ action: "report", who: p.id })}>
        {publicApp ? "Flag profile" : "Report in demo"}
      </button>
      <button
        type="button"
        className="text"
        onClick={() => {
          if (confirm("Block " + p.name + "? This ends any friendship and cancels requests."))
            run({ action: "block", who: p.id });
        }}
      >
        Block
      </button>
    </details>
  );
}
function PersonRow({ p, run, source }: { p: Card; run: Run; source?: Command["source"] }) {
  const base = { who: p.id, id: p.edge };
  return (
    <article className="person-row">
      <Identity p={p} reason={p.reason} />
      <div className="social-actions">
        {p.relation === "friends" && (
          <button
            type="button"
            className="text"
            aria-pressed={p.sharingTo}
            onClick={() => {
              if (
                p.sharingTo ||
                confirm(
                  "Share your exact free and busy times with " +
                    p.name +
                    "? Your personal calendar stays private.",
                )
              )
                run({ action: "share", who: p.id, enabled: !p.sharingTo });
            }}
          >
            {publicApp
              ? p.sharingTo
                ? "Stop sharing"
                : "Share availability"
              : p.sharingTo
                ? "Stop demo sharing"
                : "Share demo availability"}
          </button>
        )}
        {p.relation === "friends" ? (
          <button
            className="outline"
            type="button"
            onClick={() => {
              if (confirm("Remove " + p.name + " from friends?"))
                run({ ...base, action: "remove" });
            }}
          >
            Remove friend
          </button>
        ) : p.relation === "incoming" ? (
          <>
            <button
              type="button"
              className="primary"
              onClick={() => run({ ...base, action: "accept" })}
            >
              Accept
            </button>
            <button
              type="button"
              className="outline"
              onClick={() => run({ ...base, action: "decline" })}
            >
              Decline
            </button>
          </>
        ) : p.relation === "outgoing" ? (
          <>
            <span>Pending</span>
            <button
              type="button"
              className="outline"
              onClick={() => run({ ...base, action: "cancel" })}
            >
              Cancel request
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="primary"
              onClick={() => run({ action: "send", who: p.id, source })}
            >
              <UserPlus size={16} />
              Add friend
            </button>
            {p.reason && (
              <button
                type="button"
                className="bare"
                onClick={() => run({ ...base, action: "dismiss" })}
              >
                Dismiss
              </button>
            )}
          </>
        )}
      </div>
      <Safety p={p} run={run} />
    </article>
  );
}
function GroupForm({ run, g }: { run: Run; g?: Group }) {
  return (
    <form
      className="group-form"
      onSubmit={(ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const f = new FormData(el);
        run({
          action: g ? "rename" : "create",
          id: g?.id,
          name: String(f.get("name")),
          description: String(f.get("description")),
        });
        if (!g) el.reset();
      }}
    >
      <label>
        Group name
        <input
          required
          name="name"
          maxLength={60}
          defaultValue={g?.name}
          placeholder="Weekend crew"
        />
      </label>
      <label>
        Description (optional)
        <input name="description" maxLength={180} defaultValue={g?.description} />
      </label>
      <button type="submit" className="primary">
        {g ? "Save group" : "Create group"}
      </button>
    </form>
  );
}
function GroupRow({ g, d, run }: { g: Group; d: SocialView; run: Run }) {
  const [who, select] = useState("");
  const send = (action: Command["action"], id?: string) => run({ action, id: g.id, who: id });
  const invite = g.eligible.find((p) => p.id === who);
  return (
    <article className="group-card">
      <h3>{g.name}</h3>
      <p>{g.description}</p>
      {g.invited ? (
        <div className="social-actions">
          <button type="button" className="primary" onClick={() => send("join")}>
            Join group
          </button>
          <button type="button" className="outline" onClick={() => send("reject")}>
            Decline invite
          </button>
        </div>
      ) : (
        <>
          {g.restricted ? (
            <p>Group details are unavailable.</p>
          ) : (
            <>
              <small>{g.owner ? "You own this group" : "You’re a member"}</small>
              {g.members.map((p) => (
                <div className="group-line" key={p.id}>
                  <Identity p={p} />
                  {g.owner && p.id !== d.actor.id && (
                    <div className="social-actions">
                      {!g.offered && d.friends.some((x) => x.id === p.id) && (
                        <button
                          type="button"
                          className="text"
                          onClick={() => {
                            if (
                              confirm(
                                "Offer ownership to " +
                                  p.name +
                                  "? You remain owner until they accept.",
                              )
                            )
                              send("offer", p.id);
                          }}
                        >
                          Offer ownership
                        </button>
                      )}
                      <button
                        type="button"
                        className="bare"
                        onClick={() => {
                          if (confirm("Remove this member?")) send("kick", p.id);
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {g.pending.map((p) => (
                <div className="group-line" key={p.id}>
                  <Identity p={p} reason="Invitation pending" />
                  <button type="button" className="text" onClick={() => send("withdraw", p.id)}>
                    Withdraw invite
                  </button>
                </div>
              ))}
              {g.transfer && (
                <div className="social-actions">
                  <button
                    className="primary"
                    type="button"
                    onClick={() => {
                      if (confirm("Become owner? Pending invitations will close.")) send("take");
                    }}
                  >
                    Accept ownership
                  </button>
                  <button className="outline" type="button" onClick={() => send("refuse")}>
                    Decline ownership
                  </button>
                </div>
              )}
              {g.offered && (
                <button type="button" className="text" onClick={() => send("revoke")}>
                  Cancel ownership offer
                </button>
              )}
              {g.owner && (
                <>
                  {g.eligible.length ? (
                    <div className="group-line">
                      <select
                        aria-label="Invite a friend"
                        value={invite?.id ?? ""}
                        onChange={(ev) => select(ev.target.value)}
                      >
                        <option value="">Select a friend</option>
                        {g.eligible.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="primary"
                        disabled={!invite}
                        onClick={() => {
                          if (invite && confirm("Invite " + invite.name + " to " + g.name + "?"))
                            send("invite", invite.id);
                        }}
                      >
                        Send invite
                      </button>
                    </div>
                  ) : (
                    <p>No other eligible friends to invite.</p>
                  )}
                  <details>
                    <summary>Edit group</summary>
                    <GroupForm run={run} g={g} />
                  </details>
                </>
              )}
            </>
          )}
          <div className="social-actions">
            <button
              type="button"
              className="bare"
              onClick={() => {
                if (
                  confirm(
                    g.owner ? "Archive this group and close all invitations?" : "Leave this group?",
                  )
                )
                  send(g.owner ? "archive" : "leave");
              }}
            >
              {g.owner ? "Archive group" : "Leave group"}
            </button>
            <button type="button" className="bare" onClick={() => send("reportGroup")}>
              <Flag size={14} />
              {publicApp ? "Flag profile" : "Report in demo"}
            </button>
          </div>
        </>
      )}
    </article>
  );
}
const labels = {
  eventInvite: "invited you to an event.",
  eventUpdate: "updated an event.",
  eventResponse: "responded to your invitation.",
  eventCancel: "cancelled an event.",
  request: "sent a friend request",
  accepted: "accepted your friend request",
  invitation: "invited you to",
  joined: "joined",
  transfer: "offered you ownership of",
  transferred: "accepted ownership of",
};
function Content({ path, d, run, go }: Go & { path: string; d: SocialView; run: Run }) {
  const { total } = useCounts(d.revision);
  const [searched, search] = useState(false);
  const incoming = d.requests.filter((x) => x.relation === "incoming");
  const outgoing = d.requests.filter((x) => x.relation === "outgoing");
  const rows = (list: Card[], source?: Command["source"]) =>
    list.map((p) => <PersonRow p={p} key={p.id} source={source} run={run} />);
  if (path === "/friends")
    return (
      <>
        <p>
          {publicApp
            ? "Search by exact username. Both people need Profile visibility enabled in Settings."
            : "Look up an exact demo username. Try @sam.s."}
        </p>
        <form
          className="lookup"
          onSubmit={(ev) => {
            ev.preventDefault();
            search(true);
            run({ action: "lookup", name: String(new FormData(ev.currentTarget).get("username")) });
          }}
        >
          <label>
            <Search size={18} />
            <input
              autoComplete="off"
              name="username"
              onChange={() => search(false)}
              aria-label="Exact username"
              placeholder="@username"
              required
              maxLength={40}
            />
          </label>
          <button className="primary" type="submit">
            Find
          </button>
        </form>
        {searched &&
          (d.found ? rows([d.found], "lookup") : <p role="status">No available profile found.</p>)}
        {incoming.length > 0 && (
          <button type="button" className="callout" onClick={() => go("/requests")}>
            <UserPlus size={19} />
            {incoming.length} incoming {incoming.length === 1 ? "request" : "requests"}
            <ChevronRight size={17} />
          </button>
        )}
        <h2>Your friends</h2>
        {rows(d.friends.filter((p) => !searched || p.id !== d.found?.id))}
        {!d.friends.length && <p>Add someone by username.</p>}
        {!!d.blocked.length && (
          <details>
            <summary>Blocked profiles</summary>
            {d.blocked.map((p) => (
              <div className="group-line" key={p.id}>
                <Identity p={p} />
                <button
                  type="button"
                  className="outline"
                  onClick={() => run({ action: "unblock", who: p.id })}
                >
                  Unblock
                </button>
              </div>
            ))}
          </details>
        )}
      </>
    );
  if (path === "/requests")
    return (
      <>
        <h2>Incoming</h2>
        {rows(incoming)}
        {!incoming.length && <p>No incoming requests.</p>}
        <h2>Sent</h2>
        {rows(outgoing)}
        {!outgoing.length && <p>No pending requests.</p>}
      </>
    );
  if (path === "/groups")
    return (
      <>
        <p>Invite friends to a private group. Joining never shares a calendar.</p>
        <GroupForm run={run} />
        {!d.groups.length && <p>No groups or invitations yet.</p>}
        {d.groups.map((g) => (
          <GroupRow key={g.id} g={g} d={d} run={run} />
        ))}
      </>
    );
  const period = (ms: number) => {
    if (!ms) return "Earlier";
    const date = new Date(ms),
      now = new Date();
    if (date.toDateString() === now.toDateString()) return "Today";
    now.setDate(now.getDate() - 1);
    return date.toDateString() === now.toDateString()
      ? "Yesterday"
      : date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  };
  if (path === "/inbox")
    return (
      <>
        {total > 0 && (
          <button type="button" className="outline" onClick={() => go("/messages")}>
            Messages · {total} unread
          </button>
        )}
        {d.inbox.some((n) => !n.read) && (
          <button type="button" className="text" onClick={() => run({ action: "readAll" })}>
            <Check size={16} />
            Mark all read
          </button>
        )}
        {!total && !d.inbox.length && <p>Nothing new in this inbox.</p>}
        {d.inbox.map((n, i) => (
          <article className="notice-card" key={n.id}>
            {(!i || period(d.inbox[i - 1].created) !== period(n.created)) && (
              <h2>{period(n.created)}</h2>
            )}
            <Portrait person={n.actor} />
            <p>
              {!n.read && <strong>New · </strong>}
              <b>{n.actor.name}</b> {labels[n.kind]} {n.group}{" "}
              {n.created > 0 && (
                <small>
                  {new Date(n.created).toLocaleTimeString([], {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </small>
              )}
            </p>
            <div className="social-actions">
              <button
                type="button"
                className="outline"
                onClick={() =>
                  go(
                    n.kind.startsWith("event")
                      ? "/events"
                      : n.kind === "request"
                        ? "/requests"
                        : n.kind === "accepted"
                          ? "/friends"
                          : "/groups",
                  )
                }
              >
                Review
              </button>
              {!n.read && (
                <button
                  type="button"
                  className="text"
                  onClick={() => run({ action: "read", id: n.id })}
                >
                  Mark read
                </button>
              )}
              <button
                type="button"
                className="bare"
                onClick={() => run({ action: "hide", id: n.id })}
              >
                Dismiss
              </button>
            </div>
          </article>
        ))}
      </>
    );
  if (publicApp && ["/classmates", "/suggestions"].includes(path))
    return <p>Use Friends to find people by username.</p>;
  if (path === "/classmates")
    return (
      <>
        <p>
          Try matching fictional timetables. Both profiles must opt in. A possible match doesn’t
          verify enrollment. Your own timetable stays private.
        </p>
        <button
          type="button"
          className="callout"
          aria-pressed={d.discovery}
          onClick={() => run({ action: "discover", enabled: !d.discovery })}
        >
          <Shield size={18} />
          {d.discovery ? "Turn off demo discovery" : "Enable demo discovery"}
          <ChevronRight size={17} />
        </button>
        {d.discovery ? (
          d.classmates.length ? (
            rows(d.classmates, "classmate")
          ) : (
            <p>No eligible suggestions right now.</p>
          )
        ) : (
          <p>Discovery is off for this demo profile.</p>
        )}
      </>
    );
  return (
    <>
      <p>
        Based on shared connections and eligible class matches. Dismiss a suggestion to hide it for
        seven days.
      </p>
      {rows(d.suggestions, "suggestion")}
      {!d.suggestions.length && <p>No suggestions right now.</p>}
    </>
  );
}
export default function Social({ path, go }: Go & { path: string }) {
  const { query, mutation, message } = useSocial();
  const [feedback, inform] = useState("");
  const d = query.data;
  if (query.isError)
    return (
      <div className="social">
        <p role="alert">
          Couldn’t load your connections.{" "}
          <button type="button" className="text" onClick={() => query.refetch()}>
            Retry
          </button>
        </p>
      </div>
    );
  if (!d)
    return (
      <p className="social" role="status">
        Loading friends…
      </p>
    );
  function run(c: Command) {
    if (mutation.isPending) return;
    inform("");
    mutation.mutate(c, {
      onSuccess: () =>
        inform(
          c.action.startsWith("report")
            ? publicApp
              ? "Flag saved. No automatic review."
              : "Report recorded in this simulation only. No moderator was contacted."
            : c.action === "send"
              ? publicApp
                ? "Friend request sent."
                : "Request sent in the demo."
              : c.action === "block"
                ? "Profile blocked."
                : c.action === "unblock"
                  ? "Unblocked. Previous connections stay removed."
                  : "",
        ),
    });
  }
  return (
    <div className="social" data-activity={path === "/inbox"}>
      {!publicApp && (
        <div className="demo-top">
          <div>
            <span className="demo-label">Fictional demo</span>
            <p>Switch profiles to try both sides. No real people are contacted.</p>
          </div>
          <label>
            Viewing as
            <select
              value={d.actor.id}
              disabled={mutation.isPending}
              onChange={(ev) => run({ action: "switch", who: ev.target.value })}
            >
              {cast.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · @{p.username}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="social-layout">
        <aside aria-label="Connections">
          {sections
            .filter(([url]) => !publicApp || !["/classmates", "/suggestions"].includes(url))
            .map(([url, title, Icon]) => {
              const count =
                url === "/requests"
                  ? d.requests.filter((p) => p.relation === "incoming").length
                  : url === "/inbox"
                    ? d.inbox.filter((n) => !n.read).length
                    : url === "/groups"
                      ? d.groups.filter((g) => g.invited || g.transfer).length
                      : 0;
              return (
                <button
                  type="button"
                  key={url}
                  aria-current={path === url ? "page" : undefined}
                  onClick={() => go(url)}
                >
                  <Icon size={18} />
                  {title}
                  {count > 0 && <span>{count > 99 ? "99+" : count}</span>}
                </button>
              );
            })}
        </aside>
        <section>
          {path === "/inbox" && (
            <button
              type="button"
              className="activityBack"
              aria-label="Back home"
              onClick={() => go("/")}
            >
              <ChevronLeft />
            </button>
          )}{" "}
          <h1 tabIndex={-1}>
            {path === "/inbox" ? (
              <>
                Activity<span>.</span>
              </>
            ) : (
              sections.find(([url]) => url === path)?.[1]
            )}
          </h1>
          {message && <p role="alert">{message}</p>}
          {feedback && <p role="status">{feedback}</p>}
          <fieldset disabled={mutation.isPending}>
            <Content key={d.actor.id} path={path} go={go} d={d} run={run} />
          </fieldset>
        </section>
      </div>
    </div>
  );
}
