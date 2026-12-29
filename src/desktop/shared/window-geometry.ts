"use strict";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
const workArea = () => ({ width: desk.clientWidth, height: desk.clientHeight - taskbar.offsetHeight });
function bounds(node: HTMLElement) {
  const { left, top, width, height } = node.getBoundingClientRect(),
    d = desk.getBoundingClientRect();
  return { x: left - d.left, y: top - d.top, width, height };
}
let windowBox: Box | null = null,
  shortcutBox: Point | null = null,
  touchGestureEpoch = 0,
  moving: HTMLElement | null = null;
function placeWindow(box: Box) {
  windowBox = box;
  win.style.setProperty("--win-translate", "none");
  for (const key of ["x", "y", "width", "height"] as const) {
    win.style.setProperty("--win-" + key, box[key] + "px");
  }
}
function fitWindow() {
  if (!windowBox) {
    return;
  }
  const area = workArea(),
    width = Math.min(windowBox.width, area.width),
    height = Math.min(windowBox.height, area.height);
  placeWindow({
    width,
    height,
    x: clamp(windowBox.x, 0, area.width - width),
    y: clamp(windowBox.y, 0, area.height - height),
  });
}
function placeShortcut(x: number, y: number, box: Box) {
  const area = workArea();
  shortcutBox = { x: clamp(x, 0, area.width - box.width), y: clamp(y, 0, area.height - box.height) };
  shortcut.style.left = shortcutBox.x + "px";
  shortcut.style.top = shortcutBox.y + "px";
}
function bindDrag(
  handle: HTMLElement,
  node: HTMLElement,
  canStart: (event: PointerEvent) => boolean,
  move: (box: Box, dx: number, dy: number) => void,
  onDragEnd?: () => void,
) {
  let gesture: (Point & { id: number; box: Box; moved: boolean; epoch: number }) | null = null;
  handle.addEventListener("pointerdown", (e) => {
    if (
      gesture ||
      !e.isPrimary ||
      e.button !== 0 ||
      (e.pointerType === "touch" && moving === node) ||
      !canStart(e)
    ) {
      return;
    }
    gesture = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      box: bounds(node),
      moved: false,
      epoch: touchGestureEpoch,
    };
    handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener("pointermove", (e) => {
    if (!gesture || gesture.id !== e.pointerId) {
      return;
    }
    if (e.pointerType === "touch" && gesture.epoch !== touchGestureEpoch) {
      return;
    }
    const dx = e.clientX - gesture.x,
      dy = e.clientY - gesture.y;
    if (!gesture.moved && Math.hypot(dx, dy) < 4) {
      return;
    }
    gesture.moved = true;
    move(gesture.box, dx, dy);
  });
  const finish = (e: PointerEvent) => {
    if (!gesture || gesture.id !== e.pointerId) {
      return;
    }
    const moved = gesture.moved;
    gesture = null;
    if (moved && e.type === "pointerup") {
      onDragEnd?.();
    }
  };
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    handle.addEventListener(event, finish);
  }
}
