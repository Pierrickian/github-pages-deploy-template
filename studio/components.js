import { registerComponent } from "./core.js";

function safeText(value, maxLength = 500) {
  if (typeof value !== "string" || value.length > maxLength) throw new Error("Invalid text value");
  return value;
}
function safeColor(value) {
  return typeof value === "string" && (/^#[0-9a-f]{6}$/i.test(value) || ["white","black","red","blue","green","yellow"].includes(value)) ? value : null;
}

registerComponent("heading", ({ text, level = 2, color }) => {
  if (!Number.isInteger(level) || level < 1 || level > 4) throw new Error("Invalid heading level");
  const el = document.createElement("h" + level);
  el.textContent = safeText(text, 160);
  if (safeColor(color)) el.style.color = color;
  return el;
});

registerComponent("paragraph", ({ text, color }) => {
  const el = document.createElement("p");
  el.textContent = safeText(text, 1000);
  if (safeColor(color)) el.style.color = color;
  return el;
});

registerComponent("button", ({ text, action }, actions) => {
  if (typeof action !== "string" || !/^[a-z][a-z0-9_-]{0,40}$/.test(action)) {
    throw new Error("Invalid action name");
  }
  const el = document.createElement("button");
  el.type = "button";
  el.textContent = safeText(text, 80);
  el.addEventListener("click", () => {
    if (typeof actions[action] === "function") actions[action]();
  });
  return el;
});
