# Optional Cloudflare Live Stack

These are **reusable source examples**, not an automatic attachment to the existing Orb Catch infrastructure. **Do not copy the existing game's account IDs, OAuth audience, or private credentials.** Every new project must explicitly provision or select its backend; nothing here changes Orb Catch.

## Architecture

```text
                       Cloudflare Access / OAuth
ChatGPT custom MCP  ------------------>  MCP Worker
                                           |
                                           | Durable Object RPC (authenticated server-side only)
                                           v
                                         GameRoom (one instance per game)
                                         - SQLite persistent state
                                         - WebSocket notification
                                           |
                             WebSocket + HTTP GET (read-only)
                                           v
                               GitHub Pages browser
```

**Important:** SQLite SQL updates made externally through the Cloudflare dashboard/API do **not** trigger the WebSocket broadcast. To push instantly, update through `GameRoom.updateState` (exposed only over an authenticated MCP). The browser uses periodic HTTP retrieval **only while disconnected**, not while its WebSocket is working.

## Provision the backend (manual, once per deployment)

1. Deploy `live-worker.js` as a Cloudflare module Worker (for example `mygame-live`). Attach a new **SQLite-backed Durable Object namespace**, binding **`GAME_ROOM`**, class **`GameRoom`**. For a first deployment add an initial migration that declares `new_sqlite_classes: ["GameRoom"]` with an appropriate migration tag. If deploying with Cloudflare's CLI, follow the current CLI instructions and do not assume an existing DO is created automatically.
2. Set `ALLOWED_ORIGIN` on the live Worker to your **exact Pages origin**, for example `https://example.github.io` (no path). Publish the Worker on an HTTPS hostname, for example `live.example.com`; its WebSocket URL is `wss://live.example.com`.
3. Deploy `mcp-worker.js` as a **separate** Worker, for example `mygame-mcp`. Give it a Durable Object binding named **`GAME_ROOM`** targeting the **same GameRoom class in `mygame-live`** (cross-worker binding). Do not publish a public write endpoint on the live Worker.
4. Protect the MCP hostname (for example `mcp.example.com`) with a **Cloudflare Access MCP application** using Managed OAuth and an **allow policy limited to your user identity**. Configure the MCP Worker server-side settings: `ACCESS_TEAM_DOMAIN` (e.g. `team.cloudflareaccess.com`), `ACCESS_AUD` (Access application audience), and `OWNER_EMAIL` (permitted identity). This sample also verifies the signed `Cf-Access-Jwt-Assertion` before processing any MCP call.
5. Connect the custom MCP server `https://mcp.example.com/mcp` to ChatGPT through Plugins, select OAuth, approve the identity prompt, and verify the tools `read_game_state` and `update_game_state`. Installation is a user-authorized ChatGPT action; tools and UI availability depend on account capabilities.
6. In `live/config.js`, set `enabled: true`, choose a slug like `demo` for `game`, and fill `httpBaseUrl`/`wsBaseUrl` with the live Worker's actual hostname. GitHub Pages publishes this **public configuration**, so never put access credentials in it.

The Cloudflare Worker source in this repo is **not deployed by the GitHub Pages workflow**. The first-time Cloudflare resource setup and MCP authorization are separate from routine site commits. Do not copy Cloudflare bindings from one user's account to another without verifying ownership.

## Endpoints / protocol

- `GET https://live.example.com/games/demo/config` -> `{"version":0,"state":{}}`
- `wss://live.example.com/games/demo/ws` -> pushes `{"type":"config","snapshot":{"version":N,"state":{...}}}`
- MCP tools `read_game_state({game:"demo"})`, `update_game_state({game:"demo",color:"#ff0000"})`
- A **single update** writes SQLite before broadcasting, then reports number of notified connections.
- Allowed example state fields: `message` (text, max 180), `color` (6-digit hex), `size` (integer from 10 to 200). Expand deliberately for actual games.

## Security / behavior

- Keep the live Worker read-only for public visitors; the MCP Worker verifies a signed Cloudflare Access JWT and identity **again** before calling the internal Durable Object RPC.
- A WebSocket connection remains active; Cloudflare may hibernate Durable Objects, which is supported by `acceptWebSocket`. Keep state in SQLite, not only memory.
- Only allow the expected Pages origin in the browser WebSocket handshake. This is **not an authorization mechanism for private state**: the sample's state is intentionally public. For private or paid games, implement actual player authentication.
- Frontend reconnects on lost socket and uses HTTP as a fallback. No periodic server checks are necessary while connected.
- The demo provides no collision simulation, user accounts, sessions, inventory, authoritative gameplay or conversational event journal. They belong to later game-specific code, not the generic template.
- Test authentication denial, restart, reconnection, offline state retrieval, version ordering, and multi-client broadcast before considering a real game production-ready.

## Deploying source

Use the Cloudflare dashboard or current official Cloudflare CLI/workflow to deploy the *two* Worker files. The template intentionally does not include Cloudflare credentials or deploy Workers from GitHub Actions. Keep privileged settings and account-specific identifiers on Cloudflare. Deploying a DO requires binding/migration configuration suitable for your Cloudflare account and deployment method.
