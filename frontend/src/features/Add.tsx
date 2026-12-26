import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock3,
  GraduationCap,
  Mail,
  Plus,
  Send,
  Users,
} from "lucide-react";
import { stale } from "../../../shared/events";
import { emptySections, type SectionId, type Sections, sections } from "../../../shared/sections";
import { request } from "../lib/api";
import { local } from "../lib/preview";
import { useSocial } from "../lib/social";

const options = [
  ["classes", "Classes", "Scan a CEGEP timetable or enter classes", "/academics", GraduationCap],
  ["planner", "Find Time", "Compare shared schedules", "/plan", Clock3],
  ["groups", "Groups", "Organize friends into groups", "/groups", Users],
] as const;
const path = "preview/me/sections",
  key = ["sections"];
type Go = (url: string) => void;
function useSections() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      local
        ? request(path, sections, signal)
        : (client.getQueryData<Sections>(key) ?? emptySections()),
    gcTime: Infinity,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: async (id: SectionId) => {
      const old = query.data;
      if (!old) throw Error();
      const enabled = old.enabled.includes(id)
        ? old.enabled.filter((v) => v !== id)
        : [...old.enabled, id];
      return local
        ? request(path, sections, new AbortController().signal, {
            method: "PUT",
            headers: { "X-YouFree-Preview": "local", "Content-Type": "application/json" },
            body: JSON.stringify({ version: old.version, enabled }),
          })
        : { enabled, version: old.version + 1 };
    },
    onSuccess: (data) => {
      if (client.getQueryState(key)) client.setQueryData(key, data);
    },
    onError: () => void query.refetch(),
  });
  return { query, mutation };
}
export function MySections({ go }: { go: Go }) {
  const { query } = useSections();
  const active = options.filter(([id]) => query.data?.enabled.includes(id));
  if (!active.length) return null;
  return (
    <div className="pinned">
      {active.map(([id, label, , url, Icon]) => (
        <button type="button" key={id} onClick={() => go(url)}>
          <Icon size={20} />
          {label}
        </button>
      ))}
    </div>
  );
}
export function Add({ go }: { go: Go }) {
  const { query, mutation } = useSections();
  const { query: social } = useSocial();
  const d = social.data;
  const pending =
    d?.events.filter(
      (e) =>
        !e.cancelled &&
        e.end > Date.now() &&
        e.self &&
        (e.self.response === "Pending" || stale(e, e.self)),
    ) ?? [];
  const groups = d?.groups.filter((g) => g.invited) ?? [];
  const incoming = d?.requests.filter((r) => r.relation === "incoming") ?? [];
  return (
    <div className="addPage">
      <h1 tabIndex={-1}>
        Add<span>.</span>
      </h1>
      <div className="createGrid">
        <button type="button" onClick={() => go("/calendar?new=1")} aria-label="Add to calendar">
          <CalendarPlus />
          Add to calendar<small>Personal event</small>
        </button>
        <button type="button" onClick={() => go("/events?new=1")}>
          <Send />
          Plan an invitation<small>Invite friends</small>
        </button>
      </div>
      <div className="lineUp">
        <button type="button" onClick={() => go("/calendar")}>
          <CalendarDays size={16} />
          Calendar
        </button>
        <button type="button" onClick={() => go("/plan")}>
          Find a time
          <ChevronRight size={16} />
        </button>
      </div>
      <h2>Sections</h2>
      <p>Add shortcuts to your profile. Removing a shortcut keeps your data.</p>
      {query.isError && (
        <button type="button" className="text" onClick={() => query.refetch()}>
          Retry loading sections
        </button>
      )}
      {mutation.isError && (
        <p role="alert">Couldn’t save your shortcuts. Check the list and try again.</p>
      )}
      {options.map(([id, label, detail, url, Icon]) => {
        const on = query.data?.enabled.includes(id);
        return (
          <div key={id} className="moduleRow">
            <button type="button" onClick={() => go(url)}>
              <Icon />
              <span>
                {label}
                <small>{detail}</small>
              </span>
            </button>
            <button
              type="button"
              disabled={!query.data || mutation.isPending}
              aria-label={(on ? "Remove " : "Add ") + label}
              aria-pressed={!!on}
              onClick={() => mutation.mutate(id)}
            >
              {on ? <Check /> : <Plus />}
            </button>
          </div>
        );
      })}
      <div className="lineUp">
        <h2>Invites</h2>
        <button type="button" onClick={() => go("/events?tab=invites")}>
          See all <ChevronRight size={16} />
        </button>
      </div>
      {social.isError ? (
        <button type="button" onClick={() => social.refetch()}>
          Retry invitations
        </button>
      ) : !d ? (
        <p>Loading invites…</p>
      ) : (
        <>
          {pending.map((e) => (
            <button
              type="button"
              className="inviteRow"
              key={e.id}
              onClick={() => go("/events?tab=invites")}
            >
              <Mail />
              {e.title}
              <ChevronRight />
            </button>
          ))}
          {groups.map((g) => (
            <button type="button" className="inviteRow" key={g.id} onClick={() => go("/groups")}>
              <Users />
              {g.name}
              <ChevronRight />
            </button>
          ))}
          {incoming.map((p) => (
            <button type="button" className="inviteRow" key={p.id} onClick={() => go("/requests")}>
              <Users />
              {p.name} · Friend request
              <ChevronRight />
            </button>
          ))}
          {!pending.length && !groups.length && !incoming.length && <p>No pending invites.</p>}
          <p className="sampleNote">Invites use sample profiles.</p>
        </>
      )}
    </div>
  );
}
