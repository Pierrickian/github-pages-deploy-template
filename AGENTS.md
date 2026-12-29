# Repository agent instructions

- Inspect the repository state, default branch, GitHub Pages configuration and branch protections before editing.
- Keep changes small, reversible and independently testable.
- Never bypass required reviews or protections; open pull requests where necessary.
- Preserve the reusable Pages deployment workflow unless build requirements change.
- Distinguish committed, merged, deployed and visually verified states.
- Do not overwrite concurrent work.
- If a project uses an external backlog, consult it first and update an existing ticket instead of duplicating it.
- Live integration is OPTIONAL; keep a newly created project usable as a static Pages site with no Cloudflare credentials or resources.
- Never store OAuth client secrets, API tokens, Cloudflare account IDs or user-specific identifiers in public template files.
- Changes to code need GitHub commits and deployment; live parameters flow through the authenticated MCP/DO and must not trigger commits.
- Keep gameplay/browser actions independent from ChatGPT request processing; never imply that external site interactions enter the chat spontaneously.
- Test direct WebSocket push separately from end-to-end conversational latency. External Cloudflare state edits do not automatically notify sockets.


## Autonomous Cloudflare provisioning from ChatGPT (reproduced from Orb Catch)

**Intent:** An agent with the connected Cloudflare plugin provisions the optional live stack end-to-end using Cloudflare's own API, without requiring the user to visit the Cloudflare dashboard, run a local CLI, copy API tokens, or have their PC switched on. The only required user action outside Cloudflare is **installing/authorizing a newly created custom MCP in ChatGPT**; the agent cannot grant OAuth consent for the user.

**Do not blindly reuse Orb Catch.** Discover resources on the connected Cloudflare account first. Reuse an existing appropriate account/zone only after verifying ownership and avoiding name collisions. Use unique names per project and DO instance. Never copy account IDs, namespace UUIDs, JWT audience, credentials, or personal emails into this public repository.

### Cloudflare connector route — no local shell or manual dashboard

1. **Discovery and policy.** Confirm the official Cloudflare connector is connected. Read its Cloudflare plugin skill and discover the exact API paths/schemas with `mcp__Cloudflare__search`; execute Cloudflare requests using `mcp__Cloudflare__execute`. Inspect the current account, zones, existing Workers, custom domains, Durable Object namespaces, Access applications/policies, and bindings *before creating anything*. Use the API's actual response to select account/zone IDs; do not invent them. Check current API schemas and Workers/DO migration requirements rather than assuming old examples.
2. **Get the site origin.** Derive the target GitHub Pages origin, e.g. `https://<owner>.github.io`, not a path-specific URL. Decide unique hostnames such as `live-<project>.<owned-zone>` and `live-mcp-<project>.<owned-zone>`. If a hostname already has externally managed DNS records, **do not delete them automatically**: use another available hostname.
3. **Create and deploy the game Worker.** Use `cloudflare/live-worker.js` as a starting point. Through `cloudflare.request` inside the connected Cloudflare execute tool, upload the Worker to `PUT /accounts/{account_id}/workers/scripts/{script_name}` as `multipart/form-data`: a `metadata` JSON Blob and `worker.js` JavaScript module Blob. The module must export `GameRoom` and the default `fetch` handler. Configure a `durable_object_namespace` binding named `GAME_ROOM` with class `GameRoom`, a **SQLite-backed class migration** on first introduction (`new_sqlite_classes`), compatibility date and the public allowed origin via a server-side `ALLOWED_ORIGIN` binding. The first upload must satisfy any existing queue consumers; do not silently remove someone else's trigger. A new project should not need Queues.
4. **Inspect deployment and routing.** Read Worker settings, deployment versions/traffic percentages and Durable Object namespaces through Cloudflare API. Enable the account's `workers.dev` subdomain if Cloudflare requires it, then bind the chosen hostname using `PUT /accounts/{account_id}/workers/domains` with `hostname`, `service` and the verified `zone_id`. Verify HTTPS availability and `GET /games/<game>/config`; do not infer availability from a successful upload alone.
5. **Create and deploy the *separate* MCP Worker.** Upload `cloudflare/mcp-worker.js` using the same multipart method as another Worker. Configure a **cross-Worker Durable Object binding** `GAME_ROOM` pointing to the existing `GameRoom` class and its owning live Worker script (`script_name`). Do not open the public live Worker to unauthenticated writes. Bind the MCP Worker to its own hostname. Read the resulting settings to confirm the binding really targets the correct DO.
6. **Create Cloudflare Access Managed OAuth.** Inspect the account's current Access organization and authorization domain. Via `POST /accounts/{account_id}/access/apps` create an application of **type `mcp`**, with `oauth_configuration.enabled=true`, dynamic client registration as appropriate, and a least-privilege **allow** policy restricted to the intended identity. Use the actual Access application `aud` and organization domain to set the MCP Worker's server-side `ACCESS_AUD`, `ACCESS_TEAM_DOMAIN` and `OWNER_EMAIL` settings/bindings. Use only currently documented redirect URIs required by the ChatGPT OAuth connector; never broadly allow arbitrary redirects to sidestep a setup failure. Keep the MCP endpoint protected with Access, and independently verify the signed `Cf-Access-Jwt-Assertion` (issuer, audience, expiry, signature, permitted identity) in the Worker.
7. **Verify OAuth configuration, not just deployment.** Read the Access application's policy, destination hostname and OAuth settings, and the MCP Worker's bindings/deployment to confirm they match. The owner must then add `https://<mcp-host>/mcp` in ChatGPT Plugins and approve OAuth. The agent **cannot claim this last user-consent step happened** until the custom MCP tools actually appear in the available tools list.
8. **Run an actual MCP end-to-end test.** Once connected, call `read_game_state` through the newly installed MCP, then `update_game_state` with a safe reversible value. Verify the response's incremented version and `notified` count. Have the user confirm the browser actually rendered the change; a notification count alone is not visual validation. Restore any temporary test value if necessary. Afterward populate the new repo's public `live/config.js` with the actual **public** endpoints/game slug and set `enabled=true`; publish this via GitHub Pages. Keep `enabled=false` and report partial setup if the Cloudflare/OAuth chain cannot be validated.
9. **Preserve the working fallback.** The WebSocket client reconnects after disconnect and uses read-only HTTP fallback *only while the socket is down*. A normal live update follows `ChatGPT -> authenticated MCP -> GameRoom.updateState -> SQLite -> broadcast to sockets`, without a GitHub commit/rebuild/page refresh. External SQL writes through Cloudflare API **do not trigger a broadcast**; do not mistake a successful SQL update for the push path.
10. **Document evidence and status.** Record non-secret Cloudflare resource names, public URLs, relevant version identifiers, tool-call results, GitHub commit/PR, deployment run, and browser validation. Separate `created`, `uploaded`, `deployed`, `OAuth connected`, `write tested`, and `visually confirmed`. Follow existing backlog/Hub rules when accessible, reusing the relevant ticket. Do not mark the work complete merely because APIs returned success.

### API execution pattern

Use the connected tool instead of requesting user credentials or running a local `wrangler` command. The concrete wrapper used successfully for Orb Catch was:

```js
// Through the ChatGPT Cloudflare connector, not executable in the browser.
await tools.mcp__Cloudflare__execute({
  account_id: "<verified account ID>",
  code: "async () => { const r = await cloudflare.request({ method: 'GET', path: '/accounts/' + accountId + '/workers/durable_objects/namespaces' }); return { success: r.success, result: r.result }; }"
});
```

For Worker source deployment, construct a `FormData` with a `metadata` part (`Blob` with `application/json`) and module source part named by `main_module` (`Blob` with `application/javascript+module`); call `cloudflare.request({method:'PUT',path:'/accounts/'+accountId+'/workers/scripts/'+workerName,body:form})`. For Access app creation, send `type:'mcp'`, a verified destination hostname, OAuth configuration and strict identity policies to `POST /accounts/{account_id}/access/apps`. Schemas may change: **discover them through `mcp__Cloudflare__search` first**.

### Critical lessons from the real setup

- Cloudflare Queues were initially tried between D1 and the Durable Object and added latency; the final configuration **writes through a protected MCP directly into the DO, which persists and broadcasts**. No Queue or mandatory periodic WebSocket `sync` message is required for MCP-driven changes.
- Cloudflare SQL query APIs can update a DO database, but **do not automatically invoke its WebSocket notification handler**; use the authenticated DO RPC for live writes.
- A Worker code upload with an existing Queue consumer but no `queue` handler fails; migrate/delete only the consumer belonging to the project, after inspection.
- Cloudflare may require that the account's `workers.dev` subdomain be registered before Durable Object deployment succeeds.
- A requested custom domain may already contain DNS records. Avoid destructive DNS changes; choose a different hostname.
- Server-side OAuth config/Access creation can be automated, but **ChatGPT custom MCP installation and OAuth user authorization still need user interaction**.
- A public GitHub template can include **example Worker and MCP source**, but cannot clone Cloudflare resources, identities or secrets merely by creating a new repository.
- The example scripts are starting points: on each new project, verify syntax, migrations, runtime RPC bindings, Access JWT verification and web/browser behavior independently. Cloudflare provisioning is not implied by merging the template.
