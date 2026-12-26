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
export function SignIn() {
  const [create, toggle] = useState(location.pathname !== "/exit");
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
      location.replace("/");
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
    <main className="entry">
      <div className="entryCard">
        <div className="brand">
          YouFree<span>.</span>
        </div>
        <h1>
          {create ? "Create account" : "Welcome back"}
          <span>.</span>
        </h1>
        <p>
          {create
            ? "Choose a username so friends can find you."
            : "Use the passkey you saved when you joined."}
        </p>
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
              <small>
                3–24 characters. Start with a letter and use letters, numbers or underscores.
              </small>
            </label>
          )}
          <button className="primary" disabled={busy} type="submit">
            <KeyRound size={19} />
            {busy ? "Waiting for your device…" : create ? "Create account" : "Sign in with passkey"}
            <ArrowRight size={18} />
          </button>
          {error && <p role="alert">{error}</p>}
          {create && (
            <small>
              Save your passkey to sign in on other devices. Without it, you can’t recover this
              account.
            </small>
          )}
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
        <a href="/existing">Sign in with my original YouFree account</a>
      </div>
    </main>
  );
}
