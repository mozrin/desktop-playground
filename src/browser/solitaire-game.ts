"use strict";

type Card = { id: number; up: boolean };
type Game = { tableau: Card[][]; stock: Card[]; waste: Card[]; foundations: Card[][]; moves: number };
type Pile = { pile: string; col: number; index: number };
type Drag = Point & {
  id: number;
  src: Pile;
  target: Element;
  ghost: HTMLElement | null;
  originals: Element[];
};

const solSuits = ["♣", "♦", "♠", "♥"];
const solSuitNames = ["clubs", "diamonds", "spades", "hearts"];
const solRankNames = ["", "Ace", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Jack", "Queen", "King"];
const solRanks = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const solRank = (card: Card) => (card.id % 13) + 1;
const solSuit = (card: Card) => Math.floor(card.id / 13);
const solRed = (card: Card) => solSuit(card) % 2 === 1;
function dealSolitaire(): Game {
  const cards = Array.from({ length: 52 }, (_, id) => ({ id, up: false }));
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  const tableau = Array.from({ length: 7 }, (_, i) => {
    const column = cards.splice(0, i + 1);
    column.at(-1)!.up = true;
    return column;
  });
  return { tableau, stock: cards, waste: [], foundations: [[], [], [], []], moves: 0 };
}
function solSource(state: Game, loc: Pile) {
  if (!loc) {
    return null;
  }
  if (loc.pile === "waste") {
    return state.waste.length ? { cards: state.waste.slice(-1), stack: state.waste, count: 1 } : null;
  }
  if (loc.pile === "foundation") {
    const stack = state.foundations[loc.col];
    return stack?.length ? { cards: stack.slice(-1), stack, count: 1 } : null;
  }
  if (loc.pile === "tableau") {
    const stack = state.tableau[loc.col],
      cards = stack?.slice(loc.index);
    if (!cards?.length || cards.some((c) => !c.up)) {
      return null;
    }
    for (let i = 1; i < cards.length; i++) {
      if (solRank(cards[i - 1]) !== solRank(cards[i]) + 1 || solRed(cards[i - 1]) === solRed(cards[i])) {
        return null;
      }
    }
    return { stack, cards, count: cards.length };
  }
  return null;
}
function solMove(state: Game, from: Pile, to: Omit<Pile, "index">) {
  const src = solSource(state, from);
  if (!src || !to) {
    return false;
  }
  const first = src.cards[0];
  const target =
    to.pile === "tableau"
      ? state.tableau[to.col]
      : to.pile === "foundation"
        ? state.foundations[to.col]
        : null;
  if (!target || target === src.stack) {
    return false;
  }
  const top = target.at(-1);
  if (to.pile === "foundation") {
    if (src.count !== 1 || solSuit(first) !== to.col || solRank(first) !== target.length + 1) {
      return false;
    }
  } else if (
    top
      ? !top.up || solRank(top) !== solRank(first) + 1 || solRed(top) === solRed(first)
      : solRank(first) !== 13
  ) {
    return false;
  }
  src.stack.splice(-src.count);
  target.push(...src.cards);
  if (from.pile === "tableau" && src.stack.length) {
    src.stack.at(-1)!.up = true;
  }
  state.moves++;
  return true;
}
function solAutoMove(state: Game, from: Pile) {
  const src = solSource(state, from);
  if (!src) {
    return false;
  }
  if (src.count === 1 && solMove(state, from, { pile: "foundation", col: solSuit(src.cards[0]) })) {
    return true;
  }
  return state.tableau.some((_, col) => solMove(state, from, { pile: "tableau", col }));
}
function solDraw(state: Game) {
  if (state.stock.length) {
    const card = state.stock.pop()!;
    card.up = true;
    state.waste.push(card);
  } else if (state.waste.length) {
    state.stock = state.waste.reverse();
    state.stock.forEach((c) => (c.up = false));
    state.waste = [];
  } else {
    return false;
  }
  state.moves++;
  return true;
}
function readSolitaire() {
  const saved = read<Game | null>("klondike", null);
  if (
    !saved ||
    !Number.isInteger(saved.moves) ||
    saved.moves < 0 ||
    !Array.isArray(saved.tableau) ||
    saved.tableau.length !== 7 ||
    !Array.isArray(saved.foundations) ||
    saved.foundations.length !== 4
  ) {
    return dealSolitaire();
  }
  const stacks = [saved.stock, saved.waste, ...saved.tableau, ...saved.foundations];
  if (!stacks.every(Array.isArray)) {
    return dealSolitaire();
  }
  const cards = stacks.flat();
  if (
    cards.length !== 52 ||
    !cards.every((c) => c && Number.isInteger(c.id) && c.id >= 0 && c.id < 52 && typeof c.up === "boolean") ||
    new Set(cards.map((c) => c.id)).size !== 52
  ) {
    return dealSolitaire();
  }
  return saved;
}
