import { request } from "node:http";

export function browserView(user: string, data: Record<string, unknown>) {
  const { command, tab, pageId, x, y, delta, key, url } = data;
  if (typeof tab !== "string" || tab.length !== 36 || typeof pageId !== "string") {
    return { error: "Invalid desktop view." };
  }
  const body = JSON.stringify({ id: user + ":" + pageId + ":" + tab, command, x, y, delta, key, url });
  return new Promise<Record<string, unknown>>(resolve => {
    const failed = () => resolve({ error: "Desktop view is unavailable. Try again shortly." });
    const outgoing = request({
      socketPath: "/run/browser/browser.sock", method: "POST", path: "/",
      headers: { "Content-Type": "application/json" },
    }, response => {
      let result = "";
      response.setEncoding("utf8");
      response.on("data", chunk => { result += chunk; });
      response.once("error", failed);
      response.once("end", () => {
        try {
          resolve(JSON.parse(result));
        } catch {
          failed();
        }
      });
    });
    outgoing.setTimeout(12000, () => outgoing.destroy());
    outgoing.once("error", failed);
    outgoing.end(body);
  });
}
