# IA Games Studio — reusable library v0

**First step only**: a tiny dependency-free, no-build declarative component library. It has no embedded agent, no model API and no cloud provisioning requirement.

- `core.js`: register component factories and render a structured scene into a DOM container.
- `components.js`: three built-in types: `heading`, `paragraph`, `button`.
- `demo.html`: a standalone example, including a button that changes a paragraph **without page reload**.

Open `/studio/demo.html` on your published GitHub Pages site. The template's existing homepage and GitHub Pages workflow remain unchanged.

## Scene format

```json
{
  "components": [
    {"type":"heading","text":"Hello","level":2},
    {"type":"paragraph","text":"A reusable prototype."},
    {"type":"button","text":"Choose","action":"choose"}
  ]
}
```

JavaScript consumer:

```js
import { renderScene } from "./core.js";
import "./components.js";
const actions = { choose: () => console.log("chosen") };
renderScene(document.querySelector("#canvas"), scene, actions);
```

**Extension contract:** call `registerComponent(type, factory)` from another module. Each factory receives `(spec, actions)` and returns a DOM node. Validate every field, treat AI-generated content as untrusted data, set user text via `textContent`, never execute script strings, and whitelist action handlers. Live updates can later pass a new scene to `renderScene` using the existing Cloudflare WebSocket client. This first step intentionally does **not** connect to Cloudflare and does not claim live remote editing.

## Incremental roadmap

1. **v0, implemented:** text and action buttons, structured scene JSON, runtime rerender.
2. **Next:** layout (rows, columns, cards) and simple style tokens, plus scene schema validation.
3. **Then:** attach the optional Cloudflare live stream, with versioning and reversible edits.
4. **Later:** game-specific components (cards, tokens, board, score), forms and business widgets, added only when requested.

Each capability should be tested independently before advancing.
