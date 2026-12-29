"use strict";

function createCalculator() {
  const symbols: Record<string, string> = { "+": "+", "-": "−", "*": "×", "/": "÷" };
  const ops: Record<string, (a: number, b: number) => number> = {
    "+": (a, b) => a + b,
    "-": (a, b) => a - b,
    "*": (a, b) => a * b,
    "/": (a, b) => a / b,
  };
  let value = "0",
    left = 0,
    operator: string | null = null,
    fresh = false,
    repeat: { key: string; right: number } | null = null,
    expression = "",
    memory: number | null = null;
  const history: { expression: string; result: string }[] = [];
  function reset() {
    value = "0";
    left = 0;
    operator = null;
    fresh = false;
    repeat = null;
    expression = "";
  }
  function numberText(result: number) {
    return Number.isFinite(result) ? String(Number(result.toPrecision(12))) : "Result out of range";
  }
  function compute(a: number, key: string, b: number) {
    if (key === "/" && b === 0) {
      value = "Cannot divide by zero";
      return false;
    }
    const result = ops[key](a, b);
    value = numberText(result);
    return Number.isFinite(result);
  }
  function isError() {
    return !Number.isFinite(Number(value));
  }
  function press(key: string) {
    if (key === "clear") {
      reset();
      return;
    }
    if (key === "mc") {
      memory = null;
      return;
    }
    if (key === "mr") {
      if (memory !== null) {
        if (isError()) {
          reset();
        }
        value = numberText(memory);
        fresh = false;
        repeat = null;
      }
      return;
    }
    if (["ms", "mplus", "mminus"].includes(key) && !isError()) {
      const n = Number(value),
        next = key === "ms" ? n : (memory ?? 0) + (key === "mplus" ? n : -n);
      if (Number.isFinite(next)) {
        memory = next;
      }
      return;
    }
    if (["%", "reciprocal", "square", "sqrt"].includes(key) && !isError()) {
      const n = Number(value);
      if (key === "reciprocal" && n === 0) {
        value = "Cannot divide by zero";
        operator = null;
        repeat = null;
        fresh = true;
        return;
      }
      if (key === "sqrt" && n < 0) {
        value = "Invalid input";
        operator = null;
        repeat = null;
        fresh = true;
        return;
      }
      if (key === "%") {
        value = numberText((operator === "+" || operator === "-" ? left * n : n) / 100);
      }
      if (key === "reciprocal") {
        value = numberText(1 / n);
      }
      if (key === "square") {
        value = numberText(n * n);
      }
      if (key === "sqrt") {
        value = numberText(Math.sqrt(n));
      }
      fresh = false;
      repeat = null;
      return;
    }
    if (key === "ce") {
      if (isError()) {
        reset();
        return;
      }
      value = "0";
      fresh = false;
      repeat = null;
      if (!operator) {
        expression = "";
      }
      return;
    }
    if (/^\d$/.test(key) || key === ".") {
      if (isError()) {
        reset();
      }
      if (fresh) {
        value = "0";
        fresh = false;
        if (!operator) {
          expression = "";
        }
      }
      repeat = null;
      if (key === ".") {
        if (!value.includes(".")) {
          value += ".";
        }
        return;
      }
      if (value.replace(/\D/g, "").length >= 12) {
        return;
      }
      if (value === "0") {
        value = key;
      } else if (value === "-0") {
        value = "-" + key;
      } else {
        value += key;
      }
      return;
    }
    if (key === "back") {
      if (isError()) {
        reset();
        return;
      }
      if (!fresh) {
        value = value.slice(0, -1);
        if (!value || value === "-") {
          value = "0";
        }
      }
      return;
    }
    if (key === "sign" && !isError()) {
      if (fresh && operator) {
        value = "-0";
        fresh = false;
      } else {
        value = value.startsWith("-") ? value.slice(1) : "-" + value;
      }
      return;
    }
    if (Object.hasOwn(ops, key)) {
      if (isError()) {
        return;
      }
      if (operator && !fresh && !compute(left, operator, Number(value))) {
        operator = null;
        repeat = null;
        fresh = true;
        return;
      }
      left = Number(value);
      operator = key;
      fresh = true;
      repeat = null;
      expression = left + " " + symbols[key];
      return;
    }
    if (key === "=" && !isError()) {
      const current = operator ? { key: operator, right: Number(value) } : repeat;
      if (!current) {
        return;
      }
      const a = operator ? left : Number(value);
      expression = a + " " + symbols[current.key] + " " + current.right + " =";
      repeat = compute(a, current.key, current.right) ? current : null;
      if (repeat) {
        history.unshift({ expression, result: value });
        history.length = Math.min(history.length, 15);
      }
      operator = null;
      fresh = true;
    }
  }
  return { press, read: () => ({ value, expression, memory, history }) };
}

(() => {
  const calc = $("#calcWindow"),
    shortcut = $<HTMLButtonElement>("#calcShortcut"),
    task = $<HTMLButtonElement>("#calcTask"),
    title = $("#calcTitlebar");
  const display = $("#calcResult"),
    expr = $("#calcExpression"),
    math = createCalculator();
  const historyPane = $("#calcHistory"),
    historyToggle = $<HTMLButtonElement>("#calcHistoryToggle");
  function drawHistory() {
    const data = math.read().history,
      list = $("#calcHistoryList");
    $("#calcHistoryEmpty").hidden = Boolean(data.length);
    list.replaceChildren(
      ...data.map((row) => {
        const li = document.createElement("li");
        li.textContent = row.expression + " " + row.result;
        return li;
      }),
    );
  }
  historyToggle.onclick = () => {
    historyPane.hidden = !historyPane.hidden;
    historyToggle.setAttribute("aria-expanded", String(!historyPane.hidden));
    if (!historyPane.hidden) {
      drawHistory();
    }
  };
  let pos: Point | null = null,
    iconDragged = false;
  function redraw(key: string) {
    math.press(key);
    const data = math.read();
    display.textContent = data.value;
    expr.textContent = data.expression;
    display.classList.toggle("calc-display-long", data.value.length > 13);
    calc.querySelector<HTMLButtonElement>('[data-calc-key="mc"]')!.disabled = data.memory === null;
    calc.querySelector<HTMLButtonElement>('[data-calc-key="mr"]')!.disabled = data.memory === null;
    if (!historyPane.hidden) {
      drawHistory();
    }
  }
  function show() {
    calc.hidden = false;
    task.hidden = false;
    task.classList.add("running");
    setStart(false);
    fit();
    document.dispatchEvent(new Event("calculator-show"));
  }
  function close() {
    calc.hidden = true;
    task.hidden = true;
    task.classList.remove("running");
    document.dispatchEvent(new Event("calculator-hide"));
  }
  function move(x: number, y: number) {
    const b = bounds(calc),
      area = workArea();
    pos = { x: clamp(x, 0, area.width - b.width), y: clamp(y, 0, area.height - b.height) };
    calc.style.left = pos.x + "px";
    calc.style.top = pos.y + "px";
    calc.style.right = "auto";
  }
  function fit() {
    if (calc.hidden) {
      return;
    }
    const box = bounds(calc),
      area = workArea();
    if (pos || box.x < 0 || box.y < 0 || box.x + box.width > area.width || box.y + box.height > area.height) {
      move(pos?.x ?? box.x, pos?.y ?? box.y);
    }
  }
  addEventListener("resize", fit);
  bindDrag(
    title,
    calc,
    (e) => !(e.target as Element).closest<HTMLElement>("button"),
    (b, dx, dy) => move(b.x + dx, b.y + dy),
  );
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
  shortcut.onclick = (e) => {
    if (e.detail === 0 || !iconDragged) {
      show();
    }
    iconDragged = false;
  };
  $<HTMLButtonElement>("#startCalc").onclick = show;
  $<HTMLButtonElement>("#closeCalc").onclick = close;
  task.onclick = () => (calc.classList.contains("front-window") ? close() : show());
  document.addEventListener("calculator-request-open", show);
  document.addEventListener("calculator-request-close", close);

  calc.querySelector<HTMLElement>(".calc-content")!.addEventListener("click", (e) => {
    const key = (e.target as Element).closest<HTMLElement>("[data-calc-key]");
    if (!key) {
      return;
    }
    redraw(key.dataset.calcKey!);
    if (e.detail > 0) {
      calc.focus({ preventScroll: true });
    }
  });
  calc.addEventListener("keydown", (e) => {
    if (
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      (e.key === "Enter" && (e.target as Element).closest<HTMLElement>("button"))
    ) {
      return;
    }
    const keys: Record<string, string> = { Enter: "=", Escape: "clear", Delete: "ce", Backspace: "back" };
    const key = keys[e.key] ?? e.key;
    if (!/^[0-9.%+=*\/-]$/.test(key) && !["clear", "ce", "back"].includes(key)) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    redraw(key);
  });
})();
