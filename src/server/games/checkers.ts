type Move = { from: number; to: number; promotion: boolean; captured?: number };

function legalMoves(board: string[], turn: number, only?: number) {
  const steps: Move[] = [];
  const jumps: Move[] = [];
  for (let from = 0; from < 64; from++) {
    const piece = board[from];
    if (piece === "." || (only !== undefined && only !== from) ||
        (piece === piece.toUpperCase()) !== (turn === 0)) {
      continue;
    }
    const row = Math.floor(from / 8);
    const column = from % 8;
    const directions = piece.toLowerCase() === "k" ? [-1, 1] : [turn === 0 ? -1 : 1];
    for (const dy of directions) {
      for (const dx of [-1, 1]) {
        const r = row + dy;
        const c = column + dx;
        if (r < 0 || r > 7 || c < 0 || c > 7) {
          continue;
        }
        const adjacent = r * 8 + c;
        const neighbor = board[adjacent];
        if (neighbor === ".") {
          steps.push({ from, to: adjacent, promotion: false });
        } else if ((neighbor === neighbor.toUpperCase()) !== (turn === 0)) {
          const landingRow = r + dy;
          const landingColumn = c + dx;
          if (landingRow < 0 || landingRow > 7 || landingColumn < 0 || landingColumn > 7) {
            continue;
          }
          const to = landingRow * 8 + landingColumn;
          if (board[to] === ".") {
            jumps.push({ from, to, promotion: false, captured: adjacent });
          }
        }
      }
    }
  }
  return jumps.length || only !== undefined ? jumps : steps;
}

export function checkersGame() {
  const board: string[] = Array.from({ length: 64 }, (_, i) => {
    const row = Math.floor(i / 8);
    if ((i + row) % 2 === 0) {
      return ".";
    }
    return row < 3 ? "d" : row > 4 ? "D" : ".";
  });
  let turn = 0;
  let moves = legalMoves(board, turn);
  let quiet = 0;
  const positions = new Map<string, number>();
  let result = "";

  function play(from: number, to: number) {
    const move = moves.find(item => item.from === from && item.to === to);
    if (!move || result) {
      return false;
    }
    const piece = board[from];
    board[from] = ".";
    const crowned = (piece === "D" && to < 8) || (piece === "d" && to >= 56);
    board[to] = crowned ? (turn === 0 ? "K" : "k") : piece;
    quiet = piece.toLowerCase() === "d" || move.captured !== undefined ? 0 : quiet + 1;
    if (move.captured !== undefined) {
      board[move.captured] = ".";
      const follow = crowned ? [] : legalMoves(board, turn, to);
      if (follow.length) {
        moves = follow;
        return true;
      }
    }
    turn = 1 - turn;
    moves = legalMoves(board, turn);
    const key = board.join("") + turn;
    const count = (positions.get(key) ?? 0) + 1;
    positions.set(key, count);
    if (!moves.length) {
      result = "No legal moves";
    } else if (count >= 3 || quiet >= 80) {
      result = "Draw";
    }
    return true;
  }

  return {
    play,
    position() {
      return { turn, board: board.join(""), moves, result, check: false };
    },
  };
}
