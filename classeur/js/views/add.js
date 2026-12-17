// Ajouter : chercher une carte par nom, par numéro (« 136/189 ») ou parcourir une extension.

import { html, icon, norm, debounce, plural, cmpLocalId } from "../util.js";
import { state, ownedCopies } from "../store.js";
import { api, setIndex, setIdOf, searchByNumber, sortSetCards, withEnglishImages, isDigitalSet, LANGS } from "../api.js";
import { cardImage, loadingBlock, errorBlock } from "../ui.js";
import { openCardAdd, openSealedEditor } from "../editor.js";

const PER_PAGE = 36;
const ui = { q: "", set: "", lang: "", page: 1, results: [], more: false, loading: false, error: null, searched: false, shown: 72 };
let sets = null;          // { lang, list, index }
let token = 0;

const lang = () => ui.lang || state.settings.lang;

async function loadSets() {
  const l = lang();
  if (sets?.lang === l) return sets;
  const index = await setIndex(l);
  sets = { lang: l, index, list: [...index.values()].reverse() };
  return sets;
}

function tile(c) {
  const q = ownedCopies(c.id).reduce((n, i) => n + (i.qty || 1), 0);
  const sid = setIdOf(c.id, sets?.index);
  const s = sets?.index?.get(sid);
  return html`<button type="button" class="tile" data-action="pick" data-id="${c.id}">
    <span class="tile-img">${cardImage(c.image, "", { name: c.name, num: c.localId })}${q ? html`<span class="badge" aria-hidden="true">×${q}</span>` : ""}</span>
    <span class="tile-label">
      <span class="tile-name">${c.name}</span>
      <span class="tile-meta"><span>${s?.name || sid.toUpperCase()}</span><span>${c.localId}${s?.cardCount?.official ? `/${s.cardCount.official}` : ""}</span></span>
      ${q ? html`<span class="visually-hidden">, déjà ${q} dans la collection</span>` : ""}
    </span>
  </button>`;
}

function resultsHTML() {
  if (ui.error) return errorBlock(ui.error, "search");
  if (ui.loading && !ui.results.length) return loadingBlock("Recherche…");
  if (!ui.searched) {
    return html`<div class="note">${icon("info")}<div>
      <p>Tapez un nom (« Dracaufeu », « Pikachu ex ») ou le numéro imprimé en bas à gauche de la carte (« 136/189 »).</p>
      <p>Choisissez une extension pour voir toutes ses cartes et filtrer par nom ou numéro.</p>
    </div></div>`;
  }
  if (!ui.results.length) {
    return html`<p class="muted">Aucune carte trouvée${ui.q ? html` pour « ${ui.q} »` : ""}. Vérifiez l’orthographe, ou changez la langue des cartes : un nom français ne se trouve qu’en français.</p>`;
  }
  const list = ui.set ? ui.results.slice(0, ui.shown) : ui.results;
  const more = ui.set ? ui.results.length > ui.shown : ui.more;
  return html`<p class="summary">${plural(ui.results.length, "carte", "cartes")}${ui.more && !ui.set ? " et plus" : ""}</p>
    <div class="tiles">${list.map(tile)}</div>
    ${more ? html`<div class="more-row"><button type="button" class="btn btn-ghost" data-action="more" ${ui.loading ? "disabled" : ""}>${ui.loading ? "Chargement…" : "Afficher plus"}</button></div>` : ""}`;
}

async function search(root, { append = false } = {}) {
  const my = ++token;
  const q = ui.q.trim();
  const l = lang();
  ui.error = null;
  if (!q && !ui.set) { ui.searched = false; ui.results = []; paint(root); return; }
  const num = q.match(/^([a-z]*\d+[a-z]*)\s*\/\s*([a-z]*\d+)$/i);
  if (!ui.set && !num && q.length < 2) return;
  ui.loading = true;
  if (!append) { ui.page = 1; ui.shown = 72; }
  paint(root);
  try {
    await loadSets().catch(() => null);
    let results;
    let more = false;
    if (ui.set) {
      const set = await api.getSet(l, ui.set);
      let cards = sortSetCards(set?.cards || []);
      if (q) {
        const nq = norm(q);
        const n = num ? num[1].replace(/^0+(?=\d)/, "") : nq.replace(/^0+(?=\d)/, "");
        cards = cards.filter((c) => norm(c.name).includes(nq) || String(c.localId).replace(/^0+(?=\d)/, "").toLowerCase() === n);
      }
      results = cards;
    } else if (num) {
      const total = parseInt(num[2].replace(/\D/g, ""), 10);
      results = await searchByNumber(l, num[1], total);
      if (!results.length && /^0+\d/.test(num[1])) results = await searchByNumber(l, num[1].replace(/^0+/, ""), total);
    } else {
      const page = append ? ui.page + 1 : 1;
      const r = await api.searchCards(l, q, page, PER_PAGE);
      more = (r || []).length === PER_PAGE;
      const fresh = (r || []).filter((c) => !isDigitalSet(setIdOf(c.id, sets?.index)));
      results = append ? [...ui.results, ...fresh] : fresh;
      if (append) ui.page = page;
      // Les plus récentes d'abord : l'id commence par l'extension, l'ordre de l'API suit la base
      if (!append && sets?.index) {
        const order = new Map([...sets.index.keys()].map((k, i) => [k, i]));
        results.sort((a, b) => (order.get(setIdOf(b.id, sets.index)) ?? -1) - (order.get(setIdOf(a.id, sets.index)) ?? -1) || cmpLocalId(a.localId, b.localId));
      }
    }
    results = await withEnglishImages(l, results);
    if (my !== token) return;
    ui.results = results;
    ui.more = more;
    ui.searched = true;
  } catch (err) {
    if (my !== token) return;
    ui.error = err;
  } finally {
    if (my === token) { ui.loading = false; paint(root); }
  }
}

function paint(root) {
  const box = root.querySelector("[data-results]");
  if (box) box.innerHTML = resultsHTML().toString();
}

const searchSoon = debounce((root) => search(root), 380);

export default {
  id: "ajouter",
  title: "Ajouter",

  render() {
    const l = lang();
    const setList = sets?.lang === l ? sets.list : [];
    return html`
      <header class="vh">
        <div><h1 tabindex="-1">Ajouter une carte</h1><p class="vh-sub">Données et images : TCGdex. Les cotes Cardmarket suivent automatiquement.</p></div>
        <div class="vh-actions"><button type="button" class="btn btn-ghost" data-action="sealed">${icon("package")}Produit scellé</button></div>
      </header>
      <form class="add-search" data-form="search" role="search">
        <div class="field">
          <label for="a-q">Nom ou numéro de la carte</label>
          <div class="input-search">${icon("search")}<input id="a-q" class="input" type="search" name="q" value="${ui.q}" placeholder="Dracaufeu, 136/189…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" data-input="q"></div>
        </div>
        <div class="field">
          <label for="a-set">Extension</label>
          <select id="a-set" class="input" data-change="set">
            <option value="">Toutes</option>
            ${ui.set && !setList.some((s) => s.id === ui.set) ? html`<option value="${ui.set}" selected>${ui.set}</option>` : ""}
            ${setList.map((s) => html`<option value="${s.id}" ${ui.set === s.id ? "selected" : ""}>${s.name}</option>`)}
          </select>
        </div>
        <div class="field">
          <label for="a-lang">Langue</label>
          <select id="a-lang" class="input" data-change="lang">${LANGS.map(([k, n]) => html`<option value="${k}" ${l === k ? "selected" : ""} lang="${k}">${k.toUpperCase()} · ${n}</option>`)}</select>
        </div>
      </form>
      <div data-results aria-live="polite" aria-busy="${ui.loading}">${resultsHTML()}</div>`;
  },

  mount(root, params, ctx) {
    if (params.extension && params.extension !== ui.set) { ui.set = params.extension; search(root); }
    if (params.q && params.q !== ui.q) {
      ui.q = params.q;
      const input = root.querySelector("#a-q");
      if (input) input.value = ui.q;
      search(root);
    }
    if (sets?.lang !== lang()) loadSets().then(() => ctx.rerender()).catch(() => {});
  },

  onStore(root, ctx, detail) {
    if (detail?.type === "settings") { ctx.rerender(); return; }
    paint(root); // badges « déjà possédée »
  },

  submit: {
    search(form, root) { search(root); },
  },
  input: {
    q(el, root) { ui.q = el.value; searchSoon(root); },
  },
  change: {
    set(el, root) { ui.set = el.value; search(root); },
    lang(el, root, ctx) { ui.lang = el.value; sets = null; ui.set = ""; ui.results = []; ui.searched = false; ctx.rerender(); search(root); },
  },
  actions: {
    pick(el) {
      const c = ui.results.find((r) => r.id === el.dataset.id);
      if (c) openCardAdd(c, { lang: lang() });
    },
    more(el, ev, ctx) {
      if (ui.set) { ui.shown += 72; paint(ctx.root); return; }
      search(ctx.root, { append: true });
    },
    search(el, ev, ctx) { search(ctx.root); },
    sealed() { openSealedEditor(); },
  },
};
