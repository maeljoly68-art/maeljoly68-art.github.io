// Briques d'interface : feuille (dialog), confirmation, notifications, rendus partagés.

import { html, raw, icon, fmtEUR, fmtSigned, deltaClass } from "./util.js";
import { cardImg } from "./api.js";
import { CONDITIONS, VARIANTS, unitValue, totalValue, totalCost, sealedTypeLabel } from "./store.js";

// ———————————— Feuille

const sheet = () => document.getElementById("sheet");
let sheetHandlers = null;

/**
 * Ouvre la feuille. body et foot sont des gabarits html``.
 * handlers : { onAction(action, el, ev), onSubmit(form, ev), onInput(ev), onClose() }
 */
export function openSheet({ title, body, foot = "", wide = false }, handlers = {}) {
  const d = sheet();
  if (d.open) closeSheet(true);
  sheetHandlers = handlers;
  d.classList.toggle("is-wide", wide);
  d.innerHTML = html`<form class="sheet-form" novalidate>
      <header class="sheet-head">
        <h2 id="sheet-title">${title}</h2>
        <button type="button" class="btn btn-icon" data-action="close" aria-label="Fermer">${icon("x")}</button>
      </header>
      <div class="sheet-body">${body}</div>
      ${foot ? html`<footer class="sheet-foot">${foot}</footer>` : ""}
    </form>`.toString();
  d.showModal();
  const first = d.querySelector("[autofocus]") || d.querySelector(".sheet-body input:not([type=hidden]), .sheet-body select, .sheet-body textarea");
  if (first && matchMedia("(pointer: fine)").matches) first.focus({ preventScroll: true });
  else d.querySelector("[data-action=close]").focus({ preventScroll: true });
  d.querySelector(".sheet-body").scrollTop = 0;
  return d;
}

export function closeSheet(silent = false) {
  const d = sheet();
  const h = sheetHandlers;
  sheetHandlers = null;
  if (d.open) d.close();
  if (!silent) h?.onClose?.();
}

export const sheetEl = () => sheet();

export function initSheet() {
  const d = sheet();
  d.addEventListener("click", (ev) => {
    if (ev.target === d) { closeSheet(); return; } // clic sur le fond
    const el = ev.target.closest("[data-action]");
    if (!el || !d.contains(el)) return;
    const action = el.dataset.action;
    if (action === "close") { ev.preventDefault(); closeSheet(); return; }
    sheetHandlers?.onAction?.(action, el, ev);
  });
  d.addEventListener("submit", (ev) => {
    ev.preventDefault();
    sheetHandlers?.onSubmit?.(ev.target, ev);
  });
  d.addEventListener("input", (ev) => sheetHandlers?.onInput?.(ev));
  d.addEventListener("change", (ev) => sheetHandlers?.onChange?.(ev));
  d.addEventListener("cancel", (ev) => { ev.preventDefault(); closeSheet(); });
}

// ———————————— Confirmation

export function confirmDialog({ title, body = "", ok = "Confirmer", danger = false }) {
  const d = document.getElementById("confirm");
  d.querySelector("#confirm-title").textContent = title;
  d.querySelector("#confirm-body").textContent = body;
  d.querySelector("#confirm-ok").textContent = ok;
  d.classList.toggle("is-danger", danger);
  d.returnValue = "cancel";
  d.showModal();
  d.querySelector("#confirm-ok").focus();
  return new Promise((resolve) => {
    d.addEventListener("close", () => resolve(d.returnValue === "ok"), { once: true });
  });
}

// ———————————— Notifications

export function toast(message, { error = false, ms = 3800 } = {}) {
  const box = document.getElementById("toasts");
  const el = document.createElement("div");
  el.className = "toast" + (error ? " is-error" : "");
  el.dataset.motion = "doux";
  el.innerHTML = icon(error ? "circle-alert" : "check").toString();
  const span = document.createElement("span");
  span.textContent = message;
  el.append(span);
  box.append(el);
  // Deux messages à la fois au plus : les plus anciens cèdent la place.
  while (box.children.length > 2) box.firstElementChild.remove();
  setTimeout(() => el.remove(), ms);
}

// ———————————— Images avec repli (pas d'attribut onerror : la CSP l'interdit)

export function initImageFallback() {
  document.addEventListener("error", (ev) => {
    const img = ev.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.fallback) return;
    const ph = document.createElement("span");
    ph.className = "ph";
    ph.innerHTML = img.dataset.fallback;
    img.replaceWith(ph);
  }, true);
}

export function cardImage(image, alt, { quality = "low", eager = false, name = "", num = "" } = {}) {
  const fallback = html`<b>${num || "?"}</b><span>${name || "Image indisponible"}</span>`.toString();
  if (!image) return html`<span class="ph">${raw(fallback)}</span>`;
  return html`<img src="${cardImg(image, quality)}" alt="${alt}" width="${quality === "high" ? 600 : 245}" height="${quality === "high" ? 825 : 337}" ${raw(eager ? "" : 'loading="lazy"')} decoding="async" data-fallback="${fallback}">`;
}

// ———————————— Pastilles

export function condChip(code) {
  const c = CONDITIONS.find(([k]) => k === code);
  if (!c) return "";
  return html`<span class="chip cond-${c[0]}" title="${c[1]} (${c[2]})">${c[0]}</span>`;
}
export const langChip = (l) => (l ? html`<span class="chip" title="Langue de la carte">${l}</span>` : "");
export const variantChip = (v) => (v && v !== "normal" ? html`<span class="chip">${VARIANTS[v] || v}</span>` : "");
export const gradeChip = (g) => (g?.company ? html`<span class="chip chip-grade">${icon("award")}${g.company} ${g.grade || ""}</span>` : "");

export const numLabel = (it) => {
  if (!it.localId) return "";
  return it.setOfficial ? `${it.localId}/${it.setOfficial}` : `n° ${it.localId}`;
};
export const setCode = (it) => (it.setId ? String(it.setId).toUpperCase() : "");

export function valueOrDash(it) {
  const v = totalValue(it);
  return v == null ? html`<span class="muted">sans cote</span>` : fmtEUR(v);
}

export function pnlText(it) {
  const v = totalValue(it), c = totalCost(it);
  if (v == null || c == null) return "";
  const d = v - c;
  return html`<span class="${deltaClass(d)}">${fmtSigned(d)}</span>`;
}

// ———————————— Tuile de carte (grille)

export function cardTile(it, { action = "edit-item" } = {}) {
  return html`<button type="button" class="tile" data-action="${action}" data-id="${it.id}">
    <span class="tile-img">
      ${cardImage(it.image, "", { name: it.name, num: it.localId })}
      ${it.qty > 1 ? html`<span class="badge"><span aria-hidden="true">×${it.qty}</span><span class="visually-hidden">${it.qty} exemplaires,</span></span>` : ""}
    </span>
    <span class="tile-label">
      <span class="tile-name">${it.name}</span>
      <span class="tile-meta"><span><span class="visually-hidden">${it.setName || ""}</span>${setCode(it)} · ${numLabel(it)}</span>${it.grading?.company ? gradeChip(it.grading) : condChip(it.condition)}</span>
      <span class="tile-meta"><span>${[it.language, it.variant !== "normal" ? VARIANTS[it.variant] : ""].filter(Boolean).join(" · ")}</span><span class="tile-value">${valueOrDash(it)}</span></span>
    </span>
  </button>`;
}

// ———————————— Ligne (liste)

export function cardRow(it, { action = "edit-item" } = {}) {
  return html`<button type="button" class="row" data-action="${action}" data-id="${it.id}">
    <span class="row-thumb">${cardImage(it.image, "", { name: "", num: it.localId })}</span>
    <span class="row-main">
      <span class="row-title">${it.name}</span>
      <span class="row-sub">${it.setName || setCode(it)} · ${numLabel(it)}${it.qty > 1 ? ` · ×${it.qty}` : ""}</span>
      <span class="chips">${it.grading?.company ? gradeChip(it.grading) : condChip(it.condition)}${langChip(it.language)}${variantChip(it.variant)}</span>
    </span>
    <span class="row-end">${rowEnd(it)}</span>
  </button>`;
}

function rowEnd(it) {
  if (it.status === "sold") {
    const gain = typeof it.soldPrice === "number" && typeof it.buyPrice === "number" ? (it.soldPrice - it.buyPrice) * (it.qty || 1) : null;
    return html`<b>${fmtEUR(typeof it.soldPrice === "number" ? it.soldPrice * (it.qty || 1) : null)}</b><small class="${deltaClass(gain)}">${gain == null ? "" : fmtSigned(gain)}</small>`;
  }
  if (it.status === "wanted") {
    const u = unitValue(it);
    return html`<b>${u == null ? html`<span class="muted">sans cote</span>` : fmtEUR(u)}</b><small class="muted">${typeof it.targetPrice === "number" ? `cible ${fmtEUR(it.targetPrice)}` : ""}</small>`;
  }
  return html`<b>${valueOrDash(it)}</b><small>${pnlText(it)}</small>`;
}

export function sealedRow(it) {
  return html`<button type="button" class="row" data-action="edit-item" data-id="${it.id}">
    <span class="row-thumb square">${it.photo ? html`<img src="${it.photo}" alt="" width="52" height="52">` : it.setLogo ? html`<img src="${it.setLogo}" alt="" width="52" height="52" loading="lazy">` : icon("package")}</span>
    <span class="row-main">
      <span class="row-title">${it.name}</span>
      <span class="row-sub">${sealedTypeLabel(it.type)}${it.setName ? ` · ${it.setName}` : ""}${it.qty > 1 ? ` · ×${it.qty}` : ""}</span>
      <span class="chips">${langChip(it.language)}${it.status === "opened" ? html`<span class="chip">${icon("package-open")}Ouvert</span>` : ""}</span>
    </span>
    <span class="row-end">${rowEnd(it)}</span>
  </button>`;
}

// ———————————— États vides

export function emptyState({ title, text, actions = "" }) {
  return html`<div class="empty">
    <span class="mini-binder" aria-hidden="true">${raw("<i></i>".repeat(4))}<i class="on"></i>${raw("<i></i>".repeat(4))}</span>
    <h2>${title}</h2>
    <p>${text}</p>
    ${actions ? html`<div class="actions">${actions}</div>` : ""}
  </div>`;
}

export function loadingBlock(text = "Chargement…") {
  return html`<p class="loading">${icon("refresh-cw")}<span>${text}</span></p>`;
}

export function errorBlock(err, retryAction = "") {
  return html`<div class="error-box" role="alert">
    <strong>${icon("circle-alert")} ${err?.offline ? "Service injoignable" : "Erreur"}</strong>
    <span>${err?.message || String(err)}</span>
    ${retryAction ? html`<div><button type="button" class="btn btn-ghost btn-sm" data-action="${retryAction}">${icon("refresh-cw")}Réessayer</button></div>` : ""}
  </div>`;
}
