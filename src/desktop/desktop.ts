"use strict";

type Point = { x: number; y: number };
type Box = Point & { width: number; height: number };
type TouchGesture = Point & {
  box: Box;
  count: number;
  points: (Point & { id: number })[];
  since: number;
  moved: boolean;
  span: number;
  mode: string;
};
function $<T extends HTMLElement = HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error("Missing desktop element " + selector);
  }
  return element;
}
function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem("workbench:" + key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem("workbench:" + key, JSON.stringify(value));
  } catch {}
}
const desk = $("#desktop");
const taskbar = $(".taskbar");
function setStart(open: boolean) {
  $("#startMenu").hidden = !open;
  $<HTMLButtonElement>("#start").setAttribute("aria-expanded", String(open));
}
$<HTMLButtonElement>("#start").onclick = () => setStart(Boolean($("#startMenu").hidden));

function clock() {
  const now = new Date(),
    node = $<HTMLTimeElement>("#clock");
  node.dateTime = now.toISOString();
  node.textContent =
    now.toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" }) + "\n" + now.toLocaleDateString(language);
}
clock();
document.addEventListener("language-change", clock);
setInterval(clock, 10000);
