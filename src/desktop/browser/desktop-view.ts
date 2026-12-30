"use strict";

function createDesktopView(panel: HTMLElement, onAddress: (url: string, initial: boolean) => void) {
  const view = document.createElement("div");
  view.className = "desktop-view";
  view.hidden = true;
  const screen = document.createElement("img");
  screen.alt = translate("Desktop browser page");
  screen.tabIndex = 0;
  screen.draggable = false;
  screen.hidden = true;
  const notice = document.createElement("p");
  view.append(notice, screen);
  panel.append(view);
  let tab = "";
  let timer = 0;
  let actions = Promise.resolve();

  function close() {
    clearTimeout(timer);
    clearTimeout(scrollTimer);
    scrollAmount = 0;
    if (tab) {
      void desktopSession.request("browser", { tab, command: "close" }).catch(() => {});
    }
    tab = "";
    screen.hidden = true;
    screen.removeAttribute("src");
    view.hidden = true;
  }

  function send(command: string, fields: Record<string, unknown> = {}) {
    const id = tab;
    clearTimeout(timer);
    actions = actions.then(async () => {
      if (!id || tab !== id) {
        return;
      }
      const result = await desktopSession.request("browser", { tab: id, command, ...fields });
      if (tab !== id) {
        return;
      }
      if (!result.image) {
        throw new Error(result.error ?? "Desktop view is unavailable.");
      }
      screen.src = "data:image/jpeg;base64," + result.image;
      screen.hidden = false;
      notice.hidden = true;
      if (result.address?.startsWith("https:")) {
        onAddress(result.address, command === "open");
      }
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!panel.hidden && !$("#browserWindow").hidden && !document.hidden) {
          send("refresh");
        }
      }, 1500);
    }).catch(error => {
      if (id === tab) {
        close();
        view.hidden = false;
        notice.hidden = false;
        notice.textContent = translate(error.message) + " " + translate("Use Reload to retry or open the address in a new tab.");
      }
    });
  }

  screen.onclick = event => {
    const rect = screen.getBoundingClientRect();
    screen.focus({ preventScroll: true });
    send("click", {
      x: Math.round((event.clientX - rect.left) / rect.width * 1200),
      y: Math.round((event.clientY - rect.top) / rect.height * 800),
    });
  };
  screen.onkeydown = event => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    event.preventDefault();
    send("key", { key: event.key });
  };
  let scrollTimer = 0;
  let scrollAmount = 0;
  screen.addEventListener("wheel", event => {
    event.preventDefault();
    scrollAmount += event.deltaY;
    clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(() => {
      send("scroll", { delta: scrollAmount });
      scrollAmount = 0;
    }, 60);
  }, { passive: false });
  let swipeY = 0;
  screen.ontouchstart = event => {
    swipeY = event.touches[0].clientY;
  };
  screen.ontouchend = event => {
    const delta = swipeY - event.changedTouches[0].clientY;
    if (Math.abs(delta) > 10) {
      event.preventDefault();
      send("scroll", { delta: Math.round(delta * 2) });
    }
  };

  return {
    close,
    open(url: string) {
      close();
      view.hidden = false;
      notice.hidden = false;
      setMessage(notice, "Opening Desktop view…");
      tab = crypto.randomUUID();
      send("open", { url });
    },
    refresh() {
      if (tab) {
        send("refresh");
      }
    },
  };
}
