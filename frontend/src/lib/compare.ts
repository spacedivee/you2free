import { letters, sharedRecords } from "../../../shared/events";
import { authorize, type Comparison, fictional, recommend, report } from "../../../shared/planner";
import { request } from "./api";
import { local } from "./preview";
import { loadCalendar } from "./schedule";
import { current } from "./social";

export async function compare(q: Comparison, signal: AbortSignal) {
  if (local)
    return request("preview/availability/compare", report, signal, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-YouFree-Preview": "local" },
      body: JSON.stringify(q),
    });
  const ids = authorize(current(), q);
  if (!ids) return recommend(q, null, [], Date.now());
  const calendar = await loadCalendar(q.range, signal);
  signal.throwIfAborted();
  return recommend(
    q,
    ids,
    [
      calendar.availability,
      ...ids.map((id) => fictional(id, q.range, sharedRecords(letters(current(), id, Date.now())))),
    ],
    Date.now(),
  );
}
