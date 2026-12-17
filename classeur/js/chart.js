// Courbe d'évolution de la valeur : une série (valeur, trait plein + voile) et une ligne de référence
// en marches (coût d'achat, tiretée, couleur secondaire). Un seul axe (euros). Réticule + infobulle
// au survol et au clavier ; le tableau des données reste accessible sans survol.

import { html, fmtEUR, fmtEUR0, fmtDate, fmtDay, fmtMonth } from "./util.js";

const NS = "http://www.w3.org/2000/svg";
const DAY = 86400000;
const t = (iso) => new Date(iso + "T12:00:00").getTime();

function niceMax(v) {
  if (v <= 0) return 10;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function el(name, attrs = {}, parent) {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.append(n);
  return n;
}

/** Filtre l'historique selon une période (« 30 », « 90 », « 365 », « all »). */
export function sliceHistory(history, range) {
  if (range === "all" || !history.length) return history;
  const last = t(history[history.length - 1].d);
  const from = last - Number(range) * DAY;
  return history.filter((p) => t(p.d) >= from);
}

export function chartTable(points) {
  const rows = [...points].reverse().slice(0, 120);
  return html`<details class="more"><summary>Voir les données</summary>
    <div class="table-wrap"><table class="data-table">
      <caption class="visually-hidden">Valeur estimée et coût d’achat par jour</caption>
      <thead><tr><th scope="col">Date</th><th scope="col">Valeur</th><th scope="col">Coût d’achat</th></tr></thead>
      <tbody>${rows.map((p) => html`<tr><td>${fmtDate(p.d)}</td><td>${fmtEUR(p.v)}</td><td>${fmtEUR(p.c)}</td></tr>`)}</tbody>
    </table></div></details>`;
}

/**
 * Dessine la courbe dans container (vidé au préalable). Renvoie une fonction de nettoyage.
 */
export function drawValueChart(container, points) {
  container.textContent = "";
  if (points.length < 2) return () => {};
  const wrap = document.createElement("div");
  wrap.className = "chart";
  container.append(wrap);

  const W = Math.max(280, Math.round(container.clientWidth || 600));
  const H = W < 480 ? 190 : 230;
  const m = { top: 22, right: 12, bottom: 26, left: 52 };
  const iw = W - m.left - m.right, ih = H - m.top - m.bottom;

  const x0 = t(points[0].d), x1 = t(points[points.length - 1].d);
  const yMax = niceMax(Math.max(...points.map((p) => Math.max(p.v, p.c))) * 1.08);
  const X = (ms) => m.left + (x1 === x0 ? iw / 2 : ((ms - x0) / (x1 - x0)) * iw);
  const Y = (v) => m.top + ih - (v / yMax) * ih;

  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, "aria-hidden": "true" }, wrap);

  // Grille et axe Y (4 graduations rondes)
  const grid = el("g", { class: "grid" }, svg);
  const axis = el("g", { class: "axis" }, svg);
  for (let i = 0; i <= 4; i++) {
    const v = (yMax / 4) * i;
    const y = Math.round(Y(v)) + 0.5;
    el("line", { x1: m.left, x2: W - m.right, y1: y, y2: y }, grid);
    const tx = el("text", { x: m.left - 8, y: y + 4, "text-anchor": "end" }, axis);
    tx.textContent = fmtEUR0(v);
  }
  // Axe X : début, milieu, fin
  const spanDays = (x1 - x0) / DAY;
  const fmtX = spanDays > 120 ? fmtMonth : fmtDay;
  const ticks = points.length > 2 ? [0, Math.floor((points.length - 1) / 2), points.length - 1] : [0, 1];
  ticks.forEach((k, j) => {
    const tx = el("text", { x: X(t(points[k].d)), y: H - 6, "text-anchor": j === 0 ? "start" : j === ticks.length - 1 ? "end" : "middle" }, axis);
    tx.textContent = fmtX(points[k].d);
  });

  // Valeur : voile + trait
  const pts = points.map((p) => [X(t(p.d)), Y(p.v)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  el("path", { class: "area", d: `${line}L${pts[pts.length - 1][0].toFixed(1)},${Y(0)}L${pts[0][0].toFixed(1)},${Y(0)}Z` }, svg);
  // Coût : ligne de référence en marches
  let cost = "";
  points.forEach((p, i) => {
    const x = X(t(p.d)), y = Y(p.c);
    cost += i === 0 ? `M${x.toFixed(1)},${y.toFixed(1)}` : `H${x.toFixed(1)}V${y.toFixed(1)}`;
  });
  el("path", { class: "cost", d: cost }, svg);
  el("path", { class: "line", d: line }, svg);

  // Étiquettes de fin : valeur (au-dessus si elle domine) et coût (nom + nombre)
  const last = points[points.length - 1];
  const [lx, ly] = pts[pts.length - 1];
  const cy = Y(last.c);
  el("circle", { class: "end-dot", cx: lx, cy: ly, r: 4 }, svg);
  const valueAbove = ly <= cy;
  const vl = el("text", { class: "end-label", x: lx - 8, y: valueAbove ? ly - 10 : ly + 18, "text-anchor": "end" }, svg);
  vl.textContent = fmtEUR0(last.v);
  if (last.c > 0) {
    let costY = valueAbove ? cy + 16 : cy - 8;
    if (Math.abs(costY - (valueAbove ? ly - 10 : ly + 18)) < 14) costY += valueAbove ? 10 : -10;
    const cl = el("text", { class: "end-label muted", x: lx - 8, y: Math.min(Math.max(costY, m.top + 10), m.top + ih - 4), "text-anchor": "end" }, svg);
    cl.textContent = `Payé ${fmtEUR0(last.c)}`;
  }

  // Survol : réticule, point, infobulle
  const cross = el("line", { class: "cross", y1: m.top, y2: m.top + ih, visibility: "hidden" }, svg);
  const hdot = el("circle", { class: "hover-dot", r: 4.5, visibility: "hidden" }, svg);
  const tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.hidden = true;
  const tDate = document.createElement("div"); tDate.className = "tip-date";
  const rowV = document.createElement("div"); rowV.className = "tip-row";
  const rowC = document.createElement("div"); rowC.className = "tip-row";
  const kV = document.createElement("span"); kV.className = "key";
  const kC = document.createElement("span"); kC.className = "key cost";
  const bV = document.createElement("b"), bC = document.createElement("b");
  const sV = document.createElement("span"), sC = document.createElement("span");
  sV.textContent = "valeur"; sC.textContent = "payé";
  rowV.append(kV, bV, sV); rowC.append(kC, bC, sC);
  tip.append(tDate, rowV, rowC);
  wrap.append(tip);

  // Couche focalisable pour le clavier (flèches gauche/droite)
  const focus = document.createElement("div");
  focus.className = "chart-focus";
  focus.tabIndex = 0;
  focus.setAttribute("role", "img");
  const first = points[0];
  focus.setAttribute("aria-label", `Évolution de la valeur : ${fmtEUR(first.v)} le ${fmtDate(first.d)}, ${fmtEUR(last.v)} le ${fmtDate(last.d)}. Coût d’achat ${fmtEUR(last.c)}. Flèches gauche et droite pour parcourir les jours.`);
  wrap.append(focus);

  let idx = -1;
  const show = (i) => {
    idx = Math.max(0, Math.min(points.length - 1, i));
    const p = points[idx];
    const [x, y] = pts[idx];
    cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.setAttribute("visibility", "visible");
    hdot.setAttribute("cx", x); hdot.setAttribute("cy", y); hdot.setAttribute("visibility", "visible");
    tDate.textContent = fmtDate(p.d);
    bV.textContent = fmtEUR(p.v);
    bC.textContent = fmtEUR(p.c);
    tip.hidden = false;
    const scale = wrap.clientWidth / W;
    const tw = tip.offsetWidth;
    let left = x * scale + 12;
    if (left + tw > wrap.clientWidth) left = x * scale - tw - 12;
    tip.style.transform = `translate(${Math.max(0, left)}px, ${Math.max(0, y * scale - 60)}px)`;
    focus.setAttribute("aria-valuetext", `${fmtDate(p.d)} : ${fmtEUR(p.v)}, payé ${fmtEUR(p.c)}`);
  };
  const hide = () => {
    cross.setAttribute("visibility", "hidden"); hdot.setAttribute("visibility", "hidden"); tip.hidden = true;
  };
  const nearest = (clientX) => {
    const r = wrap.getBoundingClientRect();
    const sx = ((clientX - r.left) / r.width) * W;
    let best = 0, bd = Infinity;
    pts.forEach(([x], i) => { const dd = Math.abs(x - sx); if (dd < bd) { bd = dd; best = i; } });
    return best;
  };
  const onMove = (e) => show(nearest(e.clientX));
  wrap.addEventListener("pointermove", onMove);
  wrap.addEventListener("pointerdown", onMove);
  wrap.addEventListener("pointerleave", hide);
  focus.addEventListener("focus", () => show(points.length - 1));
  focus.addEventListener("blur", hide);
  focus.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); show(idx - 1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); show(idx + 1); }
    else if (e.key === "Home") { e.preventDefault(); show(0); }
    else if (e.key === "End") { e.preventDefault(); show(points.length - 1); }
    else if (e.key === "Escape") { hide(); }
  });
  return () => {};
}
