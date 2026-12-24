import { allowed, nextStep, type Snapshot, type Step, steps } from "../../../shared/setup";
export const pages = [
  { id: "home", path: "/", title: "Find Time" },
  { id: "calendar", path: "/calendar", title: "Calendar" },
  { id: "academics", path: "/academics", title: "Classes" },
  { id: "profile", path: "/profile", title: "Profile" },
  { id: "settings", path: "/settings", title: "Settings" },
] as const;
const disabled = [
  "/friends",
  "/groups",
  "/classmates",
  "/events",
  "/invitations",
  "/messages",
  "/login",
  "/register",
];
export const setupPath = (step: Step) => "/onboarding/" + step;
export function resolve(path: string, state: Snapshot) {
  const missing = nextStep(state);
  const step = steps.find((s) => path === setupPath(s));
  if (path === "/profile/edit" && !missing)
    return { id: "edit", title: "Edit profile", path, step: "profile" } as const;
  if (
    missing &&
    (path === "/profile/edit" ||
      step ||
      pages.some((p) => p.path === path) ||
      path === "/onboarding")
  ) {
    const current = step && allowed(state, step) ? step : missing;
    return {
      id: "setup",
      title: "Set up YouFree",
      step: current,
      path: setupPath(current),
    } as const;
  }
  if (step || path === "/onboarding") return pages[0];
  const page = pages.find((p) => p.path === path);
  if (page) return page;
  const setting = steps.find((s) => path === "/settings/" + s && s !== "profile" && s !== "review");
  if (setting)
    return missing
      ? ({ id: "setup", title: "Set up YouFree", step: missing, path: setupPath(missing) } as const)
      : ({ id: "edit", title: "Settings", path, step: setting } as const);
  return {
    id: "unknown",
    path,
    title: disabled.includes(path) ? "Not available yet" : "Page not found",
  } as const;
}
