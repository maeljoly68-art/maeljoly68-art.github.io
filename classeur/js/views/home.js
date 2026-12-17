// Accueil : l'étiquette de la collection, la courbe, la répartition, les extensions en cours.

import { html, icon, fmtEUR, fmtPct, fmtSigned, fmtSignedPct, deltaClass, fmtDate, fmtInt, plural } from "../util.js";
import { state, totals, totalValue, setsProgress, refreshPrices } from "../store.js";
import { PRICE_FIELDS } from "../api.js";
import { cardTile, sealedRow, cardRow, emptyState, toast } from "../ui.js";
import { drawValueChart, sliceHistory, chartTable } from "../chart.js";
import { openItem, openSealedEditor } from "../editor.js";

let range = "all";

const priceLabel = () => (PRICE_FIELDS.find(([k]) => k === state.settings.priceField) || [, "tendance"])[1].toLowerCase();

function refreshLine() {
  const at = state.settings.lastPriceRefresh;
  return at ? `Cotes Cardmarket (${priceLabel()}) actualisées le ${fmtDate(at)}` : "Cotes Cardmarket pas encore actualisées";
}

function welcome() {
  return html`
    <header class="vh"><div><h1 tabindex="-1">Bienvenue dans votre classeur</h1>
      <p class="vh-sub">Cartes à l’unité et produits scellés, cotés avec Cardmarket. Vos données restent sur cet appareil.</p></div></header>
    ${emptyState({
      title: "Ajoutez votre première carte",
      text: "Cherchez-la par son nom (« Dracaufeu ») ou par le numéro imprimé en bas de la carte (« 136/189 »). Les produits scellés s’ajoutent à la main, avec une photo si vous voulez.",
      actions: html`<a class="btn btn-primary" href="#/ajouter">${icon("plus")}Ajouter une carte</a>
        <button type="button" class="btn btn-ghost" data-action="add-sealed">${icon("package")}Ajouter un produit scellé</button>`,
    })}
    <section class="block">
      <div class="block-head"><h2>Ou commencez par une extension</h2></div>
      <p class="muted">Ouvrez une extension en double page de classeur : chaque pochette vide montre le numéro de la carte qui manque, il suffit de la toucher pour l’ajouter.</p>
      <p class="block-cta"><a class="btn btn-ghost" href="#/extensions">${icon("book-open")}Parcourir les extensions</a></p>
      <p class="muted">Une sauvegarde à restaurer ? <a href="#/reglages">Importez-la depuis les réglages</a>.</p>
    </section>`;
}

export default {
  id: "accueil",
  title: "Accueil",

  render() {
    if (!state.items.length) return welcome();
    const t = totals();
    const pnlPct = t.pnlBase > 0 ? t.pnl / t.pnlBase : null;
    const owned = state.items.filter((i) => i.status === "owned");
    const topCards = owned.filter((i) => i.kind === "card" && totalValue(i) != null).sort((a, b) => totalValue(b) - totalValue(a)).slice(0, 6);
    const topSealed = owned.filter((i) => i.kind === "sealed").sort((a, b) => (totalValue(b) ?? -1) - (totalValue(a) ?? -1)).slice(0, 4);
    const recent = [...state.items].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 5);
    const sets = setsProgress().slice(0, 6);
    const split = t.cardsValue + t.sealedValue;
    const share1 = split > 0 ? t.cardsValue / split : 0;

    return html`
      <header class="vh">
        <div><h1 tabindex="-1">Ma collection</h1><p class="vh-sub" data-refresh-line>${refreshLine()}</p></div>
        <div class="vh-actions">
          <button type="button" class="btn btn-ghost ${state.refreshing ? "is-busy" : ""}" data-action="refresh" ${state.refreshing ? "disabled" : ""}>
            ${icon("refresh-cw")}<span data-refresh-label>${state.refreshing ? "Actualisation…" : "Actualiser les cotes"}</span>
          </button>
        </div>
      </header>

      <div class="home-grid">
        <div class="stack-col">
          <article class="slab" aria-labelledby="slab-title">
            <div class="slab-band"><span id="slab-title">Valeur estimée de la collection</span><span class="slab-code">${fmtDate(new Date())}</span></div>
            <div class="slab-body">
              <div class="slab-main">
                <p class="hero-value">${fmtEUR(t.value)}</p>
                <p class="hero-sub">${t.cost > 0
                  ? html`Payé <strong>${fmtEUR(t.cost)}</strong> · plus-value latente <strong class="${deltaClass(t.pnl)}">${fmtSigned(t.pnl)}${pnlPct != null ? ` (${fmtSignedPct(pnlPct)})` : ""}</strong>`
                  : "Indiquez vos prix d’achat pour suivre votre plus-value."}</p>
                ${t.unvalued ? html`<p class="hero-sub">${plural(t.unvalued, "objet sans cote n’est", "objets sans cote ne sont")} pas compté${t.unvalued > 1 ? "s" : ""} dans la valeur.</p>` : ""}
              </div>
              <div class="slab-grade">
                <div><b>${fmtInt(t.cards)}</b><span>${t.cards > 1 ? "cartes" : "carte"}</span></div>
                <div><b>${fmtInt(t.sealed)}</b><span>scellé${t.sealed > 1 ? "s" : ""}</span></div>
              </div>
            </div>
            ${t.soldCount || t.wanted ? html`<div class="slab-foot">
              ${t.soldCount ? html`<span>Ventes : <strong class="${deltaClass(t.realized)}">${fmtSigned(t.realized)}</strong> réalisés sur ${plural(t.soldCount, "objet", "objets")}</span>` : ""}
              ${t.wanted ? html`<a href="#/cartes?statut=wanted">${plural(t.wanted, "recherche", "recherches")} en cours</a>` : ""}
            </div>` : ""}
          </article>

          <section class="panel" aria-labelledby="h-evo">
            <div class="panel-head">
              <h2 id="h-evo">Évolution</h2>
              ${state.history.length > 7 ? html`<div class="seg" role="group" aria-label="Période">
                ${[["30", "1 mois"], ["90", "3 mois"], ["365", "1 an"], ["all", "Tout"]].map(([k, l]) => html`<button type="button" data-action="range" data-range="${k}" aria-pressed="${range === k}">${l}</button>`)}
              </div>` : ""}
            </div>
            <div data-chart></div>
            ${state.history.length < 2
              ? html`<p class="muted">La courbe se dessine au fil des jours : Classeur note la valeur de la collection chaque jour où vous l’ouvrez. Revenez demain pour voir le premier trait.</p>`
              : chartTable(sliceHistory(state.history, range))}
          </section>
        </div>

        <div class="stack-col">
          <section class="panel" aria-labelledby="h-split">
            <h2 id="h-split">Répartition de la valeur</h2>
            ${split > 0 ? html`
              <div class="split" aria-hidden="true">
                ${t.cardsValue > 0 ? html`<div class="s1" data-grow="${share1}"></div>` : ""}
                ${t.sealedValue > 0 ? html`<div class="s2" data-grow="${1 - share1}"></div>` : ""}
              </div>
              <p class="legend"><span><i class="k1"></i>Cartes <b>${fmtEUR(t.cardsValue)}</b> <span class="muted">${fmtPct(share1)}</span></span><span><i class="k2"></i>Scellé <b>${fmtEUR(t.sealedValue)}</b> <span class="muted">${fmtPct(1 - share1)}</span></span></p>`
            : html`<p class="muted">Rien n’est encore coté.</p>`}
          </section>

          <section class="panel" aria-labelledby="h-sets">
            <div class="panel-head"><h2 id="h-sets">Extensions en cours</h2><a href="#/extensions" class="muted">Toutes</a></div>
            ${sets.length ? sets.map((s) => {
              const den = s.official || s.total;
              return html`<a class="set-progress" href="#/extensions/${encodeURIComponent(s.setId)}">
                <span class="set-progress-top"><b>${s.setName}</b><span>${den ? `${fmtInt(s.ownedOfficial.size || s.owned.size)} / ${fmtInt(den)}` : plural(s.owned.size, "carte", "cartes")}</span></span>
                ${den ? html`<progress class="meter" max="${den}" value="${Math.min(den, s.ownedOfficial.size || s.owned.size)}" aria-label="Progression ${s.setName}"></progress>` : ""}
              </a>`;
            }) : html`<p class="muted">Ajoutez des cartes pour suivre la complétion de leurs extensions.</p>`}
          </section>
        </div>
      </div>

      ${topCards.length ? html`<section class="block" aria-labelledby="h-top">
        <div class="block-head"><h2 id="h-top">Les cartes qui valent le plus</h2><a href="#/cartes">Toutes les cartes</a></div>
        <div class="tiles tiles-row">${topCards.map((it) => cardTile(it))}</div>
      </section>` : ""}

      ${topSealed.length ? html`<section class="block" aria-labelledby="h-sealed">
        <div class="block-head"><h2 id="h-sealed">Scellé</h2><a href="#/scelle">Tout le scellé</a></div>
        <div class="rows">${topSealed.map((it) => sealedRow(it))}</div>
      </section>` : ""}

      <section class="block" aria-labelledby="h-recent">
        <div class="block-head"><h2 id="h-recent">Derniers ajouts</h2></div>
        <div class="rows">${recent.map((it) => (it.kind === "card" ? cardRow(it) : sealedRow(it)))}</div>
      </section>`;
  },

  mount(root) {
    // Largeurs proportionnelles de la barre segmentée (CSSOM : autorisé par la CSP)
    root.querySelectorAll("[data-grow]").forEach((d) => { d.style.flex = `${Number(d.dataset.grow)} 1 0`; });
    const box = root.querySelector("[data-chart]");
    if (box && state.history.length >= 2) {
      const draw = () => drawValueChart(box, sliceHistory(state.history, range));
      draw();
      let w = box.clientWidth;
      const ro = new ResizeObserver(() => { if (Math.abs(box.clientWidth - w) > 8) { w = box.clientWidth; draw(); } });
      ro.observe(box);
      return () => ro.disconnect();
    }
  },

  actions: {
    async refresh(el) {
      if (!navigator.onLine) { toast("Hors ligne : les cotes s’actualiseront à la prochaine connexion.", { error: true }); return; }
      el.disabled = true;
      el.classList.add("is-busy");
      const label = el.querySelector("[data-refresh-label]");
      const r = await refreshPrices({ force: true, onProgress: (d, n) => { if (label) label.textContent = `Actualisation… ${d}/${n}`; } });
      if (!r) return;
      if (r.failed && !r.updated) toast("Le service de cotes est injoignable. Réessayez plus tard.", { error: true });
      else toast(`Cotes à jour : ${plural(r.updated, "carte cotée", "cartes cotées")}${r.missing ? `, ${r.missing} sans cote` : ""}.`);
    },
    range(el, ev, ctx) {
      range = el.dataset.range;
      ctx.rerender();
    },
    "edit-item"(el) {
      openItem(state.items.find((i) => i.id === el.dataset.id));
    },
    "add-sealed"() { openSealedEditor(); },
  },
};
