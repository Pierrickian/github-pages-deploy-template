# GitHub Pages Deploy Template

A reusable starting point for static games, prototypes and websites deployed automatically to GitHub Pages. **Cloudflare live mode is optional.** A new repository works as a static site immediately and needs no Cloudflare account to publish.

## Start a project
1. Mark this repository as a **Template repository** under Settings → General (once).
2. Choose **Use this template → Create a new repository**.
3. In the new repository, choose Settings → Pages → Build and deployment → **GitHub Actions**.
4. Commit to `main` (or merge a pull request). The workflow publishes automatically.

Published URL: `https://<owner>.github.io/<repository>/`.

## Live configuration, without redeploying

This template also includes the reusable architecture proven with Orb Catch:

```text
ChatGPT dialogue -> custom OAuth MCP -> Cloudflare Durable Object
                                           |  SQLite state
                                           +-> WebSocket -> browser (GitHub Pages)
```

- **Code changes:** GitHub commit → GitHub Actions → Pages deployment (browser may need refresh).
- **Live state changes:** MCP → Durable Object SQLite → push to connected browsers (no commit, build, or refresh).
- **Gameplay input:** Browser → your game server directly, not through ChatGPT. The sample here only implements live configuration, not multiplayer gameplay.
- **No paid model API required:** ChatGPT can use a connected custom MCP to modify state; it does not autonomously receive browser actions between chat messages.

The starter is intentionally **disabled by default**. See [Cloudflare setup](cloudflare/README.md) for deployment steps, permissions, and limitations.

### Reusable files

| Path | Purpose |
| --- | --- |
| `live/config.js` | Per-project public endpoints, game ID, enable flag; **never secrets**. |
| `live/client.js` | WebSocket state receiver with reconnect and disconnected-only HTTP fallback. |
| `cloudflare/live-worker.js` | Independent Worker + per-game Durable Objects + SQLite + WebSocket broadcast. |
| `cloudflare/mcp-worker.js` | Independent MCP Worker with Cloudflare Access JWT verification and read/write tools. |
| `cloudflare/README.md` | Manual Cloudflare setup checklist; no one-click backend deployment is implied. |

The browser listens for `{type:"config",snapshot:{version,state}}` messages. The `state` object accepts `message`, `color`, and `size` in the reference implementation. A custom game may extend the schema deliberately. Public GitHub Pages code never contains privileged write credentials.

## IA Games Studio — reusable components (experimental)

The first tiny library is available at [studio/README.md](studio/README.md) with a [live-demo page](studio/demo.html). It supports headings, paragraphs and action buttons defined as structured data, with runtime updates and **no embedded agent**. It is intentionally separate from the optional Cloudflare live infrastructure and does not change the default homepage.

## Scope
GitHub Pages deploys static files from the repository root, no build step. For React/Vite or other compiled apps, adapt the workflow to build and upload its output directory.

## Checks
- Confirm the Pages Actions run succeeds.
- Open the actual published URL on desktop and mobile.
- With live mode disabled, check that the starter works without Cloudflare.
- After enabling live mode, check authenticated MCP read/write and a pushed update in a real browser.
- If listing the project in a portfolio, add its exact URL to that portfolio separately; this template does not modify another repository.

GitHub Pages is public for a public repository. Respect repository rules and branch protections.
