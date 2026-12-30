"use strict";

type ChatPeer = { id: string; name: string };
type ChatEvent = { from: ChatPeer; kind: string; value: string; call: string; sequence: number };
type ChatResponse = {
  error?: string;
  expired?: boolean;
  token?: string;
  peer?: ChatPeer;
  events?: ChatEvent[];
  offline?: string[];
};

const desktopSession = (() => {
  const welcome = $<HTMLDialogElement>("#welcome");
  const form = $<HTMLFormElement>("#desktopLogin");
  const input = $<HTMLInputElement>("#loginName");
  const error = $("#loginError");
  let token = "";

  async function request(action: string, fields: Record<string, unknown> = {}) {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, token, ...fields }),
      signal: AbortSignal.timeout(10000),
      keepalive: action === "logout",
    });
    if (!response.ok) {
      throw new Error("Desktop unavailable");
    }
    const result: ChatResponse = await response.json();
    if (result.expired && token) {
      signOut("Your session ended. Sign in again.");
    }
    return result;
  }

  function signOut(message = "") {
    if (token) {
      void request("logout").catch(() => {});
      token = "";
    }
    document.dispatchEvent(new Event("desktop-logout"));
    setStart(false);
    error.textContent = message;
    error.hidden = !message;
    input.value = "";
    if (!welcome.open) {
      welcome.showModal();
    }
  }

  welcome.addEventListener("cancel", event => event.preventDefault());
  form.onsubmit = async event => {
    event.preventDefault();
    if (input.disabled) {
      return;
    }
    input.disabled = true;
    error.hidden = true;
    try {
      const result = await request("login", { name: input.value.trim() });
      if (result.token && result.peer) {
        token = result.token;
        $("#chatSelf").textContent = result.peer.name;
        welcome.close();
        document.dispatchEvent(new Event("desktop-login"));
        if (event.submitter === $("#welcomeContact")) {
          document.dispatchEvent(new Event("contact-hiring"));
        }
      } else {
        error.textContent = result.error ?? "Sign-in failed.";
        error.hidden = false;
      }
    } catch {
      error.textContent = "Unable to reach the desktop. Try again.";
      error.hidden = false;
    } finally {
      input.disabled = false;
      if (welcome.open) {
        input.focus();
      }
    }
  };
  addEventListener("pagehide", () => {
    if (token) {
      signOut();
    }
  });
  welcome.showModal();
  return { request };
})();
