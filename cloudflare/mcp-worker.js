// Example ChatGPT MCP server deployed as a SECOND Cloudflare Worker.
// Cloudflare Access must protect this worker as an MCP application with OAuth.
// Bind GAME_ROOM to the GameRoom class in the separate live-worker script.
// Configure ACCESS_TEAM_DOMAIN, ACCESS_AUD and OWNER_EMAIL server-side.
// Do NOT use a public API token or expose a write endpoint to GitHub Pages.

const textEncoder = new TextEncoder();
const tools = [
  {
    name: "read_game_state",
    description: "Read a live game's latest version and state. No changes.",
    inputSchema: {
      type: "object", properties: { game: { type: "string" } },
      required: ["game"], additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "update_game_state",
    description: "Persist a change to the live game and immediately notify connected browsers. Use only on explicit request.",
    inputSchema: {
      type: "object",
      properties: {
        game: { type: "string" },
        message: { type: "string", maxLength: 180 },
        color: { type: "string", pattern: "^#[a-fA-F0-9]{6}$" },
        size: { type: "integer", minimum: 10, maximum: 200 },
      },
      required: ["game"], additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
];

const validGame = (g) => /^[a-z0-9][a-z0-9-]{0,62}$/.test(g || "");
const headers = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
function rpc(id, result) {
  return Response.json({ jsonrpc: "2.0", id, result }, { headers });
}
function rpcError(id, code, message) {
  return Response.json({ jsonrpc: "2.0", id, error: { code, message } }, { headers });
}
function decodeB64Url(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64 + "=".repeat((4 - b64.length % 4) % 4)), c => c.charCodeAt(0));
}
let cachedKeys, expireAt = 0;
async function authorized(request, env) {
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD || !env.OWNER_EMAIL) return false;
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  let head, body;
  try {
    head = JSON.parse(new TextDecoder().decode(decodeB64Url(parts[0])));
    body = JSON.parse(new TextDecoder().decode(decodeB64Url(parts[1])));
  } catch { return false; }
  const now = Math.floor(Date.now() / 1000);
  if (head.alg !== "RS256" || typeof head.kid !== "string"
    || body.iss !== "https://" + env.ACCESS_TEAM_DOMAIN
    || !Array.isArray(body.aud) || !body.aud.includes(env.ACCESS_AUD)
    || typeof body.exp !== "number" || body.exp <= now
    || typeof body.nbf === "number" && body.nbf > now + 60
    || String(body.email || "").toLowerCase() !== env.OWNER_EMAIL.toLowerCase()) {
    return false;
  }
  try {
    if (!cachedKeys || Date.now() >= expireAt) {
      const response = await fetch("https://" + env.ACCESS_TEAM_DOMAIN + "/cdn-cgi/access/certs");
      if (!response.ok) return false;
      cachedKeys = (await response.json()).keys;
      expireAt = Date.now() + 10 * 60 * 1000;
    }
    const candidate = cachedKeys.find(key => key.kid === head.kid);
    if (!candidate) { expireAt = 0; return false; }
    const key = await crypto.subtle.importKey("jwk", candidate, {
      name: "RSASSA-PKCS1-v1_5", hash: "SHA-256",
    }, false, ["verify"]);
    return crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, decodeB64Url(parts[2]),
      textEncoder.encode(parts[0] + "." + parts[1]));
  } catch { return false; }
}

export default {
  async fetch(request, env) {
    if (!(await authorized(request, env))) {
      return Response.json({ error: "Cloudflare Access authorization required" },
        { status: 401, headers });
    }
    if (new URL(request.url).pathname !== "/mcp" || request.method !== "POST") {
      return Response.json({ error: "Not found" }, { status: 404, headers });
    }
    let input;
    try {
      const data = await request.text();
      if (data.length > 16000) return rpcError(null, -32600, "Request too large");
      input = JSON.parse(data);
    } catch { return rpcError(null, -32700, "Invalid JSON"); }
    if (!input || input.jsonrpc !== "2.0" || typeof input.method !== "string") {
      return rpcError(input?.id ?? null, -32600, "Invalid request");
    }
    if (input.id === undefined) return new Response(null, { status: 202 });
    if (input.method === "initialize") return rpc(input.id, {
      protocolVersion: "2025-11-25",
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "game-live-mcp", version: "1.0.0" },
    });
    if (input.method === "ping") return rpc(input.id, {});
    if (input.method === "tools/list") return rpc(input.id, { tools });
    if (input.method !== "tools/call") return rpcError(input.id, -32601, "Method not found");
    const { name, arguments: args } = input.params || {};
    if (!tools.some(t => t.name === name) || !args || !validGame(args.game)) {
      return rpcError(input.id, -32602, "Invalid tool or game");
    }
    try {
      const room = env.GAME_ROOM.getByName("game:" + args.game);
      const result = name === "read_game_state"
        ? await room.getSnapshot()
        : await (async () => {
          const patch = Object.fromEntries(Object.entries(args).filter(([k]) => k !== "game"));
          if (!Object.keys(patch).length) throw new Error("Missing update fields");
          if (Object.keys(patch).some(k => !["message", "color", "size"].includes(k))) {
            throw new Error("Unknown update field");
          }
          return room.updateState(patch);
        })();
      return rpc(input.id, {
        content: [{ type: "text", text: JSON.stringify(result) }],
        structuredContent: result, isError: false,
      });
    } catch (error) {
      return rpc(input.id, {
        content: [{ type: "text", text: String(error.message || error) }],
        isError: true,
      });
    }
  },
};
