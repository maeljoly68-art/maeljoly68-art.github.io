// Client de l'API publique TCGdex (https://tcgdex.dev) — CORS ouvert, sans clé.
// Réponses mises en cache dans IndexedDB : l'application reste utilisable hors ligne
// avec ce qu'elle a déjà vu, et ménage le service (la documentation demande un cache local).

import { db } from "./db.js";
import { pool, cmpLocalId } from "./util.js";

const BASE = "https://api.tcgdex.net/v2";
const H = 3600 * 1000;
const memo = new Map();

export class ApiError extends Error {
  constructor(message, { status = 0, offline = false } = {}) {
    super(message);
    this.status = status;
    this.offline = offline;
  }
}

/**
 * GET avec cache. ttl en ms. force : ignore le cache frais (mais le garde en secours).
 * Renvoie null pour une ressource introuvable (404).
 */
async function get(path, { ttl = 24 * H, force = false } = {}) {
  const key = path;
  const now = Date.now();
  if (!force && memo.has(key)) {
    const m = memo.get(key);
    if (now - m.at < ttl) return m.data;
  }
  let cached;
  try { cached = await db.cacheGet(key); } catch { cached = undefined; }
  if (!force && cached && now - cached.at < ttl) {
    memo.set(key, cached);
    return cached.data;
  }
  try {
    const res = await fetch(BASE + path, { headers: { Accept: "application/json" } });
    if (res.status === 404) {
      const entry = { at: now, data: null };
      memo.set(key, entry);
      return null;
    }
    if (!res.ok) throw new ApiError(`Le service de cartes a répondu ${res.status}.`, { status: res.status });
    const data = await res.json();
    const entry = { at: now, data };
    memo.set(key, entry);
    db.cacheSet(key, entry).catch(() => {});
    return data;
  } catch (err) {
    if (cached) return cached.data; // secours : donnée ancienne plutôt que rien
    if (err instanceof ApiError) throw err;
    throw new ApiError(
      navigator.onLine === false
        ? "Vous êtes hors ligne et cette donnée n’a pas encore été enregistrée sur l’appareil."
        : "Impossible de joindre le service de cartes (TCGdex). Réessayez dans un instant.",
      { offline: true },
    );
  }
}

const q = (params) => {
  const parts = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    parts.push(`${encodeURIComponent(k).replace(/%3A/gi, ":")}=${encodeURIComponent(v)}`);
  }
  return parts.length ? "?" + parts.join("&") : "";
};

export const LANGS = [
  ["fr", "Français"], ["en", "English"], ["ja", "日本語"], ["de", "Deutsch"], ["it", "Italiano"],
  ["es", "Español"], ["pt-br", "Português (Brasil)"], ["nl", "Nederlands"], ["pl", "Polski"],
  ["zh-tw", "中文（繁體）"], ["ko", "한국어"], ["id", "Bahasa Indonesia"], ["th", "ไทย"],
];

export const api = {
  /** Recherche par nom (contient, insensible à la casse). */
  searchCards(lang, name, page = 1, perPage = 36) {
    return get(`/${lang}/cards${q({ name, "pagination:page": page, "pagination:itemsPerPage": perPage })}`, { ttl: 12 * H });
  },
  getCard(lang, id, opts = {}) {
    return get(`/${lang}/cards/${encodeURIComponent(id)}`, { ttl: 12 * H, ...opts });
  },
  getCardInSet(lang, setId, localId) {
    return get(`/${lang}/sets/${encodeURIComponent(setId)}/${encodeURIComponent(localId)}`, { ttl: 12 * H });
  },
  listSets(lang) {
    return get(`/${lang}/sets`, { ttl: 72 * H });
  },
  getSet(lang, id) {
    return get(`/${lang}/sets/${encodeURIComponent(id)}`, { ttl: 72 * H });
  },
  listSeries(lang) {
    return get(`/${lang}/series`, { ttl: 72 * H });
  },
  getSerie(lang, id) {
    return get(`/${lang}/series/${encodeURIComponent(id)}`, { ttl: 72 * H });
  },
};

// ———————————— Images
// Cartes : {image}/{low|high}.webp ; logos et symboles : {logo}.webp (documentation TCGdex).
export const cardImg = (image, quality = "low") => (image ? `${image}/${quality}.webp` : "");
export const setLogo = (logo) => (logo ? `${logo}.webp` : "");

// ———————————— Index des extensions (id → infos), utile pour nommer une carte à partir de son id

/** Extensions de Pokémon TCG Pocket (jeu numérique) : ids en capitales, « A1 », « B2a », « P-A ». */
export const isDigitalSet = (id) => /^(?:[A-Z]\d+[a-z]?|P-[A-Z])$/.test(String(id || ""));

const setIndexes = new Map(); // langue → Promise<Map(id → extension)>
export function setIndex(lang) {
  if (!setIndexes.has(lang)) {
    setIndexes.set(lang, api.listSets(lang).then((sets) => {
      const map = new Map();
      for (const s of sets || []) if (!isDigitalSet(s.id)) map.set(s.id, s);
      return map;
    }).catch((e) => { setIndexes.delete(lang); throw e; }));
  }
  return setIndexes.get(lang);
}

/**
 * Beaucoup de cartes n'ont pas d'image dans les autres langues que l'anglais.
 * L'adresse de l'image anglaise se déduit de celle du logo de l'extension :
 * « …/en/sm/sm7.5/logo » → « …/en/sm/sm7.5/3 ». Une seule requête, en cache.
 */
export async function withEnglishImages(lang, cards) {
  if (lang === "en" || !cards.some((c) => !c.image)) return cards;
  const en = await setIndex("en").catch(() => null);
  if (!en) return cards;
  return cards.map((c) => {
    if (c.image) return c;
    const logo = en.get(setIdOf(c.id, en))?.logo;
    return logo && /\/logo$/.test(logo) ? { ...c, image: `${logo.slice(0, -5)}/${c.localId}` } : c;
  });
}

/** Retrouve l'extension d'une carte depuis son id (« swsh3-136 » → « swsh3 »). */
export function setIdOf(cardId, index) {
  const id = String(cardId);
  if (index) {
    let best = "";
    for (const sid of index.keys()) if (id.startsWith(sid + "-") && sid.length > best.length) best = sid;
    if (best) return best;
  }
  const k = id.lastIndexOf("-");
  return k > 0 ? id.slice(0, k) : id;
}

/**
 * Recherche « 136/189 » : extensions dont le nombre officiel de cartes vaut 189, puis la carte n° 136 de chacune.
 */
export async function searchByNumber(lang, localId, total, onlySetId) {
  const index = await setIndex(lang);
  let sets = [...index.values()].filter((s) => s.cardCount?.official === total);
  if (onlySetId) sets = sets.filter((s) => s.id === onlySetId);
  sets = sets.slice(-8);
  const found = await pool(sets, 4, (s) => api.getCardInSet(lang, s.id, localId));
  return found.filter((c) => c && !(c instanceof Error) && c.id).map((c) => ({ id: c.id, localId: c.localId, name: c.name, image: c.image }));
}

/** Extensions groupées par série, de la plus récente à la plus ancienne. */
export async function seriesWithSets(lang) {
  const series = await api.listSeries(lang);
  const details = await pool(series || [], 5, (s) => api.getSerie(lang, s.id));
  const out = [];
  (series || []).forEach((s, i) => {
    if (s.id === "tcgp") return; // Pokémon TCG Pocket : cartes numériques, hors sujet ici
    const d = details[i];
    const sets = d && !(d instanceof Error) && Array.isArray(d.sets) ? d.sets.filter((x) => !isDigitalSet(x.id)) : [];
    out.push({ id: s.id, name: s.name, logo: s.logo, sets: [...sets].reverse(), releaseDate: d?.releaseDate });
  });
  return out.reverse();
}

export function sortSetCards(cards) {
  return [...(cards || [])].sort((a, b) => cmpLocalId(a.localId, b.localId));
}

// ———————————— Cotes
// pricing.cardmarket (EUR) : avg, low, trend, avg1, avg7, avg30 et les mêmes suffixés « -holo » (version reverse/foil).
// pricing.tcgplayer (USD) : { normal | reverse | holo | … : { lowPrice, midPrice, highPrice, marketPrice } }.

export const PRICE_FIELDS = [
  ["trend", "Tendance"],
  ["avg30", "Moyenne 30 jours"],
  ["avg7", "Moyenne 7 jours"],
  ["avg", "Prix de vente moyen"],
  ["low", "Prix le plus bas"],
];

const finite = (n) => typeof n === "number" && Number.isFinite(n) && n > 0;

/** Cote Cardmarket d'une carte pour une variante, en EUR, ou null. */
export function cardmarketPrice(pricing, variant, field = "trend") {
  const cm = pricing?.cardmarket;
  if (!cm) return null;
  const suffix = variant === "reverse" ? "-holo" : "";
  const order = [field, "trend", "avg30", "avg7", "avg"];
  for (const f of order) {
    const v = cm[f + suffix];
    if (finite(v)) return { value: v, field: f, updated: cm.updated || null, productId: cm.idProduct || null };
  }
  return null;
}

/** Cote TCGplayer (USD), à titre indicatif. */
export function tcgplayerPrice(pricing, variant) {
  const tp = pricing?.tcgplayer;
  if (!tp) return null;
  const keys = {
    normal: ["normal", "unlimited", "unlimited-normal"],
    reverse: ["reverse", "reverse-holofoil", "reverseHolofoil"],
    holo: ["holo", "holofoil", "unlimited-holofoil"],
    firstEdition: ["1st-edition", "1stEdition", "1st-edition-holofoil", "1stEditionHolofoil", "1st-edition-normal"],
  }[variant] || [variant];
  for (const k of keys) {
    const p = tp[k];
    if (p && (finite(p.marketPrice) || finite(p.midPrice))) {
      return { value: finite(p.marketPrice) ? p.marketPrice : p.midPrice, low: p.lowPrice, high: p.highPrice, productId: p.productId || null, updated: tp.updated || null };
    }
  }
  return null;
}

/** Variantes disponibles pour une carte (champ variants de TCGdex). */
export function variantsOf(card) {
  const v = card?.variants || {};
  const list = [];
  if (v.normal) list.push("normal");
  if (v.holo) list.push("holo");
  if (v.reverse) list.push("reverse");
  if (v.firstEdition) list.push("firstEdition");
  if (v.wPromo) list.push("wPromo");
  return list.length ? list : ["normal"];
}
