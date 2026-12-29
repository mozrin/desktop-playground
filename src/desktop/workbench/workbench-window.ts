"use strict";

type SavedSort = { label: string; base: string; field: number; direction: number };
const table = $("#rows");
const root = document.documentElement,
  win = $("#window"),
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
  shortcut = $<HTMLButtonElement>("#shortcut");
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
