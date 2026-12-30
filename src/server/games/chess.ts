import { Chess, type Square } from "chess.js";

function square(index: number): Square {
  return ("abcdefgh"[index % 8] + (8 - Math.floor(index / 8))) as Square;
}

function index(square: Square) {
  return (8 - Number(square[1])) * 8 + "abcdefgh".indexOf(square[0]);
}

export function chessGame() {
  const game = new Chess();
  return {
    play(from: number, to: number, promotion: unknown) {
      try {
        game.move({
          from: square(from), to: square(to),
          promotion: typeof promotion === "string" ? promotion : undefined,
        });
        return true;
      } catch {
        return false;
      }
    },
    position() {
      const turn = game.turn() === "w" ? 0 : 1;
      const board = game.board().flat().map(piece => {
        if (!piece) {
          return ".";
        }
        return piece.color === "w" ? piece.type.toUpperCase() : piece.type;
      }).join("");
      const result = game.isCheckmate() ? "Checkmate" : game.isDraw() ? "Draw" : "";
      const moves = result ? [] : game.moves({ verbose: true }).map(move => ({
        from: index(move.from), to: index(move.to), promotion: !!move.promotion,
      }));
      return { turn, board, moves, result, check: game.inCheck() };
    },
  };
}
