import { z } from "zod";
import { type Academic, emptyAcademic } from "./academic";
import { type Book, changeEvent, eventAction, eventNotices, letter, letters } from "./events";
import { compatible, type Eligibility } from "./matching";

// All IDs below are fictional actors, scoped to one guest's simulation.
export const cast = [
  { id: "p1", name: "Alex Chen", username: "alex.c" },
  { id: "p2", name: "Maya Roy", username: "maya.r" },
  { id: "p3", name: "Noah Martin", username: "noah.m" },
  { id: "p4", name: "Léa Park", username: "lea.p" },
  { id: "p5", name: "Jules Petit", username: "jules.p" },
  { id: "p6", name: "Sam Silva", username: "sam.s" },
];
const person = z.strictObject({ id: z.string(), name: z.string(), username: z.string() });
const types = z.enum([
  ...eventNotices.options,
  "request",
  "accepted",
  "invitation",
  "joined",
  "transfer",
  "transferred",
]);
const card = person.extend({
  sharesWithMe: z.boolean(),
  sharingTo: z.boolean(),
  relation: z.enum(["none", "incoming", "outgoing", "friends"]),
  edge: z.string(),
  reason: z.string(),
});
export const viewSchema = z.strictObject({
  revision: z.int(),
  actor: person,
  events: z.array(letter),
  reminders: z.boolean(),
  discovery: z.boolean(),
  found: card.nullable(),
  friends: z.array(card),
  requests: z.array(card),
  suggestions: z.array(card),
  classmates: z.array(card),
  blocked: z.array(person),
  groups: z.array(
    z.strictObject({
      id: z.string(),
      name: z.string(),
      description: z.string(),
      owner: z.boolean(),
      restricted: z.boolean(),
      invited: z.boolean(),
      transfer: z.boolean(),
      offered: z.boolean(),
      members: z.array(person),
      pending: z.array(person),
      eligible: z.array(person),
    }),
  ),
  inbox: z.array(
    z.strictObject({
      id: z.string(),
      kind: types,
      source: z.string(),
      actor: person,
      created: z.number(),
      read: z.boolean(),
      group: z.string(),
    }),
  ),
});
export type SocialView = z.infer<typeof viewSchema>;
const action = z.enum([
  "event",
  "switch",
  "lookup",
  "send",
  "accept",
  "decline",
  "cancel",
  "remove",
  "block",
  "unblock",
  "report",
  "dismiss",
  "share",
  "discover",
  "read",
  "readAll",
  "hide",
  "create",
  "rename",
  "archive",
  "invite",
  "withdraw",
  "join",
  "reject",
  "leave",
  "kick",
  "offer",
  "take",
  "refuse",
  "revoke",
  "reportGroup",
]);
export const command = z.strictObject({
  action,
  event: eventAction.optional(),
  who: z.string().max(36).optional(),
  id: z.string().max(48).optional(),
  name: z.string().trim().max(60).optional(),
  description: z.string().trim().max(180).optional(),
  source: z.enum(["lookup", "suggestion", "classmate"]).optional(),
  enabled: z.boolean().optional(),
});
export type Command = z.infer<typeof command>;
export const envelope = z.strictObject({
  command,
  revision: z.int().nonnegative(),
  operation: z.uuid(),
});
type Edge = { id: string; sender: string; accepted: boolean };
type Group = {
  id: string;
  name: string;
  description: string;
  owner: string;
  members: string[];
  pending: string[];
  offer: string;
};
type Notice = {
  id: string;
  kind: z.infer<typeof types>;
  actor: string;
  recipient: string;
  source: string;
  created: number;
  read: number | null;
};
export type Demo = Book & {
  people?: typeof cast;
  sharing?: string[];
  revision: number;
  actor: string;
  profiles: Record<string, Eligibility>;
  edges: Record<string, Edge>;
  groups: Group[];
  grants?: string[];
  blocks: string[];
  hidden: Record<string, number>;
  cooldown: Record<string, number>;
  inbox: Notice[];
  reports: string[];
  search: string;
  budgets: Record<string, number[]>;
};
const day = 86400000;
const pair = (a: string, b: string) => [a, b].sort().join("|");
const direct = (a: string, b: string) => a + ":" + b;
const profile = (s: Demo, id: string) => (s.people ?? cast).find((p) => p.id === id);
function assert(ok: unknown): asserts ok {
  if (!ok) throw Error("Unavailable");
}
function blocked(s: Demo, a: string, b: string) {
  return s.blocks.includes(direct(a, b)) || s.blocks.includes(direct(b, a));
}
function allowed(s: Demo, a: string, b: string) {
  return (
    a !== b &&
    !!profile(s, a) &&
    !!profile(s, b) &&
    s.profiles[a].active &&
    s.profiles[b].active &&
    s.profiles[b].visible &&
    !blocked(s, a, b)
  );
}
export function friends(s: Demo, a: string, b: string) {
  return allowed(s, a, b) && allowed(s, b, a) && s.edges[pair(a, b)]?.accepted === true;
}
function sample(id: string): Academic {
  const start = "2027-01-18",
    end = "2027-05-18";
  return {
    ...emptyAcademic(),
    terms: [
      {
        id: "winter-" + id,
        campus: "qc104-1",
        season: "Winter",
        start,
        end,
        confirmed: true,
        successor: null,
        adjustments: {},
        courses: [
          {
            id: "course-" + id,
            title: "Sample",
            code: "",
            section: "",
            meetings: [
              {
                id: "meeting-" + id,
                kind: "Lecture",
                start,
                end,
                weekday: 1,
                from: "10:00",
                to: "11:30",
                location: "Campus",
                room: ["p1", "p4", "p5"].includes(id) ? "D-209" : "B-" + id,
                interval: 1,
                changes: {},
              },
            ],
          },
        ],
      },
    ],
  };
}
export function demo(): Demo {
  const profiles = Object.fromEntries(
    cast.map(({ id }) => [
      id,
      { active: true, approved: true, visible: true, discovery: id !== "p1" },
    ]),
  );
  return {
    revision: 0,
    actor: "p1",
    profiles,
    grants: ["p2:p1"],
    blocks: [],
    reports: [],
    hidden: {},
    cooldown: {},
    search: "",
    budgets: {},
    edges: {
      "p1|p2": { id: "a", sender: "p2", accepted: true },
      "p2|p4": { id: "b", sender: "p2", accepted: true },
      "p1|p3": { id: "c", sender: "p3", accepted: false },
    },
    groups: [],
    inbox: [
      {
        id: "sample",
        actor: "p3",
        recipient: "p1",
        kind: "request",
        source: "c",
        created: 0,
        read: null,
      },
    ],
  };
}
function restricted(s: Demo, g: Group, id: string) {
  return g.members.some((m) => m !== id && (!allowed(s, id, m) || !allowed(s, m, id)));
}
function canInvite(s: Demo, g: Group, id: string) {
  return (
    !restricted(s, g, g.owner) &&
    friends(s, g.owner, id) &&
    !g.members.includes(id) &&
    !restricted(s, g, id)
  );
}
function notice(s: Demo, recipient: string, kind: Notice["kind"], source: string, now: number) {
  s.inbox.unshift({
    id: crypto.randomUUID(),
    actor: s.actor,
    recipient,
    kind,
    source,
    created: now,
    read: null,
  });
  let n = 0;
  s.inbox = s.inbox.filter((x) => x.recipient !== recipient || ++n <= 30);
}
function live(s: Demo, n: Notice, now: number) {
  const a = n.recipient,
    b = n.actor;
  if ((n.created && n.created + 30 * day <= now) || !allowed(s, a, b)) return false;
  if (n.kind.startsWith("event")) {
    const event = s.events?.find((x) => x.id === n.source);
    return (
      !!event &&
      event.cancelled === (n.kind === "eventCancel") &&
      event.members.some(
        (m) => !m.revoked && ((event.host === a && b === m.id) || (event.host === b && a === m.id)),
      )
    );
  }
  const e = s.edges[pair(a, b)];
  if (n.kind === "request" || n.kind === "accepted")
    return e?.id === n.source && e.accepted === (n.kind === "accepted");
  const g = s.groups.find((x) => x.id === n.source);
  if (!g || restricted(s, g, a) || !g.members.includes(b)) return false;
  if (n.kind === "invitation") return g.owner === b && g.pending.includes(a) && canInvite(s, g, a);
  if (n.kind === "transfer") return g.owner === b && g.offer === a;
  return g.members.includes(a);
}
function relation(s: Demo, b: string): z.infer<typeof card>["relation"] {
  const e = s.edges[pair(s.actor, b)];
  return !e ? "none" : e.accepted ? "friends" : e.sender === s.actor ? "outgoing" : "incoming";
}
const named = (s: Demo, ids: string[]) => (s.people ?? cast).filter((p) => ids.includes(p.id));
export function project(s: Demo, now: number): SocialView {
  const a = s.actor;
  const actor = profile(s, a);
  assert(actor && s.profiles[a].active);
  const visible = (s.people ?? cast).filter((p) => allowed(s, a, p.id));
  const cards = visible.map((p) => ({
    ...p,
    sharesWithMe: granted(s, p.id, a),
    sharingTo: granted(s, a, p.id),
    relation: relation(s, p.id),
    edge: s.edges[pair(a, p.id)]?.id ?? "",
    reason: "",
  }));
  const connected = cards.filter((x) => x.relation === "friends");
  const ranked = cards
    .flatMap((p) => {
      const b = p.id;
      if (
        p.relation !== "none" ||
        s.hidden[direct(a, b)] > now ||
        s.cooldown[pair(a, b)] > now ||
        !s.profiles[b].approved ||
        !s.profiles[a].approved
      )
        return [];
      const common = s.people
        ? 0
        : compatible(sample(a), sample(b), s.profiles[a], s.profiles[b], "2027-02-01", true);
      const mutual = connected.filter((f) => friends(s, f.id, b)).length;
      return common || mutual
        ? [{ p, common, mutual, score: 3 * common + Math.min(5, mutual) }]
        : [];
    })
    .sort((x, y) => y.score - x.score || x.p.id.localeCompare(y.p.id));
  const groups = s.groups
    .filter((g) => g.members.includes(a) || (g.pending.includes(a) && canInvite(s, g, a)))
    .map((g) => {
      const owner = g.owner === a,
        limited = restricted(s, g, a),
        invited = g.pending.includes(a);
      return {
        id: g.id,
        name: limited ? "Restricted group" : g.name,
        description: limited ? "" : g.description,
        owner,
        restricted: limited,
        invited,
        transfer: !limited && g.offer === a,
        offered: !limited && owner && !!g.offer,
        members: limited || invited ? [] : named(s, g.members),
        pending:
          !limited && owner
            ? named(
                s,
                g.pending.filter((id) => canInvite(s, g, id)),
              )
            : [],
        eligible:
          !limited && owner
            ? (s.people ?? cast).filter((p) => canInvite(s, g, p.id) && !g.pending.includes(p.id))
            : [],
      };
    });
  return {
    revision: s.revision,
    events: letters(s, a, now),
    reminders: s.reminders?.[a] !== undefined,
    actor,
    discovery: s.profiles[a].discovery,
    found: cards.find((p) => p.username === s.search && !(s.cooldown[pair(a, p.id)] > now)) ?? null,
    friends: connected,
    requests: cards.filter((p) => ["incoming", "outgoing"].includes(p.relation)),
    suggestions: ranked.map(({ p, common }) => ({
      ...p,
      reason: common ? "You may share a class" : "Mutual friends",
    })),
    classmates: ranked
      .filter((x) => x.common)
      .map(({ p }) => ({ ...p, reason: "You may share a class" })),
    blocked: (s.people ?? cast).filter((p) => s.blocks.includes(direct(a, p.id))),
    groups,
    inbox: s.inbox
      .filter((n) => n.recipient === a && live(s, n, now))
      .map((n) => ({
        id: n.id,
        kind: n.kind,
        source: n.source,
        created: n.created,
        read: n.read !== null,
        actor: profile(s, n.actor) ?? actor,
        group: groups.find((g) => g.id === n.source)?.name ?? "",
      })),
  };
}
function groupAction(s: Demo, c: Command, now: number) {
  const a = s.actor,
    b = c.who ?? "",
    action = c.action;
  const g = s.groups.find((x) => x.id === c.id);
  if (action === "create") {
    assert(c.name && s.groups.filter((g) => g.owner === a).length < 12);
    s.groups.push({
      id: crypto.randomUUID(),
      owner: a,
      name: c.name,
      description: c.description ?? "",
      members: [a],
      pending: [],
      offer: "",
    });
    return;
  }
  assert(g);
  if (action === "join" || action === "reject") {
    assert(g.pending.includes(a));
    g.pending = g.pending.filter((x) => x !== a);
    if (action === "join") {
      assert(canInvite(s, g, a) && g.members.length < 6);
      g.members.push(a);
      notice(s, g.owner, "joined", g.id, now);
    }
    return;
  }
  assert(g.members.includes(a));
  if (action === "reportGroup") {
    s.reports.push(direct(a, g.id));
    return;
  }
  if (action === "leave") {
    assert(a !== g.owner);
    g.members = g.members.filter((x) => x !== a);
    if (g.offer === a) g.offer = "";
    return;
  }
  if (action === "take" || action === "refuse") {
    assert(g.offer === a && g.owner !== a && !restricted(s, g, a));
    g.offer = "";
    if (action === "take") {
      assert(friends(s, g.owner, a));
      notice(s, g.owner, "transferred", g.id, now);
      g.owner = a;
      g.pending = [];
    }
    return;
  }
  assert(g.owner === a);
  if (action === "archive") {
    s.groups = s.groups.filter((x) => x !== g);
    return;
  }
  assert(!restricted(s, g, a));
  switch (action) {
    case "rename":
      assert(c.name);
      g.name = c.name;
      g.description = c.description ?? "";
      break;
    case "invite":
      assert(
        canInvite(s, g, b) && !g.pending.includes(b) && g.members.length + g.pending.length < 6,
      );
      g.pending.push(b);
      notice(s, b, "invitation", g.id, now);
      break;
    case "withdraw":
      assert(g.pending.includes(b));
      g.pending = g.pending.filter((x) => x !== b);
      break;
    case "offer":
      assert(!g.offer && g.members.includes(b) && friends(s, a, b));
      g.offer = b;
      notice(s, b, "transfer", g.id, now);
      break;
    case "revoke":
      g.offer = "";
      break;
    case "kick":
      assert(a !== b && g.members.includes(b));
      g.members = g.members.filter((x) => x !== b);
      if (g.offer === b) g.offer = "";
      break;
    default:
      throw Error("Unavailable");
  }
}
export function applySocial(old: Demo, input: z.infer<typeof envelope>, now: number): Demo {
  const { revision, command: c } = envelope.parse(input);
  if (old.revision !== revision) throw Error("Stale");
  const s = structuredClone(old);
  const a = s.actor,
    b = c.who ?? "",
    action = c.action,
    k = pair(a, b),
    edge = s.edges[k];
  assert(s.profiles[a]?.active);
  if (["event", "lookup", "send", "invite", "report", "reportGroup"].includes(action)) {
    const bucket = a + action;
    const recent = (s.budgets[bucket] ?? []).filter((t) => t > now - 60000);
    if (recent.length >= 12) throw Error("Limited");
    s.budgets[bucket] = [...recent, now];
  }
  switch (action) {
    case "event": {
      assert(c.event);
      changeEvent(
        s,
        a,
        c.event,
        now,
        (id) => friends(s, a, id),
        (x, y) => allowed(s, x, y) && allowed(s, y, x),
        (id, kind, source) => notice(s, id, kind, source, now),
      );
      break;
    }
    case "switch":
      assert(profile(s, b) && s.profiles[b].active);
      s.actor = b;
      s.search = "";
      break;
    case "lookup":
      s.search =
        (s.people ?? cast).find(
          (person) =>
            person.username === (c.name ?? "").toLowerCase().replace(/^@/, "") &&
            allowed(s, a, person.id),
        )?.username ?? "";
      break;
    case "share": {
      assert(friends(s, a, b) && typeof c.enabled === "boolean");
      s.grants = (s.grants ?? []).filter((k) => k !== direct(a, b));
      if (c.enabled) s.grants.push(direct(a, b));
      break;
    }
    case "discover":
      assert(typeof c.enabled === "boolean");
      s.profiles[a].discovery = c.enabled;
      break;
    case "read":
    case "hide":
    case "readAll": {
      const current = s.inbox.filter(
        (n) => n.recipient === a && live(s, n, now) && (action === "readAll" || c.id === n.id),
      );
      if (action !== "readAll") assert(current.length === 1);
      if (action === "hide") s.inbox = s.inbox.filter((n) => !current.includes(n));
      else for (const n of current) n.read ??= now;
      break;
    }
    case "block":
    case "unblock":
    case "report":
    case "dismiss":
    case "send":
    case "cancel":
    case "remove":
    case "accept":
    case "decline": {
      assert(a !== b && profile(s, b));
      if (action === "unblock") {
        s.blocks = s.blocks.filter((x) => x !== direct(a, b));
        break;
      }
      assert(allowed(s, a, b));
      if (action === "block") {
        s.blocks.push(direct(a, b));
        delete s.edges[k];
        break;
      }
      if (action === "report") {
        s.reports.push(direct(a, b));
        s.hidden[direct(a, b)] = now + 30 * day;
        break;
      }
      if (action === "dismiss") {
        s.hidden[direct(a, b)] = now + 7 * day;
        break;
      }
      if (action === "send") {
        assert(!edge && !(s.cooldown[k] > now) && allowed(s, b, a));
        const visible = project(s, now);
        assert(
          c.source === "lookup"
            ? visible.found?.id === b
            : c.source === "classmate"
              ? visible.classmates.some((p) => p.id === b)
              : visible.suggestions.some((p) => p.id === b),
        );
        const id = crypto.randomUUID();
        s.edges[k] = { id, sender: a, accepted: false };
        notice(s, b, "request", id, now);
        break;
      }
      assert(edge && edge.id === c.id);
      if (action === "remove") {
        assert(edge.accepted);
        delete s.edges[k];
        break;
      }
      assert(!edge.accepted && (action === "cancel" ? edge.sender === a : edge.sender !== a));
      if (action === "accept") {
        edge.accepted = true;
        notice(s, b, "accepted", edge.id, now);
      } else {
        delete s.edges[k];
        s.cooldown[k] = now + day;
      }
      break;
    }
    default:
      groupAction(s, c, now);
  }
  for (const g of s.groups) {
    g.pending = g.pending.filter((x) => canInvite(s, g, x));
    if (g.offer && (!friends(s, g.owner, g.offer) || restricted(s, g, g.offer))) g.offer = "";
  }
  for (const e of s.events ?? []) {
    const active = e.members.filter((m) => !m.revoked);
    const unsafe = active.filter(
      (m) =>
        !allowed(s, e.host, m.id) ||
        !allowed(s, m.id, e.host) ||
        active.some((other) => other !== m && blocked(s, m.id, other.id)),
    );
    for (const m of unsafe) m.revoked = true;
  }
  s.inbox = s.inbox.filter((n) => live(s, n, now));
  s.reports = [...new Set(s.reports)].slice(-60);
  s.grants = s.grants?.filter((k) => {
    const [from, to] = k.split(":");
    return friends(s, from, to);
  });
  s.revision++;
  return s;
}
export function granted(s: Demo, from: string, to: string) {
  return (
    (!s.sharing || s.sharing.includes(from)) &&
    friends(s, from, to) &&
    !!s.grants?.includes(direct(from, to))
  );
}
export function selectable(s: Demo, group: string, grants: ReadonlySet<string>) {
  const g = s.groups.find((x) => x.id === group);
  if (!g?.members.includes(s.actor) || restricted(s, g, s.actor)) return [];
  return g.members.filter((b) => friends(s, s.actor, b) && grants.has(b));
}
