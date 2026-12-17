// Outils communs : gabarits HTML échappés, formats français, petites aides.

class Safe {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

const part = (v) => {
  if (v == null || v === false) return "";
  if (v instanceof Safe) return v.s;
  if (Array.isArray(v)) return v.map(part).join("");
  return esc(v);
};

/** Gabarit : toute valeur interpolée est échappée, sauf ce qui vient déjà d'un gabarit ou de raw(). */
export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += part(values[i]) + strings[i + 1];
  return new Safe(out);
}
export const raw = (s) => new Safe(String(s ?? ""));
export const join = (list, sep = "") => new Safe(list.map(part).join(part(sep)));

export const icon = (name, cls = "") => raw(`<svg class="i ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`);

// ———————————— Formats

const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const eur0 = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const usd = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD" });
const int = new Intl.NumberFormat("fr-FR");
const pct = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 0 });
const dShort = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const dDay = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const dMonth = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit" });

const isNum = (n) => typeof n === "number" && Number.isFinite(n);
// Intl sépare les milliers par une espace fine (U+202F) absente de Mona Sans : on prend l'espace insécable.
const nb = (s) => s.replace(/\u202f/g, "\u00a0");
export const fmtEUR = (n) => (isNum(n) ? nb(eur.format(n)) : "—");
export const fmtEUR0 = (n) => (isNum(n) ? nb(eur0.format(n)) : "—");
export const fmtUSD = (n) => (isNum(n) ? nb(usd.format(n)) : "—");
export const fmtInt = (n) => nb(int.format(n || 0));
export const fmtPct = (n) => (isNum(n) ? nb(pct.format(n)) : "—");
/** Montant signé avec un vrai signe moins. */
export const fmtSigned = (n) => (!isNum(n) ? "—" : (n > 0 ? "+" : n < 0 ? "−" : "") + nb(eur.format(Math.abs(n))));
export const fmtSignedPct = (n) => (!isNum(n) ? "" : (n > 0 ? "+" : n < 0 ? "−" : "") + nb(pct.format(Math.abs(n))));
export const deltaClass = (n) => (!isNum(n) || Math.abs(n) < 0.005 ? "delta-zero" : n > 0 ? "delta-pos" : "delta-neg");

const toDate = (iso) => (iso instanceof Date ? iso : new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso));
export const fmtDate = (iso) => (iso ? dShort.format(toDate(iso)) : "—");
export const fmtDay = (iso) => dDay.format(toDate(iso));
export const fmtMonth = (iso) => dMonth.format(toDate(iso));

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Lit un nombre saisi à la française (« 12,50 », « 1 200 »). */
export function parseNum(v) {
  if (v == null) return null;
  const s = String(v).replace(/[\s\u00a0\u202f€$]/g, "").replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
/** Valeur d'un nombre pour un champ de saisie. */
export const numInput = (n) => (isNum(n) ? String(Math.round(n * 100) / 100).replace(".", ",") : "");

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export function debounce(fn, ms = 250) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

/** Exécute des tâches asynchrones avec une concurrence limitée. */
export async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let i = 0;
  const run = async () => {
    while (i < items.length) {
      const k = i++;
      try { results[k] = await worker(items[k], k); } catch (e) { results[k] = e; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

export const norm = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Compare deux numéros de carte (« 4 », « 004 », « TG05 », « SV001 »). */
export function cmpLocalId(a, b) {
  return String(a ?? "").localeCompare(String(b ?? ""), "fr", { numeric: true, sensitivity: "base" });
}

export const plural = (n, one, many) => `${fmtInt(n)} ${n > 1 ? many : one}`;
