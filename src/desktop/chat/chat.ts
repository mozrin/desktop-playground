"use strict";

(() => {
  const input = $<HTMLInputElement>("#chatText");
  const friend = $<HTMLInputElement>("#chatFriend");
  const log = $("#chatLog");
  const threads = $("#chatThreads");
  const send = $<HTMLFormElement>("#chatSend");
  const status = $("#chatStatus");
  const shortcut = $("#chatShortcut");
  const report = (text: string) => setMessage(status, text);
  const app = makeUtilityWindow("chat", "startChat", "chatTitlebar", "closeChat", null, () => {
    (selected ? input : friend).focus();
  });
  type Thread = { peer: ChatPeer; button: HTMLButtonElement; messages: HTMLElement[]; unread: number };
  const chats = new Map<string, Thread>();
  let selected: Thread | undefined;
  let cursor = 0;
  let generation = 0;
  let timer = 0;
  const calls = createChatCalls(report, peer => {
    select(threadFor(peer));
    app.show();
  });

  function updateUnread() {
    const count = [...chats.values()].reduce((sum, thread) => sum + thread.unread, 0);
    shortcut.dataset.unread = count ? String(count) : "";
    $("#chatTask").dataset.unread = shortcut.dataset.unread;
    shortcut.setAttribute("aria-label", count ? translate("Chat, {0} unread", count) : translate("Chat"));
  }

  function threadFor(peer: ChatPeer) {
    const existing = chats.get(peer.id);
    if (existing) {
      return existing;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = peer.name;
    const thread: Thread = { peer, button, messages: [], unread: 0 };
    button.onclick = () => select(thread);
    chats.set(peer.id, thread);
    threads.append(button);
    threads.hidden = false;
    return thread;
  }

  function select(thread: Thread) {
    selected?.button.setAttribute("aria-pressed", "false");
    selected = thread;
    thread.button.setAttribute("aria-pressed", "true");
    thread.button.textContent = thread.peer.name;
    thread.unread = 0;
    updateUnread();
    log.replaceChildren(...thread.messages);
    log.scrollTop = log.scrollHeight;
    send.hidden = $("#chatControls").hidden = false;
    report("");
    input.focus();
  }

  function add(thread: Thread, text: string, own: boolean) {
    const message = document.createElement("p");
    message.classList.toggle("chat-own", own);
    message.textContent = text;
    thread.messages.push(message);
    if (thread.messages.length > 200) {
      thread.messages.shift()?.remove();
    }
    if (selected === thread) {
      log.append(message);
      log.scrollTop = log.scrollHeight;
    }
    if (!own && (selected !== thread || $("#chatWindow").hidden)) {
      thread.unread++;
      thread.button.textContent = thread.peer.name + " (" + thread.unread + ")";
      updateUnread();
    }
  }

  async function poll(current: number) {
    try {
      const result = await desktopSession.request("poll", { cursor, ids: [...chats.keys()] });
      if (current !== generation) {
        return;
      }
      if (status.textContent === translate("Reconnecting…")) {
        report("");
      }
      for (const event of result.events ?? []) {
        if (event.kind === "text") {
          const thread = threadFor(event.from);
          if (!selected && !$("#chatWindow").hidden) {
            select(thread);
          }
          add(thread, event.value, false);
        } else {
          calls.receive(event);
        }
        cursor = event.sequence;
      }
      calls.offline(result.offline ?? []);
      document.dispatchEvent(new CustomEvent("game-update", { detail: result.game }));
      for (const id of result.offline ?? []) {
        const thread = chats.get(id);
        if (thread) {
          thread.button.textContent = thread.peer.name + " · " + translate("offline");
        }
      }
    } catch {
      if (current === generation) {
        report("Reconnecting…");
      }
    }
    if (current === generation) {
      timer = window.setTimeout(() => void poll(current), 1000);
    }
  }

  $<HTMLFormElement>("#chatLookup").onsubmit = async event => {
    event.preventDefault();
    const current = generation;
    try {
      const result = await desktopSession.request("lookup", { name: friend.value.trim() });
      if (current !== generation) {
        return;
      }
      if (result.peer) {
        friend.value = "";
        select(threadFor(result.peer));
      } else {
        report(result.error ?? "Unable to find this login ID.");
      }
    } catch {
      report("Unable to reach the desktop. Try again.");
    }
  };

  send.onsubmit = async event => {
    event.preventDefault();
    const thread = selected;
    const value = input.value.trim();
    if (!thread || !value || input.disabled) {
      return;
    }
    input.disabled = true;
    try {
      const result = await desktopSession.request("send", { to: thread.peer.id, kind: "text", value, call: "" });
      if (result.error || result.expired) {
        report(result.error ?? "");
      } else if (chats.has(thread.peer.id)) {
        add(thread, value, true);
        input.value = "";
        report("");
      }
    } catch {
      report("Delivery uncertain. Check with your friend before resending.");
    } finally {
      input.disabled = false;
      input.focus();
    }
  };

  $("#chatVoice").onclick = () => {
    if (selected) {
      calls.start(selected.peer, false);
    }
  };
  $("#chatVideo").onclick = () => {
    if (selected) {
      calls.start(selected.peer, true);
    }
  };
  document.addEventListener("language-change", updateUnread);
  document.addEventListener("chat-show", () => {
    if (selected) {
      select(selected);
    }
  });
  document.addEventListener("desktop-login", () => {
    cursor = desktopSession.cursor;
    void poll(++generation);
  });
  document.addEventListener("desktop-logout", () => {
    generation++;
    clearTimeout(timer);
    calls.stop();
    chats.clear();
    selected = undefined;
    cursor = 0;
    threads.replaceChildren();
    log.replaceChildren();
    threads.hidden = send.hidden = $("#chatControls").hidden = true;
    input.value = friend.value = "";
    report("");
    updateUnread();
    document.dispatchEvent(new Event("chat-request-close"));
  });
})();
