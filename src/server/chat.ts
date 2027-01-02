import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

import { type Profile, expired, sweepProfiles, touch, deleteProfile, findProfile, register, saveProfile } from "./profiles.js";
import { gameAction, gameView, removePlayer } from "./games/matches.js";
import { browserView } from "./browser-view.js";

type Peer = { id: string; name: string };
type Delivery = { from: Peer; kind: string; value: string; call: string; sequence: number };
type Session = {
  peer: Peer;
  windows: Map<string, { seen: number; cursor: number }>;
  next: number;
  queue: Delivery[];
  sent: number[];
};

const names = new Map<string, Session>();
const users = new Map<string, Session>();

function remove(session: Session) {
  names.delete(session.peer.name.toLowerCase());
  users.delete(session.peer.id);
}

setInterval(() => {
  for (const session of users.values()) {
    for (const [id, page] of session.windows) {
      if (Date.now() - page.seen > 90_000) {
        session.windows.delete(id);
      }
    }
    if (!session.windows.size) {
      remove(session);
    }
  }
}, 10_000).unref();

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
    : call.length === 36 && (
      (["voice", "video", "accept", "decline", "end"].includes(kind) && value === "") ||
      (["offer", "answer"].includes(kind) && value.startsWith("v=0") && value.length <= 16000) ||
      (kind === "candidate" && value.startsWith("{") && value.length <= 2048)
    );
  if (!valid) {
    return { error: "Invalid message." };
  }
  const now = Date.now();
  sender.sent = sender.sent.filter(time => now - time < 10_000);
  if (sender.sent.length >= 60 || recipient.queue.length >= 100) {
    return { error: "Please wait a moment before sending again." };
  }
  sender.sent.push(now);
  if (kind === "accept" || kind === "decline") {
    sender.queue.push({ from: recipient.peer, kind: "handled", value: "", call, sequence: sender.next++ });
  }
  recipient.queue.push({ from: sender.peer, kind, value, call, sequence: recipient.next++ });
  return {};
}

function discard(profile: Profile) {
  const id = profile.peer.id;
  const session = users.get(id);
  removePlayer(id);
  deleteProfile(profile);
  if (session) remove(session);
}

sweepProfiles(discard);
setInterval(() => sweepProfiles(discard), 60_000).unref();

function processChat(data: Record<string, unknown>) {
  const pageId = data.pageId;
  if (typeof pageId !== "string" || pageId.length !== 36) {
    return { error: "Invalid desktop instance." };
  }
  const created = data.action === "login" ? register(data.name) : undefined;
  if (created?.error) {
    return { error: created.error };
  }
  const profile = created?.profile ?? findProfile(data.token);
  if (!profile) {
    return { expired: true };
  }
  // Reject stale tokens between sweeps, before accepting activity.
  if (expired(profile)) {
    discard(profile);
    return { expired: true };
  }
  const { peer, details } = profile;
  if (data.action === "activity") {
    if (Date.now() - profile.lastActive >= 1000) touch(profile);
    return {};
  }
  if (data.action === "browser") {
    return browserView(peer.id, data);
  }
  let session = users.get(peer.id);
  if (data.action === "delete") {
    discard(profile);
    return { deleted: true };
  }
  if (data.action === "disconnect") {
    session?.windows.delete(pageId);
    if (session && !session.windows.size) {
      remove(session);
    }
    return {};
  }
  if (!session) {
    session = { peer, windows: new Map(), next: 1, queue: [], sent: [] };
    names.set(peer.name.toLowerCase(), session);
    users.set(peer.id, session);
  }
  const page = session.windows.get(pageId) ?? { seen: 0, cursor: session.next - 1 };
  page.seen = Date.now();
  session.windows.set(pageId, page);
  if (created || data.action === "resume") {
    return { token: created?.token, peer, details, cursor: page.cursor };
  }
  if (data.action === "save") {
    return saveProfile(profile, data);
  }
  if (data.action === "lookup") {
    const friend = typeof data.name === "string" ? names.get(data.name.toLowerCase()) : undefined;
    if (friend === session) {
      return { error: "Enter your friend’s login ID." };
    }
    return friend ? { peer: friend.peer } : { error: "That login ID is offline or unavailable." };
  }
  if (data.action === "game") {
    const opponent = typeof data.name === "string" ? names.get(data.name.toLowerCase()) : undefined;
    return gameAction(peer, data, opponent?.peer);
  }
  if (data.action === "poll") {
    const cursor = typeof data.cursor === "number" ? data.cursor : 0;
    page.cursor = Math.max(page.cursor, cursor);
    const oldest = Math.min(...[...session.windows.values()].map(item => item.cursor));
    session.queue = session.queue.filter(item => item.sequence > oldest);
    const ids = Array.isArray(data.ids) ? data.ids.slice(0, 100) : [];
    return {
      events: session.queue.filter(item => item.sequence > page.cursor),
      details, offline: ids.filter(id => !users.has(id)), game: gameView(peer.id),
    };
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
    response.end(JSON.stringify(await processChat(data)));
  } catch {
    response.writeHead(400).end();
  }
}
