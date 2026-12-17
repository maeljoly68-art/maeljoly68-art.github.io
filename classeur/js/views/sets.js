// Extensions : celles que vous complétez, puis toutes les extensions par série.

import { html, icon, fmtInt, norm, debounce, plural } from "../util.js";
import { state, setsProgress } from "../store.js";
import { seriesWithSets, setLogo } from "../api.js";
import { loadingBlock, errorBlock } from "../ui.js";

const ui = { q: "" };
let data = null;        // { lang, series }
let loading = null;
let error = null;

/** « 165 cartes + 42 secrètes » ; les extensions promo n'ont pas de numérotation officielle. */
function countText(cc) {
  const off = cc?.official || 0, tot = cc?.total || 0;
  if (off) return `${fmtInt(off)} carte${off > 1 ? "s" : ""}${tot > off ? ` + ${fmtInt(tot - off)} secrète${tot - off > 1 ? "s" : ""}` : ""}`;
  return tot ? `${fmtInt(tot)} carte${tot > 1 ? "s" : ""}` : "";
}

function load(force = false) {
  const lang = state.settings.lang;
  if (!force && data?.lang === lang) return Promise.resolve(data);
  if (loading) return loading;
  error = null;
  loading = seriesWithSets(lang)
    .then((series) => { data = { lang, series }; return data; })
    .catch((e) => { error = e; throw e; })
    .finally(() => { loading = null; });
  return loading;
}

function setCard(s, progress) {
  const den = progress?.official || s.cardCount?.official || s.cardCount?.total;
  const have = progress ? (progress.ownedOfficial.size || progress.owned.size) : 0;
  return html`<a class="set-card" href="#/extensions/${encodeURIComponent(s.id)}">
    <span class="set-logo">${s.logo ? html`<img src="${setLogo(s.logo)}" alt="" loading="lazy" decoding="async" width="72" height="44" data-fallback="${html`<span class="code">${String(s.id).toUpperCase()}</span>`.toString()}">` : html`<span class="code">${String(s.id).toUpperCase()}</span>`}</span>
    <span>
      <span class="set-name">${s.name}</span>
      <span class="set-meta">${progress ? `${fmtInt(have)} / ${fmtInt(den || 0)} cartes` : countText(s.cardCount)}</span>
      ${progress && den ? html`<progress class="meter" max="${den}" value="${Math.min(have, den)}" aria-label="Progression ${s.name}"></progress>` : ""}
    </span>
  </a>`;
}

function seriesHTML() {
  if (error) return errorBlock(error, "retry");
  if (!data) return loadingBlock("Chargement des extensions…");
  const q = norm(ui.q);
  const progress = new Map(setsProgress().map((p) => [p.setId, p]));
  const groups = data.series
    .map((se) => ({ ...se, sets: q ? se.sets.filter((s) => norm(`${s.name} ${s.id} ${se.name}`).includes(q)) : se.sets }))
    .filter((se) => se.sets.length);
  if (!groups.length) return html`<p class="muted">Aucune extension ne correspond à « ${ui.q} ».</p>`;
  return groups.map((se, i) => html`<details class="serie" ${q || i < 2 ? "open" : ""}>
    <summary><span>${se.name} <small>${plural(se.sets.length, "extension", "extensions")}</small></span>${icon("chevron-down")}</summary>
    <div class="set-grid">${se.sets.map((s) => setCard(s, progress.get(s.id)))}</div>
  </details>`);
}

export default {
  id: "extensions",
  title: "Extensions",

  render() {
    const mine = setsProgress();
    return html`
      <header class="vh">
        <div><h1 tabindex="-1">Extensions</h1><p class="vh-sub">Ouvrez une extension en pages de classeur : chaque pochette vide est une carte qui vous manque.</p></div>
      </header>
      ${mine.length ? html`<section aria-labelledby="h-mine">
        <div class="block-head"><h2 id="h-mine">Vos extensions</h2></div>
        <div class="set-grid">${mine.map((p) => setCard({ id: p.setId, name: p.setName, logo: findLogo(p.setId), cardCount: { official: p.official, total: p.total } }, p))}</div>
      </section>` : ""}
      <section class="block" aria-labelledby="h-all">
        <div class="block-head"><h2 id="h-all">Toutes les extensions</h2></div>
        <div class="toolbar">
          <div class="field grow">
            <label for="x-q" class="visually-hidden">Chercher une extension</label>
            <div class="input-search">${icon("search")}<input id="x-q" class="input" type="search" value="${ui.q}" placeholder="151, Évolutions Prismatiques, Set de base…" autocomplete="off" data-input="q"></div>
          </div>
        </div>
        <div data-series>${seriesHTML()}</div>
      </section>`;
  },

  mount(root, params, ctx) {
    if (!data || data.lang !== state.settings.lang) {
      load().then(() => ctx.rerender()).catch(() => ctx.rerender());
    }
  },

  onStore(root, ctx, detail) {
    if (detail?.type === "settings" && detail.patch?.lang) { data = null; ctx.rerender(); return; }
    ctx.rerender();
  },

  input: { q: debounce((el, root) => { ui.q = el.value; paint(root); }, 150) },
  actions: {
    retry(el, ev, ctx) { error = null; ctx.rerender(); load(true).then(() => ctx.rerender()).catch(() => ctx.rerender()); },
  },
};

function paint(root) {
  const box = root.querySelector("[data-series]");
  if (box) box.innerHTML = html`${seriesHTML()}`.toString();
}

function findLogo(setId) {
  if (!data) return null;
  for (const se of data.series) for (const s of se.sets) if (s.id === setId) return s.logo;
  return null;
}
