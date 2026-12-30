"use strict";

(() => {
  type Tab = {
    button: HTMLButtonElement;
    close: HTMLButtonElement;
    panel: HTMLElement;
    home: HTMLElement;
    blocked: HTMLElement;
    frame: HTMLIFrameElement;
    history: URL[];
    position: number;
    draft: string;
  };

  const browser = $("#browserWindow");
  const strip = $("#browserTabs");
  const pages = $("#browserPages");
  const home = $<HTMLTemplateElement>("#browserHome");
  const blocked = $<HTMLTemplateElement>("#browserBlocked");
  const address = $<HTMLInputElement>("#browserAddress");
  const back = $<HTMLButtonElement>("#browserBack");
  const forward = $<HTMLButtonElement>("#browserForward");
  const reload = $<HTMLButtonElement>("#browserReload");
  const external = $<HTMLAnchorElement>("#browserExternal");
  const fallback = $<HTMLAnchorElement>("#browserFallback");
  const status = $("#browserStatus");
  const tabs: Tab[] = [];
  let active: Tab;
  let nextId = 0;

  function renderControls() {
    const url = active.history[active.position];
    address.value = active.draft;
    back.disabled = active.position <= 0;
    forward.disabled = active.position >= active.history.length - 1;
    reload.disabled = !url;
    external.hidden = !url;
    fallback.hidden = !url;
    if (url) {
      external.href = url.href;
      fallback.href = url.href;
      status.textContent = active.blocked.hidden ? "Page blank? Some sites block this simulated browser." : "";
    } else {
      external.removeAttribute("href");
      fallback.removeAttribute("href");
      status.textContent = "This browser is a simulation. Some sites, like Google, block embedding.";
    }
  }

  function select(tab: Tab) {
    active = tab;
    for (const item of tabs) {
      const selected = item === tab;
      item.button.setAttribute("aria-selected", String(selected));
      item.button.tabIndex = selected ? 0 : -1;
      item.panel.hidden = !selected;
    }
    renderControls();
    if (!browser.hidden) {
      tab.button.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  function visit() {
    const url = active.history[active.position];
    active.draft = url.href;
    active.button.textContent = url.hostname;
    active.button.title = url.href;
    active.close.setAttribute("aria-label", "Close " + url.hostname);
    active.home.hidden = true;
    const hostname = url.hostname.replace(/\.$/, "");
    const isGoogle = hostname === "google.com" || hostname === "www.google.com";
    active.blocked.hidden = !isGoogle;
    active.frame.hidden = isGoogle;
    if (isGoogle) {
      active.frame.removeAttribute("src");
      active.blocked.querySelector("a")!.href = url.href;
    } else {
      active.frame.title = "Website at " + url.hostname;
      const destination = new URL(url);
      const desktop = destination.origin === location.origin && destination.pathname === "/";
      active.frame.setAttribute("sandbox", desktop
        ? "allow-scripts allow-forms allow-same-origin"
        : "allow-scripts allow-forms");
      if (desktop) {
        // Give each nested desktop a distinct URL so repeated frames can load.
        destination.searchParams.set("desktop", crypto.randomUUID());
      }
      active.frame.src = destination.href;
    }
    renderControls();
  }

  function navigate(value: string) {
    const input = value.trim();
    const candidate = /^[a-z][a-z\d+.-]*:/i.test(input) ? input : "https://" + input;
    const url = URL.canParse(candidate) ? new URL(candidate) : null;
    if (!url || url.protocol !== "https:" || url.username || url.password || !url.hostname.includes(".")) {
      status.textContent = "Enter an HTTPS website address such as example.com.";
      address.focus();
      return;
    }
    active.history.splice(active.position + 1);
    active.history.push(url);
    active.position++;
    visit();
  }

  function closeTab(tab: Tab) {
    const index = tabs.indexOf(tab);
    tabs.splice(index, 1);
    tab.button.parentElement!.remove();
    tab.panel.remove();
    if (!tabs.length) {
      newTab();
    } else if (tab === active) {
      select(tabs[Math.min(index, tabs.length - 1)]);
      active.button.focus();
    }
  }

  function newTab() {
    const id = ++nextId;
    const group = document.createElement("div");
    group.className = "browser-tab";
    const button = document.createElement("button");
    button.type = "button";
    button.id = "browserTab" + id;
    button.setAttribute("role", "tab");
    button.textContent = "New tab";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "×";
    close.title = "Close tab";
    close.setAttribute("aria-label", "Close new tab");
    group.append(button, close);
    strip.append(group);

    const panel = document.createElement("div");
    panel.id = "browserPage" + id;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", button.id);
    button.setAttribute("aria-controls", panel.id);
    const startPage = home.content.firstElementChild!.cloneNode(true) as HTMLElement;
    const notice = blocked.content.firstElementChild!.cloneNode(true) as HTMLElement;
    panel.append(startPage, notice);
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.title = "Website";
    frame.referrerPolicy = "no-referrer";
    frame.setAttribute("sandbox", "allow-scripts allow-forms");
    panel.append(frame);
    pages.append(panel);

    const tab: Tab = {
      button, close, panel, frame, home: startPage, blocked: notice, history: [], position: -1, draft: "",
    };
    tabs.push(tab);
    button.onclick = () => select(tab);
    close.onclick = () => closeTab(tab);
    for (const link of panel.querySelectorAll<HTMLButtonElement>("[data-url]")) {
      link.onclick = () => navigate(link.dataset.url!);
    }
    select(tab);
    if (!browser.hidden) {
      address.focus();
    }
  }

  $<HTMLButtonElement>("#browserNew").onclick = newTab;
  address.oninput = () => {
    active.draft = address.value;
  };
  $<HTMLFormElement>("#browserNavigation").onsubmit = (event) => {
    event.preventDefault();
    navigate(address.value);
  };
  back.onclick = () => {
    active.position--;
    visit();
  };
  forward.onclick = () => {
    active.position++;
    visit();
  };
  reload.onclick = visit;
  strip.onkeydown = (event) => {
    if (event.target !== active.button) {
      return;
    }
    const index = tabs.indexOf(active);
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const offset = event.key === "ArrowLeft" ? -1 : 1;
      select(tabs[(index + offset + tabs.length) % tabs.length]);
      active.button.focus();
    } else if (event.key === "Delete") {
      event.preventDefault();
      closeTab(active);
    }
  };

  const app = makeUtilityWindow("browser", "startBrowser", "browserTitlebar", "closeBrowser", (hide) => {
    hide();
    for (const tab of tabs) {
      tab.panel.remove();
    }
    tabs.length = 0;
    strip.replaceChildren();
    newTab();
  });
  newTab();
  document.addEventListener("browser-show", () => {
    address.focus();
    address.select();
  });

  const maximize = $<HTMLButtonElement>("#maxBrowser");
  function toggleSize() {
    const expanded = browser.classList.toggle("maximized");
    const label = expanded ? "Restore" : "Maximize";
    maximize.title = label;
    maximize.setAttribute("aria-label", label);
    maximize.textContent = expanded ? "❐" : "□";
    app.fit();
  }
  maximize.onclick = toggleSize;
  $("#browserTitlebar").ondblclick = (event) => {
    if (!(event.target as Element).closest("button")) {
      toggleSize();
    }
  };
})();
