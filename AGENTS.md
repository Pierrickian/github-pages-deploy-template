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
