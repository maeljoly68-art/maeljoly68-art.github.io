// Sauvegarde et export : JSON complet (réimportable) et CSV pour un tableur.

import { state, importItems, unitValue, totalValue, sealedTypeLabel, VARIANTS } from "./store.js";
import { todayISO } from "./util.js";

function download(name, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function exportJSON() {
  const data = {
    app: "classeur",
    format: 1,
    exportedAt: new Date().toISOString(),
    items: state.items,
    history: state.history,
    settings: { lang: state.settings.lang, priceField: state.settings.priceField },
  };
  download(`classeur-sauvegarde-${todayISO()}.json`, JSON.stringify(data, null, 1), "application/json");
}

const STATUS = { owned: "possédé", wanted: "recherché", sold: "vendu", opened: "ouvert" };
const num = (n) => (typeof n === "number" && Number.isFinite(n) ? String(Math.round(n * 100) / 100).replace(".", ",") : "");
const cell = (v) => {
  const s = String(v ?? "");
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV au format des tableurs français : séparateur « ; », virgule décimale, BOM UTF-8. */
export function exportCSV() {
  const head = ["Type", "Statut", "Nom", "Extension", "Numéro", "Variante ou type", "État", "Langue", "Gradation", "Quantité",
    "Prix d'achat unitaire (€)", "Date d'achat", "Valeur unitaire (€)", "Valeur totale (€)", "Source de la valeur",
    "Prix de vente unitaire (€)", "Date de vente", "Emplacement", "Notes", "Identifiant TCGdex"];
  const rows = state.items.map((it) => {
    const u = unitValue(it);
    const source = typeof it.manualValue === "number" ? "manuelle" : u != null ? "Cardmarket" : "";
    return [
      it.kind === "card" ? "Carte" : "Scellé",
      STATUS[it.status] || it.status,
      it.name,
      it.setName || it.setId || "",
      it.kind === "card" ? (it.setOfficial ? `${it.localId}/${it.setOfficial}` : it.localId || "") : "",
      it.kind === "card" ? (VARIANTS[it.variant] || it.variant || "") : sealedTypeLabel(it.type),
      it.kind === "card" ? (it.grading?.company ? "" : it.condition || "") : "",
      it.language || "",
      it.grading?.company ? `${it.grading.company} ${it.grading.grade || ""}`.trim() : "",
      it.qty || 1,
      num(it.buyPrice),
      it.buyDate || "",
      num(u),
      num(totalValue(it)),
      source,
      num(it.soldPrice),
      it.soldDate || "",
      it.location || "",
      it.notes || "",
      it.cardId || "",
    ].map(cell).join(";");
  });
  download(`classeur-inventaire-${todayISO()}.csv`, "\ufeff" + [head.map(cell).join(";"), ...rows].join("\r\n"), "text/csv;charset=utf-8");
}

/** Lit un fichier de sauvegarde. Renvoie { added, replaced } ou lève une erreur lisible. */
export async function importFile(file) {
  if (file.size > 60 * 1024 * 1024) throw new Error("Fichier trop volumineux pour une sauvegarde Classeur.");
  let data;
  try { data = JSON.parse(await file.text()); } catch { throw new Error("Ce fichier n’est pas une sauvegarde lisible (JSON attendu)."); }
  const items = Array.isArray(data) ? data : data?.items;
  if (!Array.isArray(items)) throw new Error("Aucun objet trouvé dans ce fichier : est-ce bien une sauvegarde Classeur ?");
  return importItems(items, data?.history);
}
