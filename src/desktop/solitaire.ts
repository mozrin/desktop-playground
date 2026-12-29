"use strict";

(() => {
  const app = $("#solWindow"),
    shortcut = $<HTMLButtonElement>("#solShortcut"),
    task = $<HTMLButtonElement>("#solTask"),
    board = $("#solBoard");
  const top = $("#solTop"),
    tableau = $("#solTableau"),
    message = $("#solMessage"),
    undo = $<HTMLButtonElement>("#solUndo");
  const baseMessage = "Drag a card, or select it and then its destination.";
  let state = readSolitaire(),
    selected: Pile | null = null,
    drag: Drag | null = null,
    pos: Point | null = null,
    suppressClick = false;
  const past: Game[] = [];
  const ref = (node: HTMLElement) => ({
    pile: node.dataset.pile!,
    col: Number(node.dataset.col),
    index: Number(node.dataset.index),
  });
  function locKey(loc: Pile | null) {
    return loc ? loc.pile + ":" + loc.col + ":" + loc.index : "";
  }
  function messageText(text: string) {
    message.textContent = text;
  }
  function cardName(c: Card) {
    return solRankNames[solRank(c)] + " of " + solSuitNames[solSuit(c)];
  }
  function button(loc: Pile, text: string, label: string, cls: string) {
    const n = document.createElement("button");
    n.type = "button";
    n.className = cls;
    n.textContent = text;
    n.setAttribute("aria-label", label);
    Object.assign(n.dataset, loc);
    return n;
  }
  function paintCard(card: Card, loc: Pile) {
    const n = button(loc, "", card.up ? cardName(card) : "Face-down card", "sol-card");
    if (!card.up) {
      n.classList.add("sol-back");
      n.tabIndex = -1;
      return n;
    }
    n.classList.toggle("red", solRed(card));
    const corner = document.createElement("span"),
      icon = document.createElement("span");
    corner.className = "sol-corner";
    corner.textContent = solRanks[solRank(card)] + solSuits[solSuit(card)];
    icon.className = "sol-suit";
    icon.textContent = solSuits[solSuit(card)];
    n.append(corner, icon);
    if (locKey(selected) === locKey(loc)) {
      n.classList.add("selected");
    }
    return n;
  }
  function paint() {
    const stock = button(
      { pile: "stock", col: 0, index: 0 },
      state.stock.length ? "◆" : "↻",
      state.stock.length ? "Draw a card" : "Recycle waste",
      "sol-slot sol-stock" + (state.stock.length ? " sol-back" : ""),
    );
    const waste = state.waste.at(-1);
    const decks: HTMLElement[] = [
      stock,
      waste
        ? paintCard(waste, { pile: "waste", col: 0, index: 0 })
        : button({ pile: "waste", col: 0, index: 0 }, "", "Empty waste", "sol-slot"),
    ];
    const spacer = document.createElement("div");
    spacer.setAttribute("aria-hidden", "true");
    decks.push(spacer);
    state.foundations.forEach((stack, col) => {
      const loc = { pile: "foundation", col, index: 0 };
      decks.push(
        stack.length
          ? paintCard(stack.at(-1)!, loc)
          : button(loc, solSuits[col], solSuitNames[col] + " foundation", "sol-slot"),
      );
    });
    top.replaceChildren(...decks);
    tableau.replaceChildren(
      ...state.tableau.map((stack, col) => {
        const slot = document.createElement("div");
        slot.className = "sol-column";
        const loc = { pile: "tableau", col, index: 0 };
        if (!stack.length) {
          slot.append(button(loc, "K", "Empty column " + (col + 1) + ", kings only", "sol-slot"));
          return slot;
        }
        stack.forEach((card, index) => slot.append(paintCard(card, { ...loc, index })));
        return slot;
      }),
    );
    undo.disabled = !past.length;
    $("#solMoves").textContent = state.moves + " " + (state.moves === 1 ? "move" : "moves");
    if (state.foundations.every((f) => f.length === 13)) {
      messageText("You won! All four foundations are complete.");
    }
  }
  function commit(action: () => boolean) {
    const before = structuredClone(state);
    if (!action()) {
      return false;
    }
    past.push(before);
    if (past.length > 100) {
      past.shift();
    }
    write("klondike", state);
    selected = null;
    messageText(baseMessage);
    paint();
    return true;
  }
  function paintSelection() {
    for (const card of board.querySelectorAll<HTMLElement>(".sol-card:not(.sol-back)")) {
      card.classList.toggle("selected", locKey(selected) === locKey(ref(card)));
    }
  }
  function choose(loc: Pile) {
    if (loc.pile === "stock") {
      if (!commit(() => solDraw(state))) {
        messageText("No cards remain to draw.");
      }
      return;
    }
    if (selected && locKey(selected) === locKey(loc)) {
      selected = null;
      messageText(baseMessage);
      paintSelection();
      return;
    }
    if (selected && commit(() => solMove(state, selected!, loc))) {
      return;
    }
    if (solSource(state, loc)) {
      selected = loc;
      messageText("Choose a destination.");
      paintSelection();
    } else if (selected) {
      messageText("That card doesn’t fit there.");
    }
  }
  board.addEventListener("click", (e) => {
    if (suppressClick && e.detail !== 0) {
      suppressClick = false;
      return;
    }
    const target = (e.target as Element).closest<HTMLElement>("[data-pile]");
    if (target) {
      choose(ref(target));
    }
  });
  board.addEventListener("dblclick", (e) => {
    const target = (e.target as Element).closest<HTMLElement>(".sol-card:not(.sol-back)");
    if (!target) {
      return;
    }
    const source = ref(target);
    if (!solSource(state, source)) {
      return;
    }
    e.preventDefault();
    if (!commit(() => solAutoMove(state, source))) {
      selected = source;
      paintSelection();
      messageText("No legal move for that card.");
    }
  });
  board.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !e.isPrimary) {
      return;
    }
    suppressClick = false;
    const target = (e.target as Element).closest<HTMLElement>("[data-pile]");
    if (!target || !solSource(state, ref(target))) {
      return;
    }
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      src: ref(target),
      target,
      ghost: null,
      originals: [],
    };
  });
  board.addEventListener("pointermove", (e) => {
    if (drag?.id !== e.pointerId) {
      return;
    }
    if (!drag.ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) {
      return;
    }
    if (!drag.ghost) {
      const cards = solSource(state, drag.src)?.cards;
      if (!cards?.length) {
        return;
      }
      const ghost = document.createElement("div");
      ghost.className = "sol-ghost sol-column";
      ghost.setAttribute("aria-hidden", "true");
      ghost.style.width = drag.target.getBoundingClientRect().width + "px";
      let original: Element | null = drag.target;
      for (const [i, card] of cards.entries()) {
        const replica = paintCard(card, { ...drag.src, index: drag.src.index + i });
        replica.tabIndex = -1;
        replica.classList.remove("selected");
        ghost.append(replica);
        if (original) {
          drag.originals.push(original);
          original.classList.add("sol-moving");
          original = original.nextElementSibling;
        }
      }
      drag.ghost = ghost;
      board.append(ghost);
      board.setPointerCapture(e.pointerId);
    }
    const frame = board.getBoundingClientRect();
    drag.ghost.style.left = e.clientX - frame.left + board.scrollLeft + "px";
    drag.ghost.style.top = e.clientY - frame.top + board.scrollTop + "px";
  });
  function finishDrag(e: PointerEvent) {
    if (drag?.id !== e.pointerId) {
      return;
    }
    // Touch starts with implicit capture by the card. Its bubbling capture-loss
    // event is expected when we transfer capture to the board for the drag.
    if (e.type === "lostpointercapture" && e.target !== board) {
      return;
    }
    const { ghost, src, originals } = drag;
    drag = null;
    if (!ghost) {
      return;
    }
    const target =
      e.type === "pointerup"
        ? document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-pile]")
        : null;
    ghost.remove();
    for (const original of originals) {
      original.classList.remove("sol-moving");
    }
    suppressClick = true;
    if (target && board.contains(target)) {
      if (!commit(() => solMove(state, src, ref(target)))) {
        messageText("That card doesn’t fit there.");
      }
    }
  }
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    board.addEventListener(event, finishDrag);
  }
  board.addEventListener("pointerleave", () => {
    if (!drag?.ghost) {
      drag = null;
    }
  });
  $<HTMLButtonElement>("#solNew").onclick = () => {
    state = dealSolitaire();
    past.length = 0;
    selected = null;
    write("klondike", state);
    messageText(baseMessage);
    paint();
  };
  undo.onclick = () => {
    if (!past.length) {
      return;
    }
    state = past.pop()!;
    selected = null;
    write("klondike", state);
    messageText("Last move undone.");
    paint();
  };
  app.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && selected) {
      selected = null;
      messageText(baseMessage);
      paintSelection();
      e.stopPropagation();
    }
  });
  function show() {
    app.hidden = false;
    task.hidden = false;
    task.classList.add("running");
    setStart(false);
    fitSolitaire();
    paint();
    document.dispatchEvent(new Event("solitaire-show"));
  }
  function close() {
    app.hidden = true;
    task.hidden = true;
    task.classList.remove("running");
    document.dispatchEvent(new Event("solitaire-hide"));
  }
  function move(x: number, y: number) {
    const area = workArea(),
      b = bounds(app);
    pos = { x: clamp(x, 0, area.width - b.width), y: clamp(y, 0, area.height - b.height) };
    app.style.left = pos.x + "px";
    app.style.top = pos.y + "px";
  }
  function fitSolitaire() {
    if (app.hidden || app.classList.contains("maximized")) {
      return;
    }
    const area = workArea(),
      b = bounds(app);
    const width = Math.min(b.width, area.width),
      height = Math.min(b.height, area.height);
    if (app.style.getPropertyValue("--sol-width") || b.width > width) {
      app.style.setProperty("--sol-width", width + "px");
    }
    if (app.style.getPropertyValue("--sol-height") || b.height > height) {
      app.style.setProperty("--sol-height", height + "px");
    }
    if (pos || b.x < 0 || b.y < 0 || b.x + width > area.width || b.y + height > area.height) {
      move(pos?.x ?? b.x, pos?.y ?? b.y);
    }
  }
  const isRestored = () => !app.classList.contains("maximized");
  for (const handle of app.querySelectorAll<HTMLElement>(".resize-handle")) {
    bindDrag(handle, app, isRestored, (box, dx, dy) => {
      const { x, y, width, height } = resizedWindowBox(box, handle.dataset.edge!, dx, dy);
      app.style.setProperty("--sol-width", width + "px");
      app.style.setProperty("--sol-height", height + "px");
      move(x, y);
    });
  }
  function maximizeSolitaire() {
    const maximized = app.classList.toggle("maximized"),
      b = $<HTMLButtonElement>("#maxSol");
    if (maximized) {
      app.style.left = "";
      app.style.top = "";
    } else {
      fitSolitaire();
    }
    b.textContent = maximized ? "❐" : "□";
    b.title = maximized ? "Restore" : "Maximize";
    b.setAttribute("aria-label", maximized ? "Restore Solitaire" : "Maximize Solitaire");
  }
  $<HTMLButtonElement>("#maxSol").onclick = maximizeSolitaire;
  $("#solTitlebar").ondblclick = (e: MouseEvent) => {
    if (!(e.target as Element).closest<HTMLElement>("button")) {
      maximizeSolitaire();
    }
  };
  bindDrag(
    $("#solTitlebar"),
    app,
    (e) => !app.classList.contains("maximized") && !(e.target as Element).closest<HTMLElement>("button"),
    (box, dx, dy) => move(box.x + dx, box.y + dy),
  );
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
  shortcut.onclick = (e: PointerEvent) => {
    if (e.detail === 0 || !iconDragged) {
      show();
    }
    iconDragged = false;
  };
  $<HTMLButtonElement>("#startSol").onclick = show;
  $<HTMLButtonElement>("#closeSol").onclick = close;
  task.onclick = () => (app.classList.contains("front-window") ? close() : show());
  document.addEventListener("solitaire-request-open", show);
  document.addEventListener("solitaire-request-close", close);
  addEventListener("resize", fitSolitaire);
})();
