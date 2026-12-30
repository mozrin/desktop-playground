"use strict";

// A changing finger span resizes; a stationary two-finger hold arms movement.
const touchesOn = (e: TouchEvent, node: HTMLElement) =>
  Array.from(e.touches).filter((t) => node.contains(t.target as Node));
const sample = (fingers: Touch[]) => {
  const [a, b] = fingers;
  return b
    ? {
        x: (a.clientX + b.clientX) / 2,
        y: (a.clientY + b.clientY) / 2,
        span: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      }
    : { x: a.clientX, y: a.clientY, span: 0 };
};
function setMoveMode(node: HTMLElement | null) {
  moving?.classList.remove("move-mode");
  moving = node;
  moving?.classList.add("move-mode");
  setMessage($("#gestureStatus"), node
    ? "Move mode on. Drag to move, then hold with one finger to finish."
    : "Move mode off.");
}
function moveBy(node: HTMLElement, box: Box, dx: number, dy: number) {
  if (node === shortcut) {
    placeShortcut(box.x + dx, box.y + dy, box);
    return;
  }
  const area = workArea();
  placeWindow(win, {
    ...box,
    x: clamp(box.x + dx, 0, area.width - box.width),
    y: clamp(box.y + dy, 0, area.height - box.height),
  });
}
function sizeByPinch(g: TouchGesture, scale: number) {
  const { box, x, y } = g,
    area = workArea();
  const width = clamp(box.width * scale, Math.min(300, area.width), area.width);
  const height = clamp(box.height * scale, Math.min(235, area.height), area.height);
  placeWindow(win, {
    width,
    height,
    x: clamp(x - ((x - box.x) * width) / box.width, 0, area.width - width),
    y: clamp(y - ((y - box.y) * height) / box.height, 0, area.height - height),
  });
}
function setupTouch(node: HTMLElement, isIcon: boolean) {
  const stop = (e: Event) => {
    if (e.cancelable) {
      e.preventDefault();
    }
  };
  let gesture: TouchGesture | null = null,
    timer: ReturnType<typeof setTimeout> | null = null,
    blockClick = false;
  node.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType !== "touch") {
        blockClick = false;
      }
    },
    true,
  );
  function clearTimer() {
    clearTimeout(timer ?? undefined);
    timer = null;
  }
  node.addEventListener(
    "click",
    (e) => {
      if (blockClick && e.detail !== 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  node.addEventListener("contextmenu", (e) => {
    if (moving === node) {
      e.preventDefault();
    }
  });
  node.addEventListener(
    "touchstart",
    (e) => {
      const fingers = touchesOn(e, node);
      if (!fingers.length) {
        return;
      }
      clearTimer();
      if (fingers.length === 1) {
        blockClick = false;
      }
      if (isIcon) {
        ignoreTouchClickUntil = performance.now() + 1000;
      }
      const active = moving === node;
      if (isIcon || active || fingers.length >= 2) {
        stop(e);
      }
      if (fingers.length > 2 || (!isIcon && win.classList.contains("maximized"))) {
        gesture = null;
        return;
      }
      const at = sample(fingers),
        frame = desk.getBoundingClientRect();
      gesture = {
        ...at,
        box: bounds(node),
        count: fingers.length,
        points: fingers.map((t) => ({ id: t.identifier, x: t.clientX, y: t.clientY })),
        x: at.x - frame.left,
        y: at.y - frame.top,
        since: performance.now(),
        moved: false,
        mode: active ? "move" : fingers.length === 2 ? "waiting" : isIcon ? "icon-tap" : "native",
      };
      if (gesture.mode === "native") {
        return;
      }
      blockClick = true;
      if (fingers.length === 2 || active) {
        touchGestureEpoch++;
      }
      const g = gesture;
      if (g.mode === "waiting") {
        timer = setTimeout(() => {
          if (gesture !== g || g.moved || g.mode !== "waiting") {
            return;
          }
          setMoveMode(node);
          g.mode = "move";
          g.box = bounds(node);
        }, 3000);
      }
      if (active && fingers.length === 1) {
        timer = setTimeout(() => {
          if (gesture !== g || g.moved) {
            return;
          }
          setMoveMode(null);
          g.mode = "finished";
        }, 600);
      }
    },
    { passive: false },
  );
  node.addEventListener(
    "touchmove",
    (e) => {
      const g = gesture,
        fingers = touchesOn(e, node);
      if (!g || fingers.length !== g.count || g.mode === "native") {
        return;
      }
      stop(e);
      const at = sample(fingers),
        frame = desk.getBoundingClientRect();
      const dx = at.x - frame.left - g.x,
        dy = at.y - frame.top - g.y;
      const displaced = fingers.some((t) => {
        const p = g.points.find((p) => p.id === t.identifier);
        return !p || Math.hypot(t.clientX - p.x, t.clientY - p.y) > 8;
      });
      if (displaced) {
        g.moved = true;
        clearTimer();
      }
      if (!isIcon && g.mode === "waiting" && g.span >= 12 && Math.abs(at.span - g.span) >= 8) {
        clearTimer();
        g.moved = true;
        g.mode = "resize";
      }
      if (g.mode === "resize") {
        sizeByPinch(g, at.span / g.span);
      }
      if (g.mode === "move" && g.moved) {
        moveBy(node, g.box, dx, dy);
      }
    },
    { passive: false },
  );
  function finish(e: TouchEvent) {
    const g = gesture;
    clearTimer();
    gesture = null;
    if (g && g.mode !== "native") {
      stop(e);
    }
    if (!isIcon || !g || g.mode !== "icon-tap" || e.type !== "touchend" || g.moved) {
      return;
    }
    ignoreTouchClickUntil = performance.now() + 800;
    const pos = shortcut.getBoundingClientRect(),
      frame = desk.getBoundingClientRect();
    if (performance.now() - g.since >= 450) {
      openIconMenu(pos.left - frame.left, pos.bottom - frame.top);
    } else {
      openWindow();
    }
  }
  node.addEventListener("touchend", finish, { passive: false });
  node.addEventListener("touchcancel", finish, { passive: false });
}
setupTouch(win, false);
setupTouch(shortcut, true);
