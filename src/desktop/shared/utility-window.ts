"use strict";

function makeUtilityWindow(
  id: string,
  startId: string,
  titleId: string,
  closeId: string,
  onClose?: ((hide: () => void) => void) | null,
  onShow?: () => void,
) {
  const win = $("#" + id + "Window"),
    task = $("#" + id + "Task"),
    icon = $("#" + id + "Shortcut");
  let position: Point | null = null,
    iconDragged = false;
  function move(x: number, y: number) {
    const box = bounds(win),
      area = workArea();
    position = { x: clamp(x, 0, area.width - box.width), y: clamp(y, 0, area.height - box.height) };
    win.style.left = position.x + "px";
    win.style.top = position.y + "px";
    win.style.right = "auto";
  }
  function fit() {
    if (!win.hidden && !win.classList.contains("maximized")) {
      const b = bounds(win);
      move(position?.x ?? b.x, position?.y ?? b.y);
    }
  }
  function show() {
    win.hidden = false;
    task.hidden = false;
    task.classList.add("running");
    setStart(false);
    fit();
    onShow?.();
    document.dispatchEvent(new Event(id + "-show"));
  }
  function hide() {
    win.hidden = true;
    task.hidden = true;
    task.classList.remove("running");
    document.dispatchEvent(new Event(id + "-hide"));
  }
  function close() {
    if (onClose) {
      onClose(hide);
    } else {
      hide();
    }
  }
  function toggle() {
    if (win.classList.contains("front-window")) {
      hide();
    } else {
      show();
    }
  }
  addEventListener("resize", fit);
  bindDrag(
    $("#" + titleId),
    win,
    (e) => !win.classList.contains("maximized") && !(e.target as Element).closest<HTMLElement>("button"),
    (box, dx, dy) => move(box.x + dx, box.y + dy),
  );
  icon.addEventListener("pointerdown", () => {
    iconDragged = false;
  });
  bindDrag(
    icon,
    icon,
    () => true,
    (box, dx, dy) => {
      const area = workArea();
      icon.style.right = "auto";
      icon.style.left = clamp(box.x + dx, 0, area.width - box.width) + "px";
      icon.style.top = clamp(box.y + dy, 0, area.height - box.height) + "px";
    },
    () => {
      iconDragged = true;
    },
  );
  icon.onclick = (e) => {
    if (e.detail === 0 || !iconDragged) {
      show();
    }
    iconDragged = false;
  };
  $("#" + startId).onclick = show;
  $("#" + closeId).onclick = close;
  task.onclick = toggle;
  document.addEventListener(id + "-request-open", show);
  document.addEventListener(id + "-request-close", close);
  return { show, fit };
}
