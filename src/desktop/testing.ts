"use strict";

(() => {
  const testing = $("#testingWindow"),
    task = $<HTMLButtonElement>("#testingTask"),
    shortcut = $<HTMLButtonElement>("#testingShortcut");
  const board = $("#cardBoard"),
    title = $("#testingTitlebar"),
    body = $("#testingContent");
  const appModal = $("#applicationModal"),
    systemModal = $<HTMLDialogElement>("#systemModal");
  const positions = new Map<HTMLElement, { left: number; top: number }>();
  let position: Point | null = null;
  function placeWindowAt(x: number, y: number) {
    const area = workArea(),
      b = bounds(testing);
    position = { x: clamp(x, 0, area.width - b.width), y: clamp(y, 0, area.height - b.height) };
    testing.style.left = position.x + "px";
    testing.style.top = position.y + "px";
  }
  function showTesting() {
    testing.hidden = false;
    task.hidden = false;
    task.classList.add("running");
    setStart(false);
    fit();
    document.dispatchEvent(new Event("testing-show"));
  }
  function hideTesting() {
    if (!appModal.hidden) {
      showTesting();
      return;
    }
    testing.hidden = true;
    task.hidden = true;
    task.classList.remove("running");
    document.dispatchEvent(new Event("testing-hide"));
  }
  let iconDragged = false;
  shortcut.addEventListener("pointerdown", () => {
    iconDragged = false;
  });
  bindDrag(
    shortcut,
    shortcut,
    () => true,
    (b, dx, dy) => {
      const area = workArea();
      shortcut.style.left = clamp(b.x + dx, 0, area.width - b.width) + "px";
      shortcut.style.top = clamp(b.y + dy, 0, area.height - b.height) + "px";
    },
    () => {
      iconDragged = true;
    },
  );
  shortcut.onclick = (e) => {
    if (e.detail === 0 || !iconDragged) {
      showTesting();
    }
    iconDragged = false;
  };
  $<HTMLButtonElement>("#startTesting").onclick = showTesting;
  task.onclick = () => (testing.classList.contains("front-window") ? hideTesting() : showTesting());
  $<HTMLButtonElement>("#closeTesting").onclick = hideTesting;
  document.addEventListener("testing-request-open", showTesting);
  document.addEventListener("testing-request-close", hideTesting);
  bindDrag(
    title,
    testing,
    (e) => appModal.hidden && !(e.target as Element).closest<HTMLElement>("button"),
    (b, dx, dy) => placeWindowAt(b.x + dx, b.y + dy),
  );

  const cards = [...board.querySelectorAll<HTMLElement>(".test-card")],
    hard = $<HTMLButtonElement>("#hardBorders");
  const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 - 0.01 && a1 > b0 + 0.01;
  let hardOn = read<boolean>("hardBorders", false) === true;
  hard.setAttribute("aria-pressed", String(hardOn));
  hard.onclick = () => {
    hardOn = !hardOn;
    hard.setAttribute("aria-pressed", String(hardOn));
    write("hardBorders", hardOn);
    fit();
  };
  function boardBox(card: HTMLElement) {
    const r = card.getBoundingClientRect(),
      b = board.getBoundingClientRect();
    return {
      x: r.left - b.left - board.clientLeft,
      y: r.top - b.top - board.clientTop,
      w: r.width,
      h: r.height,
    };
  }
  function placeCard(card: HTMLElement, x: number, y: number, collide = false) {
    const { w, h, x: oldX, y: oldY } = boardBox(card);
    let left = clamp(x, 0, board.clientWidth - w),
      top = clamp(y, 0, board.clientHeight - h);
    if (collide && hardOn) {
      const o = boardBox(cards.find((other) => other !== card)!);
      if (overlaps(oldY, oldY + h, o.y, o.y + o.h)) {
        if (oldX + w <= o.x + 0.01) {
          left = Math.min(left, o.x - w);
        } else if (oldX >= o.x + o.w - 0.01) {
          left = Math.max(left, o.x + o.w);
        }
      }
      if (overlaps(left, left + w, o.x, o.x + o.w)) {
        if (oldY + h <= o.y + 0.01) {
          top = Math.min(top, o.y - h);
        } else if (oldY >= o.y + o.h - 0.01) {
          top = Math.max(top, o.y + o.h);
        }
      }
    }
    card.style.left = left + "px";
    card.style.top = top + "px";
    positions.set(card, { left, top });
  }
  function separateCards() {
    const [a, b] = cards.map(boardBox);
    if (!overlaps(a.x, a.x + a.w, b.x, b.x + b.w) || !overlaps(a.y, a.y + a.h, b.y, b.y + b.h)) {
      return;
    }
    const [l, r] = a.x <= b.x ? [0, 1] : [1, 0],
      boxes = [a, b];
    placeCard(cards[l], 0, boxes[l].y);
    placeCard(cards[r], board.clientWidth - boxes[r].w, boxes[r].y);
  }
  for (const card of board.querySelectorAll<HTMLElement>(".test-card")) {
    let active: { id: number; dx: number; dy: number } | null = null;
    card.addEventListener("pointerdown", (e) => {
      if (
        e.button !== 0 ||
        !e.isPrimary ||
        (e.target as Element).closest<HTMLElement>("button") ||
        !appModal.hidden
      ) {
        return;
      }
      const { x, y } = boardBox(card);
      active = { id: e.pointerId, dx: e.clientX - x, dy: e.clientY - y };
      for (const sibling of board.children) {
        sibling.classList.toggle("card-front", sibling === card);
      }
      card.setPointerCapture(e.pointerId);
    });
    card.addEventListener("pointermove", (e) => {
      if (active?.id === e.pointerId) {
        placeCard(card, e.clientX - active.dx, e.clientY - active.dy, true);
      }
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      card.addEventListener(type, (e) => {
        if (active?.id === e.pointerId) {
          active = null;
        }
      });
    }
  }
  function fit() {
    if (testing.hidden) {
      return;
    }
    const b = bounds(testing),
      area = workArea();
    if (position || b.x < 0 || b.y < 0 || b.x + b.width > area.width || b.y + b.height > area.height) {
      placeWindowAt(position?.x ?? b.x, position?.y ?? b.y);
    }
    for (const [card, p] of positions) {
      placeCard(card, p.left, p.top);
    }
    if (hardOn) {
      separateCards();
    }
  }
  addEventListener("resize", fit);
  new ResizeObserver(fit).observe(board);

  $<HTMLButtonElement>("#launchSystem").onclick = () => systemModal.showModal();
  $<HTMLButtonElement>("#launchApplication").onclick = () => {
    appModal.hidden = false;
    title.inert = body.inert = true;
    $<HTMLButtonElement>("#closeApplication").focus();
  };
  function closeApp() {
    if (appModal.hidden) {
      return;
    }
    appModal.hidden = true;
    title.inert = body.inert = false;
    $<HTMLButtonElement>("#launchApplication").focus();
  }
  $<HTMLButtonElement>("#closeApplication").onclick = () => closeApp();
  appModal.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeApp();
    }
  });
})();
