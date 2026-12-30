import { randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { checkersGame } from "./checkers.js";
import { chessGame } from "./chess.js";

type Player = { id: string; name: string };
type PlayedMove = { from: number; to: number; promotion?: string };
type SavedMatch = {
  id: string;
  players: [Player, Player];
  kind: "chess" | "checkers";
  revision: number;
  expires: number;
  history: PlayedMove[];
};
type Match = SavedMatch & {
  accepted: boolean;
  result: string;
  engine: ReturnType<typeof chessGame> | ReturnType<typeof checkersGame>;
  position: ReturnType<ReturnType<typeof chessGame>["position"]>;
};

const matches = new Map<string, Match>();
const directory = "/app/profiles/matches";
const inactivity = 24 * 60 * 60 * 1000;

function filename(match: SavedMatch) {
  return directory + "/" + match.id + ".json";
}

function save(match: SavedMatch) {
  const { id, players, kind, revision, expires, history } = match;
  const file = filename(match);
  writeFileSync(file + ".tmp", JSON.stringify({ id, players, kind, revision, expires, history }), {
    mode: 0o600, flush: true,
  });
  renameSync(file + ".tmp", file);
}

function restore(saved: SavedMatch): Match {
  const engine = saved.kind === "chess" ? chessGame() : checkersGame();
  for (const move of saved.history) {
    if (!engine.play(move.from, move.to, move.promotion)) {
      throw new Error("Invalid saved move");
    }
  }
  return { ...saved, accepted: true, result: "", engine, position: engine.position() };
}

mkdirSync(directory, { recursive: true, mode: 0o700 });
for (const file of readdirSync(directory)) {
  if (!file.endsWith(".json")) {
    continue;
  }
  try {
    const saved: SavedMatch = JSON.parse(readFileSync(directory + "/" + file, "utf8"));
    if (saved.id + ".json" !== file || saved.players.length !== 2 ||
        saved.players.some(player => matches.has(player.id))) {
      throw new Error("Invalid match");
    }
    const match = restore(saved);
    for (const player of match.players) {
      matches.set(player.id, match);
    }
  } catch {
    console.error("Could not restore match file", file);
  }
}

function finish(match: Match, result: string) {
  if (match.accepted) {
    unlinkSync(filename(match));
  }
  match.result = result;
  match.revision++;
  match.expires = Date.now() + 300_000;
}

setInterval(() => {
  for (const [id, match] of matches) {
    if (match.expires > Date.now()) {
      continue;
    }
    if (match.result) {
      matches.delete(id);
    } else {
      try {
        finish(match, match.accepted ? "Game expired." : "Invitation expired.");
      } catch {
        console.error("Could not expire a saved match.");
      }
    }
  }
}, 5000).unref();

export function gameView(id: string) {
  const match = matches.get(id);
  if (!match) {
    return null;
  }
  const { players, position, result, accepted, revision, kind } = match;
  const side = players[0].id === id ? 0 : 1;
  return {
    id: match.id, kind, revision, side, accepted, result,
    names: players.map(player => player.name),
    turn: position.turn, board: position.board, check: position.check,
    moves: accepted && !result && side === position.turn ? position.moves : [],
  };
}

export function removePlayer(id: string) {
  const match = matches.get(id);
  if (match && !match.result) {
    finish(match, "The other player left.");
  }
  matches.delete(id);
}

export function gameAction(player: Player, data: Record<string, unknown>, opponent?: Player) {
  const match = matches.get(player.id);
  if (data.command === "invite") {
    if (!opponent || opponent.id === player.id) {
      return { error: "Enter another player’s online login ID." };
    }
    if ((match && !match.result) || (matches.has(opponent.id) && !matches.get(opponent.id)?.result)) {
      return { error: "One of you already has a game or invitation." };
    }
    if (data.kind !== "chess" && data.kind !== "checkers") {
      return { error: "Unknown game." };
    }
    const engine = data.kind === "chess" ? chessGame() : checkersGame();
    const created: Match = {
      id: randomUUID(), kind: data.kind, players: [player, opponent],
      revision: 0, accepted: false, expires: Date.now() + 90_000,
      result: "", engine, position: engine.position(), history: [],
    };
    matches.set(player.id, created);
    matches.set(opponent.id, created);
  } else if (!match || match.id !== data.id || match.revision !== data.revision) {
    return { error: "The game changed. Check the latest position." };
  } else if (match.result && data.command === "dismiss") {
    matches.delete(player.id);
  } else if (match.result) {
    return { error: "This game has ended." };
  } else if (!match.accepted && data.command === "accept" && player.id === match.players[1].id) {
    const expires = Date.now() + inactivity;
    save({ ...match, revision: match.revision + 1, expires });
    match.accepted = true;
    match.revision++;
    match.expires = expires;
  } else if (!match.accepted && data.command === "decline") {
    finish(match, player.id === match.players[0].id ? "Invitation canceled." : "Invitation declined.");
  } else if (match.accepted && data.command === "resign") {
    finish(match, player.name + " resigned.");
  } else if (match.accepted && data.command === "move") {
    const { from, to, promotion } = data;
    if (match.players[match.position.turn].id !== player.id) {
      return { error: "Wait for your opponent’s move." };
    }
    if (typeof from !== "number" || typeof to !== "number" ||
        !match.position.moves.some(move => move.from === from && move.to === to) ||
        !match.engine.play(from, to, promotion)) {
      return { error: "That move is illegal." };
    }
    const position = match.engine.position();
    const move = { from, to, promotion: typeof promotion === "string" ? promotion : undefined };
    const next = {
      ...match, position, history: [...match.history, move],
      revision: match.revision + 1, expires: Date.now() + inactivity,
    };
    try {
      if (position.result) {
        const winner = match.players[1 - position.turn].name;
        finish(next, position.result === "Draw" ? "Draw." : position.result + " · " + winner + " wins.");
      } else {
        save(next);
      }
    } catch {
      match.engine = restore(match).engine;
      return { error: "Could not save this move. Try again." };
    }
    Object.assign(match, next);
  } else {
    return { error: "This action is unavailable." };
  }
  return { game: gameView(player.id) };
}
