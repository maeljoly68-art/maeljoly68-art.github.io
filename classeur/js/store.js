// État de l'application : collection, réglages, historique de valeur.

import { db } from "./db.js";
import { api, cardmarketPrice, tcgplayerPrice } from "./api.js";
import { todayISO, uid, pool, debounce } from "./util.js";

const DEFAULT_SETTINGS = {
  lang: "fr",              // langue des données de cartes (TCGdex)
  priceField: "trend",     // cote Cardmarket de référence
  theme: "system",
  cardsView: "grid",
  lastPriceRefresh: null,
};

export const state = {
  items: [],
  settings: { ...DEFAULT_SETTINGS },
  history: [],             // [{ d: "2026-12-17", v: valeur, c: coût }]
  ready: false,
  refreshing: false,
};

const bus = new EventTarget();
export const onChange = (fn) => bus.addEventListener("change", (e) => fn(e.detail));
const emit = (detail = {}) => bus.dispatchEvent(new CustomEvent("change", { detail }));

export const CONDITIONS = [
  ["MT", "Mint", "neuve"],
  ["NM", "Near Mint", "quasi neuve"],
  ["EX", "Excellent", "excellente"],
  ["GD", "Good", "bon état"],
  ["LP", "Light Played", "légèrement jouée"],
  ["PL", "Played", "jouée"],
  ["PO", "Poor", "abîmée"],
];
export const VARIANTS = {
  normal: "Normale",
  holo: "Holo",
  reverse: "Reverse",
  firstEdition: "1re édition",
  wPromo: "Promo W",
};
export const CARD_LANGS = ["FR", "EN", "JA", "DE", "IT", "ES", "PT", "NL", "PL", "KO", "ZH", "ID", "TH"];
export const GRADERS = ["PSA", "CGC", "BGS", "PCA", "SGC", "Collect Aura", "Autre"];
export const SEALED_TYPES = [
  ["booster", "Booster"],
  ["display", "Display (boîte de boosters)"],
  ["etb", "Coffret Dresseur d’Élite (ETB)"],
  ["bundle", "Bundle / lot de boosters"],
  ["coffret", "Coffret collection"],
  ["upc", "Coffret Ultra-Premium"],
  ["tin", "Pokébox / Tin"],
  ["minitin", "Mini-tin"],
  ["blister", "Blister / Tripack"],
  ["deck", "Deck"],
  ["autre", "Autre"],
];
export const sealedTypeLabel = (t) => (SEALED_TYPES.find(([k]) => k === t) || [, "Autre"])[1];
export const CARD_STATUSES = [["owned", "Possédées"], ["wanted", "Recherchées"], ["sold", "Vendues"]];
export const SEALED_STATUSES = [["owned", "En stock"], ["opened", "Ouverts"], ["sold", "Vendus"], ["wanted", "Recherchés"]];
export const langToCardLang = (l) => ({ fr: "FR", en: "EN", ja: "JA", de: "DE", it: "IT", es: "ES", "pt-br": "PT", nl: "NL", pl: "PL", ko: "KO", "zh-tw": "ZH", id: "ID", th: "TH" }[l] || "FR");

// ———————————— Chargement

export async function load() {
  const [items, settings, history] = await Promise.all([db.allItems(), db.get("settings"), db.get("history")]);
  state.items = (items || []).map(migrate);
  state.settings = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  state.history = Array.isArray(history) ? history : [];
  state.ready = true;
  await snapshot();
  emit({ type: "load" });
}

function migrate(item) {
  return { qty: 1, status: "owned", ...item };
}

// ———————————— Valeurs

export const unitValue = (it) => (isNum(it.manualValue) ? it.manualValue : isNum(it.market?.value) ? it.market.value : null);
export const totalValue = (it) => { const u = unitValue(it); return u == null ? null : u * (it.qty || 1); };
export const totalCost = (it) => (isNum(it.buyPrice) ? it.buyPrice * (it.qty || 1) : null);
function isNum(n) { return typeof n === "number" && Number.isFinite(n); }

export function totals(items = state.items) {
  const t = {
    value: 0, cost: 0, pnl: 0, pnlBase: 0, cardsValue: 0, sealedValue: 0,
    cards: 0, uniqueCards: 0, sealed: 0, unvalued: 0, noCost: 0,
    realized: 0, soldCount: 0, wanted: 0,
  };
  const unique = new Set();
  for (const it of items) {
    if (it.status === "sold") {
      t.soldCount += it.qty || 1;
      if (isNum(it.soldPrice) && isNum(it.buyPrice)) t.realized += (it.soldPrice - it.buyPrice) * (it.qty || 1);
      continue;
    }
    if (it.status === "wanted") { t.wanted++; continue; }
    if (it.status !== "owned") continue;
    const v = totalValue(it);
    const c = totalCost(it);
    if (v == null) t.unvalued++; else t.value += v;
    if (c == null) t.noCost++; else t.cost += c;
    if (v != null && c != null) { t.pnl += v - c; t.pnlBase += c; }
    if (it.kind === "card") {
      t.cards += it.qty || 1;
      unique.add(it.cardId || it.id);
      if (v != null) t.cardsValue += v;
    } else {
      t.sealed += it.qty || 1;
      if (v != null) t.sealedValue += v;
    }
  }
  t.uniqueCards = unique.size;
  return t;
}

// ———————————— Historique : un point par jour

export async function snapshot() {
  const t = totals();
  const d = todayISO();
  const point = { d, v: round2(t.value), c: round2(t.cost) };
  const last = state.history[state.history.length - 1];
  if (last && last.d === d) {
    if (last.v === point.v && last.c === point.c) return;
    state.history[state.history.length - 1] = point;
  } else {
    if (!state.items.length && !state.history.length) return; // rien à tracer tant que la collection est vide
    state.history.push(point);
  }
  if (state.history.length > 2000) state.history.splice(0, state.history.length - 2000);
  await db.set("history", state.history);
}
const round2 = (n) => Math.round(n * 100) / 100;
const snapshotSoon = debounce(() => snapshot().then(() => emit({ type: "history" })), 600);

// ———————————— Écritures

let persistAsked = false;
async function askPersist() {
  if (persistAsked) return;
  persistAsked = true;
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* facultatif */ }
}

export async function saveItem(item) {
  const now = new Date().toISOString();
  const it = { ...item, id: item.id || uid(), updatedAt: now, createdAt: item.createdAt || now };
  const k = state.items.findIndex((x) => x.id === it.id);
  if (k >= 0) state.items[k] = it; else state.items.push(it);
  await db.putItem(it);
  askPersist();
  emit({ type: "item", id: it.id });
  snapshotSoon();
  return it;
}

export async function removeItem(id) {
  state.items = state.items.filter((x) => x.id !== id);
  await db.deleteItem(id);
  emit({ type: "item", id });
  snapshotSoon();
}

export async function setSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  await db.set("settings", state.settings);
  emit({ type: "settings", patch });
}

/** Fusionne des objets importés (même id = remplacé). */
export async function importItems(items, history) {
  const byId = new Map(state.items.map((x) => [x.id, x]));
  let added = 0, replaced = 0;
  for (const raw of items) {
    if (!raw || typeof raw !== "object" || (raw.kind !== "card" && raw.kind !== "sealed")) continue;
    const it = migrate({ ...raw, id: raw.id || uid() });
    if (byId.has(it.id)) replaced++; else added++;
    byId.set(it.id, it);
  }
  state.items = [...byId.values()];
  await db.putItems(state.items);
  if (Array.isArray(history) && history.length) {
    const map = new Map(state.history.map((p) => [p.d, p]));
    for (const p of history) if (p && /^\d{4}-\d{2}-\d{2}$/.test(p.d) && isNum(p.v)) map.set(p.d, { d: p.d, v: p.v, c: isNum(p.c) ? p.c : 0 });
    state.history = [...map.values()].sort((a, b) => a.d.localeCompare(b.d));
    await db.set("history", state.history);
  }
  await snapshot();
  emit({ type: "import" });
  return { added, replaced };
}

export async function wipeAll() {
  await Promise.all([db.clearItems(), db.clearKv(), db.clearCache()]);
  state.items = [];
  state.history = [];
  state.settings = { ...DEFAULT_SETTINGS };
  emit({ type: "wipe" });
}

// ———————————— Cotes

/** Applique une carte TCGdex (avec pricing) à un objet de la collection. */
export function applyPricing(item, card, field = state.settings.priceField) {
  const cm = cardmarketPrice(card?.pricing, item.variant, field);
  const tp = tcgplayerPrice(card?.pricing, item.variant);
  return {
    ...item,
    market: cm ? { value: cm.value, field: cm.field, updated: cm.updated, productId: cm.productId, fetchedAt: new Date().toISOString(), source: "cardmarket" }
               : { value: null, fetchedAt: new Date().toISOString(), source: "cardmarket" },
    usd: tp ? { value: tp.value, productId: tp.productId, updated: tp.updated } : null,
  };
}

/**
 * Met à jour les cotes de toutes les cartes possédées ou recherchées.
 * force : interroge le service même si la réponse en cache est récente.
 */
export async function refreshPrices({ force = false, onProgress } = {}) {
  if (state.refreshing) return null;
  const targets = state.items.filter((i) => i.kind === "card" && i.cardId && (i.status === "owned" || i.status === "wanted"));
  if (!targets.length) return { updated: 0, missing: 0, failed: 0 };
  state.refreshing = true;
  emit({ type: "refreshing" });
  const groups = new Map();
  for (const it of targets) {
    const key = `${it.apiLang || state.settings.lang}|${it.cardId}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  }
  const keys = [...groups.keys()];
  let done = 0, updated = 0, missing = 0, failed = 0;
  const changed = [];
  try {
    await pool(keys, 4, async (key) => {
      const [lang, id] = key.split("|");
      try {
        const card = await api.getCard(lang, id, { force });
        for (const it of groups.get(key)) {
          const next = applyPricing(it, card);
          if (next.market?.value == null) missing++; else updated++;
          changed.push(next);
        }
      } catch {
        failed += groups.get(key).length;
      } finally {
        done++;
        onProgress?.(done, keys.length);
      }
    });
    if (changed.length) {
      const byId = new Map(changed.map((x) => [x.id, x]));
      state.items = state.items.map((x) => byId.get(x.id) || x);
      await db.putItems(changed);
    }
    if (failed < targets.length) await setSettings({ lastPriceRefresh: new Date().toISOString() });
    await snapshot();
  } finally {
    state.refreshing = false;
    emit({ type: "prices" });
  }
  return { updated, missing, failed };
}

// ———————————— Requêtes pratiques

export const ownedCopies = (cardId) => state.items.filter((i) => i.kind === "card" && i.cardId === cardId && i.status === "owned");

/** Progression par extension, à partir des cartes possédées. */
export function setsProgress() {
  const map = new Map();
  for (const it of state.items) {
    if (it.kind !== "card" || it.status !== "owned" || !it.setId) continue;
    let s = map.get(it.setId);
    if (!s) {
      s = { setId: it.setId, setName: it.setName || it.setId, official: it.setOfficial || null, total: it.setTotal || null, owned: new Set(), ownedOfficial: new Set(), value: 0, lang: it.apiLang };
      map.set(it.setId, s);
    }
    s.owned.add(it.cardId);
    const n = parseInt(it.localId, 10);
    if (s.official && Number.isFinite(n) && String(n) === String(it.localId).replace(/^0+(?=\d)/, "") && n <= s.official) s.ownedOfficial.add(it.cardId);
    s.value += totalValue(it) || 0;
  }
  return [...map.values()].sort((a, b) => b.owned.size - a.owned.size);
}
