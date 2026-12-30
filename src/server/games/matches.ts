import { randomUUID } from "node:crypto";
import { checkersGame } from "./checkers.js";
import { chessGame } from "./chess.js";

type Player = { id: string; name: string };
type Match = {
  id: string;
  players: [Player, Player];
  kind: "chess" | "checkers";
  revision: number;
  expires: number;
  accepted: boolean;
  result: string;
  engine: ReturnType<typeof chessGame> | ReturnType<typeof checkersGame>;
  position: ReturnType<ReturnType<typeof chessGame>["position"]>;
};

const matches = new Map<string, Match>();

function finish(match: Match, result: string) {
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
      finish(match, match.accepted ? "Game expired." : "Invitation expired.");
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
      result: "", engine, position: engine.position(),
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
    match.accepted = true;
    match.revision++;
    match.expires = Date.now() + 3600_000;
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
    match.position = match.engine.position();
    match.revision++;
    match.expires = Date.now() + 3600_000;
    if (match.position.result) {
      const winner = match.players[1 - match.position.turn].name;
      finish(match, match.position.result === "Draw" ? "Draw." : match.position.result + " · " + winner + " wins.");
    }
  } else {
    return { error: "This action is unavailable." };
  }
  return { game: gameView(player.id) };
}
