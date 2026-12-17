// Amorçage : routeur par ancre (#/…), délégation d'événements, service worker, actualisation des cotes.

import { html, icon } from "./util.js";
import { state, load, onChange, refreshPrices } from "./store.js";
import { initSheet, initImageFallback, errorBlock } from "./ui.js";
import home from "./views/home.js";
import cards from "./views/cards.js";
import sealed from "./views/sealed.js";
import sets from "./views/sets.js";
import binder from "./views/binder.js";
import add from "./views/add.js";
import settings from "./views/settings.js";

const notFound = {
  id: "404",
  title: "Page introuvable",
  render: () => html`<header class="vh"><div><h1 tabindex="-1">Cette page n’existe pas</h1>
    <p class="vh-sub">Le lien est peut-être ancien. Votre collection, elle, n’a pas bougé.</p></div></header>
    <p><a class="btn btn-primary" href="#/">${icon("house")}Revenir à l’accueil</a></p>`,
};

const routes = [
  [/^\/?$/, home],
  [/^\/cartes\/?$/, cards],
  [/^\/scelle\/?$/, sealed],
  [/^\/extensions\/?$/, sets],
  [/^\/extensions\/([^/]+)\/?$/, binder, ["id"]],
  [/^\/ajouter\/?$/, add],
  [/^\/reglages\/?$/, settings],
];

const NAV = { accueil: "accueil", cartes: "cartes", scelle: "scelle", extensions: "extensions", extension: "extensions", ajouter: "ajouter", reglages: "reglages" };

const root = document.getElementById("vue");
let current = null;

function parse() {
  const h = decodeURI(location.hash.replace(/^#/, "")) || "/";
  const [path, qs] = h.split("?");
  const params = Object.fromEntries(new URLSearchParams(qs || ""));
  for (const [re, view, keys] of routes) {
    const m = path.match(re);
    if (m) { (keys || []).forEach((k, i) => { params[k] = m[i + 1]; }); return { view, params }; }
  }
  return { view: notFound, params };
}

const ctx = {
  root,
  rerender: (opts = {}) => render({ focus: !!opts.focus }),
};

let renderSeq = 0;
async function render({ focus = false } = {}) {
  if (!current) return;
  const seq = ++renderSeq;
  const { view, params } = current;
  if (typeof current.cleanup === "function") current.cleanup();
  current.cleanup = null;
  const y = window.scrollY;
  let out;
  try { out = await view.render(params, ctx); } catch (err) { console.error(err); out = errorBlock(err); }
  if (seq !== renderSeq || current?.view !== view) return;
  root.innerHTML = String(out);
  try {
    const c = view.mount?.(root, params, ctx);
    if (typeof c === "function") current.cleanup = c;
  } catch (err) { console.error(err); }
  if (focus) {
    window.scrollTo(0, 0);
    root.querySelector("h1")?.focus({ preventScroll: true });
  } else {
    window.scrollTo(0, y);
  }
}

function route() {
  const next = parse();
  const same = current && current.view === next.view && JSON.stringify(current.params) === JSON.stringify(next.params);
  if (same) return;
  if (typeof current?.cleanup === "function") current.cleanup();
  current = { ...next, cleanup: null };
  document.title = `${next.view.title} · Classeur`;
  const key = NAV[next.view.id];
  document.querySelectorAll("[data-nav]").forEach((a) => {
    if (a.dataset.nav === key) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  render({ focus: true });
}

// ———————————— Délégation

root.addEventListener("click", (ev) => {
  const el = ev.target.closest("[data-action]");
  if (!el || !root.contains(el) || !current) return;
  const fn = current.view.actions?.[el.dataset.action];
  if (fn) { ev.preventDefault(); fn(el, ev, ctx); }
});
root.addEventListener("input", (ev) => {
  const el = ev.target.closest("[data-input]");
  if (!el || !current) return;
  current.view.input?.[el.dataset.input]?.(el, root, ctx);
});
root.addEventListener("change", (ev) => {
  const el = ev.target.closest("[data-change]");
  if (!el || !current) return;
  current.view.change?.[el.dataset.change]?.(el, root, ctx);
});
root.addEventListener("submit", (ev) => {
  const form = ev.target.closest("[data-form]");
  if (!form || !current) return;
  ev.preventDefault();
  current.view.submit?.[form.dataset.form]?.(form, root, ctx);
});

onChange((detail) => {
  if (!current || !state.ready) return;
  if (current.view.onStore) current.view.onStore(root, ctx, detail);
  else render();
});

// ———————————— Réseau

function netStatus() {
  const el = document.getElementById("net-status");
  if (el) el.hidden = navigator.onLine;
}
window.addEventListener("online", () => { netStatus(); autoRefresh(); });
window.addEventListener("offline", netStatus);

let autoDone = false;
async function autoRefresh() {
  if (autoDone || !navigator.onLine || !state.items.some((i) => i.kind === "card")) return;
  const last = state.settings.lastPriceRefresh ? Date.parse(state.settings.lastPriceRefresh) : 0;
  if (Date.now() - last < 20 * 3600 * 1000) return;
  autoDone = true;
  // Silencieux : la date de mise à jour s'affiche sur l'accueil, inutile d'interrompre.
  await refreshPrices().catch(() => {});
}

function registerSW() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
  navigator.serviceWorker.register("./sw.js").catch(() => { /* hors ligne non disponible : l'application marche quand même */ });
}

// ———————————— Démarrage

async function boot() {
  initSheet();
  initImageFallback();
  netStatus();
  try {
    await load();
  } catch (err) {
    console.error(err);
    root.innerHTML = html`<div class="error-box" role="alert"><strong>${icon("circle-alert")} Stockage indisponible</strong>
      <span>Classeur enregistre vos données dans le navigateur, mais celui-ci le refuse (navigation privée ou stockage bloqué ?). Ouvrez Classeur dans une fenêtre normale.</span></div>`.toString();
    return;
  }
  window.addEventListener("hashchange", route);
  route();
  registerSW();
  setTimeout(autoRefresh, 1500);
}

boot();
