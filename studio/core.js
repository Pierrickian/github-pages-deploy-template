// IA Games Studio v0: declarative components without eval or dependencies.
// The library manages rendering; an external editor/AI can later create scene JSON.
const registry = new Map();

export function registerComponent(type, factory) {
  if (typeof type !== "string" || !/^[a-z][a-z0-9-]*$/.test(type)) throw new Error("Invalid component type");
  if (typeof factory !== "function" || registry.has(type)) throw new Error("Component already exists or is invalid");
  registry.set(type, factory);
}

export function availableComponents() { return [...registry.keys()]; }

export function renderScene(root, scene, actions = {}) {
  if (!(root instanceof Element)) throw new Error("Expected DOM root");
  if (!scene || !Array.isArray(scene.components) || scene.components.length > 200) {
    throw new Error("Invalid scene components");
  }
  const fragment = document.createDocumentFragment();
  for (const spec of scene.components) {
    if (!spec || typeof spec !== "object" || typeof spec.type !== "string") {
      throw new Error("Invalid component");
    }
    const factory = registry.get(spec.type);
    if (!factory) throw new Error("Unknown component: " + spec.type);
    const el = factory(spec, actions);
    if (!(el instanceof Node)) throw new Error("Component factory must return a DOM node");
    fragment.append(el);
  }
  root.replaceChildren(fragment);
}
