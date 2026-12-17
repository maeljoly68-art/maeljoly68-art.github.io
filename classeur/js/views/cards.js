// Cartes : possédées, recherchées, vendues. Recherche, filtre par extension, tri, grille ou liste.

import { html, icon, fmtEUR, fmtInt, plural, norm, cmpLocalId, debounce } from "../util.js";
import { state, totalValue, totalCost, setSettings, CARD_STATUSES } from "../store.js";
import { cardTile, cardRow, emptyState } from "../ui.js";
import { openItem } from "../editor.js";

const ui = { status: "owned", q: "", set: "", sort: "value" };

const SORTS = [
  ["value", "Valeur décroissante"],
  ["recent", "Ajout le plus récent"],
  ["name", "Nom (A → Z)"],
  ["set", "Extension et numéro"],
  ["buy", "Prix d’achat décroissant"],
];

const cards = () => state.items.filter((i) => i.kind === "card");

function filtered() {
  const q = norm(ui.q);
  let list = cards().filter((i) => i.status === ui.status);
  if (ui.set) list = list.filter((i) => i.setId === ui.set);
  if (q) list = list.filter((i) => norm(`${i.name} ${i.setName} ${i.setId} ${i.localId} ${i.localId}/${i.setOfficial} ${i.location} ${i.notes}`).includes(q));
  const by = {
    value: (a, b) => (totalValue(b) ?? -1) - (totalValue(a) ?? -1),
    recent: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)),
    name: (a, b) => a.name.localeCompare(b.name, "fr"),
    set: (a, b) => String(a.setName).localeCompare(String(b.setName), "fr") || cmpLocalId(a.localId, b.localId),
    buy: (a, b) => (b.buyPrice ?? -1) - (a.buyPrice ?? -1),
  }[ui.sort];
  return list.sort(by);
}

function listHTML() {
  const list = filtered();
  const all = cards().filter((i) => i.status === ui.status);
  if (!all.length) {
    const t = {
      owned: ["Aucune carte pour l’instant", "Cherchez une carte par son nom ou son numéro pour l’ajouter à votre collection."],
      wanted: ["Aucune carte recherchée", "Ajoutez les cartes que vous voulez trouver : leur cote reste suivie, avec un prix cible si vous le souhaitez."],
      sold: ["Aucune vente enregistrée", "Quand vous vendez une carte, passez son statut sur « Vendue » et indiquez le prix : la plus-value réalisée s’affiche sur l’accueil."],
    }[ui.status];
    return emptyState({ title: t[0], text: t[1], actions: ui.status !== "sold" ? html`<a class="btn btn-primary" href="#/ajouter">${icon("plus")}Ajouter une carte</a>` : "" });
  }
  if (!list.length) return html`<p class="muted">Aucune carte ne correspond à « ${ui.q} ». <button type="button" class="linklike" data-action="clear">Effacer la recherche</button></p>`;
  const qty = list.reduce((n, i) => n + (i.qty || 1), 0);
  const value = list.reduce((n, i) => n + (totalValue(i) || 0), 0);
  const cost = list.reduce((n, i) => n + (totalCost(i) || 0), 0);
  const view = state.settings.cardsView === "list" ? "list" : "grid";
  return html`<p class="summary">${plural(qty, "carte", "cartes")}${list.length !== qty ? ` · ${fmtInt(list.length)} lignes` : ""} · ${ui.status === "sold" ? "" : `valeur ${fmtEUR(value)}`}${cost ? ` · payé ${fmtEUR(cost)}` : ""}</p>
    ${view === "grid"
      ? html`<div class="tiles">${list.map((it) => cardTile(it))}</div>`
      : html`<div class="rows">${list.map((it) => cardRow(it))}</div>`}`;
}

function refreshList(root) {
  const box = root.querySelector("[data-list]");
  if (box) box.innerHTML = listHTML().toString();
}

export default {
  id: "cartes",
  title: "Cartes",

  render(params) {
    if (params.statut && CARD_STATUSES.some(([k]) => k === params.statut)) ui.status = params.statut;
    if (params.extension !== undefined) ui.set = params.extension;
    const counts = Object.fromEntries(CARD_STATUSES.map(([k]) => [k, cards().filter((i) => i.status === k).length]));
    const sets = [...new Map(cards().filter((i) => i.setId).map((i) => [i.setId, i.setName || i.setId])).entries()].sort((a, b) => a[1].localeCompare(b[1], "fr"));
    const view = state.settings.cardsView === "list" ? "list" : "grid";
    return html`
      <header class="vh">
        <div><h1 tabindex="-1">Cartes</h1></div>
        <div class="vh-actions"><a class="btn btn-primary" href="#/ajouter">${icon("plus")}Ajouter</a></div>
      </header>
      <div class="toolbar">
        <div class="seg" role="group" aria-label="Statut">
          ${CARD_STATUSES.map(([k, l]) => html`<button type="button" data-action="status" data-status="${k}" aria-pressed="${ui.status === k}">${l} <span class="count">${counts[k]}</span></button>`)}
        </div>
      </div>
      <div class="toolbar">
        <div class="field grow">
          <label for="c-q" class="visually-hidden">Rechercher dans mes cartes</label>
          <div class="input-search">${icon("search")}<input id="c-q" class="input" type="search" value="${ui.q}" placeholder="Nom, extension, numéro, emplacement…" autocomplete="off" enterkeyhint="search" data-input="q"></div>
        </div>
        <div class="field">
          <label for="c-set" class="visually-hidden">Extension</label>
          <select id="c-set" class="input" data-change="set">
            <option value="">Toutes les extensions</option>
            ${sets.map(([id, name]) => html`<option value="${id}" ${ui.set === id ? "selected" : ""}>${name}</option>`)}
          </select>
        </div>
        <div class="field">
          <label for="c-sort" class="visually-hidden">Trier</label>
          <select id="c-sort" class="input" data-change="sort">${SORTS.map(([k, l]) => html`<option value="${k}" ${ui.sort === k ? "selected" : ""}>${l}</option>`)}</select>
        </div>
        <div class="seg" role="group" aria-label="Affichage">
          <button type="button" data-action="view" data-view="grid" aria-pressed="${view === "grid"}" aria-label="Grille">${icon("grid-3x3")}</button>
          <button type="button" data-action="view" data-view="list" aria-pressed="${view === "list"}" aria-label="Liste">${icon("list")}</button>
        </div>
      </div>
      <div data-list aria-live="polite">${listHTML()}</div>`;
  },

  onStore(root, ctx) {
    // Ne pas reconstruire la barre d'outils (le champ de recherche garde le focus)
    if (root.querySelector("[data-list]")) refreshList(root); else ctx.rerender();
  },

  input: {
    q: debounce((el, root) => { ui.q = el.value; refreshList(root); }, 120),
  },
  change: {
    set(el, root) { ui.set = el.value; refreshList(root); },
    sort(el, root) { ui.sort = el.value; refreshList(root); },
  },
  actions: {
    status(el, ev, ctx) { ui.status = el.dataset.status; ctx.rerender(); },
    async view(el, ev, ctx) { await setSettings({ cardsView: el.dataset.view }); ctx.rerender(); },
    clear(el, ev, ctx) { ui.q = ""; ctx.rerender(); },
    "edit-item"(el) { openItem(state.items.find((i) => i.id === el.dataset.id)); },
  },
};
