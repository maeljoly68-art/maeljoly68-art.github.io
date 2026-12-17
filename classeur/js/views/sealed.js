// Scellé : en stock, ouverts, vendus, recherchés.

import { html, icon, fmtEUR, fmtSigned, deltaClass, plural, norm, debounce } from "../util.js";
import { state, totalValue, totalCost, SEALED_STATUSES, SEALED_TYPES } from "../store.js";
import { sealedRow, emptyState } from "../ui.js";
import { openItem, openSealedEditor } from "../editor.js";

const ui = { status: "owned", q: "", type: "", sort: "value" };
const SORTS = [["value", "Valeur décroissante"], ["pnl", "Plus-value décroissante"], ["recent", "Ajout le plus récent"], ["name", "Nom (A → Z)"]];
const sealed = () => state.items.filter((i) => i.kind === "sealed");
const pnl = (i) => { const v = totalValue(i), c = totalCost(i); return v != null && c != null ? v - c : null; };

function filtered() {
  const q = norm(ui.q);
  let list = sealed().filter((i) => i.status === ui.status);
  if (ui.type) list = list.filter((i) => i.type === ui.type);
  if (q) list = list.filter((i) => norm(`${i.name} ${i.setName} ${i.location} ${i.notes}`).includes(q));
  const by = {
    value: (a, b) => (totalValue(b) ?? -1) - (totalValue(a) ?? -1),
    pnl: (a, b) => (pnl(b) ?? -Infinity) - (pnl(a) ?? -Infinity),
    recent: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)),
    name: (a, b) => a.name.localeCompare(b.name, "fr"),
  }[ui.sort];
  return list.sort(by);
}

function listHTML() {
  const all = sealed().filter((i) => i.status === ui.status);
  if (!all.length) {
    const t = {
      owned: ["Aucun produit scellé en stock", "Displays, coffrets, ETB, boosters : ajoutez-les avec leur prix d’achat pour suivre leur valeur."],
      opened: ["Aucun produit ouvert", "Quand vous ouvrez un produit, passez son statut sur « Ouvert » : il sort de la valeur de la collection mais reste dans l’historique."],
      sold: ["Aucune vente enregistrée", "Passez un produit sur « Vendu » avec son prix de vente : la plus-value réalisée s’affiche sur l’accueil."],
      wanted: ["Aucun produit recherché", "Notez les produits que vous voulez trouver, avec un prix cible."],
    }[ui.status];
    return emptyState({ title: t[0], text: t[1], actions: ui.status === "owned" || ui.status === "wanted" ? html`<button type="button" class="btn btn-primary" data-action="add">${icon("plus")}Ajouter un produit scellé</button>` : "" });
  }
  const list = filtered();
  if (!list.length) return html`<p class="muted">Aucun produit ne correspond. <button type="button" class="linklike" data-action="clear">Effacer les filtres</button></p>`;
  const qty = list.reduce((n, i) => n + (i.qty || 1), 0);
  const value = list.reduce((n, i) => n + (totalValue(i) || 0), 0);
  const cost = list.reduce((n, i) => n + (totalCost(i) || 0), 0);
  const gain = list.reduce((n, i) => n + (pnl(i) || 0), 0);
  return html`<p class="summary">${plural(qty, "produit", "produits")}${ui.status === "owned" ? html` · valeur ${fmtEUR(value)} · payé ${fmtEUR(cost)} · <span class="${deltaClass(gain)}">${fmtSigned(gain)}</span>` : ""}</p>
    <div class="rows">${list.map((it) => sealedRow(it))}</div>`;
}

function refreshList(root) {
  const box = root.querySelector("[data-list]");
  if (box) box.innerHTML = listHTML().toString();
}

export default {
  id: "scelle",
  title: "Scellé",

  render() {
    const counts = Object.fromEntries(SEALED_STATUSES.map(([k]) => [k, sealed().filter((i) => i.status === k).length]));
    return html`
      <header class="vh">
        <div><h1 tabindex="-1">Scellé</h1><p class="vh-sub">La valeur du scellé se relève à la main : un lien vers Cardmarket est dans chaque fiche.</p></div>
        <div class="vh-actions"><button type="button" class="btn btn-primary" data-action="add">${icon("plus")}Ajouter un produit</button></div>
      </header>
      <div class="toolbar">
        <div class="seg" role="group" aria-label="Statut">
          ${SEALED_STATUSES.map(([k, l]) => html`<button type="button" data-action="status" data-status="${k}" aria-pressed="${ui.status === k}">${l} <span class="count">${counts[k]}</span></button>`)}
        </div>
      </div>
      <div class="toolbar">
        <div class="field grow">
          <label for="s-q" class="visually-hidden">Rechercher dans le scellé</label>
          <div class="input-search">${icon("search")}<input id="s-q" class="input" type="search" value="${ui.q}" placeholder="Nom, extension, emplacement…" autocomplete="off" data-input="q"></div>
        </div>
        <div class="field">
          <label for="s-type" class="visually-hidden">Type de produit</label>
          <select id="s-type" class="input" data-change="type"><option value="">Tous les types</option>${SEALED_TYPES.map(([k, l]) => html`<option value="${k}" ${ui.type === k ? "selected" : ""}>${l}</option>`)}</select>
        </div>
        <div class="field">
          <label for="s-sort" class="visually-hidden">Trier</label>
          <select id="s-sort" class="input" data-change="sort">${SORTS.map(([k, l]) => html`<option value="${k}" ${ui.sort === k ? "selected" : ""}>${l}</option>`)}</select>
        </div>
      </div>
      <div data-list aria-live="polite">${listHTML()}</div>`;
  },

  onStore(root, ctx) { if (root.querySelector("[data-list]")) refreshList(root); else ctx.rerender(); },

  input: { q: debounce((el, root) => { ui.q = el.value; refreshList(root); }, 120) },
  change: {
    type(el, root) { ui.type = el.value; refreshList(root); },
    sort(el, root) { ui.sort = el.value; refreshList(root); },
  },
  actions: {
    status(el, ev, ctx) { ui.status = el.dataset.status; ctx.rerender(); },
    clear(el, ev, ctx) { ui.q = ""; ui.type = ""; ctx.rerender(); },
    add() { openSealedEditor(null, { onSaved: () => {} }); },
    "edit-item"(el) { openItem(state.items.find((i) => i.id === el.dataset.id)); },
  },
};
