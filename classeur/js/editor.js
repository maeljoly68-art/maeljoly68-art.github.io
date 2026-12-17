// Éditeurs : carte (ajout depuis l'API, modification) et produit scellé.

import { html, raw, icon, fmtEUR, fmtUSD, fmtDate, parseNum, numInput, todayISO, esc } from "./util.js";
import { api, variantsOf, cardmarketPrice, tcgplayerPrice, setIndex, setLogo, PRICE_FIELDS } from "./api.js";
import {
  state, saveItem, removeItem, applyPricing, CONDITIONS, VARIANTS, CARD_LANGS, GRADERS, SEALED_TYPES,
  langToCardLang, unitValue,
} from "./store.js";
import { openSheet, closeSheet, sheetEl, toast, confirmDialog, cardImage, condChip, gradeChip, langChip, variantChip, numLabel, loadingBlock, errorBlock } from "./ui.js";

const opt = (value, label, current) => html`<option value="${value}" ${raw(String(value) === String(current ?? "") ? "selected" : "")}>${label}</option>`;
const locations = () => [...new Set(state.items.map((i) => i.location).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
const cardmarketSearch = (q) => `https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=${encodeURIComponent(q)}`;

function field(id, label, control, hint = "") {
  return html`<div class="field">
    <label for="${id}">${label}</label>
    ${control}
    ${hint ? html`<p class="field-hint" id="${id}-hint">${hint}</p>` : ""}
    <p class="field-error" id="${id}-err" hidden></p>
  </div>`;
}
const money = (id, name, value, label, hint = "") =>
  field(id, label, html`<input id="${id}" name="${name}" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${numInput(value)}" placeholder="0,00" ${raw(hint ? `aria-describedby="${id}-hint"` : "")}>`, hint);

function setError(form, name, message) {
  const input = form.elements[name];
  const err = form.querySelector(`#${input.id}-err`);
  if (message) {
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-errormessage", `${input.id}-err`);
    err.textContent = message; err.hidden = false;
  } else {
    input.removeAttribute("aria-invalid");
    err.hidden = true;
  }
  return !message;
}

/** Lit et valide les champs communs (quantité, prix). Renvoie null si une erreur est affichée. */
function readCommon(form) {
  const f = form.elements;
  let ok = true;
  const qty = parseInt(f.qty.value, 10);
  ok = setError(form, "qty", Number.isInteger(qty) && qty >= 1 && qty <= 99999 ? "" : "Indiquez un nombre entier d’au moins 1.") && ok;
  const nums = {};
  for (const name of ["buyPrice", "manualValue", "soldPrice", "targetPrice"]) {
    if (!f[name]) continue;
    const raw = f[name].value.trim();
    const n = parseNum(raw);
    const bad = raw !== "" && (n == null || n < 0);
    ok = setError(form, name, bad ? "Saisissez un montant comme 12,50 (sans lettres)." : "") && ok;
    nums[name] = raw === "" ? null : n;
  }
  if (!ok) { form.querySelector("[aria-invalid=true]")?.focus(); return null; }
  return {
    qty, ...nums,
    buyDate: f.buyDate?.value || null,
    soldDate: f.soldDate?.value || null,
    location: f.location?.value.trim() || "",
    notes: f.notes?.value.trim() || "",
  };
}

function toggleGroups(form) {
  const status = form.elements.status?.value;
  form.querySelectorAll("[data-show-status]").forEach((g) => { g.hidden = !g.dataset.showStatus.split(" ").includes(status); });
  const graded = form.elements.graded?.checked;
  form.querySelectorAll("[data-show-graded]").forEach((g) => { g.hidden = !graded; });
}

// ———————————— Carte

function priceBlock(card, item) {
  const cm = card ? cardmarketPrice(card.pricing, item.variant, state.settings.priceField) : (item.market?.value != null ? item.market : null);
  const tp = card ? tcgplayerPrice(card.pricing, item.variant) : item.usd;
  const fieldLabel = (PRICE_FIELDS.find(([k]) => k === (cm?.field || state.settings.priceField)) || [, "Cote"])[1];
  const cmAll = card?.pricing?.cardmarket;
  const suffix = item.variant === "reverse" ? "-holo" : "";
  const rows = cmAll ? PRICE_FIELDS.filter(([k]) => typeof cmAll[k + suffix] === "number").map(([k, l]) => html`<div><dt>${l}</dt><dd>${fmtEUR(cmAll[k + suffix])}</dd></div>`) : [];
  return html`<div class="slab" aria-label="Cote">
    <div class="slab-band"><span>Cote Cardmarket · ${VARIANTS[item.variant] || "Normale"}</span><span class="slab-code">${cm?.updated ? fmtDate(cm.updated) : ""}</span></div>
    <div class="slab-main">
      ${cm ? html`<p><span class="hero-value" data-price>${fmtEUR(cm.value)}</span></p><p class="hero-sub">${fieldLabel}, à l’unité, état non distingué</p>`
           : html`<p class="hero-sub">Pas de cote Cardmarket pour cette carte et cette variante. Indiquez une valeur manuelle plus bas si vous la connaissez.</p>`}
      ${rows.length ? html`<details class="more"><summary>Détail des cotes</summary><dl class="price-list">${rows}</dl></details>` : ""}
      ${tp ? html`<p class="hero-sub">TCGplayer (États-Unis) : <strong>${fmtUSD(tp.value)}</strong>, à titre indicatif, non compté dans la valeur.</p>` : ""}
      <p class="ext-links">
        <a href="${cardmarketSearch(item.name)}" target="_blank" rel="noopener noreferrer">${icon("external-link")}Voir sur Cardmarket</a>
        ${tp?.productId ? html`<a href="https://www.tcgplayer.com/product/${tp.productId}" target="_blank" rel="noopener noreferrer">${icon("external-link")}Voir sur TCGplayer</a>` : ""}
      </p>
    </div>
  </div>`;
}

function cardForm(item, card, mode) {
  const variants = card ? variantsOf(card) : [item.variant || "normal"];
  if (!variants.includes(item.variant)) item.variant = variants[0];
  const g = item.grading || {};
  return html`
    <div class="card-head">
      <span class="tile-img">${cardImage(item.image, `Carte ${item.name}`, { quality: "high", eager: true, name: item.name, num: item.localId })}</span>
      <div class="slab">
        <div class="slab-band"><span>${item.setName || item.setId}</span><span class="slab-code">${numLabel(item)}</span></div>
        <div class="slab-main">
          <p class="tile-name">${item.name}</p>
          <p class="hero-sub">${[item.rarity, item.category, item.illustrator ? `ill. ${item.illustrator}` : ""].filter(Boolean).join(" · ")}</p>
          <p class="chips">${item.grading?.company ? gradeChip(item.grading) : condChip(item.condition)}${langChip(item.language)}${variantChip(item.variant)}</p>
        </div>
      </div>
    </div>
    <div data-price-block>${priceBlock(card, item)}</div>
    <fieldset class="fieldset">
      <legend>Exemplaire</legend>
      <div class="fields">
        ${mode === "edit" ? field("f-status", "Statut", html`<select id="f-status" name="status">${opt("owned", "Possédée", item.status)}${opt("wanted", "Recherchée", item.status)}${opt("sold", "Vendue", item.status)}</select>`) : ""}
        ${field("f-variant", "Variante", html`<select id="f-variant" name="variant">${variants.map((v) => opt(v, VARIANTS[v] || v, item.variant))}</select>`)}
        ${field("f-condition", "État", html`<select id="f-condition" name="condition">${CONDITIONS.map(([k, en, fr]) => opt(k, `${k} · ${en} (${fr})`, item.condition))}</select>`)}
        ${field("f-language", "Langue", html`<select id="f-language" name="language">${CARD_LANGS.map((l) => opt(l, l, item.language))}</select>`)}
        ${field("f-qty", "Quantité", html`<input id="f-qty" name="qty" type="number" inputmode="numeric" min="1" step="1" value="${item.qty || 1}">`)}
      </div>
      <label class="check"><input type="checkbox" name="graded" ${raw(g.company ? "checked" : "")}> Carte gradée (en dalle)</label>
      <div class="fields" data-show-graded ${raw(g.company ? "" : "hidden")}>
        ${field("f-grader", "Société", html`<select id="f-grader" name="grader">${GRADERS.map((x) => opt(x, x, g.company || "PSA"))}</select>`)}
        ${field("f-grade", "Note", html`<input id="f-grade" name="grade" inputmode="decimal" autocomplete="off" value="${g.grade || ""}" placeholder="10">`)}
        ${field("f-cert", "N° de certificat", html`<input id="f-cert" name="cert" autocomplete="off" value="${g.cert || ""}">`)}
      </div>
    </fieldset>
    <fieldset class="fieldset">
      <legend>Prix</legend>
      <div class="fields">
        ${money("f-buy", "buyPrice", item.buyPrice, "Prix d’achat unitaire (€)")}
        ${field("f-buydate", "Date d’achat", html`<input id="f-buydate" name="buyDate" type="date" value="${item.buyDate || ""}">`)}
        ${money("f-manual", "manualValue", item.manualValue, "Valeur manuelle (€)", item.grading?.company ? "Une carte gradée vaut souvent bien plus que la cote brute : indiquez sa valeur." : "Laisser vide pour suivre la cote Cardmarket.")}
      </div>
      <div class="fields" data-show-status="wanted" ${raw(item.status === "wanted" ? "" : "hidden")}>
        ${money("f-target", "targetPrice", item.targetPrice, "Prix cible (€)", "Le prix auquel vous êtes prêt à l’acheter.")}
      </div>
      <div class="fields" data-show-status="sold" ${raw(item.status === "sold" ? "" : "hidden")}>
        ${money("f-sold", "soldPrice", item.soldPrice, "Prix de vente unitaire (€)")}
        ${field("f-solddate", "Date de vente", html`<input id="f-solddate" name="soldDate" type="date" value="${item.soldDate || ""}">`)}
      </div>
    </fieldset>
    <fieldset class="fieldset">
      <legend>Rangement</legend>
      ${field("f-location", "Emplacement", html`<input id="f-location" name="location" autocomplete="off" list="dl-locations" value="${item.location || ""}" placeholder="Classeur 2, page 14">
        <datalist id="dl-locations">${locations().map((l) => html`<option value="${l}"></option>`)}</datalist>`)}
      ${field("f-notes", "Notes", html`<textarea id="f-notes" name="notes" rows="3">${item.notes || ""}</textarea>`)}
    </fieldset>`;
}

function itemFromCard(card, lang) {
  return {
    kind: "card",
    cardId: card.id,
    apiLang: lang,
    name: card.name,
    image: card.image || null,
    setId: card.set?.id || null,
    setName: card.set?.name || null,
    setOfficial: card.set?.cardCount?.official || null,
    setTotal: card.set?.cardCount?.total || null,
    localId: card.localId,
    rarity: card.rarity || null,
    category: card.category || null,
    illustrator: card.illustrator || null,
    variant: variantsOf(card)[0],
    condition: "NM",
    language: langToCardLang(lang),
    qty: 1,
    status: "owned",
    buyDate: todayISO(),
  };
}

/** Récupère l'image anglaise si la langue choisie n'en a pas encore. */
async function withImageFallback(card, lang) {
  if (card?.image || lang === "en") return card;
  try {
    const en = await api.getCard("en", card.id);
    if (en?.image) return { ...card, image: en.image };
  } catch { /* sans image */ }
  return card;
}

/**
 * Ajout d'une carte depuis l'API.
 * brief : { id, name, image, localId } ; options : { lang, status, onSaved }
 */
export async function openCardAdd(brief, { lang = state.settings.lang, status = "owned", onSaved } = {}) {
  openSheet({ title: brief.name || "Carte", body: loadingBlock("Chargement de la carte…") });
  const d = sheetEl();
  let card;
  try {
    card = await api.getCard(lang, brief.id);
    if (!card) throw new Error("Cette carte n’existe pas (ou plus) dans la base TCGdex.");
    card = await withImageFallback(card, lang);
  } catch (err) {
    if (d.open) d.querySelector(".sheet-body").innerHTML = errorBlock(err).toString();
    return;
  }
  if (!d.open) return;
  const item = { ...itemFromCard(card, lang), status };
  renderCardSheet(item, card, "add", onSaved);
}

/** Modification d'une carte de la collection. */
export async function openCardEdit(item, { onSaved } = {}) {
  const draft = { ...item };
  renderCardSheet(draft, null, "edit", onSaved);
  // Les cotes détaillées arrivent ensuite, depuis le cache ou le service.
  try {
    const card = await api.getCard(item.apiLang || state.settings.lang, item.cardId);
    const d = sheetEl();
    if (card && d.open && d.dataset.itemId === item.id) {
      d._card = card;
      d.querySelector("[data-price-block]").innerHTML = priceBlock(card, { ...draft, variant: d.querySelector("[name=variant]")?.value || draft.variant }).toString();
    }
  } catch { /* hors ligne : on garde la dernière cote connue */ }
}

function renderCardSheet(item, card, mode, onSaved) {
  const foot = mode === "add"
    ? html`<button type="button" class="btn btn-ghost" data-action="save-wanted">${icon("heart")}Recherchée</button>
           <button type="submit" class="btn btn-primary">${icon("plus")}Ajouter à ma collection</button>`
    : html`<button type="button" class="btn btn-danger" data-action="delete">${icon("trash-2")}Supprimer</button>
           <span class="spacer"></span>
           <button type="submit" class="btn btn-primary">${icon("check")}Enregistrer</button>`;

  const save = async (form, statusOverride) => {
    const d = sheetEl();
    const common = readCommon(form);
    if (!common) return;
    const f = form.elements;
    const graded = f.graded.checked;
    let next = {
      ...item, ...common,
      status: statusOverride || f.status?.value || item.status,
      variant: f.variant.value,
      condition: f.condition.value,
      language: f.language.value,
      grading: graded ? { company: f.grader.value, grade: f.grade.value.trim(), cert: f.cert.value.trim() } : null,
    };
    if (d._card) next = applyPricing(next, d._card);
    else if (next.variant !== item.variant) next.market = null; // la cote suivra à la prochaine actualisation
    const saved = await saveItem(next);
    closeSheet(true);
    toast(mode === "add"
      ? `${saved.name} ${saved.status === "wanted" ? "ajoutée aux recherchées" : "ajoutée à la collection"}.`
      : `${saved.name} enregistrée.`);
    onSaved?.(saved);
  };

  const d = openSheet({ title: mode === "add" ? `Ajouter ${item.name}` : item.name, body: cardForm(item, card, mode), foot }, {
    onSubmit: (form) => save(form),
    onAction: async (action) => {
      const form = sheetEl().querySelector("form");
      if (action === "save-wanted") save(form, "wanted");
      if (action === "delete") {
        const ok = await confirmDialog({ title: `Supprimer ${item.name} ?`, body: "La carte sera retirée de votre collection. Cette action est définitive.", ok: "Supprimer", danger: true });
        if (!ok) return;
        await removeItem(item.id);
        closeSheet(true);
        toast(`${item.name} supprimée.`);
        onSaved?.(null);
      }
    },
    onChange: (ev) => {
      const dd = sheetEl();
      toggleGroups(dd.querySelector("form"));
      if (ev.target.name === "variant" && dd._card) {
        dd.querySelector("[data-price-block]").innerHTML = priceBlock(dd._card, { ...item, variant: ev.target.value }).toString();
      }
    },
  });
  d.dataset.itemId = item.id || "";
  d._card = card;
}

// ———————————— Scellé

const SEALED_STATUS_ONE = [["owned", "En stock"], ["opened", "Ouvert"], ["sold", "Vendu"], ["wanted", "Recherché"]];
let setOptionsCache = null;
async function setOptions(lang) {
  if (setOptionsCache?.lang === lang) return setOptionsCache.list;
  const index = await setIndex(lang);
  const list = [...index.values()].reverse();
  setOptionsCache = { lang, list };
  return list;
}

function sealedForm(item, sets) {
  const known = sets.some((s) => s.id === item.setId);
  return html`
    <fieldset class="fieldset">
      <legend>Produit</legend>
      ${field("s-name", "Nom du produit", html`<input id="s-name" name="name" required autocomplete="off" value="${item.name || ""}" placeholder="Display Évolutions Prismatiques" aria-describedby="s-name-hint">`, "Tel qu’il apparaît sur la boîte.")}
      <div class="fields">
        ${field("s-type", "Type", html`<select id="s-type" name="type">${SEALED_TYPES.map(([k, l]) => opt(k, l, item.type || "booster"))}</select>`)}
        ${field("s-set", "Extension", html`<select id="s-set" name="setId">
          <option value="">Aucune ou plusieurs</option>
          ${!known && item.setId ? opt(item.setId, item.setName || item.setId, item.setId) : ""}
          ${sets.map((s) => opt(s.id, s.name, item.setId))}
        </select>`)}
        ${field("s-language", "Langue", html`<select id="s-language" name="language">${CARD_LANGS.map((l) => opt(l, l, item.language || langToCardLang(state.settings.lang)))}</select>`)}
        ${field("s-status", "Statut", html`<select id="s-status" name="status">${SEALED_STATUS_ONE.map(([k, l]) => opt(k, l, item.status || "owned"))}</select>`)}
        ${field("f-qty", "Quantité", html`<input id="f-qty" name="qty" type="number" inputmode="numeric" min="1" step="1" value="${item.qty || 1}">`)}
      </div>
    </fieldset>
    <fieldset class="fieldset">
      <legend>Prix</legend>
      <div class="fields">
        ${money("f-buy", "buyPrice", item.buyPrice, "Prix d’achat unitaire (€)")}
        ${field("f-buydate", "Date d’achat", html`<input id="f-buydate" name="buyDate" type="date" value="${item.buyDate || ""}">`)}
        ${money("f-manual", "manualValue", item.manualValue, "Valeur actuelle unitaire (€)", item.valueUpdatedAt ? `Mise à jour le ${fmtDate(item.valueUpdatedAt)}.` : "Le scellé n’a pas de cote automatique : relevez-la sur Cardmarket.")}
      </div>
      <p class="ext-links"><button type="button" class="linklike" data-action="cm-search">${icon("external-link")}Chercher ce produit sur Cardmarket</button></p>
      <div class="fields" data-show-status="wanted" ${raw(item.status === "wanted" ? "" : "hidden")}>
        ${money("f-target", "targetPrice", item.targetPrice, "Prix cible (€)")}
      </div>
      <div class="fields" data-show-status="sold" ${raw(item.status === "sold" ? "" : "hidden")}>
        ${money("f-sold", "soldPrice", item.soldPrice, "Prix de vente unitaire (€)")}
        ${field("f-solddate", "Date de vente", html`<input id="f-solddate" name="soldDate" type="date" value="${item.soldDate || ""}">`)}
      </div>
    </fieldset>
    <fieldset class="fieldset">
      <legend>Photo et rangement</legend>
      <div class="photo-field" data-photo>
        ${item.photo ? html`<img src="${item.photo}" alt="Photo du produit" width="72" height="72">` : ""}
        <span class="btn btn-ghost btn-sm file-btn">${icon("camera")}${item.photo ? "Changer la photo" : "Ajouter une photo"}<input type="file" name="photoFile" accept="image/*" aria-label="Photo du produit"></span>
        ${item.photo ? html`<button type="button" class="btn btn-quiet btn-sm" data-action="photo-remove">${icon("x")}Retirer</button>` : ""}
      </div>
      ${field("f-location", "Emplacement", html`<input id="f-location" name="location" autocomplete="off" list="dl-locations" value="${item.location || ""}" placeholder="Étagère du bureau">
        <datalist id="dl-locations">${locations().map((l) => html`<option value="${l}"></option>`)}</datalist>`)}
      ${field("f-notes", "Notes", html`<textarea id="f-notes" name="notes" rows="3">${item.notes || ""}</textarea>`)}
    </fieldset>`;
}

/** Réduit une photo à 900 px de côté, en JPEG, pour la garder légère sur l'appareil. */
function compressPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 900;
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Image illisible")); };
    img.src = url;
  });
}

export async function openSealedEditor(item = null, { onSaved } = {}) {
  const mode = item?.id ? "edit" : "add";
  const draft = item ? { ...item } : { kind: "sealed", type: "display", qty: 1, status: "owned", buyDate: todayISO(), language: langToCardLang(state.settings.lang) };
  let sets = [];
  try { sets = await setOptions(state.settings.lang); } catch { /* hors ligne : liste vide */ }

  const foot = mode === "add"
    ? html`<button type="submit" class="btn btn-primary">${icon("plus")}Ajouter le produit</button>`
    : html`<button type="button" class="btn btn-danger" data-action="delete">${icon("trash-2")}Supprimer</button><span class="spacer"></span><button type="submit" class="btn btn-primary">${icon("check")}Enregistrer</button>`;

  let photo = draft.photo || null;
  const d = openSheet({ title: mode === "add" ? "Ajouter un produit scellé" : draft.name, body: sealedForm(draft, sets), foot }, {
    onSubmit: async (form) => {
      const f = form.elements;
      const name = f.name.value.trim();
      if (!setError(form, "name", name ? "" : "Donnez un nom au produit.")) { f.name.focus(); return; }
      const common = readCommon(form);
      if (!common) return;
      const set = sets.find((s) => s.id === f.setId.value);
      const manualChanged = common.manualValue !== (draft.manualValue ?? null);
      const next = {
        ...draft, ...common, name,
        type: f.type.value,
        language: f.language.value,
        status: f.status.value,
        setId: f.setId.value || null,
        setName: set ? set.name : (f.setId.value ? draft.setName : null),
        setLogo: set ? setLogo(set.logo) : (f.setId.value ? draft.setLogo : null),
        photo,
        valueUpdatedAt: manualChanged ? new Date().toISOString() : draft.valueUpdatedAt || null,
      };
      const saved = await saveItem(next);
      closeSheet(true);
      toast(mode === "add" ? `${saved.name} ajouté.` : `${saved.name} enregistré.`);
      onSaved?.(saved);
    },
    onAction: async (action) => {
      const form = d.querySelector("form");
      if (action === "cm-search") {
        const q = form.elements.name.value.trim() || "Pokémon";
        window.open(cardmarketSearch(q), "_blank", "noopener");
      }
      if (action === "photo-remove") {
        photo = null;
        renderPhoto(d, photo);
      }
      if (action === "delete") {
        const ok = await confirmDialog({ title: `Supprimer ${draft.name} ?`, body: "Le produit sera retiré de votre inventaire. Cette action est définitive.", ok: "Supprimer", danger: true });
        if (!ok) return;
        await removeItem(draft.id);
        closeSheet(true);
        toast(`${draft.name} supprimé.`);
        onSaved?.(null);
      }
    },
    onChange: async (ev) => {
      const form = d.querySelector("form");
      toggleGroups(form);
      if (ev.target.name === "photoFile" && ev.target.files?.[0]) {
        try {
          photo = await compressPhoto(ev.target.files[0]);
          renderPhoto(d, photo);
        } catch { toast("Cette image n’a pas pu être lue.", { error: true }); }
      }
    },
  });
  d.dataset.itemId = draft.id || "";
}

function renderPhoto(d, photo) {
  const box = d.querySelector("[data-photo]");
  box.innerHTML = html`
    ${photo ? html`<img src="${photo}" alt="Photo du produit" width="72" height="72">` : ""}
    <span class="btn btn-ghost btn-sm file-btn">${icon("camera")}${photo ? "Changer la photo" : "Ajouter une photo"}<input type="file" name="photoFile" accept="image/*" aria-label="Photo du produit"></span>
    ${photo ? html`<button type="button" class="btn btn-quiet btn-sm" data-action="photo-remove">${icon("x")}Retirer</button>` : ""}`.toString();
}

/** Ouvre le bon éditeur pour un objet de la collection. */
export function openItem(item, opts) {
  if (!item) return;
  if (item.kind === "sealed") openSealedEditor(item, opts);
  else openCardEdit(item, opts);
}

export { unitValue, esc };
