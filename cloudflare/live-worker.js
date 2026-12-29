// Deploy as an independent Cloudflare Worker, not as a GitHub Pages script.
// Required Durable Object binding: GAME_ROOM -> GameRoom.
// One Durable Object instance per game. Its SQLite is authoritative for state.
// All writes are available only as an internal RPC method, not as public HTTP.
import { DurableObject } from "cloudflare:workers";

const validGame = (game) => /^[a-z0-9][a-z0-9-]{0,62}$/.test(game || "");
const jsonHeaders = (origin) => ({
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Access-Control-Allow-Origin": origin || "null",
  Vary: "Origin",
});

export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS game_state (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, state TEXT NOT NULL)"
      );
      this.ctx.storage.sql.exec(
        "INSERT OR IGNORE INTO game_state (id,version,state) VALUES (1,0,'{}')"
      );
    });
  }

  async getSnapshot() {
    const row = this.ctx.storage.sql.exec(
      "SELECT version,state FROM game_state WHERE id=1"
    ).one();
    return { version: row.version, state: JSON.parse(row.state) };
  }

  async updateState(patch) {
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
      throw new Error("Expected an object");
    }
    const keys = Object.keys(patch);
    if (!keys.length || keys.some(k => !["message", "color", "size"].includes(k))) {
      throw new Error("Only message, color and size are supported");
    }
    if ("message" in patch && (typeof patch.message !== "string" || patch.message.length > 180)) {
      throw new Error("Invalid message");
    }
    if ("color" in patch && (typeof patch.color !== "string" || !/^#[a-fA-F0-9]{6}$/.test(patch.color))) {
      throw new Error("Invalid color");
    }
    if ("size" in patch && (!Number.isInteger(patch.size) || patch.size < 10 || patch.size > 200)) {
      throw new Error("Invalid size");
    }
    const before = await this.getSnapshot();
    const next = { ...before.state, ...patch };
    if (JSON.stringify(next) === JSON.stringify(before.state)) {
      return { changed: false, snapshot: before, notified: 0 };
    }
    const nextVersion = before.version + 1;
    this.ctx.storage.sql.exec(
      "UPDATE game_state SET version=?,state=? WHERE id=1",
      nextVersion, JSON.stringify(next)
    );
    const snapshot = { version: nextVersion, state: next };
    const packet = JSON.stringify({ type: "config", snapshot });
    let notified = 0;
    for (const ws of this.ctx.getWebSockets()) {
      try { ws.send(packet); notified++; } catch { /* disconnected player */ }
    }
    return { changed: true, snapshot, notified };
  }

  async fetch(request) {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("WebSocket upgrade required", { status: 426 });
    }
    const allowed = this.env.ALLOWED_ORIGIN;
    if (!allowed || request.headers.get("Origin") !== allowed) {
      return new Response("Forbidden", { status: 403 });
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.send(JSON.stringify({ type: "config", snapshot: await this.getSnapshot() }));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    if (message === "ping") ws.send("pong");
  }
  async webSocketClose(ws) { try { ws.close(1000, "Closed"); } catch {} }
  async webSocketError(ws, error) { console.error("WS error", String(error)); }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowedOrigin = origin === env.ALLOWED_ORIGIN ? origin : null;
    const headers = jsonHeaders(allowedOrigin);
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: allowedOrigin ? 204 : 403,
        headers: { ...headers, "Access-Control-Allow-Methods": "GET, OPTIONS" },
      });
    }
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length !== 3 || parts[0] !== "games" || !validGame(parts[1])) {
      return Response.json({ error: "Not found" }, { status: 404, headers });
    }
    const room = env.GAME_ROOM.getByName("game:" + parts[1]);
    if (parts[2] === "ws" && request.method === "GET") return room.fetch(request);
    if (parts[2] === "config" && request.method === "GET") {
      return Response.json(await room.getSnapshot(), { headers });
    }
    return Response.json({ error: "Not found" }, { status: 404, headers });
  },
};
