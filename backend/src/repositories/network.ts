import { add, range } from "../../../shared/calendar";
import { authorize, comparison, recommend } from "../../../shared/planner";
import { applySocial, type Demo, envelope, granted, project } from "../../../shared/social";
import { Rejection, readJson } from "../middleware/problem";
import { calendarRange } from "./calendar";

type Member = {
  id: string;
  username: string;
  name: string;
  visible: number;
  sharing: number;
  owner: string;
  version: number;
};
export async function network(db: D1Database, actor: string) {
  const [people, snapshot] = await db.batch<Member & { payload: string }>([
    db.prepare(
      "SELECT a.person id,a.handle username,v.name,v.visible,v.sharing,v.id owner,v.version FROM yf_account a JOIN preview_viewer v ON v.id=a.owner WHERE v.completed IS NOT NULL",
    ),
    db.prepare("SELECT payload FROM preview_social WHERE owner='network'"),
  ]);
  const rows = people.results;
  if (!rows.some((x) => x.id === actor)) throw new Rejection("forbidden");
  const graph: Demo & { searches?: Record<string, string> } = snapshot.results[0]
    ? JSON.parse(snapshot.results[0].payload)
    : {
        revision: 0,
        edges: {},
        grants: [],
        blocks: [],
        reports: [],
        hidden: {},
        cooldown: {},
        budgets: {},
        groups: [],
        inbox: [],
      };
  graph.actor = actor;
  graph.people = rows.map(({ id, username, name }) => ({ id, username, name }));
  graph.profiles = Object.fromEntries(
    rows.map((p) => [
      p.id,
      { active: true, approved: false, visible: !!p.visible, discovery: false },
    ]),
  );
  graph.sharing = rows.filter((p) => p.sharing).map((p) => p.id);
  graph.search = graph.searches?.[actor] ?? "";
  return { graph, rows };
}
export async function connections(db: D1Database, actor: string, req: Request) {
  const { graph } = await network(db, actor);
  const now = Date.now();
  if (req.method === "GET") return project(graph, now);
  if (req.method !== "POST") throw new Rejection("method_not_allowed");
  const input = envelope.parse(await readJson(req, 16384));
  const c = input.command;
  if (
    c.action === "switch" ||
    c.action === "discover" ||
    (c.action === "share" && c.enabled && !graph.sharing?.includes(actor))
  )
    throw new Rejection("forbidden");
  if (input.revision !== graph.revision) throw new Rejection("stale");
  let next: Demo;
  try {
    next = applySocial(graph, input, now);
  } catch (e) {
    throw new Rejection(e instanceof Error && e.message === "Limited" ? "rate_limited" : "invalid");
  }
  const searches = { ...graph.searches, [actor]: next.search };
  const payload = JSON.stringify({
    ...next,
    searches,
    people: undefined,
    profiles: undefined,
    actor: undefined,
    sharing: undefined,
    search: undefined,
  });
  if (new TextEncoder().encode(payload).length > 1800000) throw new Rejection("too_large");
  const statements = [
    db
      .prepare(
        "INSERT INTO preview_social(owner,version,payload,operation,updated) VALUES('network',?,?,?,?) ON CONFLICT(owner) DO UPDATE SET version=excluded.version,payload=excluded.payload,operation=excluded.operation,updated=excluded.updated WHERE preview_social.version=?",
      )
      .bind(next.revision, payload, input.operation, now, graph.revision),
  ];
  const edge = graph.edges[[actor, c.who ?? ""].sort().join("|")];
  if (edge && (c.action === "remove" || c.action === "block"))
    statements.push(
      db
        .prepare("DELETE FROM preview_dm WHERE changes()=1 AND owner='network' AND edge=?")
        .bind(edge.id),
    );
  const [write] = await db.batch(statements);
  if (!write.meta.changes) throw new Rejection("stale");
  return project(next, now);
}
export async function compareAccounts(db: D1Database, actor: string, req: Request) {
  const q = comparison.parse(await readJson(req, 16384));
  const { graph, rows } = await network(db, actor);
  const ids = authorize(graph, q);
  const unavailable = () => recommend(q, null, [], Date.now());
  if (!ids) return unavailable();
  const members = [actor, ...ids].map((id) => rows.find((p) => p.id === id) as Member);
  const parts = await Promise.all(
    members.map((p) => calendarRange(db, p.owner, q.range, { ...graph, actor: p.id })),
  );
  const checks = await db.batch(
    members.map((p, i) =>
      db
        .prepare(
          "SELECT 1 FROM preview_viewer v LEFT JOIN preview_revision r ON r.owner=v.id WHERE v.id=? AND v.version=? AND COALESCE(r.revision,0)=? AND (SELECT version FROM preview_social WHERE owner='network')=?",
        )
        .bind(p.owner, p.version, parts[i].revision, graph.revision),
    ),
  );
  return checks.every((x) => x.results.length)
    ? recommend(
        q,
        ids,
        parts.map((p) => p.availability),
        Date.now(),
      )
    : unavailable();
}

// Share only availability windows. Personal entries and academic details stay with their owner.
export async function sharedDay(db: D1Database, actor: string, req: Request) {
  const params = new URL(req.url).searchParams;
  const id = params.get("person") ?? "";
  const day = range.parse({
    start: params.get("start"),
    end: params.get("end"),
    zone: params.get("zone"),
  });
  if (day.end !== add(day.start, 1)) throw new Rejection("invalid");
  const { graph, rows } = await network(db, actor);
  const member = rows.find((p) => p.id === id);
  if (!member || !granted(graph, id, actor)) throw new Rejection("forbidden");
  const data = await calendarRange(db, member.owner, day, { ...graph, actor: id });
  const valid = await db
    .prepare(
      "SELECT 1 FROM preview_viewer v JOIN yf_account a ON a.owner=v.id WHERE a.person=? AND v.version=? AND v.visible=1 AND v.sharing=1 AND (SELECT version FROM preview_social WHERE owner='network')=?",
    )
    .bind(id, member.version, graph.revision)
    .first();
  if (!valid) throw new Rejection("forbidden");
  return data.availability?.map(({ start, end, status }) => ({ start, end, status })) ?? null;
}
