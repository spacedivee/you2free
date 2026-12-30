import { QueryClientProvider, useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ChevronLeft,
  House,
  LogOut,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import {
  Component,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import { type Edit, nextStep } from "../../../shared/setup";

import { Account } from "../features/Account";
import { Add, useEnabledSections } from "../features/Add";
import { ClassicHome } from "../features/ClassicHome";
import { Rail, Setup } from "../features/Setup";
import { ApiError, publicApp } from "../lib/api";
import { createCache } from "../lib/cache";
import { changePhoto, exitPreview, local, privateAccount, read, save, start } from "../lib/preview";
import { useSync } from "../lib/sync";
import { resolve } from "./routes";
import { Status } from "./Status";
import "./style.css";
import "./night.css";

const Messages = lazy(() => import("../features/Messages"));
const Events = lazy(() => import("../features/Events"));
const FindTime = lazy(() => import("../features/FindTime"));
const Social = lazy(() => import("../features/Social"));
const Inbox = lazy(() => import("../features/Social").then((x) => ({ default: x.Inbox })));
const Academics = lazy(() => import("../features/Academics"));
const Calendar = lazy(() => import("../features/Calendar"));
const client = createCache();
const key = ["preview", "self"] as const;
const status = location.pathname === "/status" || location.pathname === "/status/details";
function Logo() {
  return (
    <span className="brand">
      YouFree<span>.</span>
    </span>
  );
}
function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="notice">
      <Logo />
      <h1 tabIndex={-1}>{title}</h1>
      {children}
    </main>
  );
}
class Boundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <Notice title="This page couldn’t load">
        <button type="button" className="primary" onClick={() => location.reload()}>
          Reload page
        </button>
      </Notice>
    ) : (
      this.props.children
    );
  }
}
function Guest() {
  const [path, setPath] = useState(location.pathname);
  const [search, setSearch] = useState(location.search);
  const [closed, close] = useState(path === "/exit");
  const [message, notify] = useState("");

  const dirty = useRef(false);
  const begun = useRef(false);
  const session = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const result = await (begun.current ? read : start)(signal);
      begun.current = true;
      return result;
    },
    enabled: !closed,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const mutation = useMutation({
    mutationFn: async (action: Edit | { file: Blob | null; version: number }) =>
      "file" in action ? changePhoto(action.file, action.version) : save(action),
    onSuccess: (data) => {
      if (begun.current) client.setQueryData(key, data);
    },
  });
  const expired = [session.error, mutation.error].some(
    (e) => e instanceof ApiError && e.status === 401,
  );
  const s = session.data;
  const paused = useSync(privateAccount && !!s && !closed && !expired, dirty);
  const route = s ? resolve(path, s) : null;
  const target = route?.path;
  const discard = useCallback(
    () => !dirty.current || window.confirm("Discard your unsaved changes?"),
    [],
  );
  function go(url: string, replace = false) {
    if (mutation.isPending && dirty.current) return;
    if (!discard()) return;
    dirty.current = false;
    if (url === "/calendar?new=1" && path === "/calendar") {
      window.dispatchEvent(new Event("yf-new-event"));
      return;
    }
    history[replace ? "replaceState" : "pushState"](null, "", url);
    setPath(location.pathname);
    setSearch(location.search);
  }
  useEffect(() => {
    if (!target || closed) return;
    if (location.pathname !== target) {
      history.replaceState(null, "", target);
      setPath(target);
    }
    document.title = (route?.title ?? "Preview") + " · YouFree";
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [target, closed, route?.title]);
  useEffect(() => {
    const channel = local ? new BroadcastChannel("youfree-local-exit") : null;
    if (channel)
      channel.onmessage = () => {
        begun.current = false;
        dirty.current = false;
        close(true);
        client.clear();
      };
    const pop = () => {
      if (!discard()) {
        history.pushState(null, "", path);
        return;
      }
      dirty.current = false;
      setPath(location.pathname);
      setSearch(location.search);
    };
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("popstate", pop);
    window.addEventListener("beforeunload", unload);
    window.addEventListener("pageshow", restore);
    return () => {
      channel?.close();
      window.removeEventListener("popstate", pop);
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("pageshow", restore);
    };
  }, [path, discard]);
  useEffect(() => {
    if (expired) {
      begun.current = false;
      dirty.current = false;
      close(true);
      client.clear();
    }
  }, [expired]);
  async function leave() {
    if (!discard() || mutation.isPending) return;
    try {
      if (publicApp) await client.cancelQueries();
      const legacy = await exitPreview();
      if (local) {
        const channel = new BroadcastChannel("youfree-local-exit");
        channel.postMessage("exit");
        channel.close();
      }
      begun.current = false;
      dirty.current = false;
      close(true);
      client.clear();
      history.replaceState(null, "", "/exit");
      if (publicApp)
        location.replace(
          legacy
            ? "https://" +
                location.hostname.replace("you2free-app.", "you2free-private.") +
                "/cdn-cgi/access/logout"
            : "/exit",
        );
      else if (privateAccount) location.replace("/cdn-cgi/access/logout");
    } catch {
      notify("Couldn’t sign out. Please retry.");
    }
  }
  if (publicApp && (closed || expired)) return <ClassicHome key="visitor" />;
  if (closed || expired)
    return (
      <Notice title={privateAccount ? "Session ended" : "Preview ended"}>
        <p>
          {privateAccount
            ? "Your saved data is still available when you sign in."
            : "Your guest workspace is closed."}
        </p>
        <a className="primary" href="/">
          {privateAccount ? "Sign in" : "Start a new preview"} <ArrowRight size={18} />
        </a>
      </Notice>
    );
  if (session.isError)
    return (
      <Notice title={privateAccount ? "Unable to open account" : "Unable to open preview"}>
        <button
          type="button"
          className="primary"
          onClick={() => (privateAccount ? location.reload() : session.refetch())}
        >
          Retry
        </button>
      </Notice>
    );
  if (!s || !route)
    return (
      <div className="notice" role="status">
        <Logo />
        Opening your workspace…
      </div>
    );
  const setup = route.id === "setup";
  const refresh = async () => {
    const result = await read(new AbortController().signal);
    client.setQueryData(key, result);
    return result;
  };
  const showHome = route.id === "home";
  if (publicApp && showHome)
    return <ClassicHome key="member" account={s} go={go} leave={leave} error={message} />;
  const editPage = route.id === "edit";
  const compact =
    route.id === "add" ||
    route.id === "profile" ||
    route.id === "settings" ||
    route.id === "messages" ||
    route.path === "/inbox";
  const tools = (
    <div className="capsule">
      <Suspense fallback={null}>
        <Inbox go={go} />
      </Suspense>
      <a
        href="/messages"
        aria-label="Messages"
        onClick={(e) => {
          e.preventDefault();
          go("/messages");
        }}
      >
        <Send size={21} />
      </a>
    </div>
  );
  return (
    <div className="workspace">
      <a href="#content" className="skip">
        Skip to content
      </a>
      {!compact && (
        <header className="mast">
          {!setup && !showHome ? (
            <button
              className="backHome"
              type="button"
              aria-label="Back home"
              onClick={() => go("/")}
            >
              <ChevronLeft size={20} />
              YouFree<span>.</span>
            </button>
          ) : (
            <Logo />
          )}
          {setup ? (
            <>
              <button
                type="button"
                className="bare exit"
                disabled={mutation.isPending}
                onClick={leave}
              >
                <LogOut size={17} />
                {privateAccount ? "Sign out" : "Exit preview"}
              </button>
            </>
          ) : (
            tools
          )}
        </header>
      )}
      <main id="content" className="center">
        {message && <p role="alert">{message}</p>}
        <section
          className={
            setup
              ? "panel onboarding"
              : showHome ||
                  route.id === "plan" ||
                  route.id === "messages" ||
                  route.id === "events" ||
                  route.id === "social" ||
                  route.id === "calendar" ||
                  route.id === "academics"
                ? "panel calendar-panel"
                : "panel standalone"
          }
        >
          {setup && <Rail step={route.step} go={go} />}
          <Boundary key={route.path}>
            {setup || editPage ? (
              <Setup
                key={route.path}
                editing={!setup}
                step={route.step}
                state={s}
                go={go}
                dirty={(v) => {
                  dirty.current = v;
                }}
                commit={(input) => mutation.mutateAsync(input)}
                image={(file, version) => mutation.mutateAsync({ file, version })}
                refresh={refresh}
              />
            ) : route.id === "messages" ? (
              <Suspense fallback={<p role="status">Opening messages…</p>}>
                <Messages go={go} />
              </Suspense>
            ) : route.id === "events" ? (
              <Suspense fallback={<p role="status">Opening events…</p>}>
                <Events key={search} zone={s.timezone ?? "UTC"} go={go} />
              </Suspense>
            ) : route.id === "social" ? (
              <Suspense fallback={<p role="status">Loading friends…</p>}>
                <Social path={path} go={go} />
              </Suspense>
            ) : route.id === "academics" ? (
              <Suspense fallback={<p role="status">Opening classes…</p>}>
                <Academics dirty={dirty} initial={s.campus} go={go} />
              </Suspense>
            ) : route.id === "calendar" ? (
              <Suspense fallback={<p role="status">Opening calendar…</p>}>
                <Calendar key={search} go={go} dirty={dirty} zone={s.timezone ?? "UTC"} />
              </Suspense>
            ) : route.id === "add" ? (
              <Add go={go} />
            ) : showHome || route.id === "plan" ? (
              <Suspense fallback={<p role="status">Opening Find Time…</p>}>
                <FindTime s={s} go={go} home={showHome} />
              </Suspense>
            ) : route.id === "profile" || route.id === "settings" ? (
              <Account s={s} go={go} settings={route.id === "settings"} />
            ) : (
              <div className="form">
                <h1 tabIndex={-1}>{route.title}</h1>
                <p className="subtitle">This page isn’t part of the guest preview.</p>
                <button type="button" className="primary" onClick={() => go("/")}>
                  <RotateCcw size={16} />
                  Return to YouFree
                </button>
              </div>
            )}
          </Boundary>
        </section>
        {!setup && (
          <>
            {compact && route.id !== "add" && <div className="secondaryTools">{tools}</div>}
            {route.id === "settings" && (
              <footer className="allLinks">
                <button
                  type="button"
                  className="bare exit"
                  disabled={mutation.isPending}
                  onClick={leave}
                >
                  <LogOut size={17} />
                  {privateAccount ? "Sign out" : "Exit preview"}
                </button>
              </footer>
            )}
            <Dock
              path={path}
              go={go}
              profile={route.id === "profile" || route.id === "settings" || editPage}
            />
          </>
        )}
        {(setup || route.id === "settings" || paused) && (
          <p className="preview-note">
            <ShieldCheck size={16} />
            {privateAccount
              ? paused
                ? "Sync paused. Check your connection or reload to sign in again."
                : "Saved changes sync across devices."
              : local
                ? "Local preview · Saved on this device for up to 24 hours."
                : "Private preview · Changes reset when you reload or exit."}
          </p>
        )}
      </main>
    </div>
  );
}
const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <QueryClientProvider client={client}>
      <Boundary>{status ? <Status /> : <Guest />}</Boundary>
    </QueryClientProvider>,
  );

function Dock({
  path,
  go,
  profile,
}: {
  path: string;
  go: (url: string) => void;
  profile: boolean;
}) {
  const links = useEnabledSections().map(([id, label, , url, Icon]) => (
    <a
      key={id}
      href={url}
      aria-label={label}
      title={label}
      aria-current={path === url ? "page" : undefined}
      onClick={(e) => {
        e.preventDefault();
        go(url);
      }}
    >
      <Icon />
    </a>
  ));
  const split = Math.ceil(links.length / 2);
  return (
    <nav className="dock" aria-label="Main navigation">
      <a
        aria-label="Home"
        href="/"
        aria-current={path === "/" ? "page" : undefined}
        onClick={(e) => {
          e.preventDefault();
          go("/");
          window.scrollTo(0, 0);
        }}
      >
        <House />
      </a>
      {links.slice(0, split)}
      <button
        aria-label="Quick actions"
        type="button"
        aria-current={path === "/add" ? "page" : undefined}
        onClick={() => go("/add")}
      >
        <Plus size={27} />
      </button>
      {links.slice(split)}
      <a
        href="/profile"
        aria-label="Profile"
        aria-current={profile ? "page" : undefined}
        onClick={(e) => {
          e.preventDefault();
          go("/profile");
        }}
      >
        <UserRound />
      </a>
    </nav>
  );
}
