import { createServer } from "node:http";
import { chmodSync, rmSync } from "node:fs";
import { firefox, type BrowserContext, type Page } from "playwright-core";
import { browserEgress } from "./outbound.js";

const proxy = await browserEgress();
const browser = await firefox.launch({
  headless: true,
  proxy: { server: proxy },
  firefoxUserPrefs: {
    "network.proxy.allow_hijacking_localhost": true,
    "network.proxy.no_proxies_on": "",
    "network.trr.mode": 5,
    "network.dns.disablePrefetch": true,
    "media.peerconnection.enabled": false,
    "network.http.http3.enable": false,
    "permissions.default.desktop-notification": 2,
  },
});
browser.on("disconnected", () => process.exit(1));

type View = { context: BrowserContext; page: Page; seen: number; busy: boolean };
const views = new Map<string, View>();
const width = 1200;
const height = 800;

async function close(id: string) {
  const view = views.get(id);
  if (view) {
    views.delete(id);
    await view.context.close();
  }
}

setInterval(() => {
  for (const [id, view] of views) {
    if (Date.now() - view.seen > 120000) {
      void close(id).catch(() => {});
    }
  }
}, 10000).unref();

async function open(id: string) {
  const context = await browser.newContext({
    viewport: { width, height }, acceptDownloads: false,
    serviceWorkers: "block", ignoreHTTPSErrors: false,
  });
  try {
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.protocol === "https:" && !url.port ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on("popup", popup => {
      const url = popup.url();
      void popup.close().catch(() => {});
      if (url.startsWith("https:")) {
        void page.goto(url, { waitUntil: "commit" }).catch(() => {});
      }
    });
    const view = { context, page, seen: Date.now(), busy: true };
    views.set(id, view);
    return view;
  } catch (error) {
    await context.close();
    throw error;
  }
}

async function interact(page: Page, input: Record<string, unknown>) {
  const { command, x, y, delta, key, url } = input;
  if (command === "open" && typeof url === "string") {
    const address = new URL(url);
    if (address.protocol !== "https:" || address.port || address.username || address.password) {
      throw new Error("Invalid address");
    }
    await page.goto(address.href, { waitUntil: "commit", timeout: 7500 });
  } else if (command === "click" && typeof x === "number" && typeof y === "number") {
    await page.mouse.click(Math.max(0, Math.min(width, x)), Math.max(0, Math.min(height, y)));
  } else if (command === "scroll" && typeof delta === "number") {
    await page.mouse.wheel(0, Math.max(-800, Math.min(800, delta)));
  } else if (command === "key" && typeof key === "string") {
    if (key.length === 1) {
      await page.keyboard.type(key);
    } else if (["Backspace", "Enter", "Tab", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key)) {
      await page.keyboard.press(key);
    }
  } else if (command !== "refresh") {
    throw new Error("Invalid action");
  }
}

let starting = 0;
async function render(input: Record<string, unknown>) {
  const id = String(input.id);
  if (input.command === "close") {
    await close(id);
    return {};
  }
  let view = views.get(id);
  if (view?.busy) {
    return { error: "Desktop view is busy." };
  }
  if (!view) {
    if (input.command !== "open") {
      return { error: "Desktop view ended. Reopen it to continue." };
    }
    if (views.size + starting >= 3) {
      return { error: "All desktop views are in use. Try again shortly." };
    }
    starting++;
    try {
      view = await open(id);
    } finally {
      starting--;
    }
  }
  view.busy = true;
  try {
    if (input.command !== "refresh") {
      view.seen = Date.now();
    }
    await interact(view.page, input);
    const image = await view.page.screenshot({ type: "jpeg", quality: 75, timeout: 4000 });
    return { image: image.toString("base64"), address: view.page.url() };
  } catch {
    await close(id);
    return { error: "This site couldn’t load in Desktop view. Check the address or try again." };
  } finally {
    view.busy = false;
  }
}

const socket = "/run/browser/browser.sock";
rmSync(socket, { force: true });
createServer(async (request, response) => {
  response.setHeader("Content-Type", "application/json");
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      chunks.push(chunk);
    }
    const input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    response.end(JSON.stringify(await render(input)));
  } catch {
    response.end(JSON.stringify({ error: "Desktop view is unavailable." }));
  }
}).listen(socket, () => chmodSync(socket, 0o666));
