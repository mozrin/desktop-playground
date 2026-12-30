"use strict";

(() => {
  const app = makeUtilityWindow("paint", "startPaint", "paintTitlebar", "closePaint");
  const canvas = $<HTMLCanvasElement>("#paintCanvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const { width, height } = canvas;
  const undo = $<HTMLButtonElement>("#paintUndo");
  const history: ImageData[] = [];
  const colors = [
    ["Black", "#17202a"], ["White", "#ffffff"], ["Red", "#df3545"], ["Orange", "#f58b24"],
    ["Yellow", "#ffda36"], ["Green", "#199b64"], ["Blue", "#2168d5"], ["Purple", "#8643c6"],
  ];
  let ink = colors[0][1];
  let tool = "freehand";
  let stroke: { id: number; start: Point; last: Point; before: ImageData } | null = null;

  function clear() {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }
  clear();
  const status = $("#paintStatus");
  let current: SandboxDocument | undefined;
  let dirty = false;
  document.addEventListener("sandbox-moved", event => {
    const move = (event as CustomEvent<SandboxMove>).detail;
    if (current && movedPath(current.name, move) !== current.name) {
      current.name = movedPath(current.name, move);
      status.textContent = "S:\\" + current.name.replaceAll("/", "\\");
    }
  });
  let opening = 0;

  function updateFile(file: SandboxDocument) {
    current = file;
    dirty = false;
    $("#paintCaption").textContent = drive.base(file.name) + " — Paint";
    status.textContent = "S:\\" + file.name.replaceAll("/", "\\");
  }

  $("#paintOpen").onclick = () => showExplorer();
  $("#paintSave").onclick = () => {
    try {
      saveSandboxDocument("paint", canvas.toDataURL("image/png"), current, updateFile);
    } catch (error) {
      setMessage(status, (error as Error).message);
    }
  };
  document.addEventListener("paint-open-file", async event => {
    const file: SandboxDocument = (event as CustomEvent<SandboxDocument>).detail;
    if (dirty && !window.confirm(translate("Discard unsaved changes to this drawing?"))) {
      return;
    }
    const request = ++opening;
    try {
      if (!file.text.startsWith("data:image/png;base64,")) {
        throw new Error("Invalid drawing");
      }
      const image = new Image();
      image.src = file.text;
      await image.decode();
      if (request !== opening || stroke) {
        return;
      }
      if (image.width !== width || image.height !== height) {
        throw new Error("Invalid dimensions");
      }
      ctx.drawImage(image, 0, 0);
      history.length = 0;
      undo.disabled = true;
      updateFile(file);
      app.show();
    } catch {
      setMessage($("#explorerStatus"), "Unable to open this drawing.");
    }
  });

  function select(button: HTMLButtonElement) {
    for (const item of button.parentElement!.children) {
      item.setAttribute("aria-pressed", String(item === button));
    }
  }
  for (const button of $("#paintWindow").querySelectorAll<HTMLButtonElement>("[data-tool]")) {
    button.onclick = () => {
      tool = button.dataset.tool!;
      select(button);
    };
  }
  for (const [name, color] of colors) {
    const button = document.createElement("button");
    button.type = "button";
    const label = () => {
      button.title = translate(name);
      button.setAttribute("aria-label", button.title);
    };
    label();
    document.addEventListener("language-change", label);
    button.setAttribute("aria-pressed", String(color === ink));
    button.style.backgroundColor = color;
    button.onclick = () => {
      ink = color;
      select(button);
    };
    $("#paintColors").append(button);
  }

  function remember(before: ImageData) {
    dirty = true;
    opening++;
    history.push(before);
    if (history.length > 12) {
      history.shift();
    }
    undo.disabled = false;
  }
  undo.onclick = () => {
    const previous = history.pop();
    if (previous) {
      dirty = true;
      opening++;
      ctx.putImageData(previous, 0, 0);
    }
    undo.disabled = !history.length;
  };
  $<HTMLButtonElement>("#paintClear").onclick = () => {
    remember(ctx.getImageData(0, 0, width, height));
    clear();
  };

  function fill(point: Point, image: ImageData) {
    const pixels = new Uint32Array(image.data.buffer);
    const origin = Math.floor(point.y) * width + Math.floor(point.x);
    const source = pixels[origin];
    const replacement = new Uint32Array(new Uint8Array([
      parseInt(ink.slice(1, 3), 16), parseInt(ink.slice(3, 5), 16), parseInt(ink.slice(5, 7), 16), 255,
    ]).buffer)[0];
    if (source === replacement) {
      return;
    }
    const pending = [origin];
    pixels[origin] = replacement;
    function visit(index: number) {
      if (pixels[index] === source) {
        pixels[index] = replacement;
        pending.push(index);
      }
    }
    while (pending.length) {
      const index = pending.pop()!;
      if (index % width !== 0) {
        visit(index - 1);
      }
      if (index % width !== width - 1) {
        visit(index + 1);
      }
      visit(index - width);
      visit(index + width);
    }
    ctx.putImageData(image, 0, 0);
  }

  function pointAt(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp((event.clientX - rect.left) * width / rect.width, 0, width - 1),
      y: clamp((event.clientY - rect.top) * height / rect.height, 0, height - 1),
    };
  }

  function draw(point: Point) {
    if (!stroke) {
      return;
    }
    const start = stroke.start;
    const dx = point.x - start.x;
    const dy = point.y - start.y;
    if (tool !== "freehand") {
      ctx.putImageData(stroke.before, 0, 0);
    }
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (tool === "square" || tool === "circle") {
      const size = Math.max(Math.abs(dx), Math.abs(dy));
      const x = start.x - (dx < 0 ? size : 0);
      const y = start.y - (dy < 0 ? size : 0);
      if (tool === "square") {
        ctx.rect(x, y, size, size);
      } else {
        ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
      }
    } else {
      const from = tool === "freehand" ? stroke.last : start;
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
    stroke.last = point;
  }

  canvas.onpointerdown = (event) => {
    if (stroke || !event.isPrimary || event.button !== 0) {
      return;
    }
    const start = pointAt(event);
    const before = ctx.getImageData(0, 0, width, height);
    if (tool === "fill") {
      fill(start, new ImageData(before.data.slice(), width, height));
      remember(before);
      return;
    }
    canvas.setPointerCapture(event.pointerId);
    stroke = { id: event.pointerId, start, last: start, before };
    draw(start);
  };
  canvas.onpointermove = (event) => {
    if (stroke?.id === event.pointerId) {
      draw(pointAt(event));
    }
  };
  canvas.onpointerup = (event) => {
    if (stroke?.id === event.pointerId) {
      draw(pointAt(event));
      remember(stroke.before);
      stroke = null;
    }
  };
  canvas.onlostpointercapture = (event) => {
    if (stroke?.id === event.pointerId) {
      ctx.putImageData(stroke.before, 0, 0);
      stroke = null;
    }
  };
})();
