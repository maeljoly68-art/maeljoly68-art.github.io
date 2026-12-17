// Réglages : données des cartes, apparence, sauvegarde, à propos.

import { html, icon, fmtDate, plural } from "../util.js";
import { state, setSettings, refreshPrices, wipeAll } from "../store.js";
import { LANGS, PRICE_FIELDS } from "../api.js";
import { db } from "../db.js";
import { toast, confirmDialog } from "../ui.js";
import { exportJSON, exportCSV, importFile } from "../io.js";

export const APP_VERSION = "1.1.0";

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === "light" || theme === "dark") root.dataset.theme = theme; else delete root.dataset.theme;
  try { if (theme === "system") localStorage.removeItem("classeur:theme"); else localStorage.setItem("classeur:theme", theme); } catch { /* sans stockage */ }
}

async function storageLine() {
  try {
    const [est, persisted] = await Promise.all([navigator.storage?.estimate?.(), navigator.storage?.persisted?.()]);
    const mo = est?.usage != null ? (est.usage / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " Mo utilisés" : "";
    return [mo, persisted ? "stockage persistant accordé" : "stockage non persistant : exportez une sauvegarde de temps en temps"].filter(Boolean).join(" · ");
  } catch { return ""; }
}

export default {
  id: "reglages",
  title: "Réglages",

  render() {
    const s = state.settings;
    const theme = s.theme || "system";
    return html`
      <header class="vh"><div><h1 tabindex="-1">Réglages</h1></div></header>
      <div class="settings">
        <section aria-labelledby="h-data">
          <h2 id="h-data">Données des cartes</h2>
          <div class="fields">
            <div class="field">
              <label for="r-lang">Langue des cartes</label>
              <select id="r-lang" data-change="lang" aria-describedby="r-lang-hint">${LANGS.map(([k, n]) => html`<option value="${k}" ${s.lang === k ? "selected" : ""}>${n}</option>`)}</select>
              <p class="field-hint" id="r-lang-hint">Noms, images et extensions affichés dans cette langue, quand TCGdex les a. Vos cartes déjà ajoutées ne changent pas.</p>
            </div>
            <div class="field">
              <label for="r-price">Cote Cardmarket de référence</label>
              <select id="r-price" data-change="price" aria-describedby="r-price-hint">${PRICE_FIELDS.map(([k, n]) => html`<option value="${k}" ${s.priceField === k ? "selected" : ""}>${n}</option>`)}</select>
              <p class="field-hint" id="r-price-hint">La tendance lisse les ventes récentes ; le prix le plus bas est l’offre la moins chère du moment, souvent en mauvais état.</p>
            </div>
          </div>
          <div class="actions">
            <button type="button" class="btn btn-ghost" data-action="refresh">${icon("refresh-cw")}Actualiser toutes les cotes</button>
          </div>
          <p class="field-hint">${s.lastPriceRefresh ? `Dernière actualisation le ${fmtDate(s.lastPriceRefresh)}.` : "Aucune actualisation pour l’instant."} Les cotes s’actualisent aussi toutes seules une fois par jour, à l’ouverture.</p>
        </section>

        <section aria-labelledby="h-look">
          <h2 id="h-look">Apparence</h2>
          <div class="seg" role="group" aria-label="Thème">
            ${[["system", "Comme l’appareil"], ["light", "Clair"], ["dark", "Sombre"]].map(([k, l]) => html`<button type="button" data-action="theme" data-theme-value="${k}" aria-pressed="${theme === k}">${k === "light" ? icon("sun") : k === "dark" ? icon("moon") : ""}${l}</button>`)}
          </div>
        </section>

        <section aria-labelledby="h-save">
          <h2 id="h-save">Sauvegarde</h2>
          <p class="prose">Vos données sont enregistrées <strong>dans ce navigateur, sur cet appareil</strong>, et nulle part ailleurs. Si vous effacez les données du navigateur, elles disparaissent : exportez une sauvegarde de temps en temps, et importez-la pour passer sur un autre appareil.</p>
          <div class="actions">
            <button type="button" class="btn btn-primary" data-action="export-json">${icon("download")}Exporter une sauvegarde</button>
            <button type="button" class="btn btn-ghost" data-action="export-csv">${icon("file-spreadsheet")}Exporter pour un tableur (CSV)</button>
            <span class="btn btn-ghost file-btn">${icon("upload")}Importer une sauvegarde<input type="file" accept="application/json,.json" data-change="import" aria-label="Importer une sauvegarde (fichier JSON)"></span>
          </div>
          <p class="field-hint" data-storage>${plural(state.items.length, "objet", "objets")} dans la collection.</p>
        </section>

        <section aria-labelledby="h-danger">
          <h2 id="h-danger">Effacer</h2>
          <div class="actions">
            <button type="button" class="btn btn-ghost" data-action="clear-cache">${icon("refresh-cw")}Vider le cache des cartes</button>
            <button type="button" class="btn btn-danger" data-action="wipe">${icon("trash-2")}Effacer toutes mes données</button>
          </div>
          <p class="field-hint">Vider le cache retélécharge les fiches de cartes et d’extensions ; votre collection n’est pas touchée.</p>
        </section>

        <section aria-labelledby="h-about">
          <h2 id="h-about">À propos</h2>
          <div class="prose">
            <p><strong>Classeur</strong> est une application gratuite et sans compte pour tenir l’inventaire de vos cartes Pokémon et de vos produits scellés. Version ${APP_VERSION}.</p>
            <p><strong>Sources.</strong> Fiches et images des cartes : <a href="https://tcgdex.dev" target="_blank" rel="noopener noreferrer">TCGdex</a>, base ouverte et collaborative. Cotes : Cardmarket (en euros) et TCGplayer (en dollars), transmises par TCGdex ; elles sont indicatives et ne distinguent pas l’état des cartes.</p>
            <p><strong>Confidentialité.</strong> Ni compte, ni cookie, ni mesure d’audience. Votre collection ne quitte jamais l’appareil. Seules les recherches de cartes et les images passent par les serveurs de TCGdex, qui voient votre adresse IP comme n’importe quel site.</p>
            <p><strong>Marques.</strong> Application non officielle, sans lien avec Nintendo, Creatures, GAME FREAK ni The Pokémon Company. Pokémon et les noms des cartes sont des marques de leurs propriétaires ; les images des cartes leur appartiennent.</p>
            <p><strong>Hébergement.</strong> GitHub Pages, par GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis.</p>
          </div>
        </section>
      </div>`;
  },

  async mount(root) {
    const line = await storageLine();
    const el = root.querySelector("[data-storage]");
    if (el && line) el.textContent = `${plural(state.items.length, "objet", "objets")} dans la collection · ${line}.`;
  },

  onStore(root, ctx, detail) { if (detail?.type !== "prices" && detail?.type !== "refreshing") ctx.rerender(); },

  change: {
    async lang(el) { await setSettings({ lang: el.value }); toast("Langue des cartes enregistrée."); },
    async price(el) {
      await setSettings({ priceField: el.value });
      const r = await refreshPrices();
      toast(r && (r.updated || r.missing) ? "Cotes recalculées avec la nouvelle référence." : "Référence de cote enregistrée.");
    },
    async import(el) {
      const file = el.files?.[0];
      el.value = "";
      if (!file) return;
      try {
        const r = await importFile(file);
        toast(`Sauvegarde importée : ${plural(r.added, "objet ajouté", "objets ajoutés")}${r.replaced ? `, ${r.replaced} mis à jour` : ""}.`);
      } catch (err) {
        toast(err.message, { error: true, ms: 6000 });
      }
    },
  },
  actions: {
    async theme(el, ev, ctx) {
      const t = el.dataset.themeValue;
      applyTheme(t);
      await setSettings({ theme: t });
      ctx.rerender();
    },
    async refresh(el) {
      if (!navigator.onLine) { toast("Hors ligne : réessayez une fois connecté.", { error: true }); return; }
      el.disabled = true;
      const r = await refreshPrices({ force: true });
      el.disabled = false;
      if (!r) return;
      toast(r.failed && !r.updated ? "Le service de cotes est injoignable." : `Cotes à jour : ${plural(r.updated, "carte cotée", "cartes cotées")}.`, { error: !!(r.failed && !r.updated) });
    },
    "export-json"() { exportJSON(); toast("Sauvegarde téléchargée."); },
    "export-csv"() { exportCSV(); toast("Inventaire CSV téléchargé."); },
    async "clear-cache"() { await db.clearCache(); toast("Cache vidé."); },
    async wipe() {
      const ok = await confirmDialog({
        title: "Effacer toutes vos données ?",
        body: `${plural(state.items.length, "objet", "objets")}, l’historique de valeur et les réglages seront supprimés de cet appareil. Exportez d’abord une sauvegarde si vous voulez pouvoir revenir en arrière.`,
        ok: "Tout effacer",
        danger: true,
      });
      if (!ok) return;
      await wipeAll();
      applyTheme("system");
      toast("Toutes les données ont été effacées.");
      location.hash = "#/";
    },
  },
};
