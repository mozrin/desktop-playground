import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, extname } from "node:path";
import { handleChat } from "./chat.js";

const directory = new URL("../desktop/", import.meta.url);
const contentTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".woff2", "font/woff2"],
  [".txt", "text/plain; charset=utf-8"],
]);

const assets = new Map<string, { type: string; data: Buffer }>();
for (const file of readdirSync(directory, { recursive: true, encoding: "utf8" })) {
  const type = contentTypes.get(extname(file));
  if (type) {
    const path = "/" + (file.startsWith("locales/") ? file : basename(file));
    if (assets.has(path)) {
      throw new Error("Duplicate desktop asset " + path);
    }
    assets.set(path, { type, data: readFileSync(new URL(file, directory)) });
  }
}
if (!assets.has("/index.html")) {
  throw new Error("Missing compiled desktop");
}

const server = createServer((request, response) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Cache-Control", "no-cache");
  if (request.url === "/api/chat") {
    void handleChat(request, response);
    return;
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }

  const path = request.url?.split("?", 1)[0];
  if (path === "/healthz") {
    response.writeHead(200, { "Content-Type": "text/plain" }).end("OK");
    return;
  }

  const asset = assets.get(path === "/" ? "/index.html" : (path ?? ""));
  if (!asset) {
    response.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
    return;
  }
  response.writeHead(200, {
    "Content-Type": asset.type,
    "Content-Length": asset.data.length,
  });
  response.end(asset.data);
});

server.listen(3000, "0.0.0.0");
process.once("SIGTERM", () => server.close());
