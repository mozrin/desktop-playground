"use strict";

const compactDesktop = matchMedia("(max-width:680px), (max-height:560px)");
const desktopShortcuts = [...desk.querySelectorAll<HTMLElement>(".shortcut")];
function arrangeShortcuts() {
  const compact = compactDesktop.matches;
  const columns = desk.clientWidth >= 500 ? 6 : desk.clientWidth >= 300 ? 4 : 3;
  desk.style.setProperty("--columns", String(columns));
  desk.style.setProperty("--rows", String(Math.ceil(desktopShortcuts.length / columns)));
  desktopShortcuts.forEach((icon, index) => {
    const column = compact ? index % columns : Math.floor(index / 5);
    const row = compact ? Math.floor(index / columns) : index % 5;
    icon.style.setProperty("--col", String(column));
    icon.style.setProperty("--row", String(row));
  });
}
arrangeShortcuts();
const desktopTitle = $(".desklabel");
new ResizeObserver(() => {
  const bottom = desktopTitle.getBoundingClientRect().bottom - desk.getBoundingClientRect().top;
  desk.style.setProperty("--title-bottom", Math.ceil(bottom) + "px");
}).observe(desktopTitle);
new ResizeObserver(() => {
  const height = taskbar.offsetHeight + "px";
  if (desk.style.getPropertyValue("--task") !== height) {
    desk.style.setProperty("--task", height);
    desk.querySelectorAll<HTMLElement>(".window:not([hidden])").forEach(fitWindow);
  }
}).observe(taskbar);
let lastDesktopWidth = desk.clientWidth;
let wasCompact = compactDesktop.matches;
if (compactDesktop.matches) {
  win.hidden = true;
  $<HTMLButtonElement>("#task").classList.remove("running");
  $<HTMLButtonElement>("#task").setAttribute("aria-pressed", "false");
}
addEventListener("resize", () => {
  closeIconMenu();
  arrangeShortcuts();
  const area = workArea();
  const isOutside = (b: Box) =>
    b.x < 0 || b.y < 0 || b.x + b.width > area.width + 1 || b.y + b.height > area.height + 1;
  if (
    wasCompact !== compactDesktop.matches ||
    (compactDesktop.matches &&
      (lastDesktopWidth !== area.width || desktopShortcuts.some((i) => isOutside(bounds(i)))))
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
  wasCompact = compactDesktop.matches;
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
