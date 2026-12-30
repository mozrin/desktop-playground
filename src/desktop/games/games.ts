"use strict";

type MatchView = {
  id: string;
  kind: "chess" | "checkers";
  revision: number;
  side: number;
  accepted: boolean;
  result: string;
  names: string[];
  turn: number;
  board: string;
  check: boolean;
  moves: { from: number; to: number; promotion: boolean; captured?: number }[];
};

(() => {
  makeUtilityWindow("games", "startGames", "gamesTitlebar", "closeGames");
  const app = makeUtilityWindow("match", "startChess", "matchTitlebar", "closeMatch");
  const invite = $<HTMLFormElement>("#matchInvite");
  const friend = $<HTMLInputElement>("#matchFriend");
  const status = $("#matchStatus");
  const board = $("#matchBoard");
  const leave = $("#matchLeave");
  const promotion = $<HTMLDialogElement>("#promotion");
  const pieces: Record<string, string> = {
    k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟",
  };
  const names: Record<string, string> = {
    k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn",
  };
  const buttons = Array.from({ length: 64 }, () => {
    const button = document.createElement("button");
    button.type = "button";
    board.append(button);
    return button;
  });
  let kind: MatchView["kind"] = "chess";
  let game: MatchView | null = null;
  let selected = -1;
  let pending = false;
  let promoteTo = -1;

  function openGame(choice: MatchView["kind"]) {
    kind = game?.kind ?? choice;
    const title = translate(kind === "chess" ? "Chess" : "Checkers");
    const symbol = kind === "chess" ? "♞" : "◉";
    $("#matchCaption").textContent = title;
    $("#matchTitlebar .titleicon").textContent = symbol;
    $("#matchTask").textContent = symbol;
    $("#matchTask").setAttribute("aria-label", title);
    board.dataset.game = kind;
    app.show();
  }

  $("#startChess").onclick = () => openGame("chess");
  $("#startCheckers").onclick = () => openGame("checkers");

  function draw() {
    if (!game) {
      return;
    }
    const view = game;
    buttons.forEach((button, i) => {
      const square = view.side ? 63 - i : i;
      const piece = view.board[square];
      const white = piece === piece.toUpperCase();
      const target = view.moves.some(move => move.from === selected && move.to === square);
      const movable = view.moves.some(move => move.from === square);
      const coordinate = "abcdefgh"[square % 8] + (8 - Math.floor(square / 8));
      button.dataset.square = coordinate;
      button.classList.toggle("dark-square", (Math.floor(i / 8) + i) % 2 === 1);
      button.classList.toggle("white-piece", white);
      button.classList.toggle("target", target);
      button.setAttribute("aria-pressed", String(selected === square));
      if (view.kind === "checkers") {
        const color = white ? "red" : "black";
        const rank = piece.toLowerCase() === "k" ? "king" : "checker";
        button.textContent = piece === "." ? "" : rank === "king" ? "♛" : "●";
        button.setAttribute("aria-label", coordinate + (piece === "." ? " " + translate("empty") : " " + translate(color) + " " + translate(rank)));
      } else {
        button.setAttribute("aria-label", coordinate + (piece === "." ? " " + translate("empty") :
          " " + translate(white ? "White" : "Black") + " " + translate(names[piece.toLowerCase()])));
        button.textContent = pieces[piece.toLowerCase()] ?? "";
      }
      button.disabled = !target && !movable;
      button.onclick = () => choose(square);
    });
  }

  function update(view: MatchView | null, show = true, relabel = false) {
    if (!relabel && game?.id === view?.id && game?.revision === view?.revision) {
      return;
    }
    if (view && game?.id === view.id && view.revision < game.revision) {
      return;
    }
    const invited = view && !view.accepted && !view.result && view.side === 1;
    const resumed = view?.accepted && !view.result && !game;
    game = view;
    if (!relabel) {
      selected = promoteTo = -1;
      promotion.close();
    }
    invite.hidden = !!view;
    $("#matchActions").hidden = !invited;
    board.hidden = !view?.accepted;
    leave.hidden = !view || !!invited;
    const colors = view?.kind === "checkers" ? ["Red", "Black"] : ["White", "Black"];
    $("#matchPlayers").textContent = view ? view.names.map((name, i) => name + " · " + translate(colors[i])).join("  /  ") : "";
    if (!view) {
      status.textContent = "";
      return;
    }
    setMessage(leave, view.result ? "New game" : view.accepted ? "Resign" : "Cancel invitation");
    if (view.result) {
      status.textContent = view.result.split(" · ").map(part => {
        const player = view.names.find(name => part.startsWith(name + " "));
        return player ? translate(part.slice(player.length).trim().replace(/^/, "{0} "), player) : translate(part);
      }).join(" · ");
    } else if (!view.accepted) {
      status.textContent = invited ? translate("{0} invited you to play {1}.", view.names[0], translate(view.kind === "chess" ? "Chess" : "Checkers")) :
        translate("Waiting for {0} to accept…", view.names[1]);
    } else if (view.kind === "checkers" && view.moves.some(move => move.captured !== undefined)) {
      setMessage(status, "Your move · Capture required");
    } else {
      status.textContent = (view.turn === view.side ? translate("Your move") : translate("{0} to move", view.names[view.turn])) +
        (view.check ? " · " + translate("Check") : "");
    }
    draw();
    if (show && (invited || resumed)) {
      openGame(view.kind);
    }
  }

  async function send(command: string, fields: Record<string, unknown> = {}) {
    if (pending) {
      return;
    }
    pending = true;
    try {
      const result = await desktopSession.request("game", {
        command, id: game?.id, revision: game?.revision, ...fields,
      });
      if (result.error) {
        setMessage(status, result.error);
      } else if (result.game !== undefined) {
        update(result.game);
      }
    } catch {
      setMessage(status, "Connection interrupted. Waiting for the latest position.");
    } finally {
      pending = false;
    }
  }

  function choose(square: number) {
    const move = game?.moves.find(item => item.from === selected && item.to === square);
    if (!move) {
      selected = selected === square ? -1 : square;
      draw();
    } else if (move.promotion) {
      promoteTo = square;
      promotion.returnValue = "";
      promotion.showModal();
    } else {
      void send("move", { from: selected, to: square });
    }
  }

  promotion.onclose = () => {
    if (promotion.returnValue && promoteTo >= 0) {
      void send("move", { from: selected, to: promoteTo, promotion: promotion.returnValue });
    }
    promoteTo = -1;
  };
  invite.onsubmit = event => {
    event.preventDefault();
    void send("invite", { kind, name: friend.value.trim() });
  };
  $("#matchAccept").onclick = () => void send("accept");
  $("#matchDecline").onclick = () => void send("decline");
  leave.onclick = () => {
    if (game?.result) {
      void send("dismiss");
    } else if (!game?.accepted) {
      void send("decline");
    } else if (window.confirm(translate("Resign this game?"))) {
      void send("resign");
    }
  };
  document.addEventListener("language-change", () => {
    const title = translate(kind === "chess" ? "Chess" : "Checkers");
    $("#matchCaption").textContent = title;
    $("#matchTask").setAttribute("aria-label", title);
    if (game) {
      update(game, false, true);
    }
  });
  document.addEventListener("game-update", event => {
    if (!pending) {
      update((event as CustomEvent<MatchView | null>).detail);
    }
  });
})();
