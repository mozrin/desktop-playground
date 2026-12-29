"use strict";

type Point = { x: number; y: number };
type Box = Point & { width: number; height: number };
type SavedSort = { label: string; base: string; field: number; direction: number };
type TouchGesture = Point & {
  box: Box;
  count: number;
  points: (Point & { id: number })[];
  since: number;
  moved: boolean;
  span: number;
  mode: string;
};
function $<T extends HTMLElement = HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error("Missing desktop element " + selector);
  }
  return element;
}
function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem("workbench:" + key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem("workbench:" + key, JSON.stringify(value));
  } catch {}
}
const table = $("#rows");
const root = document.documentElement,
  win = $("#window"),
  desk = $("#desktop"),
  title = $("#caption"),
  prefs = $("#settings");
const themes = matchMedia("(prefers-color-scheme: dark)");
const colors = [
  ["Blue", "#2368cf"],
  ["Teal", "#0f766e"],
  ["Violet", "#734bb9"],
  ["Rose", "#ac3859"],
];
const defaults = { name: "Workbench", theme: "light", accent: colors[0][1], compact: false };
let look = { ...defaults, ...read("look", defaults) };
function applyLook() {
  root.dataset.theme = look.theme === "system" ? (themes.matches ? "dark" : "light") : look.theme;
  root.style.setProperty("--accent", look.accent);
  title.textContent = look.name || defaults.name;
  $<HTMLInputElement>("#appName").value = look.name;
  $<HTMLSelectElement>("#theme").value = look.theme;
  const d = $<HTMLButtonElement>("#density");
  d.setAttribute("aria-pressed", String(look.compact));
  d.textContent = look.compact ? "Comfortable rows" : "Compact rows";
  table.classList.toggle("compact", look.compact);
  for (const b of $("#swatches").children) {
    b.setAttribute("aria-pressed", String((b as HTMLElement).dataset.hex === look.accent));
  }
}
function changeLook(values: Partial<typeof defaults>) {
  look = { ...look, ...values };
  write("look", look);
  applyLook();
}
for (const [name, hex] of colors) {
  const b = document.createElement("button");
  b.type = "button";
  b.title = name;
  b.setAttribute("aria-label", name);
  (b as HTMLElement).dataset.hex = hex;
  b.style.setProperty("--swatch", hex);
  b.onclick = () => changeLook({ accent: hex });
  $("#swatches").append(b);
}
$<HTMLInputElement>("#appName").addEventListener("input", (e) =>
  changeLook({ name: (e.target as HTMLInputElement).value }),
);
$<HTMLSelectElement>("#theme").onchange = (e) => changeLook({ theme: (e.target as HTMLInputElement).value });
$<HTMLButtonElement>("#density").onclick = () => changeLook({ compact: !look.compact });
$<HTMLButtonElement>("#resetLook").onclick = () => changeLook(defaults);
themes.addEventListener("change", applyLook);
applyLook();
function setSettings(open: boolean) {
  prefs.hidden = !open;
  $<HTMLButtonElement>("#appearance").setAttribute("aria-pressed", String(open));
  if (open) {
    $<HTMLInputElement>("#appName").focus();
  }
}
$<HTMLButtonElement>("#appearance").onclick = () => setSettings(Boolean(prefs.hidden));
$<HTMLButtonElement>("#hideSettings").onclick = () => {
  setSettings(false);
  $<HTMLButtonElement>("#appearance").focus();
};
function setStart(open: boolean) {
  $("#startMenu").hidden = !open;
  $<HTMLButtonElement>("#start").setAttribute("aria-expanded", String(open));
}
function openWindow() {
  win.hidden = false;
  $<HTMLButtonElement>("#task").classList.add("running");
  setStart(false);
  document.dispatchEvent(new Event("workbench-show"));
}
function hideWindow() {
  if (moving === win) {
    setMoveMode(null);
  }
  win.hidden = true;
  $<HTMLButtonElement>("#task").classList.remove("running");
  $<HTMLButtonElement>("#task").focus();
  document.dispatchEvent(new Event("workbench-hide"));
}
$<HTMLButtonElement>("#start").onclick = () => setStart(Boolean($("#startMenu").hidden));
$<HTMLButtonElement>("#startApp").onclick = openWindow;
$<HTMLButtonElement>("#task").onclick = () =>
  win.hidden || !win.classList.contains("front-window") ? openWindow() : hideWindow();
$<HTMLButtonElement>("#min").onclick = hideWindow;
function closeWindow() {
  setSettings(false);
  hideWindow();
}
$<HTMLButtonElement>("#close").onclick = closeWindow;
function maximize() {
  if (moving === win) {
    setMoveMode(null);
  }
  const b = $<HTMLButtonElement>("#max"),
    isMax = win.classList.toggle("maximized");
  if (!isMax) {
    fitWindow();
  }
  const label = isMax ? "Restore" : "Maximize";
  b.title = label;
  b.setAttribute("aria-label", label);
  b.textContent = isMax ? "❐" : "□";
}
$<HTMLButtonElement>("#max").onclick = maximize;

const bar = $("#titlebar"),
  shortcut = $<HTMLButtonElement>("#shortcut"),
  taskbar = $(".taskbar");
const restored = () => !win.classList.contains("maximized");
bar.ondblclick = (e) => {
  if (!(e.target as Element).closest<HTMLElement>("button")) {
    maximize();
  }
};
bindDrag(
  bar,
  win,
  (e) => restored() && !(e.target as Element).closest<HTMLElement>("button"),
  (box, dx, dy) => {
    const area = workArea();
    placeWindow({
      ...box,
      x: clamp(box.x + dx, 0, area.width - box.width),
      y: clamp(box.y + dy, 0, area.height - box.height),
    });
  },
);
const iconMenu = $("#iconMenu"),
  menuItems = [...iconMenu.querySelectorAll<HTMLElement>("button")];
function closeIconMenu(returnFocus = false) {
  if (iconMenu.hidden) {
    return;
  }
  iconMenu.hidden = true;
  shortcut.setAttribute("aria-expanded", "false");
  if (returnFocus) {
    shortcut.focus();
  }
}
function openIconMenu(x: number, y: number) {
  setStart(false);
  menuItems[0].textContent = win.hidden ? "Open Workbench" : "Close Workbench";
  iconMenu.hidden = false;
  const area = workArea();
  iconMenu.style.left = clamp(x, 0, area.width - iconMenu.offsetWidth) + "px";
  iconMenu.style.top = clamp(y, 0, area.height - iconMenu.offsetHeight) + "px";
  shortcut.setAttribute("aria-expanded", "true");
  menuItems[0].focus();
}
iconMenu.addEventListener("keydown", (e) => {
  const i = menuItems.indexOf(document.activeElement as HTMLElement),
    last = menuItems.length - 1;
  const targets: Record<string, number> = {
    ArrowDown: (i + 1) % menuItems.length,
    ArrowUp: (i + last) % menuItems.length,
    Home: 0,
    End: last,
  };
  if (!Object.hasOwn(targets, e.key)) {
    return;
  }
  e.preventDefault();
  menuItems[targets[e.key]].focus();
});
iconMenu.addEventListener("focusout", (e) => {
  if (!iconMenu.contains(e.relatedTarget as Node | null)) {
    closeIconMenu();
  }
});
iconMenu.addEventListener("click", (e) => {
  const action = (e.target as Element).closest<HTMLElement>("[data-icon-action]")?.dataset.iconAction;
  if (!action) {
    return;
  }
  closeIconMenu(true);
  if (action === "toggle") {
    win.hidden ? openWindow() : closeWindow();
  }
  if (action === "appearance") {
    openWindow();
    setSettings(true);
  }
  if (action === "reset") {
    shortcutBox = null;
    shortcut.style.left = "";
    shortcut.style.top = "";
  }
});
document.addEventListener("pointerdown", (e) => {
  if (!iconMenu.contains(e.target as Node)) {
    closeIconMenu();
  }
});
shortcut.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (e.pointerType === "touch" || performance.now() < ignoreTouchClickUntil) {
    return;
  }
  const rect = bounds(shortcut),
    frame = desk.getBoundingClientRect();
  if (e.clientX || e.clientY) {
    openIconMenu(e.clientX - frame.left, e.clientY - frame.top);
  } else {
    openIconMenu(rect.x, rect.y + rect.height);
  }
});

let iconDragged = false,
  ignoreTouchClickUntil = 0;
shortcut.addEventListener("pointerdown", () => {
  iconDragged = false;
});
shortcut.addEventListener("click", (e) => {
  if (
    e.pointerType === "touch" ||
    (e.detail !== 0 && (iconDragged || performance.now() < ignoreTouchClickUntil))
  ) {
    iconDragged = false;
    return;
  }
  openWindow();
});
bindDrag(
  shortcut,
  shortcut,
  (e) => e.pointerType !== "touch",
  (box, dx, dy) => placeShortcut(box.x + dx, box.y + dy, box),
  () => {
    iconDragged = true;
  },
);

function resizedWindowBox(box: Box, edge: string, dx: number, dy: number) {
  const area = workArea(),
    minW = Math.min(300, area.width),
    minH = Math.min(235, area.height);
  let { x, y, width, height } = box;
  const right = x + width,
    bottom = y + height;
  if (edge.includes("w")) {
    x = clamp(x + dx, 0, right - minW);
    width = right - x;
  }
  if (edge.includes("e")) {
    width = clamp(width + dx, minW, area.width - x);
  }
  if (edge.includes("n")) {
    y = clamp(y + dy, 0, bottom - minH);
    height = bottom - y;
  }
  if (edge.includes("s")) {
    height = clamp(height + dy, minH, area.height - y);
  }
  return { x, y, width, height };
}
for (const handle of win.querySelectorAll<HTMLElement>(".resize-handle")) {
  bindDrag(handle, win, restored, (box, dx, dy) =>
    placeWindow(resizedWindowBox(box, handle.dataset.edge!, dx, dy)),
  );
}
const compactDesktop = matchMedia("(max-width:680px), (max-height:560px)");
const desktopShortcuts = [...desk.querySelectorAll<HTMLElement>(".shortcut")];
let lastDesktopWidth = desk.clientWidth;
if (compactDesktop.matches) {
  win.hidden = true;
  $<HTMLButtonElement>("#task").classList.remove("running");
  $<HTMLButtonElement>("#task").setAttribute("aria-pressed", "false");
}
addEventListener("resize", () => {
  closeIconMenu();
  fitWindow();
  const area = workArea();
  const isOutside = (b: Box) =>
    b.x < 0 || b.y < 0 || b.x + b.width > area.width + 1 || b.y + b.height > area.height + 1;
  if (
    compactDesktop.matches &&
    (lastDesktopWidth !== area.width || desktopShortcuts.some((i) => isOutside(bounds(i))))
  ) {
    shortcutBox = null;
    for (const icon of desktopShortcuts) {
      for (const side of ["left", "right", "top"]) {
        icon.style.removeProperty(side);
      }
    }
  } else {
    if (shortcutBox) {
      placeShortcut(shortcutBox.x, shortcutBox.y, bounds(shortcut));
    }
    for (const icon of desktopShortcuts) {
      if (icon !== shortcut) {
        const b = bounds(icon);
        if (!isOutside(b)) {
          continue;
        }
        icon.style.right = "auto";
        icon.style.left = clamp(b.x, 0, area.width - b.width) + "px";
        icon.style.top = clamp(b.y, 0, area.height - b.height) + "px";
      }
    }
  }
  lastDesktopWidth = area.width;
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) {
    return;
  }
  if (moving) {
    setMoveMode(null);
  } else if (!iconMenu.hidden) {
    closeIconMenu(true);
  } else if (!$("#startMenu").hidden) {
    setStart(false);
    $<HTMLButtonElement>("#start").focus();
  } else if (!prefs.hidden) {
    setSettings(false);
    $<HTMLButtonElement>("#appearance").focus();
  }
});
function clock() {
  const now = new Date(),
    node = $<HTMLTimeElement>("#clock");
  node.dateTime = now.toISOString();
  node.textContent =
    now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + "\n" + now.toLocaleDateString();
}
clock();
setInterval(clock, 10000);
