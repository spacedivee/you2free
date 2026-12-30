import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { ArrowRight, KeyRound } from "lucide-react";
import { useState } from "react";

async function post(path: string, body: unknown) {
  const response = await fetch("/api/auth/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    redirect: "error",
  });
  if (!response.ok)
    throw new Error(
      response.status === 409
        ? "That username is taken. Choose another."
        : response.status === 429
          ? "Too many attempts. Wait a minute and retry."
          : response.status === 422
            ? "Choose another username. Some names are reserved."
            : "Couldn’t verify this passkey. Please try again.",
    );
  return response.json();
}
export function SignIn({ register = true }: { register?: boolean }) {
  const [create, toggle] = useState(register);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  async function submit(username?: string) {
    wait(true);
    warn("");
    try {
      if (!window.PublicKeyCredential)
        throw new Error("Use a browser with passkey support, such as Chrome, Edge or Safari.");
      const optionsJSON = await post("options", { username });
      const proof = username
        ? await startRegistration({ optionsJSON })
        : await startAuthentication({ optionsJSON });
      await post("finish", proof);
      new BroadcastChannel("youfree-local-exit").postMessage("exit");
      const start = sessionStorage.getItem("scheduleAction");
      location.replace(
        start === "classic" || start === "manual" || start === "scan"
          ? "/academics?start=" + start
          : "/",
      );
    } catch (e) {
      warn(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Passkey sign-in didn’t finish. Try again or choose another device.",
      );
      wait(false);
    }
  }
  return (
    <div className="entry">
      <div className="entryCard">
        <h2>{create ? "Create account" : "Sign in"}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(
              create
                ? String(new FormData(e.currentTarget).get("username")).trim().toLowerCase()
                : undefined,
            );
          }}
        >
          {create && (
            <label>
              Username
              <input
                name="username"
                autoComplete="username"
                placeholder="your_name"
                minLength={3}
                maxLength={24}
                pattern="[a-zA-Z][a-zA-Z0-9_]{2,23}"
                required
              />
              <small>3–24 letters, numbers or underscores. Start with a letter.</small>
            </label>
          )}
          <button className="primary" disabled={busy} type="submit">
            <KeyRound size={19} />
            {busy ? "Waiting for your device…" : create ? "Create account" : "Sign in with passkey"}
            <ArrowRight size={18} />
          </button>
          {error && <p role="alert">{error}</p>}
          {create && <small>Keep your passkey. There’s no account recovery yet.</small>}
        </form>
        <button
          type="button"
          className="text"
          disabled={busy}
          onClick={() => {
            toggle(!create);
            warn("");
          }}
        >
          {create ? "Already have an account? Sign in" : "Create account"}
        </button>
        <a href="/existing">Original YouFree account</a>
      </div>
    </div>
  );
}
