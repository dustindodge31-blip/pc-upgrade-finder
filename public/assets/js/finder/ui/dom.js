// PC Upgrade Finder: small DOM helpers for the finder page.
// Dynamic text is always set with textContent (never innerHTML), so catalog and visitor
// text can't inject markup.

const SVG_NS = "http://www.w3.org/2000/svg";

/** el("p", { class: "x", id: "y", text: "…", attrs: {...}, on: { click } }, ...children) */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k === "on") for (const [ev, fn] of Object.entries(v)) node.addEventListener(ev, fn);
    else if (k === "dataset") Object.assign(node.dataset, v);
    else if (k in node && typeof v !== "string") node[k] = v;
    else node.setAttribute(k, v === true ? "" : String(v));
  }
  append(node, children);
  return node;
}

export function append(node, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

const ICON_PATHS = {
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  cross: ["M7 7l10 10M17 7L7 17"],
  alert: ["M12 7v6M12 16.5v.01"],
  dash: ["M7 12h10"],
  external: ["M14 5h5v5", "M19 5l-8 8", "M17 13.5V18a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4.5"]
};

export function icon(name, cls = "pill-icon") {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", cls);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const d of ICON_PATHS[name] || []) {
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}

/** A link to a manufacturer source. Opens in a new tab and sends no referrer. */
export function sourceLink(source) {
  return el("a", { class: "source-link", href: source.url, target: "_blank", rel: "noopener noreferrer", text: source.title },
    el("span", { class: "visually-hidden", text: " (opens the manufacturer's page in a new tab)" }));
}

let uid = 0;
export const nextId = (prefix) => `${prefix}-${++uid}`;
