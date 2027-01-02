"use strict";

type ChatPeer = { id: string; name: string };
type ChatEvent = { from: ChatPeer; kind: string; value: string; call: string; sequence: number };
type ProfileDetails = { display: string; location: string; about: string };
type ChatResponse = {
  image?: string;
  address?: string;
  game?: MatchView | null;
  error?: string;
  expired?: boolean;
  deleted?: boolean;
  token?: string;
  peer?: ChatPeer;
  cursor?: number;
  details?: ProfileDetails;
  events?: ChatEvent[];
  offline?: string[];
};

const desktopSession = (() => {
  const welcome = $<HTMLDialogElement>("#welcome");
  const form = $<HTMLFormElement>("#desktopEntry");
  const input = $<HTMLInputElement>("#desktopName");
  const error = $("#loginError");
  const pageId = crypto.randomUUID();
  const embedded = window.self !== window.top;
  const key = "desktop-playground:user" + (embedded ? ":" + location.search : "");
  const storage = embedded ? sessionStorage : localStorage;
  let token = "";
  let cursor = 0;
  let details: ProfileDetails | undefined;

  async function request(action: string, fields: Record<string, unknown> = {}) {
    const current = token;
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, token, pageId, ...fields }),
      signal: AbortSignal.timeout(action === "browser" ? 15000 : 10000),
      keepalive: action === "activity" || action === "disconnect" || (action === "browser" && fields.command === "close"),
    });
    if (!response.ok) {
      throw new Error("Desktop unavailable");
    }
    const result: ChatResponse = await response.json();
    if (current === token && (result.expired || result.deleted)) {
      if (storage.getItem(key) === token) {
        storage.removeItem(key);
      }
      token = "";
      location.reload();
    }
    if (current === token && result.details) {
      details = result.details;
    }
    return result;
  }

  // Background polling, automatic resume and incoming messages are not input.
  let pending = false;
  let inputAt = 0;
  let nextPulse = 0;
  function pulse() {
    if (Date.now() - inputAt > 70_000) pending = false;
    if (!pending || !token || Date.now() < nextPulse) return;
    pending = false;
    nextPulse = Date.now() + 60_000;
    void request("activity").catch(() => { pending = true; });
  }
  for (const event of ["keydown", "pointerdown", "pointermove", "wheel", "input"]) {
    window.addEventListener(event, e => {
      if (!e.isTrusted || !token || document.hidden) return;
      inputAt = Date.now();
      pending = true;
      pulse();
    }, { capture: true, passive: true });
  }
  window.setInterval(pulse, 5000);

  async function enter(contact = false) {
    if (input.disabled) {
      return;
    }
    input.disabled = true;
    error.hidden = true;
    try {
      const result = token ? await request("resume") : await request("login", { name: input.value.trim() });
      if (result.peer) {
        if (result.token) {
          token = result.token;
          storage.setItem(key, token);
        }
        cursor = result.cursor ?? 0;
        $("#chatSelf").textContent = $("#profileName").textContent = result.peer.name;
        welcome.close();
        document.dispatchEvent(new Event("desktop-login"));
        if (contact) {
          document.dispatchEvent(new Event("contact-hiring"));
        }
      } else if (!result.expired) {
        setMessage(error, result.error ?? "Sign-in failed.");
        error.hidden = false;
      }
    } catch {
      setMessage(error, "Unable to reach the desktop. Try again.");
      error.hidden = false;
    } finally {
      input.disabled = false;
      if (welcome.open) {
        input.focus();
      }
    }
  }

  welcome.addEventListener("cancel", event => event.preventDefault());
  form.onsubmit = event => {
    event.preventDefault();
    void enter(event.submitter === $("#welcomeContact"));
  };
  addEventListener("storage", event => {
    if (event.key === key && event.newValue !== token) {
      location.reload();
    }
  });
  addEventListener("pagehide", () => {
    if (token) {
      if (pending && Date.now() - inputAt < 70_000) void request("activity").catch(() => {});
      document.dispatchEvent(new Event("desktop-logout"));
      void request("disconnect").catch(() => {});
    }
  });
  addEventListener("pageshow", event => {
    if (event.persisted) {
      location.reload();
    }
  });
  welcome.showModal();
  try {
    token = storage.getItem(key) ?? "";
    if (token) {
      input.required = false;
      void enter();
    } else {
      storage.setItem(key, "");
    }
  } catch {
    setMessage(error, "Allow site storage to keep your login ID.");
    error.hidden = false;
    input.disabled = true;
  }
  return { request, get cursor() { return cursor; }, get details() { return details; } };
})();
