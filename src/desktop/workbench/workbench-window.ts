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
  title.textContent = !look.name || look.name === defaults.name ? translate(defaults.name) : look.name;
  $<HTMLInputElement>("#appName").value = look.name;
  $<HTMLSelectElement>("#theme").value = look.theme;
  const d = $<HTMLButtonElement>("#density");
  d.setAttribute("aria-pressed", String(look.compact));
  setMessage(d, look.compact ? "Comfortable rows" : "Compact rows");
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
  const label = () => {
    b.title = translate(name);
    b.setAttribute("aria-label", b.title);
  };
  label();
  document.addEventListener("language-change", label);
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
document.addEventListener("language-change", () => {
  title.textContent = !look.name || look.name === defaults.name ? translate(defaults.name) : look.name;
});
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
  fitWindow(win);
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
    fitWindow(win);
  }
  const label = translate(isMax ? "Restore" : "Maximize");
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
bindWindowGeometry(win, bar);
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
  setMessage(menuItems[0], win.hidden ? "Open Workbench" : "Close Workbench");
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
