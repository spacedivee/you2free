import { z } from "zod";
import { projectAcademic } from "../../../shared/academic";
import {
  add,
  type Change,
  event,
  resolveCalendar,
  update,
  type WindowRange,
} from "../../../shared/calendar";
import { letters, sharedRecords } from "../../../shared/events";
import { memoryAcademic } from "./academic";
import { request } from "./api";
import { guestEvents, local } from "./preview";
import { current } from "./social";

const sourceId = z.union([z.uuid(), z.string().regex(/^(class|shared):[a-f0-9-]{36}$/)]);
const path = "preview/me/calendar";
const span = z.object({ start: z.number(), end: z.number() });
const schedule = z.object({
  revision: z.int(),
  warnings: z.array(z.string()),
  availability: z.array(span.extend({ status: event.shape.status })).nullable(),
  slots: z.array(span.extend({ id: sourceId, key: z.iso.date(), item: event })),
  records: z.array(
    z.object({
      id: sourceId,
      version: z.int(),
      base: event,
      exceptions: z.record(z.iso.date(), event.partial().nullable()),
    }),
  ),
});
let revision = 0;
export async function loadCalendar(r: WindowRange, signal: AbortSignal) {
  if (local) return request(path + "?" + new URLSearchParams(r), schedule, signal);
  const lower = add(r.start, -3),
    upper = add(r.end, 3);
  return resolveCalendar(
    [...guestEvents.values()]
      .filter(
        ({ base, exceptions }) =>
          !!base.rule ||
          Object.keys(exceptions).length > 0 ||
          (base.start < upper && base.end >= lower),
      )
      .concat(
        projectAcademic(memoryAcademic(), r),
        sharedRecords(letters(current(), current().actor, Date.now())),
      ),
    r,
    revision + memoryAcademic().version,
  );
}
export async function commitCalendar(c: Change) {
  if (local)
    return request(path, z.object({ ok: z.literal(true) }), new AbortController().signal, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-YouFree-Preview": "local" },
      body: JSON.stringify(c),
    });
  const result = update(guestEvents.get(c.id), c);
  if (result) guestEvents.set(c.id, result);
  else guestEvents.delete(c.id);
  revision++;
}
