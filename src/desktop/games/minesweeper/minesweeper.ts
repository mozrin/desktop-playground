"use strict";

(() => {
  makeUtilityWindow("minesweeper", "startMinesweeper", "minesweeperTitlebar", "closeMinesweeper");
  const board = $("#mineBoard");
  const message = $("#mineMessage");
  const flag = $<HTMLButtonElement>("#mineFlag");
  const side = 9;
  const mineTotal = 10;
  const tiles = Array.from({ length: side * side }, (_, index) => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.onclick = () => {
      if (flag.getAttribute("aria-pressed") === "true") {
        mark(index);
      } else {
        reveal(index);
      }
    };
    tile.oncontextmenu = (event) => {
      event.preventDefault();
      mark(index);
    };
    board.append(tile);
    return tile;
  });

  const neighbors = tiles.map((_, index) => {
    const row = Math.floor(index / side);
    const col = index % side;
    const result: number[] = [];
    for (let y = Math.max(0, row - 1); y <= Math.min(row + 1, side - 1); y++) {
      for (let x = Math.max(0, col - 1); x <= Math.min(col + 1, side - 1); x++) {
        const other = y * side + x;
        if (other !== index) {
          result.push(other);
        }
      }
    }
    return result;
  });

  const mines = new Set<number>();
  const flags = new Set<number>();
  const revealed = new Set<number>();
  let ended = false;
  let hit = -1;

  function placeMines(first: number) {
    const safe = new Set([first, ...neighbors[first]]);
    const choices = tiles.map((_, i) => i).filter(i => !safe.has(i));
    for (let i = 0; i < mineTotal; i++) {
      const choice = Math.floor(Math.random() * choices.length);
      mines.add(choices.splice(choice, 1)[0]);
    }
  }

  function nearby(index: number) {
    return neighbors[index].filter(i => mines.has(i)).length;
  }

  function render() {
    $("#mineCount").textContent = countMessage(mineTotal - flags.size, "{0} flag left", "{0} flags left");
    tiles.forEach((tile, i) => {
      const open = revealed.has(i);
      const mine = ended && mines.has(i);
      const count = open ? nearby(i) : 0;
      tile.classList.toggle("revealed", open);
      tile.classList.toggle("mine", mine);
      tile.classList.toggle("hit", hit === i);
      tile.dataset.count = String(count);
      tile.textContent = mine ? "✹" : flags.has(i) ? "⚑" : count ? String(count) : "";
      tile.disabled = ended || open;
      const state = open ? countMessage(count, "{0} nearby mine", "{0} nearby mines") : translate(mine ? "Mine" : flags.has(i) ? "Flagged" : "Covered");
      tile.setAttribute("aria-label", translate("Row {0}, column {1}, {2}", Math.floor(i / side) + 1, i % side + 1, state));
    });
  }

  function mark(index: number) {
    if (ended || revealed.has(index)) {
      return;
    }
    if (flags.has(index)) {
      flags.delete(index);
    } else if (flags.size < mineTotal) {
      flags.add(index);
    } else {
      setMessage(message, "Remove a flag before placing another.");
      return;
    }
    setMessage(message, "Flag suspected mines. Reveal the safe squares.");
    render();
  }

  function reveal(index: number) {
    if (ended || flags.has(index) || revealed.has(index)) {
      return;
    }
    if (!mines.size) {
      placeMines(index);
    }
    if (mines.has(index)) {
      hit = index;
      ended = true;
      setMessage(message, "You hit a mine. Try a new game.");
    } else {
      const queue = [index];
      while (queue.length) {
        const next = queue.pop()!;
        if (flags.has(next) || revealed.has(next) || mines.has(next)) {
          continue;
        }
        revealed.add(next);
        if (!nearby(next)) {
          queue.push(...neighbors[next]);
        }
      }
      ended = revealed.size === tiles.length - mineTotal;
      setMessage(message, ended ? "You won! Every safe square is open." : "Numbers count nearby mines.");
    }
    render();
  }

  flag.onclick = () => {
    const active = flag.getAttribute("aria-pressed") !== "true";
    flag.setAttribute("aria-pressed", String(active));
    if (!ended) {
      setMessage(message, active ? "Tap to place or remove a flag." : "Tap to reveal a square.");
    }
  };
  function reset() {
    mines.clear();
    flags.clear();
    revealed.clear();
    ended = false;
    hit = -1;
    flag.setAttribute("aria-pressed", "false");
    setMessage(message, "Tap a square to start. Your first move is safe.");
    render();
  }
  $("#mineNew").onclick = reset;
  document.addEventListener("language-change", render);
  reset();
})();
