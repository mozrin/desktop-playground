"use strict";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
const workArea = () => ({ width: desk.clientWidth, height: desk.clientHeight - taskbar.offsetHeight });
function bounds(node: HTMLElement) {
  const { left, top, width, height } = node.getBoundingClientRect(),
    d = desk.getBoundingClientRect();
  return { x: left - d.left, y: top - d.top, width, height };
}
let shortcutBox: Point | null = null,
  touchGestureEpoch = 0,
  moving: HTMLElement | null = null;

function placeWindow(node: HTMLElement, box: Box) {
  const area = workArea();
  const width = Math.min(box.width, area.width);
  const height = Math.min(box.height, area.height);
  node.style.setProperty("--win-x", clamp(box.x, 0, area.width - width) + "px");
  node.style.setProperty("--win-y", clamp(box.y, 0, area.height - height) + "px");
  node.style.setProperty("--win-width", width + "px");
  node.style.setProperty("--win-height", height + "px");
  node.dataset.positioned = "";
}

function fitWindow(node: HTMLElement) {
  if (node.hidden || node.classList.contains("maximized")) {
    return;
  }
  const box = bounds(node);
  const area = workArea();
  if (box.x < 0 || box.y < 0 || box.x + box.width > area.width || box.y + box.height > area.height) {
    placeWindow(node, box);
  }
}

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
function bindWindowGeometry(node: HTMLElement, title: HTMLElement, canMove = () => true) {
  const maximize = title.querySelector<HTMLButtonElement>("[data-maximize]");
  let previous: Box | null = null;
  function updateButton() {
    if (!maximize) {
      return;
    }
    const expanded = node.classList.contains("maximized");
    maximize.textContent = expanded ? "❐" : "□";
    maximize.title = translate(expanded ? "Restore" : "Maximize");
    const label = maximize.dataset.maximize;
    maximize.setAttribute("aria-label", label ? translate((expanded ? "Restore " : "Maximize ") + label) : maximize.title);
  }
  function toggleSize() {
    if (node.hasAttribute("data-no-maximize") || !canMove()) {
      return;
    }
    if (moving === node) {
      setMoveMode(null);
    }
    if (previous) {
      node.classList.remove("maximized");
      placeWindow(node, previous);
      previous = null;
    } else {
      previous = bounds(node);
      node.classList.add("maximized");
    }
    updateButton();
  }
  if (maximize) {
    maximize.onclick = toggleSize;
    document.addEventListener("language-change", updateButton);
  }
  title.addEventListener("dblclick", event => {
    if (!(event.target as Element).closest("button, a, input, select, textarea, [role=button]")) {
      toggleSize();
    }
  });
  const enabled = () => !node.classList.contains("maximized") && canMove();
  bindDrag(
    title,
    node,
    (event) => enabled() && !(event.target as Element).closest("button"),
    (box, dx, dy) => placeWindow(node, { ...box, x: box.x + dx, y: box.y + dy }),
  );
  for (const edge of ["n", "e", "s", "w", "nw", "ne", "sw", "se"]) {
    const handle = document.createElement("span");
    handle.className = "resize-handle";
    handle.dataset.edge = edge;
    handle.setAttribute("aria-hidden", "true");
    node.append(handle);
    bindDrag(handle, node, enabled, (box, dx, dy) => {
      placeWindow(node, resizedWindowBox(box, edge, dx, dy));
    });
  }
  addEventListener("resize", () => fitWindow(node));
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
  move: (box: Box, dx: number, dy: number, event: PointerEvent) => void,
  onDragEnd?: (event: PointerEvent) => void,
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
    node.classList.add("dragging");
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
    move(gesture.box, dx, dy, e);
  });
  const finish = (e: PointerEvent) => {
    if (!gesture || gesture.id !== e.pointerId) {
      return;
    }
    const moved = gesture.moved;
    gesture = null;
    node.classList.remove("dragging");
    if (moved && e.type === "pointerup") {
      onDragEnd?.(e);
    }
  };
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    handle.addEventListener(event, finish);
  }
}
