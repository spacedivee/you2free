import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  Check,
  ClipboardCheck,
  GraduationCap,
  Pencil,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { type Edit, edit, labels, type Snapshot, type Step, steps } from "../../../shared/setup";
import { setupPath } from "../app/routes";
import { Landscape } from "../components/Landscape";
import { Avatar, Photo } from "../components/Photo";
import { ApiError, publicApp } from "../lib/api";
import { privateAccount } from "../lib/preview";

const copy = {
  profile: ["Set up your profile", "Choose how you’d like to appear on YouFree."],
  academics: ["Are you a student?", "This helps us tailor your setup. Your answer stays private."],
  privacy: ["Choose what to share", "You can say no to every option and change your mind later."],
  preferences: [
    "Your preferences",
    "Confirm your time zone and choose how you’d like to stay informed.",
  ],
  review: ["Review your choices", "Check your details before opening Find Time."],
};
const icons = [UserRound, GraduationCap, ShieldCheck, SlidersHorizontal, ClipboardCheck];
const questions = [
  [
    "visible",
    "Profile visibility",
    "Allow people to find your name by exact username and send friend requests.",
  ],
  [
    "sharing",
    "Availability",
    "Allow availability sharing. Choose individual friends in Friends to share free and busy times.",
  ],
  ["discovery", "Classmate discovery", "Save your preference for future classmate matching."],
] as const;
const yn = (b: boolean | null) => (b ? "Yes" : "No");
const student = (s: Snapshot) => (s.school === "cegep" ? "CEGEP student" : "Not a CEGEP student");
export type Go = (path: string, replace?: boolean) => void;
export function Rail({ step, go }: { step: Step; go: Go }) {
  const index = steps.indexOf(step);
  return (
    <aside className="rail">
      <div className="railtext">
        <p className="kicker">Getting started</p>
        <ol aria-label="Setup progress">
          {steps.map((s, i) => {
            const Icon = i < index ? Check : icons[i];
            return (
              <li
                key={s}
                aria-current={i === index ? "step" : undefined}
                className={i < index ? "done" : ""}
              >
                <button
                  type="button"
                  aria-label={labels[s]}
                  disabled={i >= index}
                  onClick={() => go(setupPath(s))}
                >
                  <span>
                    <Icon size={18} />
                  </span>
                  <strong>{labels[s]}</strong>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <Landscape />
    </aside>
  );
}

import { campus } from "../../../shared/catalog";
import { School } from "../components/School";
export function Summary({ s, go, review = false }: { s: Snapshot; go: Go; review?: boolean }) {
  const values: Record<Step, string> = {
    profile: s.name,
    academics: s.campus ? (campus(s.campus)?.display ?? student(s)) : student(s),
    privacy: questions.map(([k, t]) => t + " · " + yn(s[k])).join("\n"),
    preferences: s.timezone + "\nIn-app alerts · " + yn(s.notifications),
    review: "",
  };
  return (
    <div className="summary">
      {steps
        .filter((k) => k !== "review" && (review || k !== "profile"))
        .map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => go(review ? setupPath(k) : "/settings/" + k)}
          >
            {k === "profile" && <Avatar id={s.avatar} />}
            <span>
              <b>{labels[k]}</b>
              <small>{values[k]}</small>
            </span>
            <Pencil size={16} aria-label="Edit" />
          </button>
        ))}
    </div>
  );
}
function Choice({
  title,
  help,
  value,
  select,
}: {
  title: string;
  help: string;
  value: boolean | null;
  select: (v: boolean) => void;
}) {
  return (
    <fieldset className="choice">
      <legend>{title}</legend>
      <div>
        <small>{help}</small>
        <div className="options">
          {[true, false].map((v) => (
            <label key={String(v)}>
              <input
                type="radio"
                name={title}
                checked={value === v}
                required
                onChange={() => select(v)}
              />
              {yn(v)}
            </label>
          ))}
        </div>
      </div>
    </fieldset>
  );
}
type Props = {
  step: Step;
  state: Snapshot;
  go: Go;
  editing: boolean;
  commit: (input: Edit) => Promise<Snapshot>;
  image: (file: Blob | null, version: number) => Promise<Snapshot>;
  dirty: (v: boolean) => void;
  refresh: () => Promise<Snapshot>;
};
export function Setup({ step, state, go, editing, commit, image, dirty, refresh }: Props) {
  const [draft, set] = useState(state);
  const [changed, mark] = useState(false);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const [stale, conflict] = useState(false);
  const [latest, review] = useState<Snapshot>();
  const alert = useRef<HTMLParagraphElement>(null);
  const index = steps.indexOf(step);
  const zone = draft.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const pictureVersion = useRef(state.profileVersion);
  useEffect(() => {
    if (!privateAccount || changed || busy || stale || error) return;
    pictureVersion.current = state.profileVersion;
    set(state);
  }, [state, changed, busy, stale, error]);
  useEffect(() => {
    if (error) alert.current?.focus();
  }, [error]);
  function update(fields: Partial<Snapshot>) {
    set({ ...draft, ...fields });
    mark(true);
    dirty(true);
    warn("");
  }
  function failed(err: unknown) {
    const mismatch = err instanceof ApiError && err.status === 412;
    conflict(mismatch);
    warn(
      mismatch
        ? "A newer version was saved. Review it before applying your changes."
        : "We couldn’t confirm your changes. Check your connection and review the saved version.",
    );
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || stale) return;
    const parsed = edit.safeParse(
      step === "profile"
        ? { step, version: pictureVersion.current, name: draft.name, bio: draft.bio }
        : step === "academics"
          ? { step, version: draft.version, school: draft.school, campus: draft.campus }
          : step === "privacy"
            ? {
                step,
                version: draft.version,
                visible: draft.visible,
                sharing: draft.sharing,
                discovery: draft.discovery,
              }
            : step === "preferences"
              ? { step, version: draft.version, timezone: zone, notifications: draft.notifications }
              : {
                  step,
                  version: draft.version,
                  profileVersion: draft.profileVersion,
                  requirements: 1,
                },
    );
    if (!parsed.success) {
      warn(
        step === "profile"
          ? "Enter a display name of 1–60 characters and a bio up to 250 characters."
          : "Complete the required choices before continuing.",
      );
      return;
    }
    wait(true);
    try {
      await commit(parsed.data);
      const intent = publicApp && index === 4 ? sessionStorage.getItem("scheduleAction") : null;
      if (intent) sessionStorage.removeItem("scheduleAction");
      dirty(false);
      go(
        editing
          ? step === "profile"
            ? "/profile"
            : "/settings"
          : index === 4
            ? intent === "classic" || intent === "scan" || intent === "manual"
              ? "/academics?start=" + intent
              : "/"
            : setupPath(steps[index + 1]),
        index === 4,
      );
    } catch (err) {
      failed(err);
    } finally {
      wait(false);
    }
  }
  const back = editing
    ? step === "profile"
      ? "/profile"
      : "/settings"
    : setupPath(steps[Math.max(0, index - 1)]);
  return (
    <form onSubmit={submit} className="form">
      <div className="kicker">{editing ? "Account settings" : `Step ${index + 1} of 5`}</div>
      <h1 tabIndex={-1}>{editing && step === "profile" ? "Edit profile" : copy[step][0]}</h1>
      <p className="subtitle">{copy[step][1]}</p>
      <fieldset disabled={busy} className="fields">
        {step === "profile" && (
          <>
            {!privateAccount && (
              <Photo
                id={draft.avatar}
                save={async (file) => {
                  wait(true);
                  try {
                    const result = await image(file, pictureVersion.current);
                    pictureVersion.current = result.profileVersion;
                    set((prev) => ({
                      ...prev,
                      avatar: result.avatar,
                      profileVersion: result.profileVersion,
                    }));
                  } catch (err) {
                    failed(err);
                  } finally {
                    wait(false);
                  }
                }}
              />
            )}
            <label>
              Display name <em>*</em>
              <input
                placeholder="Enter your name"
                autoComplete="off"
                value={draft.name}
                required
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
            <label>
              Bio <span className="optional">Optional</span>
              <textarea
                placeholder="A little about you…"
                rows={3}
                value={draft.bio}
                onChange={(e) => update({ bio: e.target.value })}
              />
              <small className="counter">{Array.from(draft.bio).length} / 250</small>
            </label>
          </>
        )}
        {step === "academics" && (
          <>
            {(["cegep", "none"] as const).map((v, i) => (
              <label className="school" key={v}>
                {i === 0 ? <BookOpen /> : <BriefcaseBusiness />}
                <span>
                  {i === 0 ? "I’m a CEGEP student" : "I’m not a CEGEP student"}
                  <small>
                    {i === 0
                      ? "Choose a school now or set up your timetable later."
                      : "Skip academic setup."}
                  </small>
                </span>
                <input
                  type="radio"
                  required
                  name="student"
                  checked={draft.school === v}
                  onChange={() => update({ school: v, campus: null })}
                />
              </label>
            ))}
            {draft.school === "cegep" && (
              <>
                <School value={draft.campus} choose={(v) => update({ campus: v })} />
                {editing && <small>Changing schools won’t change existing semesters.</small>}
              </>
            )}
          </>
        )}
        {step === "privacy" && (
          <>
            {questions.map(([k, title, help]) => (
              <Choice
                key={k}
                title={title}
                help={help}
                value={draft[k]}
                select={(v) => update({ [k]: v })}
              />
            ))}
            {!publicApp && <small>Nothing is shared in this preview.</small>}
          </>
        )}
        {step === "preferences" && (
          <>
            <label>
              Time zone
              <select value={zone} onChange={(e) => update({ timezone: e.target.value })}>
                {Array.from(new Set(["UTC", zone, ...Intl.supportedValuesOf("timeZone")]))
                  .sort()
                  .map((t) => (
                    <option key={t} value={t}>
                      {t.replaceAll("_", " ")}
                    </option>
                  ))}
              </select>
              <small>Check the suggested time zone before continuing.</small>
            </label>
            <Choice
              title="In-app notifications"
              help="Save a preference for future updates inside YouFree. No push alerts are sent."
              value={draft.notifications}
              select={(v) => update({ notifications: v })}
            />
          </>
        )}
        {step === "review" && <Summary s={draft} go={go} review />}
      </fieldset>
      {error && (
        <div>
          <p tabIndex={-1} role="alert" ref={alert}>
            {error}
          </p>
          <button
            type="button"
            className="text"
            onClick={async () => {
              try {
                const value = await refresh();
                review(value);
                conflict(true);
              } catch {
                warn("Still offline. Please retry.");
              }
            }}
          >
            Review saved version
          </button>
          {latest && (
            <div className="comparison">
              {step === "profile" ? (
                <p>
                  {latest.name} · {latest.bio}
                </p>
              ) : (
                <Summary s={latest} go={go} review />
              )}
              <button
                type="button"
                className="text"
                onClick={() => {
                  set(latest);
                  pictureVersion.current = latest.profileVersion;
                  mark(false);
                  dirty(false);
                  warn("");
                  conflict(false);
                  review(undefined);
                }}
              >
                Use saved version
              </button>
              {changed && (
                <button
                  type="button"
                  className="text"
                  onClick={() => {
                    set({
                      ...draft,
                      version: latest.version,
                      profileVersion: latest.profileVersion,
                      avatar: latest.avatar,
                    });
                    pictureVersion.current = latest.profileVersion;
                    warn("");
                    conflict(false);
                    review(undefined);
                  }}
                >
                  Keep my draft
                </button>
              )}
            </div>
          )}
        </div>
      )}
      <div className="actions">
        {(editing || index > 0) && (
          <button type="button" className="bare" onClick={() => go(back)} disabled={busy}>
            <ArrowLeft size={17} />
            {editing ? "Cancel" : "Back"}
          </button>
        )}
        <button type="submit" className="primary" disabled={busy || stale}>
          {busy ? "Saving…" : editing ? "Save changes" : index === 4 ? "Finish setup" : "Continue"}
          <ArrowRight size={18} />
        </button>
      </div>
    </form>
  );
}
