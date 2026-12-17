// Une extension en double page de classeur (9 pochettes par page) ou en checklist.
// Pochette vide : numéro de la carte qui manque ; la toucher l'ajoute. Pochette pleine : vos exemplaires.

import { html, icon, fmtInt, fmtDate, fmtEUR, plural } from "../util.js";
import { state, ownedCopies, totalValue } from "../store.js";
import { api, setLogo, sortSetCards } from "../api.js";
import { cardImage, loadingBlock, errorBlock, openSheet, closeSheet, cardRow, toast } from "../ui.js";
import { openCardAdd, openItem } from "../editor.js";

const ui = { mode: "binder", filter: "all" };
let current = null;      // { id, lang, set, cards }
let error = null;
let justAdded = null;

const isOfficial = (c, set) => {
  const n = Number(c.localId);
  return Number.isInteger(n) && String(c.localId).match(/^\d+$/) && n >= 1 && n <= (set.cardCount?.official || 0);
};

function ownedMap() {
  const map = new Map();
  for (const it of state.items) {
    if (it.kind !== "card" || it.status !== "owned") continue;
    map.set(it.cardId, (map.get(it.cardId) || 0) + (it.qty || 1));
  }
  return map;
}

function stats(set, cards, owned) {
  const official = set.cardCount?.official || cards.length;
  let haveOff = 0, haveSecret = 0;
  for (const c of cards) {
    if (!owned.has(c.id)) continue;
    if (isOfficial(c, set)) haveOff++; else haveSecret++;
  }
  return { official, secret: Math.max(0, cards.length - official), haveOff, haveSecret };
}

function pocket(c, owned, dim) {
  const q = owned.get(c.id) || 0;
  const cls = `pocket ${q ? "owned" : "missing"}${dim ? " is-dim" : ""}${justAdded === c.id ? " just-added" : ""}`;
  if (!q) {
    // Le texte visible (numéro et nom) forme le nom accessible ; l'état s'y ajoute hors écran.
    return html`<button type="button" class="${cls}" data-action="pocket" data-card="${c.id}">
      <span class="num"><b>${c.localId}</b> <span>${c.name}</span></span><span class="visually-hidden">, manquante : ajouter</span>
    </button>`;
  }
  const label = `${c.localId} ${c.name}, possédée${q > 1 ? ` en ${q} exemplaires` : ""}`;
  return html`<button type="button" class="${cls}" data-action="pocket" data-card="${c.id}" aria-label="${label}">
    ${cardImage(c.image, "", { name: c.name, num: c.localId })}${q > 1 ? html`<span class="badge" aria-hidden="true">×${q}</span>` : ""}
  </button>`;
}

function pagesHTML() {
  const { set, cards } = current;
  const owned = ownedMap();
  if (ui.mode === "list") {
    const list = cards.filter((c) => ui.filter === "all" || (ui.filter === "missing" ? !owned.has(c.id) : owned.has(c.id)));
    if (!list.length) return html`<p class="muted">${ui.filter === "missing" ? "Rien ne manque : l’extension est complète." : "Aucune carte possédée dans cette extension."}</p>`;
    return html`<div class="checklist">${list.map((c) => {
      const q = owned.get(c.id) || 0;
      return html`<button type="button" class="check-row ${q ? "owned" : ""}" data-action="pocket" data-card="${c.id}">
        <span class="box" aria-hidden="true">${q ? icon("check") : ""}</span>
        <span class="n">${c.localId}</span>
        <span class="nm">${c.name}</span>
        <span class="q">${q ? `×${q}` : html`<span class="visually-hidden">manquante</span>`}</span>
      </button>`;
    })}</div>`;
  }
  const pages = [];
  for (let i = 0; i < cards.length; i += 9) pages.push(cards.slice(i, i + 9));
  return html`<div class="binder" data-binder tabindex="-1" aria-label="Pages du classeur">
    ${pages.map((page, p) => html`<div class="bpage" role="group" aria-label="Page ${p + 1}">
      ${page.map((c) => {
        const has = owned.has(c.id);
        const dim = (ui.filter === "missing" && has) || (ui.filter === "owned" && !has);
        return pocket(c, owned, dim);
      })}
      <span class="bpage-foot">${p + 1}</span>
    </div>`)}
  </div>`;
}

function headHTML() {
  const { set, cards } = current;
  const s = stats(set, cards, ownedMap());
  const pct = s.official ? Math.round((s.haveOff / s.official) * 100) : 0;
  return html`<div class="binder-head">
    <span class="set-logo">${set.logo ? html`<img src="${setLogo(set.logo)}" alt="" width="128" height="64">` : ""}</span>
    <div>
      <h1 tabindex="-1">${set.name}</h1>
      <p class="vh-sub">${[set.serie?.name, set.releaseDate ? `sortie le ${fmtDate(set.releaseDate)}` : "", `${fmtInt(s.official)} cartes${s.secret ? ` + ${fmtInt(s.secret)} secrètes` : ""}`].filter(Boolean).join(" · ")}</p>
    </div>
    <div class="binder-progress" data-progress>
      <p class="big">${fmtInt(s.haveOff)} / ${fmtInt(s.official)} <small>${pct} %${s.secret ? ` · secrètes ${fmtInt(s.haveSecret)} / ${fmtInt(s.secret)}` : ""}</small></p>
      <progress class="meter" max="${s.official}" value="${s.haveOff}" aria-label="Progression : ${s.haveOff} cartes sur ${s.official}"></progress>
    </div>
  </div>`;
}

function toolsHTML() {
  return html`<div class="binder-tools">
    <div class="binder-filters">
      <div class="seg" role="group" aria-label="Affichage">
        <button type="button" data-action="mode" data-mode="binder" aria-pressed="${ui.mode === "binder"}">${icon("grid-3x3")}Classeur</button>
        <button type="button" data-action="mode" data-mode="list" aria-pressed="${ui.mode === "list"}">${icon("list-checks")}Liste</button>
      </div>
      <div class="seg" role="group" aria-label="Filtre">
        ${[["all", "Toutes"], ["missing", "Manquantes"], ["owned", "Possédées"]].map(([k, l]) => html`<button type="button" data-action="filter" data-filter="${k}" aria-pressed="${ui.filter === k}">${l}</button>`)}
      </div>
    </div>
    <div class="binder-nav">
      ${ui.mode === "binder" ? html`<button type="button" class="btn btn-icon btn-ghost" data-action="prev" aria-label="Page précédente">${icon("chevron-left")}</button>
      <span class="pages" data-pages aria-live="polite"></span>
      <button type="button" class="btn btn-icon btn-ghost" data-action="next" aria-label="Page suivante">${icon("chevron-right")}</button>` : ""}
      <button type="button" class="btn btn-ghost btn-sm" data-action="copy-missing">${icon("copy")}Copier les manquantes</button>
    </div>
  </div>`;
}

function updatePages(root) {
  const b = root.querySelector("[data-binder]");
  const label = root.querySelector("[data-pages]");
  if (!b || !label) return;
  const pages = b.querySelectorAll(".bpage").length;
  const per = getComputedStyle(b).getPropertyValue("--cols").trim() === "2" ? 2 : 1;
  const first = Math.round(b.scrollLeft / (b.clientWidth / per)) + 1;
  label.textContent = per === 2 && first < pages ? `Pages ${first}–${first + 1} sur ${pages}` : `Page ${first} sur ${pages}`;
}

export default {
  id: "extension",
  title: "Extension",

  render(params) {
    const lang = state.settings.lang;
    if (!current || current.id !== params.id || current.lang !== lang) {
      if (error?.id !== params.id) error = null;
      return html`<p><a href="#/extensions" class="muted">${icon("chevron-left")}Extensions</a></p>
        ${error ? errorBlock(error.err, "retry") : loadingBlock("Ouverture du classeur…")}`;
    }
    return html`
      <p class="back"><a href="#/extensions" class="muted">Toutes les extensions</a></p>
      ${headHTML()}
      ${toolsHTML()}
      <div data-pages-box>${pagesHTML()}</div>`;
  },

  mount(root, params, ctx) {
    const lang = state.settings.lang;
    if (!current || current.id !== params.id || current.lang !== lang) {
      if (error) return;
      api.getSet(lang, params.id).then((set) => {
        if (!set) throw new Error("Extension introuvable dans cette langue. Essayez une autre langue des cartes dans les réglages.");
        current = { id: params.id, lang, set, cards: sortSetCards(set.cards) };
        ctx.rerender({ focus: true });
      }).catch((err) => { error = { id: params.id, err }; ctx.rerender(); });
      return;
    }
    const b = root.querySelector("[data-binder]");
    if (b) {
      if (current.scroll) b.scrollLeft = current.scroll;
      let raf = 0;
      b.addEventListener("scroll", () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => { current.scroll = b.scrollLeft; updatePages(root); });
      }, { passive: true });
      updatePages(root);
      const ro = new ResizeObserver(() => updatePages(root));
      ro.observe(b);
      if (justAdded) {
        const el = b.querySelector(`[data-card="${CSS.escape(justAdded)}"]`);
        el?.scrollIntoView({ block: "nearest", inline: "nearest" });
        setTimeout(() => { justAdded = null; }, 600);
      }
      return () => ro.disconnect();
    }
  },

  onStore(root, ctx) {
    if (!current) return;
    // Repeindre pages et progression sans perdre la position dans le classeur
    const box = root.querySelector("[data-pages-box]");
    const prog = root.querySelector(".binder-head");
    if (!box || !prog) { ctx.rerender(); return; }
    const scroll = root.querySelector("[data-binder]")?.scrollLeft;
    ctx.rerender();
    const b = document.querySelector("#vue [data-binder]");
    if (b && scroll != null) { b.scrollLeft = scroll; current.scroll = scroll; }
  },

  actions: {
    mode(el, ev, ctx) { ui.mode = el.dataset.mode; ctx.rerender(); },
    filter(el, ev, ctx) { ui.filter = el.dataset.filter; ctx.rerender(); },
    prev(el, ev, ctx) { const b = ctx.root.querySelector("[data-binder]"); b?.scrollBy({ left: -b.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); },
    next(el, ev, ctx) { const b = ctx.root.querySelector("[data-binder]"); b?.scrollBy({ left: b.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); },
    retry(el, ev, ctx) { error = null; ctx.rerender(); },
    async "copy-missing"() {
      const owned = ownedMap();
      const missing = current.cards.filter((c) => !owned.has(c.id));
      if (!missing.length) { toast("Rien ne manque : l’extension est complète."); return; }
      const text = `${current.set.name} : ${plural(missing.length, "carte manquante", "cartes manquantes")}\n` + missing.map((c) => `${c.localId} ${c.name}`).join("\n");
      try { await navigator.clipboard.writeText(text); toast(`Liste copiée : ${plural(missing.length, "carte", "cartes")}.`); }
      catch { toast("La copie a été refusée par le navigateur.", { error: true }); }
    },
    pocket(el) {
      const id = el.dataset.card;
      const brief = current.cards.find((c) => c.id === id);
      const copies = ownedCopies(id);
      const onSaved = (saved) => { if (saved && saved.cardId === id) justAdded = id; };
      if (!copies.length) { openCardAdd(brief, { lang: current.lang, onSaved }); return; }
      if (copies.length === 1 && copies[0].qty <= 1) {
        openSheet({
          title: brief.name,
          body: html`<div class="rows">${cardRow(copies[0])}</div>
            <p class="muted">Valeur de vos exemplaires : ${fmtEUR(copies.reduce((n, c) => n + (totalValue(c) || 0), 0))}.</p>`,
          foot: html`<button type="button" class="btn btn-ghost" data-action="add-copy">${icon("plus")}Ajouter un exemplaire</button>
            <button type="button" class="btn btn-primary" data-action="open-copy" data-id="${copies[0].id}">${icon("pencil")}Modifier</button>`,
        }, {
          onAction: (a, b) => {
            if (a === "edit-item" || a === "open-copy") { closeSheet(true); openItem(state.items.find((i) => i.id === b.dataset.id)); }
            if (a === "add-copy") { closeSheet(true); openCardAdd(brief, { lang: current.lang, onSaved }); }
          },
        });
        return;
      }
      openSheet({
        title: brief.name,
        body: html`<div class="rows">${copies.map((c) => cardRow(c))}</div>`,
        foot: html`<button type="button" class="btn btn-primary" data-action="add-copy">${icon("plus")}Ajouter un exemplaire</button>`,
      }, {
        onAction: (a, b) => {
          if (a === "edit-item") { closeSheet(true); openItem(state.items.find((i) => i.id === b.dataset.id)); }
          if (a === "add-copy") { closeSheet(true); openCardAdd(brief, { lang: current.lang, onSaved }); }
        },
      });
    },
  },
};
