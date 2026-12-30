import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

type Peer = { id: string; name: string };
type Delivery = { from: Peer; kind: string; value: string; call: string; sequence: number };
type Session = {
  peer: Peer;
  seen: number;
  next: number;
  queue: Delivery[];
  sent: number[];
};

const sessions = new Map<string, Session>();
const names = new Map<string, Session>();
const users = new Map<string, Session>();

function remove(token: string, session: Session) {
  sessions.delete(token);
  names.delete(session.peer.name.toLowerCase());
  users.delete(session.peer.id);
}

setInterval(() => {
  for (const [token, session] of sessions) {
    if (Date.now() - session.seen > 90_000) {
      remove(token, session);
    }
  }
}, 10_000).unref();

function login(name: unknown) {
  if (typeof name !== "string" || !/^[A-Za-z0-9_.-]{1,24}$/.test(name)) {
    return { error: "Use 1–24 letters, numbers, dots, hyphens or underscores." };
  }
  if (names.has(name.toLowerCase())) {
    return { error: "That username is already signed in. Choose another." };
  }
  if (sessions.size >= 500) {
    return { error: "The desktop is full. Please try again later." };
  }
  const token = randomUUID();
  const peer = { id: randomUUID(), name };
  const session = { peer, seen: Date.now(), next: 1, queue: [], sent: [] };
  sessions.set(token, session);
  names.set(name.toLowerCase(), session);
  users.set(peer.id, session);
  return { token, peer };
}

function deliver(sender: Session, data: Record<string, unknown>) {
  const { to, kind, value, call } = data;
  const recipient = typeof to === "string" ? users.get(to) : undefined;
  if (!recipient || recipient === sender) {
    return { error: "This person is offline. Check their login ID again." };
  }
  if (typeof kind !== "string" || typeof value !== "string" || typeof call !== "string") {
    return { error: "Invalid message." };
  }
  const valid = kind === "text"
    ? value.trim().length > 0 && value.length <= 2000 && call === ""
    : ["voice", "video", "answer", "end"].includes(kind) && call.length === 36 &&
      value.length <= 16000 && (kind === "end" ? value === "" : value.startsWith("v=0"));
  if (!valid) {
    return { error: "Invalid message." };
  }
  const now = Date.now();
  sender.sent = sender.sent.filter(time => now - time < 10_000);
  if (sender.sent.length >= 30 || recipient.queue.length >= 100) {
    return { error: "Please wait a moment before sending again." };
  }
  sender.sent.push(now);
  recipient.queue.push({ from: sender.peer, kind, value, call, sequence: recipient.next++ });
  return {};
}

function processChat(data: Record<string, unknown>) {
  if (data.action === "login") {
    return login(data.name);
  }
  const token = typeof data.token === "string" ? data.token : "";
  const session = sessions.get(token);
  if (!session) {
    return { expired: true };
  }
  session.seen = Date.now();
  if (data.action === "logout") {
    remove(token, session);
    return {};
  }
  if (data.action === "lookup") {
    const friend = typeof data.name === "string" ? names.get(data.name.toLowerCase()) : undefined;
    if (friend === session) {
      return { error: "Enter your friend’s login ID." };
    }
    return friend ? { peer: friend.peer } : { error: "That login ID is offline or unavailable." };
  }
  if (data.action === "poll") {
    const cursor = typeof data.cursor === "number" ? data.cursor : 0;
    session.queue = session.queue.filter(item => item.sequence > cursor);
    const ids = Array.isArray(data.ids) ? data.ids.slice(0, 100) : [];
    return { events: session.queue, offline: ids.filter(id => !users.has(id)) };
  }
  return data.action === "send" ? deliver(session, data) : { error: "Unknown action." };
}

export async function handleChat(request: IncomingMessage, response: ServerResponse) {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Content-Type", "application/json");
  if (request.method !== "POST" || request.headers["content-type"] !== "application/json" ||
      (request.headers["sec-fetch-site"] && request.headers["sec-fetch-site"] !== "same-origin")) {
    response.writeHead(403).end();
    return;
  }
  try {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > 32768) {
        response.writeHead(413, { Connection: "close" }).end();
        return;
      }
      chunks.push(chunk);
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    response.end(JSON.stringify(processChat(data)));
  } catch {
    response.writeHead(400).end();
  }
}
