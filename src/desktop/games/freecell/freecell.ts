"use strict";

(() => {
  type Deal = {
    columns: number[][];
    cells: (number | null)[];
    foundations: number[];
    moves: number;
  };
  type Location = { kind: "cell" | "column" | "foundation"; index: number; row: number };

  makeUtilityWindow("freecell", "startFreecell", "freecellTitlebar", "closeFreecell");
  const top = $("#freecellTop");
  const columns = $("#freecellColumns");
  const message = $("#freecellMessage");
  const undo = $<HTMLButtonElement>("#freecellUndo");
  const past: Deal[] = [];
  const rank = (id: number) => id % 13 + 1;
  const suit = (id: number) => Math.floor(id / 13);
  const fits = (card: number, below: number) =>
    rank(card) + 1 === rank(below) && suit(card) % 2 !== suit(below) % 2;

  function deal(): Deal {
    const deck = Array.from({ length: 52 }, (_, id) => id);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const columns = Array.from({ length: 8 }, () => [] as number[]);
    deck.forEach((card, i) => columns[i % 8].push(card));
    return { columns, cells: [null, null, null, null], foundations: [0, 0, 0, 0], moves: 0 };
  }

  function restore(): Deal {
    const saved = read<Deal | null>("freecell", null);
    if (!saved || !Array.isArray(saved.columns) || saved.columns.length !== 8 ||
        !saved.columns.every(Array.isArray) || !Array.isArray(saved.cells) || saved.cells.length !== 4 ||
        !Array.isArray(saved.foundations) || saved.foundations.length !== 4 ||
        !saved.foundations.every(n => Number.isInteger(n) && n >= 0 && n <= 13) ||
        !Number.isInteger(saved.moves) || saved.moves < 0) {
      return deal();
    }
    const cards = [...saved.columns.flat(), ...saved.cells.filter(card => card !== null)];
    saved.foundations.forEach((count, index) => {
      for (let i = 0; i < count; i++) {
        cards.push(index * 13 + i);
      }
    });
    return cards.length === 52 && new Set(cards).size === 52 &&
      cards.every(id => Number.isInteger(id) && id >= 0 && id < 52) ? saved : deal();
  }

  let game = restore();
  let selected: Location | null = null;
  const instructions = "Select a card, then a destination.";

  function source(from: Location): number[] {
    if (from.kind === "cell") {
      const card = game.cells[from.index];
      return card === null ? [] : [card];
    }
    if (from.kind !== "column") {
      return [];
    }
    const run = game.columns[from.index].slice(from.row);
    return run.every((card, i) => i === 0 || fits(card, run[i - 1])) ? run : [];
  }

  function move(from: Location, to: Location) {
    const run = source(from);
    if (!run.length || (from.kind === to.kind && from.index === to.index)) {
      return false;
    }
    const card = run[0];
    if (to.kind === "foundation") {
      if (run.length !== 1 || suit(card) !== to.index || rank(card) !== game.foundations[to.index] + 1) {
        return false;
      }
    } else if (to.kind === "cell") {
      if (run.length !== 1 || game.cells[to.index] !== null) {
        return false;
      }
    } else {
      const target = game.columns[to.index];
      const vacant = game.cells.filter(cell => cell === null).length;
      const empty = game.columns.filter(column => !column.length).length - Number(!target.length);
      if (target.length && !fits(card, target.at(-1)!)) {
        setMessage(message, "That card doesn’t fit there.");
        return false;
      }
      const limit = (vacant + 1) * 2 ** empty;
      if (run.length > limit) {
        setMessage(message, "Move limit: {0}. Free up a cell or column.", limit);
        return false;
      }
    }
    past.push(structuredClone(game));
    if (from.kind === "cell") {
      game.cells[from.index] = null;
    } else {
      game.columns[from.index].splice(from.row);
    }
    if (to.kind === "cell") {
      game.cells[to.index] = card;
    } else if (to.kind === "foundation") {
      game.foundations[to.index]++;
    } else {
      game.columns[to.index].push(...run);
    }
    game.moves++;
    selected = null;
    render();
    return true;
  }

  function choose(place: Location) {
    if (selected && move(selected, place)) {
      return;
    }
    if (selected && place.kind === "column" && (selected.kind !== "column" || selected.index !== place.index)) {
      return;
    }
    if (selected && selected.kind === place.kind && selected.index === place.index && selected.row === place.row) {
      selected = null;
    } else if (source(place).length) {
      selected = place;
    } else {
      setMessage(message, "That move is blocked. Try a free cell or another column.");
      return;
    }
    render();
  }

  function button(place: Location, card: number | null, label: string) {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.dataset.kind = place.kind;
    tile.dataset.index = String(place.index);
    tile.dataset.row = String(place.row);
    const chosen = selected?.kind === place.kind && selected.index === place.index && selected.row <= place.row;
    tile.setAttribute("aria-pressed", String(chosen));
    tile.onclick = () => choose(place);
    if (card === null) {
      tile.className = "freecell-slot";
      tile.textContent = place.kind === "foundation" ? solSuits[place.index] : "";
      tile.setAttribute("aria-label", label);
    } else {
      tile.className = "freecell-card";
      tile.classList.toggle("red", suit(card) % 2 === 1);
      tile.textContent = solRanks[rank(card)] + solSuits[suit(card)];
      tile.setAttribute("aria-label", label + ", " + translate("{0} of {1}", translate(solRankNames[rank(card)]), translate(solSuitNames[suit(card)])));
    }
    return tile;
  }

  function render() {
    write("freecell", game);
    undo.disabled = !past.length;
    $("#freecellMoves").textContent = countMessage(game.moves, "{0} move", "{0} moves");
    setMessage(message, game.foundations.every(count => count === 13)
      ? "You won! All four foundations are complete."
      : selected ? "Choose a destination." : instructions);
    top.replaceChildren();
    game.cells.forEach((card, index) => {
      top.append(button({ kind: "cell", index, row: 0 }, card, translate("Free cell {0}", index + 1)));
    });
    game.foundations.forEach((count, index) => {
      const card = count ? index * 13 + count - 1 : null;
      top.append(button({ kind: "foundation", index, row: 0 }, card, translate("{0} foundation", translate(solSuitNames[index]))));
    });
    columns.replaceChildren();
    game.columns.forEach((stack, index) => {
      const column = document.createElement("div");
      const label = translate("Column {0}", index + 1);
      if (!stack.length) {
        column.append(button({ kind: "column", index, row: 0 }, null, label));
      }
      stack.forEach((card, row) => column.append(button({ kind: "column", index, row }, card, label)));
      columns.append(column);
    });
  }

  document.addEventListener("language-change", render);
  undo.onclick = () => {
    game = past.pop()!;
    selected = null;
    render();
  };
  $("#freecellNew").onclick = () => {
    game = deal();
    past.length = 0;
    selected = null;
    render();
  };
  $("#freecellWindow").onkeydown = (event) => {
    if (event.key === "Escape" && selected) {
      selected = null;
      render();
    }
  };
  render();
})();
