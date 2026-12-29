"use strict";

(() => {
  const menu = $("#aboutMenu"),
    action = $<HTMLButtonElement>("#openAbout"),
    about = $("#aboutWindow");
  const shortcut = $<HTMLButtonElement>("#aboutShortcut"),
    aboutTask = $<HTMLButtonElement>("#aboutTask");
  const testing = $("#testingWindow"),
    testingShortcut = $<HTMLButtonElement>("#testingShortcut"),
    testingTask = $<HTMLButtonElement>("#testingTask");
  const calc = $("#calcWindow"),
    calcShortcut = $<HTMLButtonElement>("#calcShortcut");
  const sol = $("#solWindow"),
    solShortcut = $<HTMLButtonElement>("#solShortcut");
  const utilityApps = ["notepad", "explorer", "contact", "browser"].map((id) => ({
    id,
    win: $("#" + id + "Window"),
    task: $("#" + id + "Task"),
    icon: $("#" + id + "Shortcut"),
  }));
  const apps = [
    [win, $<HTMLButtonElement>("#task")],
    [about, aboutTask],
    [testing, testingTask],
    [calc, $<HTMLButtonElement>("#calcTask")],
    [sol, $<HTMLButtonElement>("#solTask")],
    ...utilityApps.map((a) => [a.win, a.task]),
  ];
  const openWindows = apps.map(([app]) => app);
  const recent = [win];
  let previousFocus: HTMLElement | null = null,
    contextShortcut: HTMLElement | null = null;

  function bringToFront(active: HTMLElement | null, focus = false) {
    if (active && !active.hidden) {
      const i = recent.indexOf(active);
      if (i >= 0) {
        recent.splice(i, 1);
      }
      recent.push(active);
    }
    // Move just the focused window to the top, keeping the existing back-to-front order.
    const layers = new Map(recent.filter((w) => !w.hidden).map((w, index) => [w, index + 1]));
    for (const [app, task] of apps) {
      app.style.setProperty("--window-layer", String(layers.get(app) ?? 1));
      const front = app === active && !app.hidden;
      app.classList.toggle("front-window", front);
      task.setAttribute("aria-pressed", String(front));
    }
    if (focus && active && !active.hidden) {
      const preferred =
        active === testing && !$("#applicationModal").hidden
          ? $<HTMLButtonElement>("#closeApplication")
          : active;
      if (document.activeElement !== preferred) {
        preferred.focus({ preventScroll: true });
      }
    }
  }
  function restoreFront(fallback: HTMLElement) {
    const next = recent.findLast((w) => !w.hidden);
    bringToFront(next ?? null, Boolean(next));
    if (!next) {
      fallback?.focus();
    }
  }
  for (const w of openWindows) {
    w.addEventListener("pointerdown", (e) => {
      if (e.button === 0) {
        bringToFront(
          w,
          !(e.target as Element).closest<HTMLElement>("button,input,select,textarea,a,[tabindex]"),
        );
      }
    });
    w.addEventListener("focusin", () => bringToFront(w));
  }
  document.addEventListener("workbench-show", () => bringToFront(win, true));
  document.addEventListener("workbench-hide", () => restoreFront($<HTMLButtonElement>("#task")));
  document.addEventListener("testing-show", () => bringToFront(testing, true));
  document.addEventListener("testing-hide", () => restoreFront(testingShortcut));
  document.addEventListener("calculator-show", () => bringToFront(calc, true));
  document.addEventListener("calculator-hide", () => restoreFront(calcShortcut));
  document.addEventListener("solitaire-show", () => bringToFront(sol, true));
  document.addEventListener("solitaire-hide", () => restoreFront(solShortcut));
  for (const a of utilityApps) {
    document.addEventListener(a.id + "-show", () => bringToFront(a.win, true));
    document.addEventListener(a.id + "-hide", () => restoreFront(a.icon));
  }
  function dismiss(restore = false) {
    if (menu.hidden) {
      return;
    }
    menu.hidden = true;
    if (restore && previousFocus?.isConnected) {
      previousFocus.focus();
    }
  }
  desk.addEventListener("contextmenu", (e) => {
    if (e.defaultPrevented || e.pointerType === "touch" || document.querySelector("dialog[open]")) {
      return;
    }
    if (
      (e.target as Element).closest<HTMLElement>(
        '[role="menu"],input,textarea,select,a,[contenteditable]:not([contenteditable="false"])',
      )
    ) {
      return;
    }
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && selection.containsNode(e.target as Node, true)) {
      return;
    }
    e.preventDefault();
    previousFocus = document.activeElement as HTMLElement;
    contextShortcut = (e.target as Element).closest<HTMLElement>(
      "#aboutShortcut,#testingShortcut,#calcShortcut,#solShortcut,#notepadShortcut,#explorerShortcut,#contactShortcut,#browserShortcut",
    );
    action.textContent =
      contextShortcut === shortcut
        ? about.hidden
          ? "Open About"
          : "Close About"
        : contextShortcut === testingShortcut
          ? testing.hidden
            ? "Open Testing"
            : "Close Testing"
          : contextShortcut === calcShortcut
            ? calc.hidden
              ? "Open Calculator"
              : "Close Calculator"
            : contextShortcut === solShortcut
              ? sol.hidden
                ? "Open Solitaire"
                : "Close Solitaire"
              : "About…";
    const sandbox = utilityApps.find((a) => a.icon === contextShortcut);
    if (sandbox) {
      action.textContent = (sandbox.win.hidden ? "Open " : "Close ") + sandbox.icon.textContent.trim();
    }
    menu.hidden = false;
    const frame = desk.getBoundingClientRect(),
      area = workArea(),
      target = (e.target as Element).getBoundingClientRect();
    const x = (e.clientX || target.left + 10) - frame.left,
      y = (e.clientY || target.bottom) - frame.top;
    menu.style.left = clamp(x, 0, area.width - menu.offsetWidth) + "px";
    menu.style.top = clamp(y, 0, area.height - menu.offsetHeight) + "px";
    action.focus();
  });
  document.addEventListener("pointerdown", (e) => {
    if (!menu.contains(e.target as Node)) {
      dismiss();
    }
  });
  menu.addEventListener("focusout", (e) => {
    if (!menu.contains(e.relatedTarget as Node | null)) {
      dismiss();
    }
  });
  menu.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    dismiss(true);
  });
  addEventListener("resize", () => {
    dismiss();
  });
  action.onclick = () => {
    dismiss(true);
    if (contextShortcut === testingShortcut) {
      document.dispatchEvent(new Event(testing.hidden ? "testing-request-open" : "testing-request-close"));
      return;
    }
    if (contextShortcut === calcShortcut) {
      document.dispatchEvent(new Event(calc.hidden ? "calculator-request-open" : "calculator-request-close"));
      return;
    }
    if (contextShortcut === solShortcut) {
      document.dispatchEvent(new Event(sol.hidden ? "solitaire-request-open" : "solitaire-request-close"));
      return;
    }
    const sandbox = utilityApps.find((a) => a.icon === contextShortcut);
    if (sandbox) {
      document.dispatchEvent(
        new Event(sandbox.id + (sandbox.win.hidden ? "-request-open" : "-request-close")),
      );
      return;
    }
    document.dispatchEvent(new Event(contextShortcut === shortcut && !about.hidden ? "about-request-close" : "about-request-open"));
  };
  document.addEventListener("about-show", () => bringToFront(about, true));
  document.addEventListener("about-hide", () => restoreFront(shortcut));
})();
