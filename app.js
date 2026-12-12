import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

// =====================================================================
// Utilidades
// =====================================================================
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icon = (name) => `<svg class="i"><use href="#i-${name}"/></svg>`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const num = (v, d = 1) => Number(v).toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });

function localISO(d = new Date()) {
  const z = d.getTimezoneOffset() * 60000;
  return new Date(d - z).toISOString().slice(0, 10);
}
function addDays(iso, n) {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + n);
  return localISO(d);
}
function mondayOf(iso) {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localISO(d);
}
const niceDate = (iso) => cap(new Date(iso + "T12:00:00").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }));
const kgTxt = (v) => (v > 0 ? "+" : "−") + String(Math.abs(v)).replace(".", ",") + " kg";
const shortDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "short" });
function paceSec(seconds, meters) { return seconds && meters ? seconds / (meters / 1000) : null; }
function fmtPace(s) { return s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : "–"; }
function hm(seconds) {
  if (!seconds) return "–";
  const h = Math.floor(seconds / 3600), m = Math.round((seconds % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}
let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), 2200);
}
function check(error) {
  if (error) { console.error(error); toast("Error: " + error.message); throw error; }
}

// "+18,2 km (17 %)" en verde, o "−3 km (−5 %)" en rojo
function deltaHtml(cur, prev, { unit = "", decimals = 1, higherIsBetter = true, suffix = "" } = {}) {
  if (prev == null || cur == null) return `<span class="when">${suffix}</span>`;
  const diff = cur - prev;
  const good = higherIsBetter ? diff >= 0 : diff <= 0;
  const sign = diff > 0 ? "+" : diff < 0 ? "−" : "";
  const pct = prev ? ` (${sign}${num(Math.abs(diff / prev) * 100, 0)} %)` : "";
  return `<span class="${diff === 0 ? "" : good ? "up" : "down"}">${sign}${num(Math.abs(diff), decimals)}${unit}${pct}</span> <span class="when">${suffix}</span>`;
}

// =====================================================================
// Componentes
// =====================================================================
const hero = (id, label, value, delta) => `
  <section class="hero">
    <div class="hero-label" id="${id}-label">${label}</div>
    <div class="hero-value" id="${id}-value">${value}</div>
    <div class="hero-delta" id="${id}-delta">${delta}</div>
  </section>`;

const rangesHtml = (id, options, active) => `
  <div class="ranges" id="${id}">
    ${options.map(([k, label]) => `<button data-r="${k}" class="${String(k) === String(active) ? "active" : ""}">${label}</button>`).join("")}
  </div>`;

function bindRanges(id, onChange) {
  $("#" + id)?.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-r]");
    if (b) onChange(b.dataset.r);
  });
}

const row = ({ ic, t, s = "", rt = "", rs = "", rClass = "", extra = "" }) => `
  <div class="row">
    ${ic ? `<div class="ic">${icon(ic)}</div>` : ""}
    <div class="main"><div class="t">${t}</div>${s ? `<div class="s">${s}</div>` : ""}</div>
    ${rt || rs ? `<div class="r"><div class="t ${rClass}">${rt}</div>${rs ? `<div class="s">${rs}</div>` : ""}</div>` : ""}
    ${extra}
  </div>`;

const kv = (pairs) => `<div class="kv">${pairs.map(([k, v]) => `<div><span>${k}</span><span>${v}</span></div>`).join("")}</div>`;

/**
 * Gráfica de línea minimalista. Al pasar el dedo (o el ratón) por encima,
 * llama a onScrub(i) con el punto señalado; al soltar, onScrub(null).
 */
function lineChart(el, pts, { onScrub = () => {}, empty = "Sin datos en este periodo", higherIsBetter = true } = {}) {
  if (!el) return;
  if (pts.length < 2) { el.innerHTML = `<div class="empty-chart">${empty}</div>`; return; }
  const W = el.clientWidth || 375, H = el.clientHeight || 200, P = 12;
  const vs = pts.map((p) => p.v);
  let min = Math.min(...vs), max = Math.max(...vs);
  if (max === min) { max += 1; min -= 1; }
  const X = (i) => (i / (pts.length - 1)) * (W - 2 * P) + P;
  const Y = (v) => P + (1 - (v - min) / (max - min)) * (H - 2 * P);
  const last = pts.length - 1;
  const rising = vs[last] >= vs[0];
  const color = (higherIsBetter ? rising : !rising) ? "var(--up)" : "var(--down)";
  const d = pts.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join("");

  el.style.setProperty("--accent-range", color);
  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <line x1="0" x2="${W}" y1="${Y(vs[0])}" y2="${Y(vs[0])}" stroke="#3a3a3c" stroke-width="1.2" stroke-dasharray="1.5 5"/>
      <path d="${d}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle class="end" cx="${X(last)}" cy="${Y(vs[last])}" r="4.5" fill="${color}"/>
      <g class="cursor" style="display:none">
        <line y1="0" y2="${H}" stroke="#636366" stroke-width="1"/>
        <circle r="6" fill="${color}" stroke="#000" stroke-width="2.5"/>
      </g>
    </svg>`;

  const svg = el.querySelector("svg");
  const cur = el.querySelector(".cursor");
  const [cl, cc] = cur.children;
  const at = (clientX) => {
    const r = svg.getBoundingClientRect();
    const t = Math.min(1, Math.max(0, (clientX - r.left - P * (r.width / W)) / (r.width - 2 * P * (r.width / W))));
    const i = Math.round(t * last);
    cur.style.display = "";
    cl.setAttribute("x1", X(i)); cl.setAttribute("x2", X(i));
    cc.setAttribute("cx", X(i)); cc.setAttribute("cy", Y(vs[i]));
    onScrub(i);
  };
  const reset = () => { cur.style.display = "none"; onScrub(null); };
  svg.addEventListener("pointerdown", (e) => at(e.clientX));
  svg.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || e.buttons || e.pressure) at(e.clientX); });
  svg.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") reset(); });
  svg.addEventListener("pointerleave", reset);
  svg.addEventListener("pointercancel", reset);
  // color de los botones de periodo a juego con la tendencia
  el.nextElementSibling?.style.setProperty("--accent-range", color);
}

// =====================================================================
// Sesión (login)
// =====================================================================
async function showApp(session) {
  $("#login").classList.toggle("hidden", !!session);
  $("#main").classList.toggle("hidden", !session);
  if (session) await openView(currentView);
}

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#login-error").textContent = "";
  const { error } = await db.auth.signInWithPassword({
    email: $("#login-email").value.trim(),
    password: $("#login-password").value,
  });
  if (error) $("#login-error").textContent = "Email o contraseña incorrectos";
});

$("#profile-btn").addEventListener("click", () => openProfile());

db.auth.onAuthStateChange((event, session) => {
  // setTimeout: Supabase recomienda no llamar a la base de datos dentro de este callback
  if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "INITIAL_SESSION") setTimeout(() => showApp(session), 0);
});

// =====================================================================
// Navegación
// =====================================================================
const TITLES = { hoy: "Hoy", entrenar: "Nuevo entreno", carreras: "Carreras", comida: "Comida", progreso: "Calistenia", perfil: "Perfil", coach: "Entrenador" };
let currentView = "hoy";

document.querySelectorAll(".tabbar button").forEach((b) => b.addEventListener("click", () => openView(b.dataset.view)));

async function openView(name) {
  currentView = name;
  document.querySelectorAll(".tabbar button").forEach((b) => b.classList.toggle("active", b.dataset.view === (name === "entrenar" ? "progreso" : name)));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("hidden", v.id !== "view-" + name));
  $("#view-title").textContent = TITLES[name];
  pgDetail = null;   // al cambiar de pestaña, las fichas se cierran
  runDetail = null;
  if (name !== "comida") foodDate = null;
  setBack(null);
  window.scrollTo(0, 0);
  try { await VIEWS[name](); } catch (err) { console.error(err); }
}

// =====================================================================
// Ejercicios
// =====================================================================
const FAMILY_ORDER = ["empuje", "tirón", "pierna", "core", "skill"];
let exercises = null;
async function loadExercises(force = false) {
  if (exercises && !force) return exercises;
  const { data, error } = await db.from("exercises").select("*").order("family").order("progression_level");
  check(error);
  exercises = data;
  return exercises;
}
const exById = (id) => exercises?.find((e) => e.id === Number(id));
function exerciseOptions() {
  const groups = {};
  for (const e of exercises) (groups[e.family || "otros"] ??= []).push(e);
  const fams = [...FAMILY_ORDER.filter((f) => groups[f]), ...Object.keys(groups).filter((f) => !FAMILY_ORDER.includes(f))];
  return fams.map((f) =>
    `<optgroup label="${esc(cap(f))}">` +
    groups[f].map((e) => `<option value="${e.id}">${esc(e.name)}${e.is_isometric ? " (seg)" : ""}</option>`).join("") +
    `</optgroup>`).join("");
}

// =====================================================================
// HOY
// =====================================================================
const CHECKIN_FIELDS = [
  { key: "energy", label: "Energía", lo: "agotado", hi: "a tope", positive: true },
  { key: "soreness_legs", label: "Agujetas piernas", sub: "correr, pierna", lo: "nada", hi: "muchas", positive: false },
  { key: "soreness_upper", label: "Agujetas tren superior", sub: "empuje, tirón, core", lo: "nada", hi: "muchas", positive: false },
  { key: "stress", label: "Estrés", lo: "tranquilo", hi: "mucho", positive: false },
];
const goodness = (f, n) => (f.positive ? n : 6 - n);
// agujetas del día = las peores de las dos zonas (los check-ins antiguos solo tienen "soreness")
const sorenessOf = (c) => (c.soreness_legs || c.soreness_upper ? Math.max(c.soreness_legs || 0, c.soreness_upper || 0) : c.soreness);
// Preparación 0-100: media de energía, agujetas, estrés (check-in) y sueño.
// El sueño sale de la puntuación de Garmin; si esa noche no hay, de la nota antigua del check-in; si no, no cuenta.
function readiness(c, sleepScore) {
  if (!c || !c.energy || !sorenessOf(c) || !c.stress) return null;
  const parts = [(c.energy - 1) / 4, (5 - sorenessOf(c)) / 4, (5 - c.stress) / 4];
  if (sleepScore != null) parts.push(sleepScore / 100);
  else if (c.sleep_quality) parts.push((c.sleep_quality - 1) / 4);
  return Math.round((parts.reduce((s, x) => s + x, 0) / parts.length) * 100);
}
function readinessText(p) {
  if (p == null) return "";
  if (p >= 69) return "Día para apretar";
  if (p >= 38) return "Entreno normal";
  return "Día suave o descanso";
}
const readinessClass = (p) => (p >= 69 ? "up" : p >= 38 ? "warn" : "down");

// ---------------------------------------------------------------------
// Recomendación del día — preparando una maratón
// Junta: recuperación (sueño, HRV, pulso en reposo, Body Battery, check-in),
// carga reciente (km, sesiones duras, tirada larga) y agujetas por zona.
// ---------------------------------------------------------------------
const HARD_LABELS = new Set(["TEMPO", "LACTATE_THRESHOLD", "VO2MAX", "ANAEROBIC_CAPACITY", "SPEED"]);
const isHardRun = (r) => HARD_LABELS.has(r.training_label) || (r.aerobic_te || 0) >= 3.8 || (r.anaerobic_te || 0) >= 2;
const pc = (s) => fmtPace(Math.round(s));

// ---------------------------------------------------------------------
// Sesión de fuerza concreta: elige tipo (tren superior / piernas de corredor / completa)
// según lo que hiciste por última vez, tus ejercicios con historial y la fase de la maratón.
// history: [{ exercise_id, date, vals: [reps o segundos por serie] }] (más reciente primero)
// ---------------------------------------------------------------------
const RUNNER_EXERCISES = [
  ["Elevación de gemelos a una pierna", "pierna", 8, false],
  ["Peso muerto a una pierna", "pierna", 9, false],
  ["Step-up a banco", "pierna", 10, false],
  ["Plancha lateral", "core", 7, true],
];
const STR_PREF = {
  empuje: ["Flexiones", "Fondos en paralelas", "Pike push-ups", "Flexiones diamante"],
  "tirón": ["Dominadas", "Remo australiano", "Dominadas supinas (chin-ups)", "Dominadas negativas"],
  pierna: ["Sentadilla búlgara", "Peso muerto a una pierna", "Elevación de gemelos a una pierna", "Step-up a banco", "Puente de glúteo a una pierna"],
  core: ["Plancha lateral", "Hollow body hold", "Plancha", "Elevaciones de rodillas colgado"],
};
const STR_TARGET = { base: 3, build: 2, specific: 2, taper: 1, raceweek: 1, post: 1, none: 2 };

function strengthPlan({ today, phaseKey, noLegs = false, short = false, exercises, history }) {
  if (!exercises?.length) return null;
  const ago = (d) => Math.round((new Date(today + "T12:00") - new Date(d + "T12:00")) / 864e5);
  const byId = Object.fromEntries(exercises.map((e) => [e.id, e]));
  const famOf = (id) => byId[id]?.family;
  const lastFam = {};
  for (const h of history) { const f = famOf(h.exercise_id); if (f && (!lastFam[f] || h.date > lastFam[f])) lastFam[f] = h.date; }
  const since = (f) => (lastFam[f] ? ago(lastFam[f]) : 99);
  const upperSince = Math.min(since("empuje"), since("tirón"));
  const legsSince = since("pierna");
  const light = phaseKey === "taper" || phaseKey === "raceweek" || phaseKey === "post";
  let sets = { base: 4, build: 3, specific: 3, taper: 2, raceweek: 2, post: 2 }[phaseKey] ?? 3;

  let type;
  if (short) type = !noLegs && legsSince >= 3 ? "legs" : "upper";
  else if (noLegs) type = "upper";
  else if (legsSince >= 4 && upperSince >= 4) type = "full";
  else type = legsSince >= upperSince ? "legs" : "upper";
  if (short) sets = Math.max(2, sets - 1);

  const COMPOSE = {
    upper: { name: "Tren superior", focus: "empuje, tirón y core", parts: [["empuje", 2], ["tirón", 2], ["core", 1]] },
    legs: { name: "Piernas de corredor", focus: "una pierna, gemelos y core", parts: [["pierna", 3], ["core", 1]] },
    full: { name: "Completa", focus: "piernas, empuje, tirón y core", parts: [["pierna", 2], ["empuje", 1], ["tirón", 1], ["core", 1]] },
  };
  const comp = COMPOSE[type];
  let parts = comp.parts;
  if (short) parts = parts.filter(([f]) => f !== "core");
  if (light) parts = parts.map(([f, n]) => [f, Math.min(n, 1)]).concat(type === "legs" ? [["pierna", 1]] : []);

  const lastOf = (id) => history.find((h) => h.exercise_id === id);
  const used = new Set();
  const pick = (fam, n) => {
    const pref = STR_PREF[fam] || [];
    const cands = exercises.filter((e) => e.family === fam && !used.has(e.id));
    const score = (e) => {
      const l = lastOf(e.id);
      if (l) return -1000 + ago(l.date);                 // con historial: el más reciente primero
      const i = pref.indexOf(e.name);
      return i >= 0 ? i : 100 + (e.progression_level || 0);
    };
    return cands.sort((a, b) => score(a) - score(b)).slice(0, n);
  };

  const items = [];
  for (const [fam, n] of parts) {
    for (const e of pick(fam, n)) {
      used.add(e.id);
      const iso = !!e.is_isometric;
      const l = lastOf(e.id);
      const perSide = /una pierna|búlgara|step-up|lateral|zancada/i.test(e.name);
      let target, num, last = null;
      if (l && l.vals.length) {
        const best = Math.max(...l.vals);
        const n0 = l.vals.length;
        num = light ? Math.max(1, best - (iso ? 5 : 2)) : n0 >= sets ? best + (iso ? 5 : 1) : best;
        last = { date: l.date, txt: `${n0}×${best}${iso ? " s" : ""}` };
      } else {
        num = iso ? 30 : fam === "pierna" ? (/gemelos/i.test(e.name) ? 15 : 10) : /dominada/i.test(e.name) ? 5 : 10;
      }
      target = `${sets} × ${num}${iso ? " s" : ""}${perSide ? (fam === "core" ? " por lado" : " por pierna") : ""}`;
      items.push({ id: e.id, name: e.name, iso, sets, num, target, last });
    }
  }
  if (!items.length) return null;
  const min = Math.max(15, Math.round((items.reduce((s, i) => s + i.sets, 0) * 2.2 + (short ? 3 : 8)) / 5) * 5);
  return { type, name: comp.name, focus: comp.focus, items, min, light };
}

// ---------------------------------------------------------------------
// Planning detallado de una carrera: calentamiento, bloque principal y vuelta a la calma,
// con km, ritmo, zona y duración estimada (sale del texto del plan + tus ritmos)
// ---------------------------------------------------------------------
function buildRunPlan(r, easy, easyMid) {
  const d = r.detail || "";
  const sec = (p) => { const [a, b] = p.split(":").map(Number); return a * 60 + b; };
  const ez = easyMid || 400; // s/km si no hay predicción
  const steps = [];
  let km = 0, s = 0, m;
  const add = (name, what, pace, zone, kms, secs, hard = false) => { steps.push({ name, what, pace, zone, hard }); km += kms || 0; s += secs || 0; };
  if ((m = d.match(/^(\d+) km suave \+ (\d+) × (\d+) km a ([\d:]+) \/km(?: \((.+?)\))? \+ (\d+) km$/))) {
    const [, w, n, dk, p, rec, c] = m, N = +n, D = +dk;
    add("Calentamiento", `${w} km suave + 4 aceleraciones de 20 s`, easy, "Z1–Z2", +w, +w * ez + 120);
    const recKm = /1 km/.test(rec || "") ? 1 : 0;
    add("Bloque principal", `${N} × ${D} km`, `${p} /km`, D >= 3 ? "Z3" : "Z4", N * D, N * D * sec(p), true);
    add("Recuperación entre series", rec || "2 min trotando suave", rec && recKm ? easy : "trote muy suave", "Z1–Z2", (N - 1) * recKm, (N - 1) * (recKm ? ez : 120));
    add("Vuelta a la calma", `${c} km muy suave + 5 min estirando`, easy, "Z1", +c, +c * ez + 300);
  } else if ((m = d.match(/^(\d+) km suave \+ (\d+) × \((.+)\) \+ (\d+) km$/))) {
    const [, w, n, blk, c] = m;
    add("Calentamiento", `${w} km suave`, easy, "Z1–Z2", +w, +w * ez);
    add("Bloque principal", `${n} × (${blk})`, "alegre = algo más rápido que maratón, sin agonizar", "Z3 en lo alegre", +n * 0.45, +n * 180, true);
    add("Vuelta a la calma", `${c} km suave`, easy, "Z1", +c, +c * ez + 300);
  } else if ((m = d.match(/^(\d+) km suaves \+ (\d+) × 20 s rápidos/))) {
    const [, k, n] = m;
    add("Rodaje", `${k} km suaves`, easy, "Z1–Z2", +k, +k * ez);
    add("Progresivos", `${n} × 20 s rápidos, 1 min andando entre medias`, "rápido pero relajado, técnica", "—", 0.6, +n * 80, true);
    add("Vuelta a la calma", "5 min andando + estirar", "", "Z1", 0, 300);
  } else if ((m = d.match(/^(\d+) km: los últimos (\d+) km a ([\d:]+) \/km, el resto a (.+)$/))) {
    const [, k, f, p] = m;
    add("Primeros km", `${+k - +f} km suaves (el primero aún más lento)`, easy, "Z2", +k - +f, (+k - +f) * ez);
    add("Final a ritmo maratón", `${f} km`, `${p} /km`, "Z3", +f, +f * sec(p), true);
    add("Vuelta a la calma", "5–10 min andando + estirar", "", "Z1", 0, 450);
  } else if ((m = d.match(/^(\d+)(?:–(\d+))? km a (.+)$/))) {
    const k = m[2] ? (+m[1] + +m[2]) / 2 : +m[1];
    add("Empieza", "1 km aún más lento de lo normal", easy, "Z1", 1, ez + 20);
    add("Rodaje", `${Math.max(0, k - 1)} km constantes`, easy, r.kind === "long" ? "Z2" : "Z1–Z2", k - 1, (k - 1) * ez);
    add("Vuelta a la calma", "5 min andando + estirar gemelos, isquios y cuádriceps", "", "Z1", 0, 300);
  } else if ((m = d.match(/^Sal a ([\d:]+) \/km/))) {
    const p = m[1];
    add("Antes", "Desayuno 3 h antes (lo probado) · 10 min trotando muy suave + 3 aceleraciones", "", "Z1", 0, 0);
    add("Km 0–10", "Contención: igual o un pelo más lento que el ritmo objetivo", `${p} /km`, "Z3", 10, 10 * sec(p), true);
    add("Km 10–30", "Ritmo constante; gel cada 30–40 min y agua en cada avituallamiento", `${p} /km`, "Z3", 20, 20 * sec(p), true);
    add("Km 30–42", "Si vas bien, aprieta poco a poco; si no, mantén", `${p} /km o algo más`, "Z3–Z4", 12.2, 12.2 * sec(p), true);
  } else if ((m = d.match(/^(\d+)–(\d+) min/))) {
    const mins = (+m[1] + +m[2]) / 2;
    add("Rodaje", d, easy, "Z1–Z2", (mins * 60) / ez, mins * 60);
  } else {
    add("Plan", d, "", "", 0, 0);
  }
  const TIPS = {
    easy: ["Tienes que poder hablar en frases completas todo el rato.", "Si el pulso pasa a Z3, baja el ritmo aunque parezca muy lento: hoy suma base, no velocidad."],
    long: ["Lleva agua. Si pasas de 75 min, toma un gel cada 30–40 min (practica lo que usarás en la maratón).", "Sal más lento de lo que te pide el cuerpo: la segunda mitad debe salir igual o un poco más rápida."],
    hard: ["Calienta bien antes del bloque principal.", "Clava el ritmo indicado, no más rápido: la última serie tiene que salir igual que la primera."],
    race: ["Desayuna 3 h antes lo que hayas probado en entrenos.", "Primeros 10 km a ritmo o un pelo más lento; gel cada 30–40 min y agua en cada avituallamiento."],
  };
  return { steps, km: Math.round(km * 10) / 10, min: Math.round(s / 60), tips: TIPS[r.kind] || [] };
}

// técnica básica de los ejercicios más habituales
const EX_CUES = {
  "Sentadilla búlgara": "Pie de atrás sobre un banco. Baja recto hasta que la rodilla de atrás casi toque el suelo; la de delante no se va hacia dentro.",
  "Peso muerto a una pierna": "Cadera atrás y espalda recta; la pierna libre sube alineada con el tronco. Lento, buscando equilibrio.",
  "Elevación de gemelos a una pierna": "En el borde de un escalón: baja del todo el talón y sube al máximo, 1 s arriba. Clave para Aquiles y gemelos.",
  "Step-up a banco": "Sube empujando solo con la pierna de arriba, sin impulsarte con la de abajo. Baja controlando.",
  "Puente de glúteo a una pierna": "Talón cerca del glúteo, sube la cadera hasta alinear rodilla-cadera-hombro y aprieta 1 s.",
  "Plancha lateral": "Cuerpo en línea recta, cadera arriba; codo bajo el hombro.",
  "Plancha": "Glúteos y abdomen apretados, sin hundir la zona lumbar.",
  "Dominadas": "Desde brazos estirados hasta barbilla por encima de la barra. Con banda: apunta −kg de la banda.",
  "Fondos en paralelas": "Baja hasta que el hombro quede a la altura del codo; codos hacia atrás, no abiertos.",
  "Remo australiano": "Cuerpo recto como una tabla; lleva el pecho a la barra juntando escápulas.",
  "Flexiones": "Manos a la anchura de hombros, codos a ~45°, pecho casi al suelo.",
  "Curl de bíceps": "Codos pegados al cuerpo, sin balancearte; baja lento.",
  "Fondos de tríceps": "Codos hacia atrás, baja hasta 90° y sube sin bloquear del todo.",
  "Dragon flag (progresión)": "Desde arriba, baja lo más lento que puedas con el cuerpo recto; si se arquea, encoge las piernas.",
};

function planSheetHtml(r) {
  const bits = [];
  if (r.runPlan) {
    const p = r.runPlan;
    bits.push(`
      <div class="ps-sum">${p.km ? `<div><b>≈ ${num(p.km, p.km % 1 ? 1 : 0)}</b><span>km</span></div>` : ""}${p.min ? `<div><b>≈ ${p.min}</b><span>min</span></div>` : ""}<div><b>${r.kind === "hard" ? "Calidad" : r.kind === "long" ? "Larga" : "Suave"}</b><span>tipo</span></div></div>
      <div class="ps-steps">${p.steps.map((s, i) => `
        <div class="ps-step ${s.hard ? "hard" : ""}">
          <i>${i + 1}</i>
          <div><b>${s.name}</b><span>${s.what}</span>${s.pace || s.zone ? `<em>${[s.pace, s.zone].filter((x) => x && x !== "—").join(" · ")}</em>` : ""}</div>
        </div>`).join("")}</div>
      ${p.tips.length ? `<div class="ps-tips">${p.tips.map((t) => `<p>${t}</p>`).join("")}</div>` : ""}`);
  }
  if (r.plan) {
    const p = r.plan;
    bits.push(`
      ${r.runPlan ? `<h3 class="ps-h">Después: fuerza · ${p.name.toLowerCase()}</h3>` : ""}
      <div class="ps-sum"><div><b>≈ ${p.min}</b><span>min</span></div><div><b>${p.items.length}</b><span>ejercicios</span></div><div><b>1,5–2'</b><span>descanso</span></div></div>
      <div class="ps-steps">
        <div class="ps-step"><i>0</i><div><b>Calentamiento</b><span>5 min de movilidad (cadera, tobillos, hombros) + 1 serie fácil del primer ejercicio</span></div></div>
        ${p.items.map((it, i) => `
        <div class="ps-step hard">
          <i>${i + 1}</i>
          <div><b>${esc(it.name)} <strong>${it.target}</strong></b>
            <span>${EX_CUES[it.name] || "Técnica limpia; para 1–2 repeticiones antes del fallo."}</span>
            ${it.last ? `<em>Última vez: ${it.last.txt}</em>` : `<em>Primera vez: empieza cómodo</em>`}</div>
        </div>`).join("")}
      </div>
      <button class="btn primary full" id="ps-start" style="margin-top:14px">Empezar este entreno</button>`);
  }
  if (!bits.length) bits.push(`<p class="reco-why">${r.detail}</p>`);
  const dot = (w) => (w >= 2 ? "down" : w === 1 ? "warn" : "up");
  const head = `${r.alt ? `<p class="reco-alt" style="margin-top:4px">${r.alt}</p>` : ""}${r.tip ? `<p class="reco-tip"><i></i>${r.tip}</p>` : ""}`;
  const tail = `
    ${r.raceDate ? `<h3 class="ps-h">Tu preparación</h3>${phaseTimelineHtml(r.raceDate, r.today, r.label)}` : ""}
    ${r.why || r.sig.length || r.missing.length ? `<h3 class="ps-h">Por qué te lo recomiendo</h3>
      ${r.why ? `<p class="reco-why" style="margin-top:4px">${r.why}</p>` : ""}
      ${r.sig.length ? `<div class="reco-sig">${r.sig.map((x) => `<span><i class="${dot(x.w)}"></i>${x.t}</span>`).join("")}</div>` : ""}
      ${r.missing.length ? `<p class="reco-why">Para afinarla: ${r.missing.join(" y ")}.</p>` : ""}` : ""}`;
  return `
    <div class="sheet-head"><b>${r.title}</b><button class="icon-btn" id="sh-close" aria-label="Cerrar">✕</button></div>
    <div class="sheet-body plan-sheet">${head}${bits.join("")}${r.fromClaude ? `<button class="btn outline full" id="ps-move" style="margin-top:14px">↔ Cambiar de día</button>` : ""}${tail}</div>`;
}

function openPlanSheet(r) {
  const sh = $("#sheet");
  sh.innerHTML = planSheetHtml(r);
  sh.classList.remove("hidden");
  document.body.classList.add("noscroll");
  $("#sh-close").addEventListener("click", closeSheet);
  $("#ps-start")?.addEventListener("click", () => { closeSheet(); startPlannedWorkout(r.plan); });
  $("#ps-move")?.addEventListener("click", async () => { await openCalendar(r.today || localISO()); $("#cdd-mv-open")?.click(); });
}

// Fases hasta la carrera (días que faltan → fase, tope de tirada larga, cada cuántos días toca calidad)
function racePhase(daysTo) {
  if (daysTo == null || daysTo < -14) return { key: "none", name: "", longCap: 30, hardGap: 3 };
  if (daysTo < 0) return { key: "post", name: "Recuperación tras la carrera" };
  if (daysTo === 0) return { key: "race", name: "Día de carrera" };
  if (daysTo <= 7) return { key: "raceweek", name: "Semana de carrera" };
  if (daysTo <= 21) return { key: "taper", name: "Afinado (bajar carga)", longCap: daysTo <= 14 ? 16 : 22, hardGap: 4 };
  if (daysTo <= 63) return { key: "specific", name: "Específica", longCap: 32, hardGap: 3 };
  if (daysTo <= 112) return { key: "build", name: "Construcción", longCap: 28, hardGap: 3 };
  return { key: "base", name: "Base", longCap: 22, hardGap: 6 };
}

function recommendToday({ today, ck, g, runs, wos, daily, race, gym }) {
  const ago = (d) => Math.round((new Date(today + "T12:00") - new Date(d + "T12:00")) / 864e5);
  const daysTo = race?.race_date ? -ago(race.race_date) : null;
  const phase = racePhase(daysTo);
  const raceName = race?.race_name || "Maratón";
  const label = phase.key === "none" ? "Entreno de hoy"
    : phase.key === "post" ? `${raceName} · ${phase.name}`
    : daysTo === 0 ? `${raceName} · ¡hoy!`
    : `${raceName} · ${daysTo > 13 ? `faltan ${Math.floor(daysTo / 7)} semanas` : daysTo === 1 ? "es mañana" : `faltan ${daysTo} días`} · ${phase.name}`;
  const kmOf = (r) => (r.distance_m || 0) / 1000;
  const dow = new Date(today + "T12:00").getDay(); // 0 domingo … 6 sábado
  const monday = mondayOf(today);

  // --- ritmos a partir de la predicción de maratón / media del reloj ---
  const pred = daily.find((d) => d.race_marathon_s);
  const mp = pred ? pred.race_marathon_s / 42.195 : null;            // ritmo maratón
  const hmp = pred?.race_half_s ? pred.race_half_s / 21.0975 : null; // ritmo media ≈ umbral
  const easy = mp ? `${pc(mp + 30)}–${pc(mp + 65)} /km` : "ritmo en el que puedas hablar";

  // --- carga reciente ---
  const past = runs.filter((r) => r.date < today);
  const ranToday = runs.filter((r) => r.date === today);
  const lastRun = past[0];
  const lastHard = past.find(isHardRun);
  const daysSinceHard = lastHard ? ago(lastHard.date) : 99;
  const km = (a, b) => runs.filter((r) => ago(r.date) >= a && ago(r.date) <= b).reduce((s, r) => s + kmOf(r), 0);
  const km7 = km(0, 6), kmBase = km(7, 27) / 3;
  const longest28 = Math.max(0, ...runs.filter((r) => ago(r.date) <= 27).map(kmOf));
  const longKm = Math.max(12, longest28 * 0.8);
  const longThisWeek = runs.some((r) => r.date >= monday && kmOf(r) >= longKm);
  const easyRuns = runs.filter((r) => ago(r.date) <= 27 && kmOf(r) < longKm).map(kmOf).sort((a, b) => a - b);
  const easyKm = Math.min(12, Math.max(5, Math.round(easyRuns.length ? easyRuns[Math.floor(easyRuns.length / 2)] : 7)));
  const caliToday = wos.some((w) => w.date === today);
  const lastCali = wos.find((w) => w.date < today);
  const daysSinceCali = lastCali ? ago(lastCali.date) : 99;
  const yesterdayRun = lastRun && ago(lastRun.date) === 1 ? lastRun : null;
  const yesterdayBig = yesterdayRun && (isHardRun(yesterdayRun) || kmOf(yesterdayRun) >= longKm);

  // --- señales de recuperación: w 2 = alerta, 1 = ojo, -1 = bien ---
  const sig = [];
  const add = (w, t) => sig.push({ w, t });
  const sh = g.sleep_seconds ? g.sleep_seconds / 3600 : null;
  if (sh != null) sh < 6 ? add(2, `Solo ${num(sh)} h de sueño`) : sh < 7 ? add(1, `${num(sh)} h de sueño, algo corto`) : sh >= 7.5 && add(-1, `${num(sh)} h de sueño`);
  if (g.sleep_score != null) g.sleep_score < 50 ? add(2, `Calidad de sueño baja (${g.sleep_score})`) : g.sleep_score < 65 ? add(1, `Calidad de sueño regular (${g.sleep_score})`) : g.sleep_score >= 80 && add(-1, `Buen sueño (${g.sleep_score})`);
  const hs = String(g.hrv_status || "").toUpperCase();
  if (hs === "LOW" || hs === "POOR") add(2, "HRV por debajo de lo normal");
  else if (hs === "UNBALANCED") add(1, "HRV desequilibrado");
  else if (hs === "BALANCED") add(-1, "HRV equilibrado");
  const rhrs = daily.map((d) => d.resting_hr).filter(Boolean);
  const rhrAvg = rhrs.length >= 5 ? rhrs.reduce((s, x) => s + x, 0) / rhrs.length : null;
  if (g.resting_hr && rhrAvg) {
    const d = g.resting_hr - rhrAvg;
    d >= 5 ? add(2, `Pulso en reposo +${Math.round(d)} sobre tu media`) : d >= 3 && add(1, `Pulso en reposo algo alto (+${Math.round(d)})`);
  }
  if (g.body_battery_high != null) g.body_battery_high < 40 ? add(2, `Body Battery bajo (${g.body_battery_high})`) : g.body_battery_high < 60 ? add(1, `Body Battery a medias (${g.body_battery_high})`) : g.body_battery_high >= 80 && add(-1, `Body Battery alto (${g.body_battery_high})`);
  if (ck?.energy) ck.energy <= 2 ? add(2, "Te notas con poca energía") : ck.energy >= 4 && add(-1, "Te notas con energía");
  if (ck?.stress >= 4) add(1, "Día con mucho estrés");
  if (kmBase > 10 && km7 > kmBase * 1.3) add(1, `Esta semana llevas ${num(km7, 0)} km, bastante más que tu media (${num(kmBase, 0)})`);
  const fatigue = sig.filter((s) => s.w > 0).reduce((s, x) => s + x.w, 0);
  const legs = ck?.soreness_legs || 0, upper = ck?.soreness_upper || 0;
  if (legs >= 4) add(2, "Muchas agujetas en las piernas");
  if (upper >= 4) add(1, "Muchas agujetas en el tren superior");

  const state = fatigue >= 4 ? ["down", "Toca recuperar"] : fatigue >= 2 ? ["warn", "Recuperación justa"] : ["up", "Recuperado"];
  const caliOk = upper <= 3 && daysSinceCali >= 2;
  // fuerza: objetivo semanal según la fase y sesión concreta
  const caliWeek = new Set(wos.filter((w) => w.date >= monday && w.date <= today).map((w) => w.date)).size;
  const caliTarget = STR_TARGET[phase.key] ?? 2;
  const legsBlocked = legs > 2 || yesterdayBig || ((dow === 5 || dow === 6) && !longThisWeek) || phase.key === "raceweek";
  const plan = (o = {}) => gym ? strengthPlan({ today, phaseKey: phase.key, exercises: gym.exercises, history: gym.history, noLegs: legsBlocked, ...o }) : null;
  const caliRec = (o = {}) => {
    const p = plan(o);
    return p
      ? { title: `Fuerza · ${p.name}`, detail: `${p.min - 5}–${p.min + 5} min · ${p.focus}`, kind: "cali", plan: p,
          why: `Llevas ${caliWeek} de ${caliTarget} sesiones de fuerza esta semana (objetivo de la fase ${phase.name.toLowerCase() || "actual"}). La fuerza, sobre todo a una pierna y gemelos, previene lesiones y mejora la economía de carrera.` }
      : { title: "Calistenia", detail: "40–50 min · empuje, tirón y core", kind: "cali" };
  };
  const cali = caliRec();
  const strengthDue = caliWeek < caliTarget && daysSinceCali >= 2 && upper <= 3;
  let r;

  const sessionsQuality = {
    base: [
      { title: "Fartlek suave", detail: `2 km suave + 8 × (1 min alegre / 2 min suave) + 2 km`, why: "En la fase base, una sesión alegre a la semana basta: activa sin cansar." },
      { title: "Rodaje con progresivos", detail: `${easyKm} km suaves + 6 × 20 s rápidos (1 min andando entre medias)`, why: "Los progresivos mejoran la técnica y la cadencia sin sumar fatiga." },
    ],
    build: [
      { title: "Series de umbral", detail: `2 km suave + 5 × 1 km${hmp ? ` a ${pc(hmp)} /km` : " a ritmo fuerte pero controlado"} (2 min trote) + 1 km`, why: "El umbral sube el ritmo que puedes aguantar durante la maratón." },
      { title: "Ritmo maratón", detail: `2 km suave + 3 × 3 km${mp ? ` a ${pc(mp)} /km` : " a ritmo de carrera"} (1 km suave entre medias) + 1 km`, why: "Acostumbra a las piernas al ritmo de la carrera." },
    ],
    specific: [
      { title: "Ritmo maratón largo", detail: `2 km suave + 3 × 5 km${mp ? ` a ${pc(mp)} /km` : " a ritmo de carrera"} (1 km suave entre medias) + 1 km`, why: "Fase específica: muchos km al ritmo exacto de la carrera." },
      { title: "Series de umbral", detail: `2 km suave + 4 × 2 km${hmp ? ` a ${pc(hmp)} /km` : " a ritmo fuerte pero controlado"} (2 min trote) + 1 km`, why: "Mantiene el umbral alto para que el ritmo maratón te resulte cómodo." },
    ],
    taper: [
      { title: "Recordatorio de ritmo", detail: `2 km suave + 2 × 3 km${mp ? ` a ${pc(mp)} /km` : " a ritmo de carrera"} + 1 km`, why: "Afinado: se baja el volumen pero se mantiene un poco de ritmo para llegar fresco y con chispa." },
    ],
  };
  sessionsQuality.none = sessionsQuality.build;
  const week = Math.floor(new Date(today + "T12:00") / (7 * 864e5));
  const qList = sessionsQuality[phase.key] || [];
  const quality = qList.length ? qList[week % qList.length] : null;

  if (phase.key === "race") {
    r = { title: "¡Día de carrera!", detail: `Sal${mp ? ` a ${pc(mp)} /km` : " a tu ritmo objetivo"} y no más rápido los primeros 10 km`, kind: "race",
      why: "Desayuna lo que hayas probado en los entrenos, bebe en cada avituallamiento y toma geles cada 30–40 min.", alt: "¡Disfrútala!" };
  } else if (phase.key === "post") {
    const d = -daysTo;
    r = d <= 7
      ? { title: "Recuperación", detail: "Descanso, paseos y movilidad", kind: "rest", why: `Han pasado ${d} ${d === 1 ? "día" : "días"} desde la carrera: los músculos aún se están reparando. Nada de correr fuerte.`, alt: d >= 4 && upper <= 3 ? "Si te apetece, calistenia suave de tren superior." : "" }
      : { title: "Rodaje suave", detail: `30–40 min a ${easy}`, kind: "easy", why: "Segunda semana tras la carrera: vuelve poco a poco, solo suave." };
  } else if (phase.key === "raceweek") {
    if (ranToday.length) r = { title: "Hoy ya has corrido ✓", detail: "Semana de carrera: ahora a descansar", kind: "done" };
    else if (daysTo === 1) r = { title: "Descanso o 20 min muy suaves", detail: "Con 4 progresivos de 20 s para soltar", kind: "rest", why: "Mañana es la carrera: deja las piernas frescas, cena carbohidratos y acuéstate pronto." };
    else if (daysTo === 2) r = { title: "Descanso", detail: "Paseo y movilidad", kind: "rest", why: "Dos días antes de la carrera: descanso y carga de carbohidratos." };
    else if (daysTo === 4 || daysTo === 5) r = { title: "Últimos km a ritmo", detail: `2 km suave + 2 × 2 km${mp ? ` a ${pc(mp)} /km` : " a ritmo de carrera"} + 1 km`, kind: "hard", why: "Una última sesión corta para recordar el ritmo, sin cansarte." };
    else r = { title: "Rodaje corto", detail: `5–6 km a ${easy}`, kind: "easy", why: "Semana de carrera: poco volumen, todo suave." };
    if (!r.alt && phase.key === "raceweek") r.alt = "Esta semana, calistenia solo ligera y sin llegar al fallo.";
  } else if (ranToday.length) {    const k = ranToday.reduce((s, x) => s + kmOf(x), 0);
    r = { title: "Hoy ya has corrido ✓", detail: `${num(k)} km hechos`, kind: "done",
      alt: "Ahora a recuperar: come bien, estira y duerme 8 h." };
    if (!caliToday && strengthDue && fatigue < 3) {
      const p = plan({ short: true, noLegs: legsBlocked || ranToday.some((x) => isHardRun(x) || kmOf(x) >= longKm) });
      if (p) { r.plan = p; r.alt = `Si te apetece, fuerza corta: ${p.name.toLowerCase()} (~${p.min} min). Te quedan ${caliTarget - caliWeek} sesiones esta semana.`; }
    }
  } else if (fatigue >= 4 || ck?.energy === 1) {
    r = { title: "Descanso", detail: "Paseo de 30 min y movilidad", kind: "rest",
      alt: "Un día de descanso a tiempo te deja entrenar mejor el resto de la semana." };
  } else if (legs >= 4) {
    r = caliOk && fatigue < 3
      ? { ...caliRec({ noLegs: true }), alt: "Piernas cargadas: hoy nada de correr ni fuerza de pierna." }
      : { title: "Descanso activo", detail: "Paseo, bici suave o movilidad 20–30 min", kind: "rest" };
  } else if (caliToday) {
    r = { title: "Calistenia hecha ✓", detail: "Ya has entrenado hoy", kind: "done",
      alt: fatigue < 2 && legs <= 2 && !yesterdayBig ? `Si te apetece, 30 min muy suaves (${easy}).` : "Hoy toca recuperar." };
  } else if ((dow === 6 || dow === 0) && !longThisWeek && fatigue <= 1 && legs <= 2 && !yesterdayBig) {
    const target = phase.key === "taper" ? (longest28 ? Math.min(phase.longCap, Math.max(12, Math.round(longest28 * 0.7))) : 12)
      : Math.min(phase.longCap, longest28 ? Math.max(12, Math.round(longest28 + (km7 > kmBase * 1.3 ? 0 : 1.5))) : 12);
    const mpFinish = phase.key === "specific" && target >= 20 && mp;
    r = { title: "Tirada larga", detail: mpFinish ? `${target} km: los últimos 6 km a ${pc(mp)} /km, el resto a ${easy}` : `${target} km a ${easy}`, kind: "long",
      why: phase.key === "taper" ? "Afinado: la tirada larga se acorta para llegar descansado a la carrera."
        : `Es la sesión clave de la semana. En la fase ${phase.name.toLowerCase() || "actual"} el tope es ${phase.longCap} km; súbela poco a poco (+1–2 km por semana).`,
      alt: dow === 6 ? "Si hoy no puedes, muévela a mañana." : "" };
  } else if (yesterdayBig) {
    r = caliOk
      ? { ...caliRec({ noLegs: true }), alt: `Ayer fue ${isHardRun(yesterdayRun) ? "un día duro" : "tirada larga"}: hoy, piernas en reposo o 30 min muy suaves.` }
      : { title: "Rodaje de recuperación", detail: `30–40 min muy suave (${easy})`, kind: "easy",
          alt: `Ayer fue ${isHardRun(yesterdayRun) ? "un día duro" : "tirada larga"}: hoy solo soltar piernas.` };
  } else if (quality && daysSinceHard >= phase.hardGap && fatigue <= 1 && legs <= 2 && !(dow === 5 && !longThisWeek)) {
    r = { ...quality, kind: "hard" };
  } else if (caliOk && lastRun && ago(lastRun.date) <= 1) {
    r = { ...cali, alt: `Opcional: 20–30 min suaves antes (${easy}).` };
  } else {
    r = { title: "Rodaje suave", detail: `${easyKm} km a ${easy}`, kind: "easy",
      why: "La mayor parte de la preparación de una maratón son kilómetros suaves: construyen la base sin cansarte.",
      alt: "" };
    if (strengthDue) {
      const p = plan({ short: true });
      if (p) { r.plan = p; r.alt = `Después del rodaje: fuerza corta, ${p.name.toLowerCase()} (~${p.min} min). Llevas ${caliWeek} de ${caliTarget} esta semana.`; }
    }
  }

  // consejo de intensidad: % del tiempo corriendo en Z1–Z2 en las últimas 4 semanas
  const z = [0, 0, 0, 0, 0];
  runs.filter((x) => ago(x.date) <= 27 && Array.isArray(x.hr_zones_s)).forEach((x) => x.hr_zones_s.forEach((s, i) => (z[i] += s || 0)));
  const ztot = z.reduce((s, x) => s + x, 0);
  const easyPct = ztot ? Math.round(((z[0] + z[1]) / ztot) * 100) : null;
  const tip = easyPct != null && easyPct < 60 && (r.kind === "easy" || r.kind === "long")
    ? `Solo el ${easyPct} % de tu carrera fue suave el último mes (ideal ~80 %): frena.` : "";

  const missing = [];
  if (!ck?.energy) missing.push("haz el check-in");
  if (!g.sleep_seconds) missing.push("duerme con el reloj puesto (sueño, HRV y pulso en reposo)");
  const RUNK = { easy: 1, long: 1, hard: 1, race: 1 };
  if (RUNK[r.kind]) r.runPlan = buildRunPlan(r, easy, mp ? mp + 47 : null);
  return { ...r, label, phaseKey: phase.key, raceDate: daysTo != null && daysTo >= 0 ? race.race_date : null, today, state, sig: sig.sort((a, b) => b.w - a.w), tip, missing };
}

// tema (color + icono) de cada tipo de entreno
const RECO_THEME = {
  easy: ["t-easy", "run", "Suave"], long: ["t-long", "run", "Tirada larga"], hard: ["t-hard", "trend", "Calidad"],
  cali: ["t-cali", "dumbbell", "Fuerza"], rest: ["t-rest", "moon", "Recuperación"], done: ["t-rest", "sun", "Hecho"],
  race: ["t-easy", "run", "Carrera"],
};
const PHASES = [["base", "Base"], ["build", "Constr."], ["specific", "Específica"], ["taper", "Afinado"], ["raceweek", "Carrera"]];

// saca 2-3 cifras grandes del texto del plan cuando es un rodaje
function recoStats(r) {
  let m = r.detail.match(/^(\d+(?:–\d+)?) km a ([\d:]+–[\d:]+) \/km$/);
  if (m) return [[m[1], "km"], [m[2], "ritmo /km"], [r.kind === "long" ? "Z2" : "Z1–Z2", "zona"]];
  m = r.detail.match(/^(\d+–\d+) min (?:a |muy suave \()([\d:]+–[\d:]+) \/km\)?$/);
  if (m) return [[m[1], "min"], [m[2], "ritmo /km"], ["Z1–Z2", "zona"]];
  m = r.detail.match(/^(\d+–\d+) min · (.+)$/);
  if (m) return [[m[1], "min"], [cap(m[2]), "contenido"]];
  return null;
}

// línea temporal de la preparación: cada fase con sus fechas, ancho proporcional a su duración y "Hoy" marcado
const PHASE_COLORS = { base: "var(--c-prot)", build: "var(--up)", specific: "var(--c-carb)", taper: "var(--c-fat)", raceweek: "var(--c-coral)" };
function phaseTimelineHtml(raceDate, today, label, mini = false) {
  const dn = (d) => Math.round(Date.parse(d + "T12:00:00") / 864e5);
  const start = today < addDays(raceDate, -140) ? today : addDays(raceDate, -140);
  const segs = [
    ["base", "Base", start, addDays(raceDate, -113)],
    ["build", "Construcción", addDays(raceDate, -112), addDays(raceDate, -64)],
    ["specific", "Específica", addDays(raceDate, -63), addDays(raceDate, -22)],
    ["taper", "Afinado", addDays(raceDate, -21), addDays(raceDate, -8)],
    ["raceweek", "Semana de carrera", addDays(raceDate, -7), raceDate],
  ].filter(([, , a, b]) => dn(b) >= dn(a));
  const total = dn(raceDate) - dn(start) + 1;
  const t = dn(today);
  const pos = Math.min(100, Math.max(0, ((t - dn(start) + 0.5) / total) * 100));
  const weekNo = Math.floor((t - dn(start)) / 7) + 1, weeks = Math.round(total / 7);
  const len = (a, b) => dn(b) - dn(a) + 1;
  const wk = (n) => (n < 7 ? `${n} días` : `${Math.round(n / 7)} sem`);
  if (mini) return `
    <div class="tl mini">
      <div class="tl-bar">
        ${segs.map(([k, , a, b]) => {
          const n = len(a, b), fill = Math.min(100, Math.max(0, ((t - dn(a) + 1) / n) * 100));
          return `<div class="tl-seg" style="flex:${n};--pc:${PHASE_COLORS[k]}"><span style="width:${fill}%"></span></div>`;
        }).join("")}
        <div class="tl-now" style="left:${pos}%"></div>
      </div>
      <div class="phase-cap">${label} · semana ${Math.max(1, weekNo)} de ${weeks}</div>
    </div>`;
  return `
    <div class="tl">
      <div class="tl-bar">
        ${segs.map(([k, , a, b]) => {
          const n = len(a, b), fill = Math.min(100, Math.max(0, ((t - dn(a) + 1) / n) * 100));
          return `<div class="tl-seg" style="flex:${n};--pc:${PHASE_COLORS[k]}"><span style="width:${fill}%"></span></div>`;
        }).join("")}
        <div class="tl-now" style="left:${pos}%"><b>Hoy</b></div>
      </div>
      <div class="tl-ends"><span>${shortDate(start)}</span><span>🏁 ${shortDate(raceDate)}</span></div>
      <div class="tl-legend">
        ${segs.map(([k, l, a, b]) => {
          const now = t >= dn(a) && t <= dn(b), past = t > dn(b);
          return `<div class="${now ? "now" : past ? "past" : ""}"><i style="background:${PHASE_COLORS[k]}"></i><b>${l}</b><span>${shortDate(a)} – ${shortDate(b)}</span><em>${now ? "ahora" : wk(len(a, b))}</em></div>`;
        }).join("")}
      </div>
      <div class="phase-cap">${label} · semana ${Math.max(1, weekNo)} de ${weeks}</div>
    </div>`;
}

function planHtml(p, open) {
  const d = (iso) => { const [y, m, dd] = iso.split("-"); return `${Number(dd)}/${Number(m)}`; };
  return `
    <details class="rc-plan" ${open ? "open" : ""}>
      <summary><span>${open ? "Tu sesión de hoy" : `Ver sesión de fuerza (${p.items.length} ejercicios)`}</span><em>~${p.min} min</em></summary>
      ${p.items.map((i) => `
        <div class="rc-ex">
          <div><b>${esc(i.name)}</b><span>${i.last ? `última: ${i.last.txt} · ${d(i.last.date)}` : "primera vez: empieza cómodo"}</span></div>
          <em>${i.target}</em>
        </div>`).join("")}
      <p class="reco-why">${p.light ? "Fase de afinado: sin llegar al fallo, solo mantener." : "Descanso 1,5–2 min entre series. Si te sobran 2 repeticiones en todas, la próxima subirá sola."}</p>
      <button class="btn primary full" id="rc-start">Empezar este entreno</button>
    </details>`;
}

function recoHtml(r) {
  const dot = (w) => (w >= 2 ? "down" : w === 1 ? "warn" : "up");
  const more = r.why || r.sig.length || r.missing.length;
  const [cls, ic, kindName] = RECO_THEME[r.kind] || RECO_THEME.easy;
  const stats = recoStats(r);
  const pi = PHASES.findIndex(([k]) => k === r.phaseKey);
  const ROW_LABEL = { "ritmo /km": ["Ritmo", " /km"], zona: ["Zona", ""], contenido: ["Trabajo", ""] };
  const rows = stats ? stats.slice(1).map(([v, l]) => { const [lab, suf] = ROW_LABEL[l] || [cap(l), ""]; return [lab, v + suf]; }) : [];
  const RUN = { easy: 1, long: 1, hard: 1, race: 1 };
  const todo = [];
  if (RUN[r.kind]) todo.push(["run", "Carrera"]);
  if (r.plan) todo.push(["str", `Fuerza · ${r.plan.type === "legs" ? "piernas" : r.plan.type === "upper" ? "tren sup." : "completa"}${r.kind !== "cali" && !r.fromClaude ? " (opcional)" : ""}`]);
  if (r.kind === "rest") todo.push(["rest", "Descanso"]);
  if (r.kind === "cali" && !r.plan) todo.push(["str", "Fuerza"]);
  const todoHtml = todo.length ? `<div class="rc-todo"><span>Hoy toca</span>${todo.map(([k, t], i) => `${i ? "<em>+</em>" : ""}<b class="td-${k}">${t}</b>`).join("")}</div>` : "";
  return `
    <h2 class="section-title reco-h">${r.fromClaude ? "Plan de Claude" : "Entreno de hoy"} <span class="reco-state ${r.state[0]}"><i></i>${r.state[1]}</span></h2>
    <div class="reco compact ${cls}" data-open-plan role="button" tabindex="0">
      ${todoHtml}
      <div class="rc-body">
        <div class="rc-badge">
          <div class="rc-ic">${icon(ic)}</div>
          ${stats ? `<b>${stats[0][0]}</b><span>${stats[0][1]}</span>` : `<span class="rc-kind">${kindName}</span>`}
        </div>
        <div class="rc-right">
          <div class="rc-title">${r.title}<span class="rc-more">Ver plan ›</span></div>
          ${rows.length ? rows.map(([l, v]) => `<div class="rc-row"><span>${l}</span><b>${v}</b></div>`).join("")
            : `<div class="rc-detail">${r.detail}</div>`}
        </div>
      </div>
      ${pi >= 0 && r.raceDate ? phaseTimelineHtml(r.raceDate, r.today, r.label, true) : ""}
    </div>`;
}

// tarjeta de comida de Hoy: anillo de calorías + macros compactas
function foodCardHtml(ate, t) {
  const R = 46, C = 2 * Math.PI * R;
  const pct = t.target ? Math.min(1, ate.kcal / t.target) : 0;
  const over = t.target && ate.kcal > t.target;
  const left = t.target ? t.target - ate.kcal : null;
  const mini = (k, label, v, goal) => `
    <div class="fm m-${k}">
      <div class="fm-top"><span><i></i>${label}</span><b>${num(v, 0)}<em>${goal ? ` / ${num(goal, 0)} g` : " g"}</em></b></div>
      <div class="fm-track"><span style="width:${goal ? Math.min(100, (v / goal) * 100) : 0}%"></span></div>
    </div>`;
  return `
    <div class="food-card" id="h-food-sum">
      <div class="fc-ring">
        <svg viewBox="0 0 110 110">
          <defs><linearGradient id="fc-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7ef0b0"/><stop offset="1" stop-color="#1fa860"/></linearGradient></defs>
          <circle cx="55" cy="55" r="${R}" fill="none" stroke="#1f1f22" stroke-width="10"/>
          <circle cx="55" cy="55" r="${R}" fill="none" stroke="${over ? "var(--down)" : "url(#fc-g)"}" stroke-width="10" stroke-linecap="round"
            stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}" transform="rotate(-90 55 55)"/>
        </svg>
        <div class="fc-center"><b>${fmtKcal(ate.kcal)}</b><span>${t.target ? `de ${fmtKcal(t.target)}` : "kcal"}</span></div>
      </div>
      <div class="fc-right">
        <div class="fc-left">${left == null ? `<span class="when">Rellena tu perfil</span>`
          : left >= 0 ? `<b class="up">${fmtKcal(left)}</b> kcal por comer` : `<b class="down">+${fmtKcal(-left)}</b> kcal de más`}</div>
        ${mini("p", "Proteína", ate.p, t.protein)}${mini("c", "Carbos", ate.c, t.carbs)}${mini("f", "Grasa", ate.f, t.fat)}
      </div>
    </div>`;
}

let hoyRange = 30;
let editingCheckin = false;
let checkin = {};

// =====================================================================
// CALENDARIO: lo que toca cada día (plan importado) y lo que hiciste (reloj + calistenia)
// =====================================================================
const CAL_KIND = (tipo) => { const t = norm(tipo); return t === "carrera" || t === "running" ? "run" : t === "fuerza" || t === "calistenia" ? "str" : t === "descanso" ? "rest" : ""; };
const WD = ["L", "M", "X", "J", "V", "S", "D"];

async function loadDone(from, to) {
  const [acts, wos] = await Promise.all([
    db.from("garmin_activities").select("date,type,name,distance_m,duration_s").gte("date", from).lte("date", to),
    db.from("workouts").select("id,date,workout_sets(exercise_id)").gte("date", from).lte("date", to),
  ]);
  const done = {};
  for (const a of acts.data || []) {
    const d = (done[a.date] ??= { runs: [], other: [], wos: [] });
    (/running/i.test(a.type || "") ? d.runs : d.other).push(a);
  }
  for (const w of wos.data || []) (done[w.date] ??= { runs: [], other: [], wos: [] }).wos.push(w);
  return done;
}

function dayMarks(date, done) {
  const p = planRows.find((r) => r.date === date);
  const d = done[date];
  const ks = p ? [p.tipo, ...((p.data?.extra || []).map((e) => e.tipo))].map(CAL_KIND).filter(Boolean) : [];
  const did = d && (d.runs.length || d.wos.length || d.other.length);
  return `<span class="cd-marks">${[...new Set(ks)].map((k) => `<i class="cd-${k}"></i>`).join("")}${did ? `<b class="cd-done">✓</b>` : ""}</span>`;
}

function weekStripHtml(today, done) {
  const mon = mondayOf(today);
  return `
    <div class="cal-week">
      <div class="cw-head"><span>Esta semana</span><button class="btn link" id="cal-open">Calendario ›</button></div>
      <div class="cw-days">${[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const d = addDays(mon, i);
        return `<button class="cw-day ${d === today ? "today" : ""} ${d < today ? "past" : ""}" data-day="${d}"><span>${WD[i]}</span><b>${Number(d.slice(8))}</b>${dayMarks(d, done)}</button>`;
      }).join("")}</div>
    </div>`;
}

let calMonth = null;
let calChanged = false;
async function openCalendar(focus) {
  const today = localISO();
  await loadExercises().catch(() => {});
  calMonth = (focus || today).slice(0, 7);
  const sh = $("#sheet");
  sh.classList.remove("hidden");
  document.body.classList.add("noscroll");
  await renderCalendar(focus || today);
}

async function renderCalendar(selected) {
  const sh = $("#sheet");
  const today = localISO();
  const first = calMonth + "-01";
  const start = mondayOf(first);
  const last = addDays(localISO(new Date(+calMonth.slice(0, 4), +calMonth.slice(5, 7), 0)), 0);
  const end = addDays(mondayOf(last), 6);
  const done = await loadDone(start, end);
  const title = new Date(first + "T12:00").toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  const cells = [];
  for (let d = start; d <= end; d = addDays(d, 1)) cells.push(d);
  sh.innerHTML = `
    <div class="sheet-head"><b>Calendario</b><button class="icon-btn" id="sh-close" aria-label="Cerrar">✕</button></div>
    <div class="sheet-body">
      <div class="cal-nav"><button id="cal-prev" aria-label="Mes anterior">‹</button><b>${cap(title)}</b><button id="cal-next" aria-label="Mes siguiente">›</button></div>
      <div class="cal-grid">
        ${WD.map((w) => `<span class="cal-wd">${w}</span>`).join("")}
        ${cells.map((d) => `<button class="cal-day ${d.slice(0, 7) !== calMonth ? "out" : ""} ${d === today ? "today" : ""} ${d === selected ? "sel" : ""}" data-day="${d}"><b>${Number(d.slice(8))}</b>${dayMarks(d, done)}</button>`).join("")}
      </div>
      <button class="btn outline full co-open" style="margin-top:10px">✨ Pedir cambios al plan</button>
      <div class="cal-legend"><span><i class="cd-run"></i>Carrera</span><span><i class="cd-str"></i>Fuerza</span><span><i class="cd-rest"></i>Descanso</span><span><b class="cd-done">✓</b>Hecho</span></div>
      <div id="cal-detail">${dayDetailHtml(selected, done)}</div>
    </div>`;
  $("#sh-close").addEventListener("click", () => { closeSheet(); if (calChanged) { calChanged = false; VIEWS[currentView]?.(); } });
  sh.querySelector(".co-open")?.addEventListener("click", () => openCoach());
  $("#cal-prev").addEventListener("click", () => { const d = new Date(calMonth + "-15T12:00"); d.setMonth(d.getMonth() - 1); calMonth = localISO(d).slice(0, 7); renderCalendar(calMonth + "-01"); });
  $("#cal-next").addEventListener("click", () => { const d = new Date(calMonth + "-15T12:00"); d.setMonth(d.getMonth() + 1); calMonth = localISO(d).slice(0, 7); renderCalendar(calMonth + "-01"); });
  sh.querySelectorAll(".cal-day").forEach((b) => b.addEventListener("click", () => {
    sh.querySelectorAll(".cal-day").forEach((x) => x.classList.toggle("sel", x === b));
    $("#cal-detail").innerHTML = dayDetailHtml(b.dataset.day, done);
    bindDayDetail();
  }));
  bindDayDetail();
}

function dayDetailHtml(date, done) {
  const p = planRows.find((r) => r.date === date);
  const s = p?.data;
  const d = done[date];
  const parts = [];
  const one = (s) => {
    const k = CAL_KIND(s.tipo);
    let body = "";
    if (k === "run") {
      const steps = (s.pasos || []).map((x) => `<div class="cdd-step"><b>${esc(x.nombre || "")}</b><span>${[x.repeticiones > 1 ? `${x.repeticiones} ×` : "", x.km ? `${x.km} km` : x.minutos ? `${x.minutos} min` : "", x.ritmo ? `a ${esc(x.ritmo)} /km` : "", x.zona ? `· ${esc(x.zona)}` : "", x.recuperacion ? `(rec. ${x.recuperacion.km ? x.recuperacion.km + " km" : (x.recuperacion.minutos || 2) + " min"})` : ""].filter(Boolean).join(" ")}</span></div>`).join("");
      const st = strengthSessionFor(s);
      const stHtml = st && st !== s ? `<div class="cdd-sub"><b>💪 ${esc(st.titulo || "Fuerza")}</b>${st.ejercicios.map((e) => `<div class="cdd-step"><b>${esc(e.nombre)}</b><span>${e.series || 3} × ${e.segundos != null ? `${e.segundos} s` : e.reps || "?"}${e.kg ? ` (${kgTxt(+e.kg)})` : ""}</span></div>`).join("")}<button class="btn primary full cdd-start" data-date="${date}" style="margin-top:8px">Empezar fuerza</button></div>` : "";
      body = `${s.detalle ? `<p class="cdd-text">${esc(s.detalle)}</p>` : ""}${steps}${(s.extra || []).some((e) => norm(e.tipo) === "fuerza") ? "" : stHtml}
        <p class="cdd-watch">${p.garmin_workout_id ? "⌚ En tu reloj (Entrenamiento → Calendario)" : String(p.garmin_status || "").startsWith("error") ? "⌚ No se pudo enviar al reloj" : "⌚ Se enviará al reloj en la próxima sincronización"}</p>`;
    } else if (k === "str") {
      body = (s.ejercicios || []).map((e) => `<div class="cdd-step"><b>${esc(e.nombre)}</b><span>${e.series || 3} × ${e.segundos != null ? `${e.segundos} s` : e.reps || "?"}${e.kg ? ` (${kgTxt(+e.kg)})` : ""}</span></div>`).join("")
        + `<button class="btn primary full cdd-start" data-date="${date}" style="margin-top:10px">${date < localISO() ? "Apuntar este entreno" : "Empezar este entreno"}</button>`;
    } else body = s.detalle ? `<p class="cdd-text">${esc(s.detalle)}</p>` : "";
    parts.push(`<div class="cdd-block"><div class="cdd-h"><i class="cd-${k}"></i><b>${esc(s.titulo || s.tipo)}</b><em>Plan</em></div>${body}</div>`);
  };
  if (s) {
    [s, ...(s.extra || [])].forEach(one);
    parts.push(`
      <div class="cdd-move" id="cdd-move">
        <button class="btn outline" id="cdd-mv-open">↔ Mover a otro día</button>
        <button class="btn link muted" id="cdd-rm" data-date="${date}">Quitar</button>
      </div>
      <div class="cdd-move-form hidden" id="cdd-mv-form">
        <label class="fld">Nuevo día<input type="date" id="cdd-mv-date" value="${addDays(date, 1)}"></label>
        <div class="grid-2"><button class="btn primary full" id="cdd-mv-go" data-date="${date}">Mover</button><button class="btn outline full" id="cdd-mv-cancel">Cancelar</button></div>
        <p class="note">Si ese día ya tiene sesión, se intercambian. Si es una carrera, el reloj se actualiza en la próxima sincronización.</p>
      </div>`);
  }
  if (d) {
    const items = [
      ...d.runs.map((a) => `🏃 ${num((a.distance_m || 0) / 1000, 1)} km · ${hm(a.duration_s)} · ${fmtPace(paceSec(a.duration_s, a.distance_m))} /km`),
      ...d.wos.map((w) => `💪 Calistenia · ${(w.workout_sets || []).length} series`),
      ...d.other.map((a) => `⌚ ${esc(a.name || a.type)} · ${hm(a.duration_s)}`),
    ];
    if (items.length) parts.push(`<div class="cdd-block"><div class="cdd-h"><b class="cd-done">✓</b><b>Hecho</b></div>${items.map((t) => `<div class="cdd-step"><span>${t}</span></div>`).join("")}</div>`);
  }
  return `<h3 class="ps-h">${niceDate(date)}</h3>${parts.join("") || `<p class="note">Nada planificado ni registrado este día.</p>`}`;
}

// mover (o intercambiar) la sesión del plan de un día a otro
async function movePlanDay(from, to) {
  const a = planRows.find((r) => r.date === from);
  if (!a || !to || to === from) return false;
  const b = planRows.find((r) => r.date === to);
  if (b && !confirm(`El ${niceDate(to).toLowerCase()} ya tiene «${b.titulo || b.tipo}». ¿Intercambio los dos días?`)) return false;
  const row = (r, date) => ({
    date, tipo: r.tipo, titulo: r.titulo, deleted: false,
    data: { ...r.data, fecha: date, extra: r.data?.extra?.map((e) => ({ ...e, fecha: date })) },
    garmin: garminSteps({ ...r.data, fecha: date }),
    garmin_workout_id: r.garmin_workout_id || null,   // el robot borra el antiguo y lo vuelve a crear en el día nuevo
    garmin_hash: null,
    garmin_status: r.tipo === "carrera" ? "pendiente" : null,
  });
  if (!planInDb) {
    const plan = getPlan() || { sesiones: [] };
    plan.sesiones = plan.sesiones.map((x) => (x.fecha === from ? { ...x, fecha: to } : b && x.fecha === to ? { ...x, fecha: from } : x));
    setPlan(plan);
  } else {
    const full = async (d) => (await db.from("planned_sessions").select("*").eq("date", d).maybeSingle()).data;
    const ra = await full(from), rb = b ? await full(to) : null;
    const rows = [row(ra, to)];
    if (rb) rows.push(row(rb, from));
    const { error } = await db.from("planned_sessions").upsert(rows, { onConflict: "date" });
    check(error);
    if (!rb) { const { error: e2 } = await db.from("planned_sessions").delete().eq("date", from); check(e2); }
  }
  await loadPlan();
  toast(b ? "Días intercambiados" : `Movido al ${niceDate(to).toLowerCase()}`);
  return true;
}

async function removePlanDay(date) {
  const a = planRows.find((r) => r.date === date);
  if (!a || !confirm(`¿Quitar «${a.titulo || a.tipo}» del plan? Si está en el reloj, se quitará en la próxima sincronización.`)) return false;
  if (planInDb) { const { error } = await db.from("planned_sessions").update({ deleted: true }).eq("date", date); check(error); }
  else { const plan = getPlan(); if (plan) { plan.sesiones = plan.sesiones.filter((x) => x.fecha !== date); setPlan(plan); } }
  await loadPlan();
  toast("Quitado del plan");
  return true;
}

function bindDayDetail() {
  $("#cdd-mv-open")?.addEventListener("click", () => { $("#cdd-move").classList.add("hidden"); $("#cdd-mv-form").classList.remove("hidden"); });
  $("#cdd-mv-cancel")?.addEventListener("click", () => { $("#cdd-mv-form").classList.add("hidden"); $("#cdd-move").classList.remove("hidden"); });
  $("#cdd-mv-go")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget, from = btn.dataset.date, to = $("#cdd-mv-date").value;
    if (!to) return toast("Elige el día nuevo");
    if (to === from) return toast("Es el mismo día: elige otro");
    btn.disabled = true; btn.textContent = "Moviendo…";
    try {
      if (await movePlanDay(from, to)) { calMonth = to.slice(0, 7); await renderCalendar(to); calChanged = true; }
      else { btn.disabled = false; btn.textContent = "Mover"; }
    } catch (err) {
      console.error(err);
      toast("No se pudo mover: " + (err?.message || err));
      btn.disabled = false; btn.textContent = "Mover";
    }
  });
  $("#cdd-rm")?.addEventListener("click", async (e) => {
    const d = e.currentTarget.dataset.date;
    if (await removePlanDay(d)) { await renderCalendar(d); calChanged = true; }
  });
  document.querySelectorAll(".cdd-start").forEach((b) => b.addEventListener("click", async (e) => {
    const date = e.currentTarget.dataset.date;
    const st = strengthSessionFor(planSessionFor(date));
    if (!st) return;
    await loadExercises();
    closeSheet();
    startPlannedWorkout(claudeStrength(st), date);
  }));
}

// ---------- plan de la semana (Carreras y Calistenia) ----------
// km previstos de una carrera: de los pasos para el reloj (distancia, o tiempo × ritmo)
function plannedKm(row) {
  const walk = (steps) => (steps || []).reduce((s, x) => {
    if (x.k === "repeat") return s + (x.n || 1) * walk(x.steps);
    if (x.dist) return s + x.dist / 1000;
    if (x.secs) { const pace = x.pace ? (x.pace[0] + x.pace[1]) / 2 : 400; return s + x.secs / pace; }
    return s;
  }, 0);
  const g = row.garmin || garminSteps(row.data || {}) || [];
  return walk(g);
}
const sessionsOf = (row) => [row.data, ...((row.data?.extra) || [])].filter(Boolean);

function weekPlanHtml(kind, done, today) {
  const mon = mondayOf(today), sun = addDays(mon, 6);
  const rows = planRows.filter((r) => r.date >= mon && r.date <= sun);
  const items = [];
  for (const r of rows) for (const s of sessionsOf(r)) {
    const t = norm(s.tipo);
    if (kind === "run" && t === "carrera") items.push({ date: r.date, s, km: plannedKm(r === null ? {} : { ...r, data: s, garmin: s === r.data ? r.garmin : null }) });
    if (kind === "str" && t === "fuerza") items.push({ date: r.date, s, sets: (s.ejercicios || []).reduce((a, e) => a + (Number(e.series) || 3), 0) });
  }
  const daysDone = (d) => kind === "run" ? (done[d]?.runs || []) : (done[d]?.wos || []);
  const doneKm = Object.entries(done).filter(([d]) => d >= mon && d <= sun).reduce((s, [, v]) => s + (v.runs || []).reduce((a, x) => a + (x.distance_m || 0) / 1000, 0), 0);
  const doneN = Object.entries(done).filter(([d]) => d >= mon && d <= sun).reduce((s, [, v]) => s + (kind === "run" ? v.runs.length : v.wos.length), 0);
  const planKm = items.reduce((t, x) => t + (x.km || 0), 0);
  const planSets = items.reduce((t, x) => t + (x.sets || 0), 0);
  const total = kind === "run" ? `${num(doneKm, doneKm < 10 ? 1 : 0)} / ${num(planKm, 0)} km` : `${doneN} / ${items.length} sesiones · ${planSets} series`;
  const pct = kind === "run" ? (planKm ? Math.min(100, (doneKm / planKm) * 100) : 0) : (items.length ? Math.min(100, (doneN / items.length) * 100) : 0);
  // una fila de 7 días: lo previsto cada día y ✓ si está hecho
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const d = addDays(mon, i);
    const its = items.filter((x) => x.date === d);
    const did = daysDone(d).length > 0;
    const v = !its.length ? "" : kind === "run" ? `${num(its.reduce((t, x) => t + (x.km || 0), 0), 0)}` : `${its.reduce((t, x) => t + (x.sets || 0), 0)}`;
    const ttl = its.map((x) => x.s.titulo || x.s.tipo).join(" + ");
    return `<button class="wp-day ${d === today ? "today" : ""} ${its.length ? "has" : ""} ${did ? "done" : ""}" data-day="${d}" title="${esc(ttl)}">
      <span>${WD[i]}</span><b>${did ? "✓" : v || "·"}</b></button>`;
  }).join("");
  return `
    <div class="wp">
      <div class="wp-head"><span>Plan semana</span><b>${items.length ? total : "sin plan"}</b><button class="btn link wp-cal">Calendario ›</button></div>
      <div class="wp-days">${days}</div>
      ${items.length ? `<div class="wp-bar"><span style="width:${pct}%"></span></div>` : ""}
    </div>`;
}

function bindWeekPlan(root) {
  root.querySelectorAll(".wp-day").forEach((b) => b.addEventListener("click", () => openCalendar(b.dataset.day)));
  root.querySelector(".wp-cal")?.addEventListener("click", () => openCalendar(localISO()));
}

// ejercicios + historial de los últimos 60 días para la sesión de fuerza
async function loadGym(today) {
  await loadExercises();
  // añade una vez los ejercicios de fuerza para corredores si aún no están
  const missing = RUNNER_EXERCISES.filter(([n]) => !exercises.some((e) => e.name === n));
  if (missing.length) {
    const { error } = await db.from("exercises").upsert(
      missing.map(([name, family, progression_level, is_isometric]) => ({ name, family, progression_level, is_isometric })),
      { onConflict: "name", ignoreDuplicates: true });
    if (!error) await loadExercises(true);
  }
  const { data, error } = await db.from("workout_sets")
    .select("exercise_id,set_number,reps,seconds,workouts!inner(date)")
    .gte("workouts.date", addDays(today, -60));
  check(error);
  const by = {};
  for (const x of data || []) {
    const ex = exById(x.exercise_id);
    const v = (ex?.is_isometric ? x.seconds : x.reps) || 0;
    const k = x.exercise_id + "|" + x.workouts.date;
    (by[k] ??= { exercise_id: x.exercise_id, date: x.workouts.date, sets: [] }).sets.push([x.set_number, v]);
  }
  const history = Object.values(by)
    .map((h) => ({ exercise_id: h.exercise_id, date: h.date, vals: h.sets.sort((a, b) => a[0] - b[0]).map((z) => z[1]) }))
    .sort((a, b) => b.date.localeCompare(a.date));
  return { exercises, history };
}

// rellena el entreno con la sesión propuesta y abre la pantalla de apuntar
async function startPlannedWorkout(plan, date = localISO()) {
  if (!plan) return;
  const missing = plan.items.filter((i) => !i.id);
  if (missing.length) {
    const { data, error } = await db.from("exercises").upsert(
      missing.map((i) => ({ name: i.name, family: FAMILY_ORDER.includes(i.family) ? i.family : "empuje", is_isometric: i.iso })),
      { onConflict: "name" }).select("id,name");
    check(error);
    await loadExercises(true);
    for (const i of missing) i.id = data.find((d) => d.name === i.name)?.id || exercises.find((e) => e.name === i.name)?.id;
  }
  if (draft.blocks.length && !draft.auto && !confirm("Ya tienes un entreno a medias. ¿Lo sustituyo por esta sesión?")) return;
  draft = {
    date, rpe: "", notes: "",
    blocks: plan.items.map((i) => ({
      exercise_id: i.id,
      sets: Array.from({ length: i.sets }, () => ({ reps: i.iso ? "" : String(i.num), seconds: i.iso ? String(i.num) : "", kg: i.kg ? String(i.kg) : "", rpe: "", done: false })),
    })),
  };
  saveDraft();
  toast("Sesión cargada: ajusta lo que hagas de verdad");
  openWorkout();
}

async function viewHoy() {
  const el = $("#view-hoy");
  const today = localISO();
  const monday = mondayOf(today);

  const [cks, gd, runs, wos, eaten, gsleep, target, rRuns, rWos, rDaily, rProf] = await Promise.all([
    db.from("daily_checkin").select("*").gte("date", addDays(today, -400)).order("date"),
    db.from("garmin_daily").select("*").eq("date", today).maybeSingle(),
    db.from("garmin_activities").select("date,distance_m,duration_s,avg_hr").ilike("type", "%running%").gte("date", monday).order("start_time", { ascending: false }),
    db.from("workouts").select("id").gte("date", monday),
    db.from("meals").select("grams,food:foods(kcal_100g,protein_100g,carbs_100g,fat_100g)").eq("date", today),
    db.from("garmin_daily").select("date,sleep_seconds,sleep_score").gte("date", addDays(today, -400)).not("sleep_seconds", "is", null),
    dayTarget(today),
    db.from("garmin_activities").select("date,distance_m,duration_s,aerobic_te,anaerobic_te,training_label,hr_zones_s")
      .ilike("type", "%running%").gte("date", addDays(today, -35)).order("start_time", { ascending: false }),
    db.from("workouts").select("date").gte("date", addDays(today, -21)).order("date", { ascending: false }),
    db.from("garmin_daily").select("date,resting_hr,race_half_s,race_marathon_s").gte("date", addDays(today, -30)).order("date", { ascending: false }),
    db.from("profile").select("race_date,race_name").eq("id", 1).maybeSingle(),
  ]);
  [cks, gd, runs, wos, eaten, gsleep, rRuns, rWos, rDaily, rProf].forEach((r) => check(r.error));
  const ate = sumMacros((eaten.data || []).map((m) => macroOf(m.food, m.grams)));
  const left = target.target ? target.target - ate.kcal : null;

  const all = cks.data || [];
  const sleepBy = Object.fromEntries((gsleep.data || []).map((r) => [r.date, r]));
  const rd = (c) => readiness(c, c ? sleepBy[c.date]?.sleep_score ?? null : null);
  const todayCk = all.find((c) => c.date === today);
  const prevCk = [...all].reverse().find((c) => c.date < today && rd(c) != null);
  checkin = todayCk ? { ...todayCk } : { date: today };
  const done = !!todayCk && !editingCheckin;
  const pToday = rd(todayCk);
  const pPrev = rd(prevCk);
  const g = gd.data || {};

  const heroDelta = pToday == null
    ? `<span class="when">Haz el check-in de abajo para calcularla</span>`
    : `<span class="${readinessClass(pToday)}">${readinessText(pToday)}</span>` +
      (pPrev != null ? ` · ${deltaHtml(pToday, pPrev, { decimals: 0, suffix: prevCk.date === addDays(today, -1) ? "vs ayer" : "vs último" })}` : "");

  // descanso, todo del reloj: horas dormidas y puntuación de sueño de Garmin (0-100)
  const since = addDays(today, -(hoyRange - 1));
  const nights = (gsleep.data || []).filter((r) => r.date >= since).sort((a, b) => a.date.localeCompare(b.date));
  const hoursPts = nights.map((r) => ({ date: r.date, v: r.sleep_seconds / 3600 }));
  const qualPts = nights.filter((r) => r.sleep_score != null).map((r) => ({ date: r.date, v: r.sleep_score }));
  const avg = (pts) => (pts.length ? pts.reduce((s, p) => s + p.v, 0) / pts.length : null);
  const rangeWord = { 7: "7 días", 30: "1 mes", 90: "3 meses", 365: "1 año" }[hoyRange];
  const rest = {
    hours: { pts: hoursPts, fmt: (v) => `${num(v)}<small>h</small>`, avg: avg(hoursPts), avgFmt: (v) => `${num(v)} h` },
    qual: { pts: qualPts, fmt: (v) => `${v}<small>/100</small>`, avg: avg(qualPts), avgFmt: (v) => num(v, 0) },
  };
  const miniTile = (id, label, r) => `
    <div class="mini">
      <div class="mini-label">${label}</div>
      <div class="mini-value" id="${id}-value">${r.pts.length ? r.fmt(r.pts.at(-1).v) : "—"}</div>
      <div class="mini-sub" id="${id}-sub">${r.avg != null ? `media ${rangeWord}: ${r.avgFmt(r.avg)}` : "sin datos"}</div>
      <div class="chart mini-chart" id="${id}-chart"></div>
    </div>`;

  const weekKm = (runs.data || []).reduce((s, r) => s + (r.distance_m || 0), 0) / 1000;
  const lastRun = (runs.data || [])[0];

  const gym = await loadGym(today).catch((e) => { console.error(e); return null; });
  let reco = recommendToday({ today, ck: todayCk, g, runs: rRuns.data || [], wos: rWos.data || [], daily: rDaily.data || [], race: rProf.data, gym });
  await loadPlan().catch(console.error);
  const claudeToday = planSessionFor(today);
  const weekDone = await loadDone(mondayOf(today), addDays(mondayOf(today), 6)).catch(() => ({}));
  if (claudeToday) reco = recoFromClaude(reco, claudeToday);

  el.innerHTML = `
    ${weekStripHtml(today, weekDone)}
    ${recoHtml(reco)}

    <h2 class="section-title">Comida hoy <button id="h-food" class="btn link">Ver todo ›</button></h2>
    ${foodCardHtml(ate, target)}

    <h2 class="section-title">Descanso</h2>
    <div class="mini-grid">
      ${miniTile("rh", "Horas de sueño", rest.hours)}
      ${miniTile("rq", "Calidad del sueño", rest.qual)}
    </div>
    ${rangesHtml("h-ranges", [[7, "1S"], [30, "1M"], [90, "3M"], [365, "1A"]], hoyRange)}

    <h2 class="section-title">Check-in ${done ? `<button id="ck-edit" class="btn link">Editar</button>` : ""}</h2>
    <div id="ck"></div>

    <h2 class="section-title">Anoche</h2>
    <div class="rows">
      ${g.sleep_seconds ? [
        row({ ic: "moon", t: "Sueño", s: [g.sleep_score ? `Puntuación ${g.sleep_score}` : "", g.sleep_start && g.sleep_end ? `${g.sleep_start.slice(11, 16)} → ${g.sleep_end.slice(11, 16)}` : ""].filter(Boolean).join(" · "), rt: hm(g.sleep_seconds), rs: g.sleep_need_min ? `necesitabas ${hm(g.sleep_need_min * 60)}` : "" }),
        g.deep_sleep_seconds != null ? `<div class="sleepbar">${[["deep", "Profundo"], ["rem", "REM"], ["light", "Ligero"], ["awake", "Despierto"]].map(([k, l]) => {
          const s = g[`${k}_sleep_seconds`] || 0;
          return s ? `<span class="sb-${k}" style="flex:${s}"></span>` : "";
        }).join("")}</div>
        <div class="sleeplegend">${[["deep", "Profundo"], ["rem", "REM"], ["light", "Ligero"], ["awake", "Despierto"]].map(([k, l]) => `<span><i class="sb-${k}"></i>${l} ${hm(g[`${k}_sleep_seconds`] || 0)}</span>`).join("")}</div>` : "",
        row({ ic: "battery", t: "Body Battery", s: g.body_battery_charged ? `recargó +${g.body_battery_charged} durmiendo` : "", rt: g.body_battery_high ?? "–", rs: "máximo" }),
        g.respiration_avg || g.spo2_avg ? row({ ic: "wave", t: "Respiración", s: g.spo2_avg ? `Oxígeno medio ${num(g.spo2_avg, 0)} %` : "", rt: g.respiration_avg ? `${num(g.respiration_avg, 0)} rpm` : "–" }) : "",
        row({ ic: "wave", t: "HRV", s: g.hrv_status ? cap(String(g.hrv_status).toLowerCase()) : "", rt: g.hrv_last_night ? `${g.hrv_last_night} ms` : "–", rs: g.hrv_weekly_avg ? `media 7 d: ${g.hrv_weekly_avg}` : "" }),
        row({ ic: "heart", t: "Pulso en reposo", rt: g.resting_hr ? `${g.resting_hr} ppm` : "–" }),
      ].join("") : `<p class="empty">Duerme con el reloj y mañana a las 7:30 verás aquí tu sueño, HRV y pulso en reposo.</p>`}
    </div>

    <h2 class="section-title">Esta semana</h2>
    ${kv([
      ["Km corridos", num(weekKm)],
      ["Carreras", (runs.data || []).length],
      ["Calistenia", (wos.data || []).length],
      ["Última carrera", lastRun ? shortDate(lastRun.date) : "–"],
    ])}

    <div class="fab-wrap" id="h-fab">
      <div class="fab-menu hidden" id="h-fab-menu">
        <button data-act="voice"><i class="meal-dot md-merienda"></i>🎤 Dictar comida</button>
        <button data-act="food"><i class="meal-dot md-comida"></i>Añadir comida</button>
        <button data-act="wo"><i class="meal-dot md-cena"></i>Nuevo entreno</button>
      </div>
      <button class="fab round" id="h-fab-btn" aria-label="Añadir">＋</button>
    </div>`;

  renderCheckin(done, g);

  for (const [id, r] of [["rh", rest.hours], ["rq", rest.qual]]) {
    const value = $(`#${id}-value`), sub = $(`#${id}-sub`);
    const v0 = value.innerHTML, s0 = sub.innerHTML;
    lineChart($(`#${id}-chart`), r.pts, {
      empty: "Duerme con el reloj para ver la evolución",
      onScrub: (i) => {
        if (i == null) { value.innerHTML = v0; sub.innerHTML = s0; return; }
        value.innerHTML = r.fmt(r.pts[i].v);
        sub.textContent = shortDate(r.pts[i].date);
      },
    });
  }
  bindRanges("h-ranges", (r) => { hoyRange = Number(r); viewHoy(); });
  $("#ck-edit")?.addEventListener("click", () => { editingCheckin = true; viewHoy(); });
  $("#h-food").addEventListener("click", () => openView("comida"));
  $("#h-food-sum").addEventListener("click", () => openView("comida"));
  $("#rc-start")?.addEventListener("click", () => startPlannedWorkout(reco.plan));
  $("[data-open-plan]")?.addEventListener("click", () => openPlanSheet(reco));
  $("#cal-open").addEventListener("click", () => openCalendar(today));
  el.querySelectorAll(".cw-day").forEach((b) => b.addEventListener("click", () => openCalendar(b.dataset.day)));

  const fab = $("#h-fab"), menu = $("#h-fab-menu");
  const setOpen = (v) => { fab.classList.toggle("open", v); menu.classList.toggle("hidden", !v); };
  $("#h-fab-btn").addEventListener("click", (e) => { e.stopPropagation(); setOpen(menu.classList.contains("hidden")); });
  menu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    setOpen(false);
    if (b.dataset.act === "voice") openDictation(localISO());
    else if (b.dataset.act === "food") openFoodSheet(localISO(), mealByHour());
    else openWorkout();
  });
  if (!el.dataset.fabBound) {
    el.dataset.fabBound = "1";
    el.addEventListener("click", (e) => {
      if (e.target.closest("#h-fab")) return;
      $("#h-fab")?.classList.remove("open");
      $("#h-fab-menu")?.classList.add("hidden");
    });
  }
}

function renderCheckin(done, g) {
  const box = $("#ck");
  if (done) {
    box.innerHTML = kv([
      ...CHECKIN_FIELDS.map((f) => [f.label.replace("Agujetas tren superior", "Agujetas arriba"), checkin[f.key] ? `${checkin[f.key]}/5` : "–"]),
      ["Notas", checkin.notes ? "✓" : "–"],
    ]) + (checkin.notes ? `<p class="note">📝 ${esc(checkin.notes)}</p>` : "");
    return;
  }
  box.innerHTML = `
    ${CHECKIN_FIELDS.map((f) => `
      <div class="ck-row">
        <div class="label"><b>${f.label}${f.sub ? `<small>${f.sub}</small>` : ""}</b><span>1 ${f.lo} · 5 ${f.hi}</span></div>
        <div class="scale" data-key="${f.key}">
          ${[1, 2, 3, 4, 5].map((n) => `<button data-n="${n}" class="c${goodness(f, n)} ${checkin[f.key] === n ? "sel" : ""}">${n}</button>`).join("")}
        </div>
      </div>`).join("")}
    <textarea id="ck-notes" placeholder="Notas (opcional)" style="margin-top:14px">${esc(checkin.notes || "")}</textarea>
    <button id="ck-save" class="btn primary full" style="margin-top:14px">Guardar check-in</button>`;

  box.querySelectorAll(".scale").forEach((sc) =>
    sc.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      checkin[sc.dataset.key] = Number(b.dataset.n);
      sc.querySelectorAll("button").forEach((x) => x.classList.toggle("sel", x === b));
    }));

  $("#ck-save").addEventListener("click", async () => {
    const missing = CHECKIN_FIELDS.filter((f) => !checkin[f.key]).map((f) => f.label);
    if (missing.length) return toast("Falta: " + missing.join(", "));
    const { error } = await db.from("daily_checkin").upsert({
      date: localISO(),
      energy: checkin.energy, stress: checkin.stress,
      soreness_legs: checkin.soreness_legs, soreness_upper: checkin.soreness_upper,
      soreness: Math.max(checkin.soreness_legs, checkin.soreness_upper),
      notes: $("#ck-notes").value.trim() || null,
    }, { onConflict: "date" });
    check(error);
    editingCheckin = false;
    toast("Check-in guardado");
    viewHoy();
  });
}

// =====================================================================
// ENTRENAR
// =====================================================================
const DRAFT_KEY = "mi-tracker-draft";
const newDraft = () => ({ date: localISO(), blocks: [], rpe: "", notes: "" });
let draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null") || newDraft();
const saveDraft = (keepAuto = false) => {
  if (!keepAuto) draft.auto = false;
  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
};

function openWorkout() {
  history.pushState({ detail: true }, "");
  openView("entrenar");
}

// ---------- Mi rutina: tus ejercicios de siempre, autorrellenados con el último entreno ----------
const USER_EXERCISES = [
  ["Curl de bíceps", "tirón", 8, false],
  ["Fondos de tríceps", "empuje", 6, false],
  ["Dragon flag (progresión)", "core", 5, false],
];
const ROUTINE_DEFAULT = ["Dominadas", "Fondos en paralelas", "Remo australiano", "Curl de bíceps",
  "Dragon flag (progresión)", "Fondos de tríceps", "Plancha"];
const ROUTINE_KEY = "mi-tracker-rutina";
let lastSets = {};          // exercise_id → series del último día que lo hiciste
let editingRoutine = false;

async function ensureUserExercises() {
  // "Dominadas con banda" ya no es un ejercicio aparte: son Dominadas con lastre negativo (−15 = banda de 15 kg).
  // Si se llegó a crear y no tiene series, se borra; si tiene, se pasan a Dominadas.
  const banda = exercises.find((e) => e.name === "Dominadas con banda");
  const dom = exercises.find((e) => e.name === "Dominadas");
  if (banda && dom) {
    await db.from("workout_sets").update({ exercise_id: dom.id }).eq("exercise_id", banda.id);
    const { error } = await db.from("exercises").delete().eq("id", banda.id);
    if (!error) await loadExercises(true);
  }
  const missing = USER_EXERCISES.filter(([n]) => !exercises.some((e) => e.name === n));
  if (!missing.length) return;
  const { error } = await db.from("exercises").upsert(
    missing.map(([name, family, progression_level, is_isometric]) => ({ name, family, progression_level, is_isometric })),
    { onConflict: "name", ignoreDuplicates: true });
  if (!error) await loadExercises(true);
}

function routineIds() {
  let ids = null;
  try { ids = JSON.parse(localStorage.getItem(ROUTINE_KEY) || "null"); } catch { ids = null; }
  if (Array.isArray(ids)) {
    const dom = exercises.find((e) => e.name === "Dominadas");
    ids = ids.map((id) => (exById(id) ? id : dom?.id)).filter((id, i, a) => id && a.indexOf(id) === i);
  }
  if (!Array.isArray(ids) || !ids.length) ids = ROUTINE_DEFAULT.map((n) => exercises.find((e) => e.name === n)?.id).filter(Boolean);
  return ids.filter((id) => exById(id));
}
const saveRoutine = (ids) => { try { localStorage.setItem(ROUTINE_KEY, JSON.stringify(ids)); } catch {} };

async function loadLastSets() {
  const { data, error } = await db.from("workout_sets")
    .select("exercise_id,set_number,reps,seconds,extra_weight_kg,workouts!inner(date)")
    .gte("workouts.date", addDays(localISO(), -180));
  check(error);
  const latest = {};
  for (const s of data || []) {
    const d = s.workouts.date, cur = latest[s.exercise_id];
    if (!cur || d > cur.date) latest[s.exercise_id] = { date: d, sets: [s] };
    else if (d === cur.date) cur.sets.push(s);
  }
  lastSets = {};
  for (const [id, v] of Object.entries(latest)) {
    lastSets[id] = { date: v.date, sets: v.sets.sort((a, b) => a.set_number - b.set_number) };
  }
}

// series iniciales de un ejercicio: copia del último día (sin marcar) o 3 vacías
function setsFromLast(id) {
  const l = lastSets[id];
  if (!l) return Array.from({ length: 3 }, () => ({ reps: "", seconds: "", kg: "", rpe: "", done: false }));
  return l.sets.map((s) => ({ reps: s.reps ?? "", seconds: s.seconds ?? "", kg: s.extra_weight_kg ? String(s.extra_weight_kg) : "", rpe: "", done: false }));
}

// rellena el borrador con el último entreno completo (mismos ejercicios, series, reps y lastre)
async function autoLoadLastWorkout() {
  const { data, error } = await db.from("workouts")
    .select("date,workout_sets(exercise_id,set_number,reps,seconds,extra_weight_kg)")
    .order("date", { ascending: false }).order("id", { ascending: false }).limit(1);
  check(error);
  const w = data?.[0];
  if (!w || !w.workout_sets?.length) { if (draft.auto) { draft = newDraft(); saveDraft(); } return; }
  const order = [], by = {};
  for (const x of [...w.workout_sets].sort((a, b) => a.set_number - b.set_number)) {
    if (!exById(x.exercise_id)) continue;
    if (!by[x.exercise_id]) { by[x.exercise_id] = []; order.push(x.exercise_id); }
    by[x.exercise_id].push({ reps: x.reps ?? "", seconds: x.seconds ?? "", kg: x.extra_weight_kg ? String(x.extra_weight_kg) : "", rpe: "", done: false });
  }
  draft = { ...newDraft(), auto: true, autoFrom: w.date, blocks: order.map((id) => ({ exercise_id: id, sets: by[id] })) };
  saveDraft(true);
}

function startRoutine() {
  const ids = routineIds();
  if (!ids.length) return toast("Tu rutina está vacía: pulsa Editar");
  draft = { date: localISO(), rpe: "", notes: "", blocks: ids.map((id) => ({ exercise_id: id, sets: setsFromLast(id) })) };
  saveDraft();
  viewEntrenar();
}

function routineHtml() {
  const ids = routineIds();
  if (editingRoutine) {
    return `
      <div class="routine">
        <div class="rt-head"><b>Editar mi rutina</b><button class="btn link" id="rt-done">Listo</button></div>
        ${ids.map((id, i) => `
          <div class="rt-row">
            <span>${esc(exById(id).name)}</span>
            <button data-rt="up" data-i="${i}" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button>
            <button data-rt="down" data-i="${i}" ${i === ids.length - 1 ? "disabled" : ""} aria-label="Bajar">↓</button>
            <button data-rt="del" data-i="${i}" aria-label="Quitar">✕</button>
          </div>`).join("")}
        <select id="rt-add" style="margin-top:10px"><option value="">＋ Añadir a la rutina</option>${exerciseOptions()}</select>
      </div>`;
  }
  return `
    <div class="routine">
      <div class="rt-head"><b>Mi rutina</b><button class="btn link muted" id="rt-edit">Editar</button></div>
      <div class="rt-list">${ids.map((id) => {
        const l = lastSets[id], ex = exById(id);
        const v = l ? l.sets.map((s) => (ex.is_isometric ? `${s.seconds}s` : s.reps)).join("·") : "nuevo";
        return `<span><b>${esc(ex.name)}</b><em>${v}</em></span>`;
      }).join("")}</div>
      <button class="btn primary full" id="rt-start">Empezar mi rutina</button>
      <p class="note">Se rellena con las series y repeticiones de tu último día. Marca cada serie con ✓ al hacerla y cambia solo lo que varíe.</p>
    </div>`;
}

function bindRoutine() {
  $("#rt-start")?.addEventListener("click", startRoutine);
  $("#rt-edit")?.addEventListener("click", () => { editingRoutine = true; viewEntrenar(); });
  $("#rt-done")?.addEventListener("click", () => { editingRoutine = false; viewEntrenar(); });
  $("#rt-add")?.addEventListener("change", (e) => {
    const id = Number(e.target.value);
    if (!id) return;
    const ids = routineIds();
    if (!ids.includes(id)) ids.push(id);
    saveRoutine(ids); viewEntrenar();
  });
  document.querySelectorAll("[data-rt]").forEach((b) => b.addEventListener("click", () => {
    const ids = routineIds(), i = Number(b.dataset.i);
    if (b.dataset.rt === "del") ids.splice(i, 1);
    else { const j = b.dataset.rt === "up" ? i - 1 : i + 1; [ids[i], ids[j]] = [ids[j], ids[i]]; }
    saveRoutine(ids); viewEntrenar();
  }));
}

async function viewEntrenar() {
  setBack("Calistenia");
  await loadExercises();
  await ensureUserExercises().catch(console.error);
  await loadLastSets().catch(console.error);
  // entreno nuevo: se carga solo tu último entreno, sin marcar, para ir dando ✓
  if ((!draft.blocks.length && !draft.skipAuto) || draft.auto) await autoLoadLastWorkout().catch(console.error);
  const el = $("#view-entrenar");

  el.innerHTML = `
    <h2 class="section-title" style="margin-top:6px">${draft.editId ? "Editar entreno" : "Nuevo entreno"} <button id="wo-reset" class="btn link muted">${draft.editId ? "Cancelar" : "Descartar"}</button></h2>
    ${draft.auto ? `<div class="auto-note">Cargado tu último entreno (${niceDate(draft.autoFrom).toLowerCase()}). Marca ✓ cada serie y cambia solo lo que varíe.
        <span><button class="btn link" id="au-routine">Usar mi rutina</button><button class="btn link muted" id="au-empty">Empezar vacío</button></span></div>` : ""}
    ${draft.blocks.length ? "" : routineHtml()}
    <div class="stack" style="margin-top:8px">
      <input type="date" id="wo-date" value="${draft.date}">
    </div>
    <div id="wo-progress" class="wo-progress"></div>
    <div id="blocks"></div>
    <select id="add-ex" style="margin-top:14px"><option value="">＋ Añadir ejercicio</option>${exerciseOptions()}</select>
    <div id="wo-finish" class="stack" style="margin-top:14px">
      <select id="wo-rpe">
        <option value="">Esfuerzo de la sesión (RPE 1-10)</option>
        ${[...Array(10)].map((_, i) => `<option value="${i + 1}" ${String(draft.rpe) === String(i + 1) ? "selected" : ""}>RPE ${i + 1}</option>`).join("")}
      </select>
      <textarea id="wo-notes" placeholder="Notas (opcional)">${esc(draft.notes)}</textarea>
      <button id="wo-save" class="btn primary full">Guardar entreno</button>
    </div>

    <h2 class="section-title">¿No está tu ejercicio?</h2>
    <div class="stack" style="margin-top:8px">
      <input id="nx-name" placeholder="Nombre (p. ej. Flexiones con palmada)">
      <div class="grid-2">
        <select id="nx-family">${FAMILY_ORDER.map((f) => `<option value="${f}">${cap(f)}</option>`).join("")}</select>
        <label class="inline-field" style="border:0;padding:0 4px"><span class="muted">Isométrico</span><input id="nx-iso" type="checkbox"></label>
      </div>
      <button id="nx-save" class="btn outline full">Crear ejercicio</button>
    </div>`;

  renderBlocks();
  bindRoutine();
  $("#au-routine")?.addEventListener("click", startRoutine);
  $("#au-empty")?.addEventListener("click", () => { draft = { ...newDraft(), skipAuto: true }; saveDraft(); viewEntrenar(); });

  $("#wo-date").addEventListener("change", (e) => { draft.date = e.target.value; saveDraft(); });
  $("#wo-rpe").addEventListener("change", (e) => { draft.rpe = e.target.value; saveDraft(); });
  $("#wo-notes").addEventListener("input", (e) => { draft.notes = e.target.value; saveDraft(); });
  $("#add-ex").addEventListener("change", (e) => {
    if (!e.target.value) return;
    draft.blocks.push({ exercise_id: Number(e.target.value), sets: setsFromLast(Number(e.target.value)) });
    e.target.value = "";
    saveDraft();
    renderBlocks();
  });
  $("#wo-reset").addEventListener("click", () => {
    if (draft.editId) { draft = { ...newDraft(), skipAuto: true }; saveDraft(); history.state?.detail ? history.back() : openView("progreso"); return; }
    if (confirm("¿Descartar el entreno en curso?")) { draft = { ...newDraft(), skipAuto: true }; saveDraft(); viewEntrenar(); }
  });
  $("#wo-save").addEventListener("click", saveWorkout);
  $("#nx-save").addEventListener("click", createExercise);
}

function renderBlocks() {
  const wrap = $("#blocks");
  wrap.innerHTML = draft.blocks.map((b, bi) => {
    const ex = exById(b.exercise_id);
    const iso = ex?.is_isometric;
    return `
      <div class="block">
        <div class="head">
          <b>${esc(ex?.name || "¿?")}<span class="fam">${esc(cap(ex?.family || ""))}${iso ? " · isométrico" : ""}</span></b>
          <button class="btn link muted" data-act="del-block" data-b="${bi}">Quitar</button>
        </div>
        ${lastSets[b.exercise_id] ? `<div class="last-hint">Último día (${shortDate(lastSets[b.exercise_id].date)}): ${lastSets[b.exercise_id].sets.map((x) => (iso ? x.seconds + " s" : x.reps) + (x.extra_weight_kg ? ` ${kgTxt(x.extra_weight_kg)}` : "")).join(" · ")}</div>` : ""}
        <div class="set-row set-head"><span>✓</span><span>${iso ? "Seg" : "Reps"}</span><span>Kg (− banda)</span><span>RPE</span><span></span></div>
        ${b.sets.map((s, si) => `
          <div class="set-row ${s.done ? "done" : ""}">
            <button class="tick ${s.done ? "on" : ""}" data-act="tick" data-b="${bi}" data-s="${si}" aria-label="Serie hecha">${s.done ? "✓" : si + 1}</button>
            <input type="number" inputmode="numeric" min="0" data-b="${bi}" data-s="${si}" data-f="${iso ? "seconds" : "reps"}" value="${esc(iso ? s.seconds : s.reps)}">
            <input type="number" step="0.5" data-b="${bi}" data-s="${si}" data-f="kg" value="${esc(s.kg)}" placeholder="0" title="Lastre en kg; negativo = banda (−15)">
            <input type="number" inputmode="numeric" min="1" max="10" data-b="${bi}" data-s="${si}" data-f="rpe" value="${esc(s.rpe)}">
            <button class="x" data-act="del-set" data-b="${bi}" data-s="${si}" aria-label="Borrar serie">✕</button>
          </div>`).join("")}
        <button class="btn link" data-act="add-set" data-b="${bi}">＋ Añadir serie</button>
      </div>`;
  }).join("");
  $("#wo-finish").classList.toggle("hidden", !draft.blocks.length);
  $("#wo-reset").classList.toggle("hidden", !draft.blocks.length);
  const all = draft.blocks.reduce((n, b) => n + b.sets.length, 0);
  const done = draft.blocks.reduce((n, b) => n + b.sets.filter((x) => x.done).length, 0);
  const prog = $("#wo-progress");
  if (prog) prog.innerHTML = all ? `<span>${done} de ${all} series hechas</span><div class="kbar"><span style="width:${(done / all) * 100}%"></span></div>` : "";

  wrap.oninput = (e) => {
    const i = e.target.dataset;
    if (i.b === undefined) return;
    draft.blocks[i.b].sets[i.s][i.f] = e.target.value;
    saveDraft();
  };
  wrap.onclick = (e) => {
    const t = e.target.closest("[data-act]");
    if (!t) return;
    const bi = Number(t.dataset.b);
    if (t.dataset.act === "tick") {
      const st = draft.blocks[bi].sets[Number(t.dataset.s)];
      st.done = !st.done;
    } else if (t.dataset.act === "add-set") {
      const sets = draft.blocks[bi].sets;
      sets.push({ ...(sets[sets.length - 1] || { reps: "", seconds: "", kg: "", rpe: "" }), done: false });
    } else if (t.dataset.act === "del-set") {
      draft.blocks[bi].sets.splice(Number(t.dataset.s), 1);
      if (!draft.blocks[bi].sets.length) draft.blocks.splice(bi, 1);
    } else if (t.dataset.act === "del-block") {
      draft.blocks.splice(bi, 1);
    }
    saveDraft();
    renderBlocks();
  };
}

function workoutRowHtml(w) {
  const byEx = {};
  for (const s of w.workout_sets || []) (byEx[s.exercise_id] ??= []).push(s);
  const lines = Object.entries(byEx).map(([id, sets]) => {
    const ex = exById(id);
    const vals = sets.sort((a, b) => a.set_number - b.set_number)
      .map((s) => (ex?.is_isometric ? `${s.seconds}s` : s.reps) + (s.extra_weight_kg ? ` ${kgTxt(s.extra_weight_kg)}` : ""));
    return `${esc(ex?.name || "¿?")} · ${vals.join(" / ")}`;
  });
  const total = (w.workout_sets || []).length;
  return row({
    ic: "dumbbell",
    t: niceDate(w.date),
    s: lines.join("<br>") + (w.notes ? `<br>📝 ${esc(w.notes)}` : ""),
    rt: `${total} series`,
    rs: w.rpe ? `RPE ${w.rpe}` : "",
    extra: `<button class="del edit" data-edit-wo="${w.id}" aria-label="Editar entreno">✎</button><button class="del" data-del-wo="${w.id}" aria-label="Borrar entreno">${icon("trash")}</button>`,
  });
}

async function saveWorkout() {
  const sets = [];
  // con ✓ marcados solo se guardan esos (al editar uno ya guardado se guardan todas sus series)
  const ticked = !draft.editId && draft.blocks.some((b) => b.sets.some((s) => s.done));
  draft.blocks.forEach((b) => {
    const iso = exById(b.exercise_id)?.is_isometric;
    b.sets.forEach((s) => {
      if (ticked && !s.done) return;
      const main = Number(iso ? s.seconds : s.reps);
      if (!main) return;
      sets.push({
        exercise_id: b.exercise_id,
        reps: iso ? null : main,
        seconds: iso ? main : null,
        extra_weight_kg: s.kg === "" ? 0 : Number(String(s.kg).replace(",", ".")),
        rpe: s.rpe === "" ? null : Number(s.rpe),
      });
    });
  });
  if (!sets.length) return toast("Añade al menos una serie con reps o segundos");

  const btn = $("#wo-save");
  btn.disabled = true;
  try {
    const head = { date: draft.date, rpe: draft.rpe ? Number(draft.rpe) : null, notes: String(draft.notes || "").trim() || null };
    let wo;
    if (draft.editId) {
      // editar: se actualiza la cabecera y se reemplazan sus series
      const { error } = await db.from("workouts").update(head).eq("id", draft.editId);
      check(error);
      const { error: ed } = await db.from("workout_sets").delete().eq("workout_id", draft.editId);
      check(ed);
      wo = { id: draft.editId };
    } else {
      const { data, error } = await db.from("workouts").insert(head).select("id").single();
      check(error);
      wo = data;
    }
    const counters = {};
    const rows = sets.map((s) => ({ ...s, workout_id: wo.id, set_number: (counters[s.exercise_id] = (counters[s.exercise_id] || 0) + 1) }));
    const { error: e2 } = await db.from("workout_sets").insert(rows);
    check(e2);
    draft = newDraft();
    saveDraft();
    toast("Entreno guardado 💪");
    if (history.state?.detail) history.back(); else openView("progreso");
  } finally {
    btn.disabled = false;
  }
}

async function createExercise() {
  const name = $("#nx-name").value.trim();
  if (!name) return toast("Escribe un nombre");
  const { error } = await db.from("exercises").insert({ name, family: $("#nx-family").value, is_isometric: $("#nx-iso").checked });
  check(error);
  await loadExercises(true);
  toast("Ejercicio creado");
  viewEntrenar();
}

// =====================================================================
// CARRERAS
// =====================================================================
const RUN_RANGES = [[7, "1S"], [30, "1M"], [90, "3M"], [180, "6M"], [365, "1A"]];
const RANGE_NAME = { 7: "última semana", 30: "último mes", 90: "últimos 3 meses", 180: "últimos 6 meses", 365: "último año" };
let runRange = 30;
let runDetail = null;   // id de la carrera abierta (null = resumen)

// zonas de pulso: una sola gama de color, de apagado (Z1) a intenso (Z5)
const ZONE_COLORS = ["#4a4a4f", "#5d7f9e", "#e0a526", "#ff8a4f", "#ff5a4f"];
const ZONE_NAMES = ["Z1 recuperación", "Z2 suave", "Z3 aeróbico", "Z4 umbral", "Z5 máximo"];
const TE_LABELS = {
  RECOVERY: "Recuperación", AEROBIC_BASE: "Base aeróbica", TEMPO: "Tempo", LACTATE_THRESHOLD: "Umbral",
  VO2MAX: "VO2 máx.", ANAEROBIC_CAPACITY: "Anaeróbico", SPEED: "Velocidad", NO_BENEFIT: "Sin beneficio",
};
const fmtTime = (s) => {
  if (!s) return "–";
  s = Math.round(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};

function zonesHtml(zones) {
  const total = zones.reduce((s, z) => s + z, 0);
  if (!total) return `<p class="empty">Sin datos de pulso.</p>`;
  const pct = zones.map((z) => (z / total) * 100);
  return `
    <div class="zbar">${pct.map((p, i) => p > 0 ? `<span style="flex:${p};background:${ZONE_COLORS[i]}"></span>` : "").join("")}</div>
    <div class="zlist">
      ${zones.map((z, i) => `
        <div><i style="background:${ZONE_COLORS[i]}"></i><span>${ZONE_NAMES[i]}</span>
        <b>${num(pct[i], 0)} %</b><em>${hm(z)}</em></div>`).join("")}
    </div>`;
}
const sumZones = (list) => list.reduce((acc, r) => (r.hr_zones_s || []).map((z, i) => (acc[i] || 0) + (z || 0)), [0, 0, 0, 0, 0]);

async function viewCarreras() {
  setBack(runDetail ? "Carreras" : null);
  if (runDetail) return renderRunDetail(runDetail);
  const el = $("#view-carreras");
  const today = localISO();
  await loadPlan().catch(console.error);
  const weekDoneC = await loadDone(mondayOf(today), addDays(mondayOf(today), 6)).catch(() => ({}));
  const [{ data: runs, error }, preds] = await Promise.all([
    db.from("garmin_activities")
      .select("activity_id,date,name,distance_m,duration_s,avg_hr,aerobic_te,elevation_gain_m,vo2max,hr_zones_s,training_label")
      .ilike("type", "%running%")
      .gte("date", addDays(today, -(2 * 365)))
      .order("start_time", { ascending: false }),
    db.from("garmin_daily").select("date,race_5k_s,race_10k_s,race_half_s,race_marathon_s")
      .not("race_10k_s", "is", null).gte("date", addDays(today, -400)).order("date"),
  ]);
  check(error); check(preds.error);

  const R = runRange;
  const start = addDays(today, -(R - 1));
  const prevStart = addDays(start, -R);
  const cur = runs.filter((r) => r.date >= start);
  const prev = runs.filter((r) => r.date >= prevStart && r.date < start);
  const km = (list) => list.reduce((s, r) => s + (r.distance_m || 0), 0) / 1000;
  const sec = (list) => list.reduce((s, r) => s + (r.duration_s || 0), 0);
  const kmCur = km(cur), kmPrev = km(prev);

  // km acumulados día a día (la "curva" del periodo)
  const byDay = {};
  for (const r of cur) byDay[r.date] = (byDay[r.date] || 0) + (r.distance_m || 0) / 1000;
  const pts = [];
  let acc = 0;
  for (let d = start; d <= today; d = addDays(d, 1)) { acc += byDay[d] || 0; pts.push({ date: d, v: acc }); }

  const hrRuns = cur.filter((r) => r.avg_hr && r.duration_s);
  const avgHr = hrRuns.length ? Math.round(hrRuns.reduce((s, r) => s + r.avg_hr * r.duration_s, 0) / sec(hrRuns)) : null;
  const longest = cur.reduce((m, r) => Math.max(m, r.distance_m || 0), 0) / 1000;
  const elev = cur.reduce((s, r) => s + (r.elevation_gain_m || 0), 0);
  const curPace = paceSec(sec(cur), kmCur * 1000), prevPace = paceSec(sec(prev), kmPrev * 1000);

  // forma: VO2 máx. (de cada carrera) y predicción de 10K (de Garmin), en el periodo (mín. 3 meses para ver tendencia)
  const formSince = addDays(today, -(Math.max(R, 90) - 1));
  const vo2Pts = [...runs].reverse().filter((r) => r.vo2max && r.date >= formSince).map((r) => ({ date: r.date, v: r.vo2max }));
  const predRows = (preds.data || []).filter((p) => p.date >= formSince);
  const pMarPts = predRows.filter((p) => p.race_marathon_s).map((p) => ({ date: p.date, v: p.race_marathon_s }));
  const lastPred = (preds.data || []).at(-1), firstPred = predRows[0];
  const zones = sumZones(cur);
  const zTotal = zones.reduce((s, z) => s + z, 0);
  const easyPct = zTotal ? ((zones[0] + zones[1]) / zTotal) * 100 : null;

  // Sin datos del periodo anterior no tiene sentido comparar (p. ej. antes de sincronizar)
  const heroDelta = prev.length
    ? deltaHtml(kmCur, kmPrev, { unit: " km", suffix: "vs periodo anterior" })
    : `<span class="when">${cur.length} carreras · sin datos del periodo anterior</span>`;
  el.innerHTML = `
    <div class="run-head">
      <div class="rh-top"><span class="hero-label" id="c-label">Km · ${RANGE_NAME[R]}</span>${rangesHtml("c-ranges", RUN_RANGES, R)}</div>
      <div class="rh-val"><span class="hero-value" id="c-value">${num(kmCur)}<small>km</small></span><span class="hero-delta" id="c-delta">${heroDelta}</span></div>
      <div class="chart run-chart" id="c-chart"></div>
      <div class="rh-stats">
        ${[
          ["Carreras", cur.length],
          ["Ritmo", curPace ? fmtPace(curPace) : "–", curPace && prevPace ? (curPace < prevPace ? "up" : curPace > prevPace ? "down" : "") : ""],
          ["Tiempo", sec(cur) ? `${Math.floor(sec(cur) / 3600)}h${String(Math.round((sec(cur) % 3600) / 60)).padStart(2, "0")}` : "–"],
          ["Pulso", avgHr ?? "–"],
          ["Desnivel", elev ? `${num(elev, 0)} m` : "–"],
        ].map(([k, v, c]) => `<div><b class="${c || ""}">${v}</b><span>${k}</span></div>`).join("")}
      </div>
    </div>

    ${weekPlanHtml("run", weekDoneC, today)}

    <h2 class="section-title">Forma física</h2>
    <div class="mini-grid">
      <div class="mini">
        <div class="mini-label">VO2 máx.</div>
        <div class="mini-value" id="cv-value">${vo2Pts.length ? vo2Pts.at(-1).v : "—"}</div>
        <div class="mini-sub" id="cv-sub">${vo2Pts.length > 1 ? deltaHtml(vo2Pts.at(-1).v, vo2Pts[0].v, { decimals: 0, suffix: `desde ${shortDate(vo2Pts[0].date)}` }) : "lo calcula el reloj al correr"}</div>
        <div class="chart mini-chart" id="cv-chart"></div>
      </div>
      <div class="mini">
        <div class="mini-label">Predicción maratón</div>
        <div class="mini-value" id="cp-value">${lastPred?.race_marathon_s ? fmtTime(lastPred.race_marathon_s) : "—"}</div>
        <div class="mini-sub" id="cp-sub">${lastPred?.race_marathon_s && firstPred?.race_marathon_s && firstPred !== lastPred ? deltaHtml(lastPred.race_marathon_s / 60, firstPred.race_marathon_s / 60, { unit: " min", decimals: 1, higherIsBetter: false, suffix: `desde ${shortDate(firstPred.date)}` }) : "estimación de Garmin"}</div>
        <div class="chart mini-chart" id="cp-chart"></div>
      </div>
    </div>
    ${lastPred ? kv([
      ["5K", fmtTime(lastPred.race_5k_s)],
      ["10K", fmtTime(lastPred.race_10k_s)],
      ["Media maratón", fmtTime(lastPred.race_half_s)],
      ["Maratón", fmtTime(lastPred.race_marathon_s)],
    ]) : `<p class="note">Las predicciones de carrera aparecerán tras la próxima sincronización.</p>`}

    <h2 class="section-title">Intensidad</h2>
    ${zonesHtml(zones)}
    ${easyPct != null ? `<p class="note">Suave (Z1–Z2): <b class="${easyPct >= 70 ? "up" : "warn"}">${num(easyPct, 0)} %</b> del tiempo. Para mejorar la base aeróbica se suele recomendar que la mayoría del tiempo (≈80 %) sea suave.</p>` : ""}

    <h2 class="section-title">Actividad</h2>
    <div class="rows" id="c-list">
      ${cur.slice(0, 60).map((r) => `
        <div class="row tap" data-run="${r.activity_id}">
          <div class="ic">${icon("run")}</div>
          <div class="main"><div class="t">${num(r.distance_m / 1000, 2)} km</div>
            <div class="s">${niceDate(r.date)} · ${hm(r.duration_s)}${r.training_label ? ` · ${TE_LABELS[r.training_label] || ""}` : ""}</div></div>
          <div class="r"><div class="t">${fmtPace(paceSec(r.duration_s, r.distance_m))} /km</div>
            <div class="s">${r.avg_hr ?? "–"} ppm</div></div>
        </div>`).join("") || `<p class="empty">Sin carreras en este periodo.</p>`}
    </div>`;

  lineChart($("#c-chart"), pts, {
    onScrub: (i) => {
      if (i == null) {
        $("#c-value").innerHTML = `${num(kmCur)}<small>km</small>`;
        $("#c-delta").innerHTML = heroDelta;
        return;
      }
      $("#c-value").innerHTML = `${num(pts[i].v)}<small>km</small>`;
      const dayKm = byDay[pts[i].date];
      $("#c-delta").innerHTML = `<span class="when">${niceDate(pts[i].date)}${dayKm ? ` · corriste ${num(dayKm)} km` : ""}</span>`;
    },
  });
  bindWeekPlan(el);
  miniChart("cv", vo2Pts, (v) => v, "Corre con GPS para ver tu VO2 máx.");
  miniChart("cp", pMarPts, fmtTime, "Sin predicciones todavía", false);
  bindRanges("c-ranges", (r) => { runRange = Number(r); viewCarreras(); });
  $("#c-list").addEventListener("click", (e) => {
    const r = e.target.closest("[data-run]");
    if (r) { runDetail = Number(r.dataset.run); history.pushState({ detail: true }, ""); window.scrollTo(0, 0); viewCarreras(); }
  });
}

// minigráfica con número encima que cambia al pasar el dedo
function miniChart(id, pts, fmt, empty, higherIsBetter = true) {
  const value = $(`#${id}-value`), sub = $(`#${id}-sub`);
  const v0 = value.innerHTML, s0 = sub.innerHTML;
  lineChart($(`#${id}-chart`), pts, {
    empty, higherIsBetter,
    onScrub: (i) => {
      if (i == null) { value.innerHTML = v0; sub.innerHTML = s0; return; }
      value.innerHTML = fmt(pts[i].v);
      sub.textContent = shortDate(pts[i].date);
    },
  });
}

// ---------- Ficha de una carrera ----------
async function renderRunDetail(id) {
  const el = $("#view-carreras");
  const { data: r, error } = await db.from("garmin_activities")
    .select("activity_id,date,start_time,name,distance_m,duration_s,moving_s,avg_hr,max_hr,avg_cadence,elevation_gain_m,calories,aerobic_te,anaerobic_te,vo2max,avg_power,stride_cm,gct_ms,vert_osc_cm,hr_zones_s,training_label,body_battery_diff,fastest_1k_s,fastest_5k_s,fastest_10k_s,laps")
    .eq("activity_id", id).single();
  check(error);
  const pace = paceSec(r.duration_s, r.distance_m);
  const laps = (r.laps || []).filter((l) => l.d > 50 && l.t);
  const lapPts = laps.map((l, i) => ({ date: r.date, v: (l.d / l.t) * 3.6, i }));   // km/h: arriba = más rápido
  const hour = r.start_time ? r.start_time.slice(11, 16) : "";
  const heroDelta = `<span class="when">${fmtPace(pace)} /km · ${fmtTime(r.duration_s)} · ${niceDate(r.date)} ${hour}</span>`;

  el.innerHTML = `
    ${hero("rd", esc(r.name || "Carrera"), `${num(r.distance_m / 1000, 2)}<small>km</small>`, heroDelta)}
    <div class="chart" id="rd-chart"></div>
    <p class="note" style="margin-top:4px">Velocidad en cada parcial · pasa el dedo para ver el ritmo</p>

    <h2 class="section-title">Datos</h2>
    ${kv([
      ["Ritmo", `${fmtPace(pace)} /km`],
      ["Tiempo", fmtTime(r.duration_s)],
      ["Pulso medio", r.avg_hr ? `${r.avg_hr} ppm` : "–"],
      ["Pulso máx.", r.max_hr ? `${r.max_hr} ppm` : "–"],
      ["Cadencia", r.avg_cadence ? `${num(r.avg_cadence, 0)} p/min` : "–"],
      ["Zancada", r.stride_cm ? `${num(r.stride_cm / 100, 2)} m` : "–"],
      ["Potencia", r.avg_power ? `${r.avg_power} W` : "–"],
      ["Desnivel +", r.elevation_gain_m ? `${num(r.elevation_gain_m, 0)} m` : "–"],
      ["Calorías", r.calories ? `${r.calories} kcal` : "–"],
      ["Body Battery", r.body_battery_diff != null ? `${r.body_battery_diff}` : "–"],
      ["Efecto aeróbico", r.aerobic_te ? `${num(r.aerobic_te)}${r.training_label ? ` · ${TE_LABELS[r.training_label] || ""}` : ""}` : "–"],
      ["VO2 máx.", r.vo2max ?? "–"],
    ])}

    <h2 class="section-title">Zonas de pulso</h2>
    ${zonesHtml(r.hr_zones_s || [0, 0, 0, 0, 0])}

    ${r.fastest_1k_s ? `<h2 class="section-title">Mejores tramos</h2>${kv([
      ["1 km", fmtTime(r.fastest_1k_s)],
      ["5 km", fmtTime(r.fastest_5k_s)],
      ["10 km", fmtTime(r.fastest_10k_s)],
      ["Contacto suelo", r.gct_ms ? `${num(r.gct_ms, 0)} ms` : "–"],
    ])}` : ""}

    <h2 class="section-title">Parciales</h2>
    <div class="rows">
      ${laps.length ? laps.map((l, i) => {
        const lp = l.t / (l.d / 1000);
        const diff = lp - pace;
        return row({
          t: l.d >= 950 && l.d <= 1050 ? `Km ${i + 1}` : `${num(l.d / 1000, 2)} km`,
          s: `${l.hr ? `${l.hr} ppm` : ""}${l.cad ? ` · ${l.cad} p/min` : ""}${l.up ? ` · +${num(l.up, 0)} m` : ""}`,
          rt: `${fmtPace(lp)} /km`, rClass: Math.abs(diff) < 3 ? "" : diff < 0 ? "up" : "down",
          rs: fmtTime(l.t),
        });
      }).join("") : `<p class="empty">Los parciales aparecerán tras la próxima sincronización.</p>`}
    </div>`;

  lineChart($("#rd-chart"), lapPts, {
    empty: "Sin parciales todavía",
    onScrub: (i) => {
      if (i == null) { $("#rd-value").innerHTML = `${num(r.distance_m / 1000, 2)}<small>km</small>`; $("#rd-delta").innerHTML = heroDelta; return; }
      const l = laps[i];
      $("#rd-value").innerHTML = `${fmtPace(l.t / (l.d / 1000))}<small>/km</small>`;
      $("#rd-delta").innerHTML = `<span class="when">Parcial ${i + 1}${l.hr ? ` · ${l.hr} ppm` : ""}</span>`;
    },
  });
}

// =====================================================================
// PROGRESO — lista de ejercicios ("cartera") y ficha de cada ejercicio
// =====================================================================
const PG_RANGES = [[7, "1S"], [30, "1M"], [90, "3M"], [365, "1A"], [100000, "Todo"]];
const METRICS = [["volumen", "Volumen"], ["series", "Series"], ["mejor", "Mejor serie"]];
let pgRange = 90;
let pgMetric = "volumen";
let pgDetail = null;      // id del ejercicio abierto (null = lista)
let pgListRange = 90;

// Carga todas las series y las agrupa: ejercicio → fecha → { sets, best, total, kg }
async function loadExerciseStats() {
  const { data, error } = await db.from("workout_sets")
    .select("exercise_id,set_number,reps,seconds,extra_weight_kg,workouts!inner(date)");
  check(error);
  const stats = {};
  for (const s of data) {
    const ex = exById(s.exercise_id);
    if (!ex) continue;
    const v = (ex.is_isometric ? s.seconds : s.reps) || 0;
    const day = ((stats[ex.id] ??= {})[s.workouts.date] ??= { sets: [], best: 0, total: 0, kg: 0 });
    day.sets.push({ n: s.set_number, v, kg: s.extra_weight_kg || 0 });
    day.best = Math.max(day.best, v);
    day.total += v;
    day.kg = day.sets.length === 1 ? (s.extra_weight_kg || 0) : Math.max(day.kg, s.extra_weight_kg || 0);
  }
  for (const ex of Object.values(stats)) for (const d of Object.values(ex)) d.sets.sort((a, b) => a.n - b.n);
  return stats;
}

const unitsOf = (ex) => ex.is_isometric
  ? { short: "s", word: "seg", long: "Segundos" }
  : { short: " reps", word: "reps", long: "Repeticiones" };

// suma de un campo entre dos fechas (incluidas)
function sumBetween(days, from, to, fn) {
  let s = 0;
  for (const [d, v] of Object.entries(days)) if (d >= from && d <= to) s += fn(v);
  return s;
}

function sparkline(values, fluid = false) {
  const size = fluid ? `width="100%" height="26" preserveAspectRatio="none"` : `width="64" height="26"`;
  if (values.length < 2 || values.every((v) => v === 0)) return `<svg ${size} viewBox="0 0 64 26"><line x1="1" y1="20" x2="63" y2="20" stroke="var(--faint)" stroke-width="1.5" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/></svg>`;
  const max = Math.max(...values), min = Math.min(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 62 + 1},${25 - ((v - min) / (max - min || 1)) * 23}`).join(" ");
  const color = values.at(-1) >= values[0] ? "var(--up)" : "var(--down)";
  return `<svg ${size} viewBox="0 0 64 26"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}

async function viewProgreso() {
  await loadExercises();
  const stats = await loadExerciseStats();
  setBack(pgDetail ? "Calistenia" : null);
  if (pgDetail && stats[pgDetail] && exById(pgDetail)) return renderExerciseDetail(stats, exById(pgDetail));
  pgDetail = null;
  setBack(null);
  await renderExerciseList(stats);
}

// botón flotante abajo a la derecha (encima de la barra de pestañas)
const newWorkoutBtn = () => `<button id="new-wo" class="fab"><span class="fab-plus">＋</span>${draft.blocks.length && !draft.auto ? `Continuar (${draft.blocks.length})` : "Nuevo entreno"}</button>`;

let recentWorkouts = [];
async function recentSessionsHtml() {
  const { data, error } = await db.from("workouts")
    .select("id,date,rpe,notes,workout_sets(exercise_id,set_number,reps,seconds,extra_weight_kg)")
    .order("date", { ascending: false }).order("id", { ascending: false }).limit(15);
  check(error);
  recentWorkouts = data || [];
  return `
    <h2 class="section-title">Sesiones</h2>
    <div class="rows" id="history">
      ${data.length ? data.map(workoutRowHtml).join("") : `<p class="empty">Tus entrenos aparecerán aquí.</p>`}
    </div>`;
}

// editar un entreno ya guardado: cambiar el día (calendario) o sus series
function openWorkoutEditor(w) {
  if (!w) return;
  const sh = $("#sheet");
  sh.innerHTML = `
    <div class="sheet-head"><b>Editar entreno</b><button class="icon-btn" id="sh-close" aria-label="Cerrar">✕</button></div>
    <div class="sheet-body">
      <p class="note" style="margin-top:0">${niceDate(w.date)} · ${(w.workout_sets || []).length} series</p>
      <label class="fld" style="margin-top:14px">Día del entreno
        <input type="date" id="we-date" value="${w.date}" max="${localISO()}"></label>
      <button class="btn primary full" id="we-save" style="margin-top:14px">Guardar día</button>
      <button class="btn outline full" id="we-sets" style="margin-top:10px">Editar ejercicios y series</button>
    </div>`;
  sh.classList.remove("hidden");
  document.body.classList.add("noscroll");
  $("#sh-close").addEventListener("click", closeSheet);
  $("#we-save").addEventListener("click", async () => {
    const d = $("#we-date").value;
    if (!d) return toast("Elige un día");
    const { error } = await db.from("workouts").update({ date: d }).eq("id", w.id);
    check(error);
    closeSheet();
    toast(`Movido al ${niceDate(d).toLowerCase()}`);
    viewProgreso();
  });
  $("#we-sets").addEventListener("click", () => {
    if (draft.blocks.length && !draft.auto && !draft.editId && !confirm("Tienes un entreno nuevo a medias. ¿Lo sustituyo por este para editarlo?")) return;
    const order = [], by = {};
    for (const x of [...(w.workout_sets || [])].sort((a, b) => a.set_number - b.set_number)) {
      if (!by[x.exercise_id]) { by[x.exercise_id] = []; order.push(x.exercise_id); }
      by[x.exercise_id].push({ reps: x.reps ?? "", seconds: x.seconds ?? "", kg: x.extra_weight_kg ? String(x.extra_weight_kg) : "", rpe: "", done: true });
    }
    draft = { date: $("#we-date").value || w.date, rpe: w.rpe ?? "", notes: w.notes || "", editId: w.id, blocks: order.map((id) => ({ exercise_id: id, sets: by[id] })) };
    saveDraft();
    closeSheet();
    openWorkout();
  });
}

function bindCalisteniaCommon() {
  $("#new-wo").addEventListener("click", openWorkout);
  $("#history")?.addEventListener("click", async (e) => {
    const ed = e.target.closest("[data-edit-wo]");
    if (ed) return openWorkoutEditor(recentWorkouts.find((w) => w.id === Number(ed.dataset.editWo)));
    const b = e.target.closest("[data-del-wo]");
    if (!b || !confirm("¿Borrar este entreno?")) return;
    const { error } = await db.from("workouts").delete().eq("id", b.dataset.delWo);
    check(error);
    toast("Entreno borrado");
    viewProgreso();
  });
}

// ---------- Lista ----------
async function renderExerciseList(stats) {
  const el = $("#view-progreso");
  const today = localISO();
  await loadPlan().catch(console.error);
  const weekDoneS = await loadDone(mondayOf(today), addDays(mondayOf(today), 6)).catch(() => ({}));
  const monday = mondayOf(today);
  const lastMonday = addDays(monday, -7);
  const withData = exercises.filter((e) => stats[e.id]);

  const sessions = await recentSessionsHtml();
  if (!withData.length) {
    el.innerHTML = `
      ${hero("p", "Series esta semana", "0", `<span class="when">Apunta tu primer entreno y aquí verás cada ejercicio con su evolución.</span>`)}
      ${newWorkoutBtn()}
      ${sessions}`;
    bindCalisteniaCommon();
    return;
  }

  // ---- Progresión de fuerza ----
  // Para cada ejercicio, la mejor serie de cada día se puntúa como reps (o segundos) × (1 + lastre/75):
  // así cuenta también subir lastre o usar una banda más ligera (lastre negativo).
  // Índice semanal = media de (mejor serie de la semana / mejor serie de su primer día del periodo) − 1, en %.
  const start = addDays(today, -(Math.min(pgListRange, 365) - 1));
  const score = (d) => Math.max(...d.sets.map((x) => (x.v || 0) * (1 + (x.kg || 0) / 75)));
  const weeks = [];
  const nWeeks = Math.max(2, Math.ceil(Math.min(pgListRange, 365) / 7));
  for (let i = nWeeks - 1; i >= 0; i--) weeks.push(addDays(monday, -7 * i));
  const base = {};
  let records = 0;
  for (const e of withData) {
    const ds = Object.keys(stats[e.id]).sort();
    const inR = ds.filter((d) => d >= start);
    if (!inR.length) continue;
    base[e.id] = score(stats[e.id][inR[0]]);
    const before = ds.filter((d) => d < start);
    if (before.length && Math.max(...inR.map((d) => score(stats[e.id][d]))) > Math.max(...before.map((d) => score(stats[e.id][d])))) records++;
  }
  let lastIdx = 0;
  const pts = weeks.map((w) => {
    const ratios = [];
    for (const e of withData) {
      if (!base[e.id]) continue;
      const ds = Object.keys(stats[e.id]).filter((d) => d >= w && d <= addDays(w, 6) && d >= start);
      if (ds.length) ratios.push(Math.max(...ds.map((d) => score(stats[e.id][d]))) / base[e.id]);
    }
    if (ratios.length) lastIdx = (ratios.reduce((x, y) => x + y, 0) / ratios.length - 1) * 100;
    return { date: w, v: Math.round(lastIdx * 10) / 10, n: ratios.length };
  });
  const idx = pts.at(-1).v;
  const fmtIdx = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${num(Math.abs(v), Math.abs(v) < 10 ? 1 : 0)}<small>%</small>`;
  const weekDays = new Set(), weekSets = { n: 0, reps: 0 };
  for (const e of withData) for (const [d, v] of Object.entries(stats[e.id])) if (d >= monday) { weekDays.add(d); weekSets.n += v.sets.length; if (!e.is_isometric) weekSets.reps += v.total; }
  const heroDelta = `<span class="when">media de tus mejores series vs inicio del periodo</span>`;

  // ordenar: los entrenados más recientemente primero
  const lastDate = (e) => Object.keys(stats[e.id]).sort().at(-1);
  withData.sort((a, b) => lastDate(b).localeCompare(lastDate(a)));

  el.innerHTML = `
    <div class="run-head">
      <div class="rh-top"><span class="hero-label">Progresión de fuerza</span>${rangesHtml("pl-ranges", [[30, "1M"], [90, "3M"], [180, "6M"], [365, "1A"]], pgListRange)}</div>
      <div class="rh-val"><span class="hero-value ${idx > 0 ? "up" : idx < 0 ? "down" : ""}" id="p-value">${fmtIdx(idx)}</span><span class="hero-delta" id="p-delta">${heroDelta}</span></div>
      <div class="chart run-chart" id="pl-chart"></div>
      <div class="rh-stats four">
        ${[
          ["Sesiones sem.", weekDays.size],
          ["Series sem.", weekSets.n],
          ["Reps sem.", weekSets.reps],
          ["Récords", records, records ? "up" : ""],
        ].map(([k, v, c]) => `<div><b class="${c || ""}">${v}</b><span>${k}</span></div>`).join("")}
      </div>
    </div>

    ${weekPlanHtml("str", weekDoneS, today)}

    <h2 class="section-title">Mis ejercicios</h2>
    <div class="tiles" id="pl-list">
      ${withData.map((e) => {
        const u = unitsOf(e);
        const days = stats[e.id];
        const dates = Object.keys(days).sort();
        const lastBest = days[dates.at(-1)].best;
        const prevBest = dates.length > 1 ? days[dates.at(-2)].best : null;
        const spark = dates.slice(-8).map((d) => days[d].best);
        const diff = prevBest == null ? 0 : lastBest - prevBest;
        return `
          <button class="tile fam-${(e.family || "").normalize("NFD").replace(/[̀-ͯ]/g, "")}" data-ex="${e.id}">
            <div class="tile-name"><i></i>${esc(e.name)}</div>
            <div class="tile-value">${lastBest}<small>${u.short.trim()}</small></div>
            <div class="tile-delta ${diff > 0 ? "up" : diff < 0 ? "down" : ""}">${prevBest == null ? "Mejor serie" : `${diff > 0 ? "▲ +" : diff < 0 ? "▼ −" : "= "}${Math.abs(diff)}`}</div>
            <div class="tile-spark">${sparkline(spark, true)}</div>
          </button>`;
      }).join("")}
    </div>
    ${sessions}
    ${newWorkoutBtn()}`;
  bindCalisteniaCommon();

  lineChart($("#pl-chart"), pts, {
    onScrub: (i) => {
      if (i == null) { $("#p-value").innerHTML = fmtIdx(idx); $("#p-delta").innerHTML = heroDelta; return; }
      $("#p-value").innerHTML = fmtIdx(pts[i].v);
      $("#p-delta").innerHTML = `<span class="when">Semana del ${shortDate(pts[i].date)}${pts[i].n ? ` · ${pts[i].n} ejercicios` : " · sin entrenar"}</span>`;
    },
  });
  bindRanges("pl-ranges", (r) => { pgListRange = Number(r); viewProgreso(); });
  bindWeekPlan(el);
  $("#pl-list").addEventListener("click", (e) => {
    const r = e.target.closest("[data-ex]");
    if (r) openExercise(Number(r.dataset.ex));
  });
}

function openExercise(id) {
  pgDetail = id;
  history.pushState({ detail: true }, "");
  window.scrollTo(0, 0);
  viewProgreso();
}

// ---------- Ficha de un ejercicio ----------
function renderExerciseDetail(stats, ex) {
  const el = $("#view-progreso");
  const u = unitsOf(ex);
  const days = stats[ex.id];
  const dates = Object.keys(days).sort();
  const today = localISO();
  const R = pgRange;
  const start = R >= 100000 ? dates[0] : addDays(today, -(R - 1));
  const prevStart = addDays(start, -R);
  const inRange = dates.filter((d) => d >= start);
  const monday = mondayOf(today), lastMonday = addDays(monday, -7);

  // --- métrica principal (número grande + gráfica) ---
  let value, heroDelta, pts, fmtV;
  if (pgMetric === "mejor") {
    pts = inRange.map((d) => ({ date: d, v: days[d].best }));
    fmtV = (v) => `${v}<small>${u.word}</small>`;
    value = pts.length ? pts.at(-1).v : null;
    heroDelta = pts.length > 1
      ? deltaHtml(value, pts[0].v, { unit: u.short, decimals: 0, suffix: `desde el ${shortDate(pts[0].date)}` })
      : `<span class="when">${pts.length ? niceDate(pts[0].date) : "Sin sesiones en este periodo"}</span>`;
  } else {
    const fn = pgMetric === "series" ? (d) => d.sets.length : (d) => d.total;
    fmtV = (v) => pgMetric === "series" ? `${v}<small>series</small>` : `${v}<small>${u.word}</small>`;
    pts = [];
    let acc = 0;
    for (let d = start; d <= today; d = addDays(d, 1)) { acc += days[d] ? fn(days[d]) : 0; pts.push({ date: d, v: acc }); }
    value = acc;
    const prev = sumBetween(days, prevStart, addDays(start, -1), fn);
    const hasPrev = dates[0] < start;
    heroDelta = hasPrev && R < 100000
      ? deltaHtml(value, prev, { decimals: 0, suffix: "vs periodo anterior" })
      : `<span class="when">${inRange.length} sesiones${R >= 100000 ? " en total" : ""}</span>`;
  }
  const metricLabel = { volumen: `${u.long} · ${R >= 100000 ? "todo" : "periodo"}`, series: `Series · ${R >= 100000 ? "todo" : "periodo"}`, mejor: "Mejor serie · última sesión" }[pgMetric];

  // --- esta semana ---
  const wk = (fn) => sumBetween(days, monday, today, fn);
  const pwk = (fn) => sumBetween(days, lastMonday, addDays(monday, -1), fn);
  const wkSets = wk((d) => d.sets.length), wkTotal = wk((d) => d.total), wkSessions = wk(() => 1);
  const wkBest = Math.max(0, ...dates.filter((d) => d >= monday).map((d) => days[d].best));

  // --- datos clave ---
  const all = Object.values(days);
  const record = Math.max(...all.map((d) => d.best));
  const recordDate = dates.find((d) => days[d].best === record);
  const maxKg = Math.max(...all.map((d) => d.kg));
  const totalSets = all.reduce((s, d) => s + d.sets.length, 0);
  const last4w = sumBetween(days, addDays(today, -27), today, () => 1);

  el.innerHTML = `
    <div class="seg" id="pd-metric">
      ${METRICS.map(([k, l]) => `<button data-m="${k}" class="${k === pgMetric ? "active" : ""}">${l}</button>`).join("")}
    </div>
    ${hero("p", `${esc(ex.name)} · ${metricLabel}`, value != null ? fmtV(value) : "—", heroDelta)}
    <div class="chart" id="pd-chart"></div>
    ${rangesHtml("pd-ranges", PG_RANGES, R)}

    <h2 class="section-title">Esta semana</h2>
    ${kv([
      ["Series", wkSets],
      [u.long, wkTotal],
      ["Sesiones", wkSessions],
      ["Mejor serie", wkBest ? `${wkBest}${u.short}` : "–"],
    ])}
    <p class="note">vs semana pasada: ${deltaHtml(wkSets, pwk((d) => d.sets.length), { unit: " series", decimals: 0 })} · ${deltaHtml(wkTotal, pwk((d) => d.total), { unit: u.short, decimals: 0 })}</p>

    <h2 class="section-title">Datos clave</h2>
    ${kv([
      ["Récord", `${record}${u.short}`],
      ["Fecha récord", recordDate ? shortDate(recordDate) : "–"],
      [maxKg < 0 ? "Banda más ligera" : "Lastre máx.", maxKg ? kgTxt(maxKg) : "–"],
      ["Sesiones", dates.length],
      ["Series/sesión", num(totalSets / dates.length, 1)],
      ["Frecuencia", `${num(last4w / 4, 1)}/sem`],
    ])}

    <h2 class="section-title">Sesiones</h2>
    <div class="rows">
      ${[...dates].reverse().slice(0, 30).map((d) => {
        const day = days[d];
        const detail = day.sets.map((s) => `${s.v}${s.kg ? `<span class="muted"> ${kgTxt(s.kg)}</span>` : ""}`).join(" · ");
        return row({ t: niceDate(d), s: detail, rt: `${day.total}${u.short}`, rs: `${day.sets.length} series` });
      }).join("")}
    </div>`;

  lineChart($("#pd-chart"), pts, {
    empty: "Necesitas al menos 2 sesiones en este periodo para ver la evolución.",
    onScrub: (i) => {
      if (i == null) { $("#p-value").innerHTML = value != null ? fmtV(value) : "—"; $("#p-delta").innerHTML = heroDelta; return; }
      $("#p-value").innerHTML = fmtV(pts[i].v);
      const day = days[pts[i].date];
      $("#p-delta").innerHTML = `<span class="when">${niceDate(pts[i].date)}${day ? ` · ${day.sets.length} series, ${day.total}${u.short}` : ""}</span>`;
    },
  });
  bindRanges("pd-ranges", (r) => { pgRange = Number(r); viewProgreso(); });
  $("#pd-metric").addEventListener("click", (e) => {
    const b = e.target.closest("[data-m]");
    if (b) { pgMetric = b.dataset.m; viewProgreso(); }
  });
}

// ---------- Botón "atrás" y gesto de volver ----------
function setBack(label) {
  $("#back").classList.toggle("hidden", !label);
  $("#view-title").classList.toggle("hidden", !!label);
  if (label) $("#back-label").textContent = label;
}
function closeDetail() {
  if ($("#sheet") && !$("#sheet").classList.contains("hidden")) return closeSheet();
  if (currentView === "progreso" && pgDetail) { pgDetail = null; viewProgreso(); }
  else if (currentView === "carreras" && runDetail) { runDetail = null; viewCarreras(); }
  else if (currentView === "perfil") openView(prevView || "hoy");
  else if (currentView === "entrenar") openView("progreso");
}
$("#back").addEventListener("click", () => {
  if (history.state?.detail) history.back();
  else closeDetail();
});
window.addEventListener("popstate", closeDetail);


// =====================================================================
// COMIDA
// =====================================================================
const MEAL_TYPES = [["desayuno", "Desayuno"], ["comida", "Comida"], ["merienda", "Merienda"], ["cena", "Cena"], ["snack", "Picoteo"]];
const CALI_KCAL = 150;   // estimación neta por sesión de calistenia (40–50 min con descansos) que no está grabada en el reloj
let foodDate = null;     // día que estás viendo en Comida (null = hoy)
let foodRange = 7;

const macroOf = (food, grams) => ({
  kcal: ((food.kcal_100g || 0) * grams) / 100,
  p: ((food.protein_100g || 0) * grams) / 100,
  c: ((food.carbs_100g || 0) * grams) / 100,
  f: ((food.fat_100g || 0) * grams) / 100,
});
const sumMacros = (list) => list.reduce((a, m) => ({ kcal: a.kcal + m.kcal, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f }), { kcal: 0, p: 0, c: 0, f: 0 });
const fmtKcal = (v) => Math.round(v).toLocaleString("es-ES");
const kcalBar = (kcal, target) => target
  ? `<div class="kbar"><span class="${kcal > target ? "over" : ""}" style="width:${Math.min(100, (kcal / target) * 100)}%"></span></div>` : "";

function macroBars(tot, t) {
  const bar = (key, label, val, goal) => {
    const pct = goal ? Math.min(100, (val / goal) * 100) : 0;
    const left = goal ? goal - val : null;
    return `
      <div class="mbar m-${key}">
        <div class="mbar-top"><span><i></i>${label}</span>
          <b>${num(val, 0)}${goal ? `<em> / ${num(goal, 0)} g</em>` : " g"}</b></div>
        <div class="mbar-track"><span style="width:${pct}%"></span></div>
        ${goal ? `<div class="mbar-left">${left > 0.5 ? `faltan ${num(left, 0)} g` : "objetivo cumplido ✓"}</div>` : ""}
      </div>`;
  };
  return `<div class="macros">${bar("p", "Proteína", tot.p, t.protein)}${bar("c", "Carbohidratos", tot.c, t.carbs)}${bar("f", "Grasa", tot.f, t.fat)}</div>
    ${t.macroEstimated ? `<p class="note">Objetivos orientativos para 70 kg: pon tu peso en Perfil para ajustarlos.</p>` : ""}`;
}

/**
 * Gasto y objetivo de un día:
 *   basal (fórmula de Mifflin con tu perfil; si falta, la de Garmin)
 *   × factor de actividad diaria (lo que te mueves sin entrenar)
 *   + ejercicio (calorías de las actividades del reloj, sin contar el basal de ese rato)
 *   + calistenia no grabada en el reloj (estimación)
 *   + ajuste del objetivo (déficit o superávit)
 */
async function dayTarget(date) {
  const [prof, weight, gd, acts, wos, plan] = await Promise.all([
    db.from("profile").select("*").eq("id", 1).maybeSingle(),
    db.from("body_metrics").select("date,weight_kg").lte("date", date).not("weight_kg", "is", null).order("date", { ascending: false }).limit(1).maybeSingle(),
    db.from("garmin_daily").select("bmr_kcal").eq("date", date).maybeSingle(),
    db.from("garmin_activities").select("calories,duration_s,type,name,distance_m,training_label,aerobic_te").eq("date", date),
    db.from("workouts").select("id,garmin_activity_id").eq("date", date),
    db.from("planned_sessions").select("tipo,data,garmin").eq("date", date).eq("deleted", false).maybeSingle(),
  ]);
  const p = prof.data || {};
  const w = weight.data?.weight_kg ?? null;
  const age = p.birth_year ? Number(date.slice(0, 4)) - p.birth_year : null;
  let bmr = null, bmrSource = "";
  if (w && p.height_cm && age && p.sex) {
    bmr = 10 * w + 6.25 * p.height_cm - 5 * age + (p.sex === "m" ? -161 : 5);
    bmrSource = "tu perfil";
  } else if (gd.data?.bmr_kcal) {
    bmr = gd.data.bmr_kcal;
    bmrSource = "Garmin";
  }
  const factor = p.activity_factor || 1.4;
  const base = bmr ? bmr * factor : null;
  const actList = acts.data || [];
  // se resta lo que habrías gastado igualmente en ese rato (basal × actividad diaria), que ya está en la base
  const exercise = actList.reduce((s, a) => s + Math.max(0, (a.calories || 0) - (bmr ? (bmr * (p.activity_factor || 1.4) * (a.duration_s || 0)) / 86400 : 0)), 0);
  const cali = (wos.data || []).filter((x) => !x.garmin_activity_id).length * CALI_KCAL;
  // entreno PLANIFICADO para ese día (plan de Claude): cuenta mientras no haya entreno real registrado.
  // Si mueves la sesión a otro día, el objetivo de los dos días se recalcula solo.
  const prow = plan.error ? null : plan.data;
  const ses = prow ? [prow.data, ...((prow.data?.extra) || [])].filter(Boolean) : [];
  const ranReal = actList.some((a) => /running/i.test(a.type || ""));
  const strReal = (wos.data || []).length > 0 || actList.some((a) => /strength|fuerza/i.test(a.type || ""));
  let plannedRunKm = 0, plannedRun = 0, plannedStr = 0;
  if (!ranReal) {
    for (const x of ses) if (norm(x.tipo) === "carrera") {
      const km = plannedKm({ data: x, garmin: x === prow.data ? prow.garmin : null });
      plannedRunKm += km;
      plannedRun += km * (w || 70) * 0.8;                  // ≈ 0,8 kcal por kg y km neto (medido en tus carreras: 71–75 kcal/km a 92 kg)
    }
  }
  if (!strReal && ses.some((x) => norm(x.tipo) === "fuerza" || (norm(x.tipo) === "carrera" && strengthSessionFor(x) && strengthSessionFor(x) !== x))) plannedStr = CALI_KCAL;
  const planned = Math.round(plannedRun + plannedStr);
  const plannedLabel = [plannedRunKm ? `carrera ~${num(plannedRunKm, 0)} km` : "", plannedStr ? "fuerza" : ""].filter(Boolean).join(" + ");
  // déficit variable (si el objetivo es perder grasa): completo en descanso y fuerza,
  // la mitad en rodajes suaves y nada en series o tirada larga, para rendir y recuperar
  const goalAdj = p.kcal_adjust || 0;
  let dayKind = "rest";
  const realRuns = actList.filter((a) => /running/i.test(a.type || ""));
  if (realRuns.length) {
    const hard = realRuns.some((a) => isHardRun(a) || (a.distance_m || 0) >= 12000);
    dayKind = hard ? "key" : "easy";
  } else if (ses.some((x) => norm(x.tipo) === "carrera")) {
    const run = ses.find((x) => norm(x.tipo) === "carrera");
    dayKind = /calidad|larga|series|umbral|tempo/.test(norm(run.subtipo) + " " + norm(run.titulo)) || plannedRunKm >= 12 ? "key" : "easy";
  }
  const adjust = goalAdj < 0 ? (dayKind === "key" ? 0 : dayKind === "easy" ? Math.round(goalAdj / 2) : goalAdj) : goalAdj;
  const adjustNote = goalAdj < 0 ? { key: "día de series o tirada: sin déficit", easy: "rodaje suave: medio déficit", rest: "déficit completo" }[dayKind] : "";
  const target = base ? base + exercise + cali + planned + adjust : null;
  // sin peso registrado se usa 70 kg para poder enseñar un objetivo orientativo
  const wEff = w || 70;
  const protein = wEff * (p.protein_per_kg || 1.8);
  const fat = wEff * 0.9;
  const carbs = target ? Math.max(0, (target - protein * 4 - fat * 9) / 4) : wEff * 5; // 5 g/kg: corredor de fondo
  const macroEstimated = !w;
  return { profile: p, weight: w, macroEstimated, bmr, bmrSource, factor, base, exercise, cali, planned, plannedLabel, adjust, adjustNote, dayKind, target, protein, fat, carbs, acts: actList };
}

async function viewComida() {
  const el = $("#view-comida");
  const today = localISO();
  const day = foodDate || today;
  const since = addDays(today, -(foodRange - 1));

  const [meals, hist, t] = await Promise.all([
    db.from("meals").select("id,meal_type,grams,qty,unit,food:foods(id,name,brand,kcal_100g,protein_100g,carbs_100g,fat_100g,serving_g,serving_name)").eq("date", day).order("created_at"),
    db.from("meals").select("date,grams,food:foods(kcal_100g,protein_100g)").gte("date", since).lte("date", today),
    dayTarget(day),
  ]);
  check(meals.error); check(hist.error);

  const items = (meals.data || []).map((m) => ({ ...m, ...macroOf(m.food, m.grams) }));
  const tot = sumMacros(items);
  const dayLabel = day === today ? "hoy" : day === addDays(today, -1) ? "ayer" : niceDate(day).toLowerCase();

  let heroDelta;
  if (!t.target) heroDelta = `<span class="when">Completa tu perfil (arriba a la derecha) para ver tu objetivo</span>`;
  else {
    const left = t.target - tot.kcal;
    heroDelta = left >= 0
      ? `<span class="up">Te quedan ${fmtKcal(left)} kcal</span> <span class="when">de ${fmtKcal(t.target)}</span>`
      : `<span class="down">Te pasas ${fmtKcal(-left)} kcal</span> <span class="when">de ${fmtKcal(t.target)}</span>`;
  }

  // histórico: kcal y proteína por día registrado
  const perDay = {};
  for (const m of hist.data || []) {
    const d = (perDay[m.date] ??= { kcal: 0, p: 0 });
    const x = macroOf(m.food, m.grams);
    d.kcal += x.kcal; d.p += x.p;
  }
  const histDays = Object.keys(perDay).sort();
  const kcalPts = histDays.map((d) => ({ date: d, v: Math.round(perDay[d].kcal) }));
  const protPts = histDays.map((d) => ({ date: d, v: Math.round(perDay[d].p) }));
  const avg = (pts) => (pts.length ? pts.reduce((s, x) => s + x.v, 0) / pts.length : null);

  const bar = (label, val, goal, unit = "g") => {
    const pct = goal ? Math.min(100, (val / goal) * 100) : 0;
    return `
      <div class="mbar">
        <div class="mbar-top"><span>${label}</span><b>${num(val, 0)}${goal ? `<em> / ${num(goal, 0)} ${unit}</em>` : ` ${unit}`}</b></div>
        <div class="mbar-track"><span style="width:${pct}%" class="${goal && val >= goal * 0.95 ? "done" : ""}"></span></div>
      </div>`;
  };

  el.innerHTML = `
    <div class="daynav">
      <button id="fd-prev" aria-label="Día anterior">${icon("chevron")}</button>
      <span>${cap(dayLabel)}</span>
      <button id="fd-next" aria-label="Día siguiente" class="flip" ${day >= today ? "disabled" : ""}>${icon("chevron")}</button>
    </div>
    ${hero("f", `Calorías · ${dayLabel}`, `${fmtKcal(tot.kcal)}<small>kcal</small>`, heroDelta)}
    ${kcalBar(tot.kcal, t.target)}

    ${macroBars(tot, t)}
    <button class="btn outline full" id="fd-voice" style="margin-top:12px">🎤 Dictar lo que he comido</button>

    ${MEAL_TYPES.map(([key, label]) => {
      const list = items.filter((m) => (m.meal_type || "snack") === key);
      const k = sumMacros(list).kcal;
      return `
        <h2 class="section-title meal-title"><i class="meal-dot md-${key}"></i>${label}<span class="muted">${list.length ? `${fmtKcal(k)} kcal` : ""}</span>
          <button class="btn link add-food" data-meal="${key}">+ Añadir</button></h2>
        <div class="rows">
          ${list.map((m) => row({
            t: esc(m.food.name),
            s: `${m.qty ? `${num(m.qty, m.qty % 1 ? 1 : 0)} ${esc(m.unit)} · ` : ""}${num(m.grams, 0)} g${m.food.brand ? ` · ${esc(m.food.brand)}` : ""} · ${num(m.p, 0)} g prot.`,
            rt: `${fmtKcal(m.kcal)} kcal`,
            extra: `<button class="del" data-del="${m.id}" aria-label="Borrar">${icon("trash")}</button>`,
          })).join("")}
        </div>`;
    }).join("")}

    <h2 class="section-title">Gasto del día</h2>
    ${t.bmr ? kv([
      ["Basal", `${fmtKcal(t.bmr)} kcal`],
      ["Día a día", `×${num(t.factor, 2)}`],
      ["Ejercicio (reloj)", `${fmtKcal(t.exercise)} kcal`],
      ["Calistenia (est.)", `${fmtKcal(t.cali)} kcal`],
      ...(t.planned ? [[`Previsto (${t.plannedLabel})`, `${fmtKcal(t.planned)} kcal`]] : []),
      [t.adjustNote ? `Ajuste (${t.adjustNote})` : "Ajuste objetivo", `${t.adjust > 0 ? "+" : ""}${fmtKcal(t.adjust)} kcal`],
      ["Objetivo", `<b>${fmtKcal(t.target)} kcal</b>`],
    ]) : `<p class="empty">Rellena tu perfil (altura, peso, edad) para calcular cuánto gastas.</p>`}
    ${t.bmr ? `<p class="note">Basal calculado con ${t.bmrSource}. El ejercicio sale del reloj; la calistenia sin reloj se estima en ${CALI_KCAL} kcal por sesión.${t.planned ? " «Previsto» es el entreno de tu plan para ese día: se cambia por el real cuando lo registras, y si mueves la sesión de día, el objetivo se recalcula." : ""}</p>` : ""}

    <h2 class="section-title">Tendencia</h2>
    <div class="mini-grid">
      <div class="mini">
        <div class="mini-label">Calorías / día</div>
        <div class="mini-value" id="fk-value">${avg(kcalPts) != null ? fmtKcal(avg(kcalPts)) : "—"}</div>
        <div class="mini-sub" id="fk-sub">${kcalPts.length ? `media de ${kcalPts.length} días` : "sin registros"}</div>
        <div class="chart mini-chart" id="fk-chart"></div>
      </div>
      <div class="mini">
        <div class="mini-label">Proteína / día</div>
        <div class="mini-value" id="fp-value">${avg(protPts) != null ? `${num(avg(protPts), 0)}<small>g</small>` : "—"}</div>
        <div class="mini-sub" id="fp-sub">${t.protein ? `objetivo ${num(t.protein, 0)} g` : "media"}</div>
        <div class="chart mini-chart" id="fp-chart"></div>
      </div>
    </div>
    ${rangesHtml("f-ranges", [[7, "1S"], [30, "1M"], [90, "3M"]], foodRange)}

    ${shopHtml()}`;

  miniChart("fk", kcalPts, fmtKcal, "Registra comidas para ver la tendencia");
  miniChart("fp", protPts, (v) => `${v}<small>g</small>`, "Registra comidas para ver la tendencia");
  bindRanges("f-ranges", (r) => { foodRange = Number(r); viewComida(); });
  $("#fd-voice").addEventListener("click", () => openDictation(day));
  bindShop(t);
  $("#fd-prev").addEventListener("click", () => { foodDate = addDays(day, -1); viewComida(); });
  $("#fd-next").addEventListener("click", () => { const n = addDays(day, 1); foodDate = n >= today ? null : n; viewComida(); });
  el.querySelectorAll(".add-food").forEach((b) => b.addEventListener("click", () => openFoodSheet(day, b.dataset.meal)));
  el.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => {
    const { error } = await db.from("meals").delete().eq("id", b.dataset.del);
    check(error);
    viewComida();
  }));
}

// =====================================================================
// INTÉRPRETE DE COMIDA EN LENGUAJE NATURAL (dictado o texto)
// "dos huevos, un scoop y medio de arroz con 150 de pollo" -> [{ food, grams, ... }]
// =====================================================================
let allFoods = null;
async function loadAllFoods(force = false) {
  if (allFoods && !force) return allFoods;
  const [f, rec] = await Promise.all([
    db.from("foods").select("*").limit(2000),
    db.from("meals").select("food_id").order("created_at", { ascending: false }).limit(300),
  ]);
  check(f.error);
  const freq = {};
  for (const m of rec.data || []) freq[m.food_id] = (freq[m.food_id] || 0) + 1;
  allFoods = (f.data || []).map((x) => ({ ...x, units: Array.isArray(x.units) ? x.units : [], _freq: freq[x.id] || 0, _tok: foodTokens(`${x.name} ${x.brand || ""}`) }));
  return allFoods;
}

const NUM_WORDS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
  quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100,
  doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400, quinientos: 500, medio: 0.5, media: 0.5, cuarto: 0.25 };
const STOP = new Set(["de", "del", "la", "el", "los", "las", "con", "un", "una", "unos", "unas", "y", "a", "al", "en", "mi", "me", "he", "comido", "tomado", "desayunado", "cenado", "merendado", "otro", "otra", "poco", "algo", "gramos", "gramo", "gr", "g", "kilo", "kilos", "kg", "ml", "litro", "litros"]);
const GENERIC_UNITS = { cucharada: 15, cucharadas: 15, cucharadita: 5, cucharaditas: 5, taza: 200, tazas: 200, vaso: 250, vasos: 250, "puñado": 30, "puñados": 30, rebanada: 30, rebanadas: 30, rodaja: 30, rodajas: 30, plato: 300, platos: 300, bol: 250 };
const MEAL_WORDS = [["desayuno", "desayuno"], ["almuerzo", "comida"], ["comida", "comida"], ["merienda", "merienda"], ["cena", "cena"], ["picoteo", "snack"], ["snack", "snack"]];

const singular = (w) => (w.length > 4 && w.endsWith("es") && !/(ues|ies)$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w);
function foodTokens(t) {
  return norm(t).replace(/[^a-z0-9ñ ]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w) && !/^\d/.test(w)).map(singular);
}

// cantidad al principio del trozo: número, palabras ("dos", "medio", "uno y medio") y "kilo"
function readQty(words) {
  const num = (w) => (/^\d+([.,]\d+)?$/.test(w) ? parseFloat(w.replace(",", ".")) : NUM_WORDS[w]);
  let i = 0, q = null;
  while (i < words.length) {
    const w = words[i];
    if (w === "y" && q != null && num(words[i + 1]) != null) { i++; continue; }
    const v = num(w);
    if (v == null) break;
    if (q == null) q = v;
    else if (v < 1 && words[i - 1] === "y") q += v;        // "uno y medio"
    else if (q >= 100 && v < 100) q += v;                  // "ciento cincuenta"
    else if (q >= 20 && v < 10 && words[i - 1] === "y") q += v; // "treinta y cinco"
    else q = v;
    i++;
  }
  return { q, rest: words.slice(i) };
}

function bestFoods(tokens, mode) {
  if (!tokens.length) return [];
  const phrase = tokens.join(" ");
  return (allFoods || []).map((f) => {
    const hit = tokens.filter((t) => f._tok.some((ft) => ft === t || (t.length > 3 && ft.startsWith(t)) || (ft.length > 3 && t.startsWith(ft)))).length;
    if (!hit) return null;
    let sc = hit / Math.max(tokens.length, 1) + hit / Math.max(f._tok.length, 1) * 0.6;
    if (f._tok.join(" ").includes(phrase)) sc += 0.3;
    if (f.is_mine) sc += 0.35;
    sc += Math.min(0.25, f._freq * 0.03);
    const raw = /crud/.test(norm(f.name));
    if (mode === "meal" && raw && !f.is_mine) sc -= 0.15;
    if (mode === "shop" && raw) sc += 0.1;
    return { f, sc };
  }).filter(Boolean).sort((a, b) => b.sc - a.sc).slice(0, 6);
}

// gramos a partir de cantidad + unidad + alimento
function gramsFor(food, q, unitWord) {
  const u = unitWord ? norm(unitWord) : "";
  if (u === "kilo" || u === "kilos" || u === "kg") return (q ?? 1) * 1000;
  if (u === "litro" || u === "litros") return (q ?? 1) * 1000;
  if (["g", "gr", "gramo", "gramos", "ml"].includes(u)) return q ?? 100;
  if (u) {
    const own = (food.units || []).find((x) => singular(norm(x.name)) === singular(u));
    if (own) return (q ?? 1) * own.g;
    const sv = norm(food.serving_name || "").replace(/^\d+\s*/, "");
    if (food.serving_g && sv && singular(sv.split(" ")[0]) === singular(u)) return (q ?? 1) * food.serving_g;
    if (GENERIC_UNITS[u]) return (q ?? 1) * GENERIC_UNITS[u];
  }
  if (q == null) return food.serving_g || 100;
  if (q >= 20) return q;                          // "150 de pollo" -> 150 g
  if (food.units?.length) return q * food.units[0].g;
  return q * (food.serving_g || 100);             // "dos huevos" -> 2 raciones
}

// la comida del día se reconoce en cualquier parte de la frase ("para desayunar", "he cenado", "esta mañana"...)
const MEAL_PATTERNS = [
  [/\b(para |en el |de |al )?desayun\w*|\besta manana\b|\bpor la manana\b/, "desayuno"],
  [/\b(para |en la |de |al )?almuerz\w*|\b(para |en la |de )?comida\b|\bpara comer\b|\b(a|al) mediodia\b/, "comida"],
  [/\b(para |de |en la )?merend\w*|\b(para |de |en la )?merienda\b/, "merienda"],
  [/\b(para |en la |de )?cen(a|ar|ado|e)\b|\besta noche\b|\bpor la noche\b/, "cena"],
  [/\bpicote\w*|\bsnack\b|\bentre horas\b/, "snack"],
];
// palabras de relleno que se quitan antes de buscar el alimento
const FILLER = /\b(hoy|luego|despues|tambien|ademas|de postre|como postre|postre|un poco de|algo de|me he comido|me he tomado|me he bebido|he comido|he tomado|he bebido|comido|tomado|bebido|me|he|eso es todo|y ya)\b/g;
// sinónimos frecuentes -> alimento de la lista (y unidad por defecto)
const SYNONYMS = [
  [/\btostadas?\b/, "pan", "rebanada"], [/\bbocadillos?\b/, "pan barra", null], [/\bensaladas?\b/, "lechuga", null],
  [/\btortilla de patatas?\b/, "tortilla patatas", null], [/(?<!tortilla )\bpatatas?\b(?! fritas)/, "patata cruda", null], [/\bzumo\b/, "zumo naranja", null], [/\bpechugas?\b(?! de)/, "pechuga pollo", null],
  [/\bfilete de pollo\b/, "pechuga pollo plancha", null], [/\bproteina\b(?! en)/, "proteina whey", null], [/\bwhey\b/, "proteina whey", null],
];
// cosas sin calorías que no hace falta apuntar
const ZERO = /^(un |una )?(cafe( solo)?|cortado|agua|te|infusion|refresco (zero|light)|coca ?cola (zero|light)|cafe americano)$/;

function parseFoodText(text, mode = "meal") {
  let meal = null;
  const out = [];
  // se parte por comas, puntos, "con", "más", "de postre" y por "y" (salvo "y medio" / "y cuarto"),
  // sin romper los decimales ("1,5 kg")
  const pieces = String(text || "").replace(/\n/g, ",").replace(/(\d),(\d)/g, "$1.$2")
    .split(/;|,|\.(?!\d)|\s+y\s+(?!(?:medio|media|cuarto)\b)|\s+con\s+|\s+más\s+|\s+mas\s+|\s+de postre\s+/i);
  for (const raw of pieces) {
    let p = norm(raw).replace(/[¿?¡!:"«»]/g, " ").replace(/\s+/g, " ").trim();
    if (!p) continue;
    for (const [re, k] of MEAL_PATTERNS) if (re.test(p)) { meal = k; p = p.replace(re, " "); }
    p = p.replace(FILLER, " ").replace(/\b(para|en el|en la|al)\b/g, " ").replace(/\s+/g, " ").trim();
    if (!p || ZERO.test(p)) continue;
    let synUnit = null;
    for (const [re, to, u] of SYNONYMS) if (re.test(p)) { p = p.replace(re, to); synUnit = synUnit || u; }
    let words = p.split(/\s+/);
    const { q, rest } = readQty(words);
    words = rest;
    let unit = null;
    if (words[0] && (GENERIC_UNITS[words[0]] || ["g", "gr", "gramo", "gramos", "kilo", "kilos", "kg", "ml", "litro", "litros"].includes(words[0]) || (allFoods || []).some((f) => (f.units || []).some((u) => singular(norm(u.name)) === singular(words[0]))) || /^(scoop|cazo|cacito|filete|loncha|lata|yogur|tarrina|pieza|unidad|rebanada|racion|bola|muslo|huevo|clara|vaso)s?$/.test(words[0]))) {
      unit = words.shift();
      if (words[0] === "y" && (words[1] === "medio" || words[1] === "media")) words.splice(0, 2);
    }
    if (!unit && synUnit) unit = synUnit;
    const tokens = foodTokens(words.join(" "));
    const unitAsFood = unit && /^(huevo|yogur|clara)s?$/.test(unit) ? foodTokens(unit) : [];
    const cands = bestFoods(tokens.length ? tokens : unitAsFood, mode);
    const half = /\by (medio|media)\b/.test(p) ? 0.5 : 0;
    const qq = q != null ? q + (half && q % 1 === 0 ? half : 0) : half ? 1.5 : null;
    const best = cands[0];
    const food = best && best.sc >= 0.75 ? best.f : null;
    const grams = food ? Math.round(gramsFor(food, qq, unit && !/^(huevo|yogur|clara)s?$/.test(unit) ? unit : null)) : null;
    out.push({ text: raw.trim(), meal, food, grams, cands: cands.map((c) => c.f), qty: qq, unit, query: words.join(" ") });
  }
  // lo dicho antes de nombrar la comida ("2 huevos… para desayunar") también va a esa comida
  const firstMeal = out.find((x) => x.meal)?.meal;
  for (const x of out) if (!x.meal) x.meal = firstMeal || null; else break;
  return out;
}

// ---------- hoja de dictado ----------
let dictItems = [];
function openDictation(date) {
  const sh = $("#sheet");
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  sh.innerHTML = `
    <div class="sheet-head"><b>Dictar lo que he comido</b><button class="icon-btn" id="sh-close" aria-label="Cerrar">✕</button></div>
    <div class="sheet-body">
      <div class="dict-help">
        <b>Cómo decirlo</b>
        <p>Di <b>qué comida</b> y <b>cada alimento con su cantidad</b>, separados por «y» o comas:</p>
        <p class="ex">«Para desayunar dos huevos y un yogur griego. Para comer un scoop y medio de arroz con 150 gramos de pollo y una ensalada.»</p>
        <p>Cantidades que entiende: gramos, kilos, «un vaso», «una lata», «dos rebanadas», «un filete», tus medidas (scoop…) o simplemente «dos huevos».</p>
      </div>
      <div class="dict-mic">
        <button id="dc-mic" class="mic-btn" aria-label="Hablar">🎤</button>
        <span id="dc-hint">${SR ? "Toca y habla" : "Toca el cuadro y usa el micrófono del teclado"}</span>
      </div>
      <textarea id="dc-text" placeholder="O escríbelo / díctalo con el micrófono del teclado" style="min-height:80px"></textarea>
      <button class="btn primary full" id="dc-parse" style="margin-top:10px">Interpretar</button>
      <div id="dc-out"></div>
    </div>`;
  sh.classList.remove("hidden");
  document.body.classList.add("noscroll");
  $("#sh-close").addEventListener("click", closeSheet);
  const ta = $("#dc-text");
  let rec = null, listening = false;
  $("#dc-mic").addEventListener("click", () => {
    if (!SR) { ta.focus(); return; }
    if (listening) { rec?.stop(); return; }
    rec = new SR();
    rec.lang = "es-ES"; rec.interimResults = true; rec.continuous = true;
    const base = ta.value ? ta.value.trim() + ", " : "";
    rec.onresult = (e) => { ta.value = base + [...e.results].map((r) => r[0].transcript).join(" "); };
    rec.onend = () => { listening = false; $("#dc-mic").classList.remove("on"); $("#dc-hint").textContent = "Toca y habla"; if (ta.value.trim()) interpret(); };
    rec.onerror = () => { listening = false; $("#dc-mic").classList.remove("on"); $("#dc-hint").textContent = "No he podido usar el micro: usa el del teclado"; ta.focus(); };
    let heard = false;
    const prevOnResult = rec.onresult;
    rec.onresult = (e) => { heard = true; prevOnResult(e); };
    // en la app instalada el iPhone a veces no deja usar el micro: si en 6 s no llega nada, se pasa al teclado
    setTimeout(() => { if (listening && !heard) { try { rec.abort(); } catch {} listening = false; $("#dc-mic").classList.remove("on"); $("#dc-hint").textContent = "El micro de la app no responde: toca el cuadro y usa el 🎤 del teclado"; ta.focus(); } }, 6000);
    rec.start(); listening = true;
    $("#dc-mic").classList.add("on"); $("#dc-hint").textContent = "Escuchando… toca otra vez para terminar";
  });
  const interpret = async () => {
    $("#dc-out").innerHTML = `<p class="note">Interpretando…</p>`;
    await loadAllFoods();
    dictItems = parseFoodText(ta.value, "meal").map((x) => ({ ...x, meal: x.meal || mealByHour() }));
    renderDictItems(date);
  };
  $("#dc-parse").addEventListener("click", interpret);
  // si se dicta con el micrófono del teclado, se interpreta solo al terminar de hablar
  let typing;
  ta.addEventListener("input", () => { clearTimeout(typing); if (ta.value.trim().length > 3) typing = setTimeout(interpret, 1500); });
}

function renderDictItems(date) {
  const box = $("#dc-out");
  if (!dictItems.length) { box.innerHTML = `<p class="note">No he entendido ningún alimento.</p>`; return; }
  const tot = sumMacros(dictItems.filter((x) => x.food && x.grams).map((x) => macroOf(x.food, x.grams)));
  box.innerHTML = `
    <div class="dict-list">${dictItems.map((x, i) => `
      <div class="dict-row ${x.food ? "" : "miss"}">
        <div class="dr-top"><em>«${esc(x.text)}»</em><button class="x" data-rm="${i}" aria-label="Quitar">✕</button></div>
        ${x.food ? "" : `<input class="dr-search" data-s="${i}" placeholder="Buscar alimento… (${esc(x.query || x.text)})" value="">`}
        <select data-food="${i}">${x.food ? "" : `<option value="">${x.cands.length ? "❓ Elige el alimento" : "❓ Busca arriba el alimento"}</option>`}${(x.cands.length ? x.cands : []).map((f) => `<option value="${f.id}" ${x.food?.id === f.id ? "selected" : ""}>${f.is_mine ? "★ " : ""}${esc(f.name)}${f.brand ? ` · ${esc(f.brand)}` : ""}</option>`).join("")}</select>
        <div class="dr-bot">
          <label><input type="number" inputmode="decimal" data-g="${i}" value="${x.grams ?? ""}" placeholder="g"> g</label>
          <select data-meal="${i}">${MEAL_TYPES.map(([k, l]) => `<option value="${k}" ${x.meal === k ? "selected" : ""}>${l}</option>`).join("")}</select>
          <b>${x.food && x.grams ? `${fmtKcal(macroOf(x.food, x.grams).kcal)} kcal` : "—"}</b>
        </div>
      </div>`).join("")}</div>
    <div class="portion-sum"><b>${fmtKcal(tot.kcal)} kcal</b> · ${num(tot.p, 0)} g prot. · ${num(tot.c, 0)} g carb. · ${num(tot.f, 0)} g grasa</div>
    <button class="btn primary full" id="dc-save" style="margin-top:12px">Guardar ${dictItems.filter((x) => x.food && x.grams).length} alimentos</button>
    ${dictItems.some((x) => !x.food) ? `<p class="note">Los que tienen ❓ no se guardarán hasta que elijas el alimento. Si no aparece, añádelo antes desde «+ Añadir».</p>` : ""}`;
  box.querySelectorAll(".dr-search").forEach((inp) => inp.addEventListener("input", () => {
    const x = dictItems[+inp.dataset.s];
    const q = foodTokens(inp.value);
    x.cands = q.length ? (allFoods || []).filter((f2) => q.every((t) => f2._tok.some((ft) => ft.startsWith(t) || t.startsWith(ft)))).sort((a, b) => (b.is_mine ? 1 : 0) - (a.is_mine ? 1 : 0) || b._freq - a._freq).slice(0, 8) : [];
    const sel = box.querySelector(`[data-food="${inp.dataset.s}"]`);
    sel.innerHTML = `<option value="">${x.cands.length ? `❓ Elige (${x.cands.length})` : "Sin resultados"}</option>` + x.cands.map((f2) => `<option value="${f2.id}">${f2.is_mine ? "★ " : ""}${esc(f2.name)}${f2.brand ? ` · ${esc(f2.brand)}` : ""}</option>`).join("");
  }));
  box.querySelectorAll("[data-rm]").forEach((b) => b.addEventListener("click", () => { dictItems.splice(+b.dataset.rm, 1); renderDictItems(date); }));
  box.querySelectorAll("[data-food]").forEach((s) => s.addEventListener("change", () => {
    const x = dictItems[+s.dataset.food];
    x.food = (allFoods || []).find((f) => f.id === Number(s.value)) || null;
    if (x.food && !x.grams) x.grams = Math.round(gramsFor(x.food, x.qty, x.unit));
    renderDictItems(date);
  }));
  box.querySelectorAll("[data-g]").forEach((inp) => inp.addEventListener("change", () => { dictItems[+inp.dataset.g].grams = Number(inp.value.replace(",", ".")) || null; renderDictItems(date); }));
  box.querySelectorAll("[data-meal]").forEach((s) => s.addEventListener("change", () => { dictItems[+s.dataset.meal].meal = s.value; }));
  $("#dc-save").addEventListener("click", async () => {
    const rows = dictItems.filter((x) => x.food && x.grams).map((x) => ({ date, meal_type: x.meal, food_id: x.food.id, grams: x.grams }));
    if (!rows.length) return toast("No hay nada que guardar");
    const { error } = await db.from("meals").insert(rows);
    check(error);
    closeSheet();
    toast(`Guardado: ${rows.length} ${rows.length === 1 ? "alimento" : "alimentos"}`);
    refreshAfterFood();
  });
}

// =====================================================================
// COMPRA DE LA SEMANA: ¿cuadra con tu objetivo?
// =====================================================================
const SHOP_KEY = "mi-tracker-compra";
const getShop = () => { try { return JSON.parse(localStorage.getItem(SHOP_KEY) || "null") || { text: "", days: 7, outMeals: 0 }; } catch { return { text: "", days: 7, outMeals: 0 }; } };
const setShop = (v) => { try { localStorage.setItem(SHOP_KEY, JSON.stringify(v)); } catch {} };

function shopHtml() {
  const sh = getShop();
  return `
    <h2 class="section-title">Compra de la semana</h2>
    <p class="note" style="margin-top:4px">Pega o dicta lo que has comprado (o pásale a Claude la foto del ticket). Te digo si con eso cubres tu objetivo de la semana.</p>
    <textarea id="sp-text" placeholder="1 kg pechuga de pollo, 12 huevos, 1 kg arroz SOS, 6 yogures griegos, 2 kg plátanos…" style="margin-top:10px;min-height:90px">${esc(sh.text)}</textarea>
    <div class="grid-2" style="margin-top:8px">
      <label class="fld">Días que cubre<input type="number" id="sp-days" min="1" max="14" value="${sh.days}"></label>
      <label class="fld">Comidas fuera de casa<input type="number" id="sp-out" min="0" max="30" value="${sh.outMeals}"></label>
    </div>
    <div class="grid-2" style="margin-top:10px">
      <button class="btn primary full" id="sp-go">Analizar compra</button>
      <button class="btn outline full" id="sp-claude">Copiar petición para Claude</button>
    </div>
    <div id="sp-out-box"></div>`;
}

function bindShop(target) {
  const save = () => setShop({ text: $("#sp-text").value, days: Number($("#sp-days").value) || 7, outMeals: Number($("#sp-out").value) || 0 });
  ["#sp-text", "#sp-days", "#sp-out"].forEach((id) => $(id).addEventListener("input", save));
  $("#sp-claude").addEventListener("click", async () => {
    const msg = `Te paso una foto del ticket de la compra. Devuélveme SOLO la lista de lo que he comprado, una línea por producto, con la cantidad TOTAL en gramos o unidades delante y el nombre en español sencillo (ej.: "1200 g pechuga de pollo", "12 huevos", "6 yogur griego", "1000 g arroz"). Nada de precios ni otros textos.`;
    try { await navigator.clipboard.writeText(msg); toast("Copiado: pégalo en Claude junto a la foto del ticket"); } catch { toast("No se pudo copiar"); }
  });
  $("#sp-go").addEventListener("click", async () => {
    save();
    const box = $("#sp-out-box");
    box.innerHTML = `<p class="note">Analizando…</p>`;
    await loadAllFoods();
    const items = parseFoodText($("#sp-text").value, "shop");
    const ok = items.filter((x) => x.food && x.grams);
    const tot = sumMacros(ok.map((x) => macroOf(x.food, x.grams)));
    const sh = getShop();
    // la compra cubre las comidas en casa: se descuentan las de fuera (≈ 1/3 del día cada una)
    const homeDays = Math.max(0.5, sh.days - sh.outMeals / 3);
    const per = { kcal: tot.kcal / homeDays, p: tot.p / homeDays, c: tot.c / homeDays, f: tot.f / homeDays };
    const t = target || {};
    const verdict = (v, goal, lo = 0.9, hi = 1.1) => !goal ? "" : v < goal * lo ? "down" : v > goal * hi ? "warn" : "up";
    const row = (label, v, goal, unit) => `<div class="sp-row"><span>${label}</span><b class="${verdict(v, goal)}">${num(v, 0)}${unit}</b><em>${goal ? `objetivo ${num(goal, 0)}${unit}` : ""}</em></div>`;
    const tips = [];
    if (t.protein && per.p < t.protein * 0.9) {
      const miss = (t.protein - per.p) * homeDays;
      tips.push(`Te faltan ~${num(miss, 0)} g de proteína en la semana: por ejemplo ${num(miss / 0.23 / 1000, 1)} kg más de pechuga de pollo, o ${Math.ceil(miss / 6.9)} huevos, o ${Math.ceil(miss / 16.5)} yogures/skyr proteicos.`);
    }
    if (t.target && per.kcal < t.target * 0.85) tips.push(`Te quedarías corto de energía (~${num((t.target - per.kcal) * homeDays, 0)} kcal en la semana): añade carbohidratos como arroz, pasta, avena, pan o fruta.`);
    if (t.target && per.kcal > t.target * 1.15) tips.push(`Hay más calorías de las que necesitas para ${sh.days} días: o te sobrará comida o te pasarás.`);
    box.innerHTML = `
      <div class="imp-box" style="margin-top:12px">
        <b>Lo que aporta tu compra, por día en casa</b>
        <div class="sp-rows">
          ${row("Calorías", per.kcal, t.target, " kcal")}
          ${row("Proteína", per.p, t.protein, " g")}
          ${row("Carbohidratos", per.c, t.carbs, " g")}
          ${row("Grasa", per.f, t.fat, " g")}
        </div>
        ${tips.length ? `<div class="imp-notes">${tips.map((x) => `<p>💡 ${esc(x)}</p>`).join("")}</div>` : `<p class="note">✅ Con esta compra cubres bien tu objetivo.</p>`}
        <details class="reco-more" style="margin-top:8px"><summary>Cómo lo he entendido (${ok.length} de ${items.length})</summary>
          ${items.map((x) => `<div class="cdd-step"><b>${esc(x.text)}</b><span>${x.food ? `${esc(x.food.name)} · ${num(x.grams, 0)} g` : "❓ no lo reconozco"}</span></div>`).join("")}
        </details>
      </div>`;
  });
}

// ---------- Hoja para añadir un alimento ----------
let sheetCtx = null;

function closeSheet() {
  $("#sheet").classList.add("hidden");
  document.body.classList.remove("noscroll");
  sheetCtx = null;
}

// comida que toca según la hora (para el botón + de Hoy)
const mealByHour = () => {
  const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
  return h < 5 ? "snack" : h < 11.5 ? "desayuno" : h < 17 ? "comida" : h < 20 ? "merienda" : "cena";
};
const refreshAfterFood = () => (currentView === "hoy" ? viewHoy() : viewComida());

async function openFoodSheet(date, meal) {
  sheetCtx = { date, meal };
  const sh = $("#sheet");
  sh.innerHTML = `
    <div class="sheet-head">
      <b>Añadir comida${date !== localISO() ? ` · ${niceDate(date).toLowerCase()}` : ""}</b>
      <button class="icon-btn" id="sh-close" aria-label="Cerrar">✕</button>
    </div>
    <div class="sheet-body">
      <div class="chips" id="sh-meal">${MEAL_TYPES.map(([k, l]) => `<button class="chip ${k === meal ? "active" : ""}" data-m="${k}"><i class="meal-dot md-${k}"></i> ${l}</button>`).join("")}</div>
      <input id="sh-q" type="search" placeholder="Busca un alimento o un código de barras" autocomplete="off" enterkeyhint="search">
      <div id="sh-results"></div>
    </div>`;
  sh.classList.remove("hidden");
  document.body.classList.add("noscroll");
  $("#sh-close").addEventListener("click", closeSheet);
  $("#sh-meal").addEventListener("click", (e) => {
    const b = e.target.closest("[data-m]");
    if (!b) return;
    sheetCtx.meal = b.dataset.m;
    $("#sh-meal").querySelectorAll(".chip").forEach((x) => x.classList.toggle("active", x === b));
  });
  const q = $("#sh-q");
  let timer;
  q.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => searchLocal(q.value.trim()), 250); });
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); q.blur(); searchOFF(q.value.trim()); } });
  searchLocal("");
}

const unitsTxt = (f) => (Array.isArray(f.units) ? f.units : []).map((u) => `1 ${esc(u.name)} = ${num(u.g, 0)} g`).join(" · ");
const foodRow = (f, attr) => `
  <div class="row tap" ${attr}>
    <div class="main"><div class="t">${f.is_mine ? `<span class="star">★</span> ` : ""}${esc(f.name)}</div>
      <div class="s">${f.brand ? `${esc(f.brand)} · ` : ""}${unitsTxt(f) || `${fmtKcal(f.kcal_100g || 0)} kcal · ${num(f.protein_100g || 0, 1)} g prot. /100 g`}</div></div>
  </div>`;

async function searchLocal(text) {
  const box = $("#sh-results");
  if (!box) return;
  let html = "";
  if (!text) {
    // primero tus alimentos (★), luego lo último que has comido
    const [mine, rec] = await Promise.all([
      db.from("foods").select("*").eq("is_mine", true).order("name"),
      db.from("meals").select("food:foods(*)").order("created_at", { ascending: false }).limit(60),
    ]);
    const mineList = mine.data || [];
    const seen = new Set(mineList.map((f) => f.id));
    const recent = (rec.data || []).map((m) => m.food).filter((f) => f && !seen.has(f.id) && seen.add(f.id)).slice(0, 10);
    sheetCtx.local = [...mineList, ...recent];
    html = (mineList.length
      ? `<div class="sh-label">Mis alimentos</div><div class="rows">${mineList.map((f) => foodRow(f, `data-food="${f.id}"`)).join("")}</div>`
      : `<p class="note">Consejo: al elegir un alimento, pulsa la ☆ para guardarlo en <b>Mis alimentos</b> (tu arroz, tu pan…) y crea medidas como «scoop». Así saldrá aquí arriba y no tendrás que pesar.</p>`)
      + (recent.length ? `<div class="sh-label">Recientes</div><div class="rows">${recent.map((f) => foodRow(f, `data-food="${f.id}"`)).join("")}</div>` : "");
  } else {
    const q = text.replace(/[,()"%*\\]/g, " ").trim();
    const { data } = await db.from("foods").select("*")
      .or(`name.ilike."%${q}%",brand.ilike."%${q}%"`)
      .order("is_mine", { ascending: false }).order("is_basic", { ascending: false }).limit(25);
    sheetCtx.local = data || [];
    html = `
      ${data?.length ? `<div class="sh-label">Resultados</div><div class="rows">${data.map((f) => foodRow(f, `data-food="${f.id}"`)).join("")}</div>` : ""}
      <button class="btn outline full" id="sh-off" style="margin-top:14px">Buscar «${esc(text)}» en productos con marca</button>`;
  }
  html += `<button class="btn link full" id="sh-new" style="margin-top:8px">Crear un alimento a mano</button>`;
  box.innerHTML = html;
  box.querySelectorAll("[data-food]").forEach((r) => r.addEventListener("click", () =>
    showPortion(sheetCtx.local.find((f) => f.id === Number(r.dataset.food)))));
  $("#sh-off")?.addEventListener("click", () => searchOFF(text));
  $("#sh-new").addEventListener("click", () => showNewFood(text));
}

// Open Food Facts: base de datos abierta y gratuita de productos (con marca y código de barras)
function cleanBrand(b) {
  const first = (Array.isArray(b) ? b[0] : String(b || "").split(",")[0]) || "";
  const s = first.replace(/^[a-z]{2}:/, "").replace(/-/g, " ").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : null;
}
function offToFood(p) {
  const n = p.nutriments || {};
  const kcal = n["energy-kcal_100g"] ?? (n["energy_100g"] ? n["energy_100g"] / 4.184 : null);
  if (kcal == null) return null;
  return {
    barcode: p.code, name: (p.product_name_es || p.product_name || "").trim() || "Producto sin nombre",
    brand: cleanBrand(p.brands),
    kcal_100g: Math.round(kcal), protein_100g: n.proteins_100g ?? 0, carbs_100g: n.carbohydrates_100g ?? 0,
    fat_100g: n.fat_100g ?? 0, fiber_100g: n.fiber_100g ?? null,
    serving_g: Number(p.serving_quantity) || null, serving_name: p.serving_size || null, source: "openfoodfacts",
  };
}

async function searchOFF(text) {
  const box = $("#sh-results");
  if (!text || !box) return;
  box.innerHTML = `<p class="note">Buscando productos…</p>`;
  const fields = "code,product_name,product_name_es,brands,nutriments,serving_quantity,serving_size";
  try {
    let products;
    if (/^\d{8,14}$/.test(text)) {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${text}.json?fields=${fields}`);
      const j = await r.json();
      products = j.product ? [{ ...j.product, code: text }] : [];
    } else {
      // buscador nuevo de Open Food Facts; si no encuentra nada o falla, probamos el clásico
      try {
        const r = await fetch(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(text)}&langs=es&page_size=25&fields=${fields}`);
        products = r.ok ? (await r.json()).hits || [] : [];
      } catch { products = []; }
      if (!products.length) {
        const r = await fetch(`https://es.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(text)}&search_simple=1&action=process&json=1&page_size=25&fields=${fields}`);
        products = r.ok ? (await r.json()).products || [] : [];
      }
    }
    const foods = products.map(offToFood).filter(Boolean);
    sheetCtx.off = foods;
    box.innerHTML = `
      <div class="sh-label">Productos con marca</div>
      <div class="rows">${foods.map((f, i) => foodRow(f, `data-off="${i}"`)).join("") || `<p class="empty">Nada encontrado. Prueba con otras palabras o créalo a mano.</p>`}</div>
      <button class="btn link full" id="sh-back" style="margin-top:8px">‹ Volver a mis alimentos</button>`;
    box.querySelectorAll("[data-off]").forEach((r) => r.addEventListener("click", () => showPortion(sheetCtx.off[Number(r.dataset.off)])));
    $("#sh-back").addEventListener("click", () => searchLocal($("#sh-q").value.trim()));
  } catch (err) {
    console.error(err);
    box.innerHTML = `<p class="empty">No se pudo conectar con Open Food Facts. Inténtalo en un momento.</p>`;
  }
}

function showPortion(food) {
  const box = $("#sh-results");
  food.units = Array.isArray(food.units) ? food.units : [];
  const sName = food.serving_name && !/^[\d.,\s]+(g|ml)$/i.test(food.serving_name.trim()) ? food.serving_name : "ración";
  const unitOpts = () => [
    ...food.units.map((u) => ({ name: u.name, g: u.g, custom: true })),
    ...(food.serving_g ? [{ name: sName, g: food.serving_g }] : []),
    { name: "g", g: 1 },
  ];
  let unit = unitOpts()[0];
  let qty = unit.g === 1 ? 100 : 1;
  let formOpen = false;

  // los productos de Open Food Facts aún no están guardados: se guardan al usarlos
  async function ensureSaved() {
    if (food.id) return;
    const { units, is_mine, ...plain } = food;
    const { data, error } = await db.from("foods").upsert(plain, { onConflict: "barcode" }).select("*").single();
    check(error);
    Object.assign(food, data, { units: Array.isArray(data.units) ? data.units : [] });
  }

  function render() {
    const step = unit.g === 1 ? 10 : 0.5;
    box.innerHTML = `
      <div class="portion">
        <div class="pt-head">
          <div><div class="t">${esc(food.name)}</div>
            <div class="s muted">${food.brand ? `${esc(food.brand)} · ` : ""}por 100 g: ${fmtKcal(food.kcal_100g)} kcal · P ${num(food.protein_100g, 1)} · C ${num(food.carbs_100g, 1)} · G ${num(food.fat_100g, 1)}</div></div>
          <button class="star-btn ${food.is_mine ? "on" : ""}" id="pt-star" aria-label="Mis alimentos">${food.is_mine ? "★" : "☆"}</button>
        </div>
        <div class="sh-label">Medida</div>
        <div class="chips" id="pt-units">
          ${unitOpts().map((u, i) => `<button class="chip ${u.name === unit.name ? "active" : ""}" data-i="${i}">${u.g === 1 ? "gramos" : esc(u.name)}${u.g !== 1 ? ` <small>${num(u.g, 0)} g</small>` : ""}</button>`).join("")}
          <button class="chip add" id="pt-newunit">＋ Medida</button>
        </div>
        <div id="pt-unitform"></div>
        <div class="qty">
          <button class="qbtn" id="pt-minus" aria-label="Menos">−</button>
          <input id="pt-q" type="number" inputmode="decimal" min="0" step="${step}" value="${qty}">
          <span class="qunit">${unit.g === 1 ? "g" : esc(unit.name)}</span>
          <button class="qbtn" id="pt-plus" aria-label="Más">＋</button>
        </div>
        <div class="portion-sum" id="pt-sum"></div>
        <button class="btn primary full" id="pt-add" style="margin-top:16px">Añadir</button>
        <button class="btn link muted full" id="pt-back">‹ Volver</button>
      </div>`;
    if (formOpen) renderUnitForm();
    const input = $("#pt-q");
    const grams = () => (Number(String(input.value).replace(",", ".")) || 0) * unit.g;
    const upd = () => {
      qty = Number(String(input.value).replace(",", ".")) || 0;
      const m = macroOf(food, grams());
      $("#pt-sum").innerHTML = `${unit.g !== 1 ? `= ${num(grams(), 0)} g · ` : ""}<b>${fmtKcal(m.kcal)} kcal</b> · ${num(m.p, 1)} g prot. · ${num(m.c, 1)} g carb. · ${num(m.f, 1)} g grasa`;
    };
    input.addEventListener("input", upd);
    $("#pt-minus").addEventListener("click", () => { input.value = Math.max(0, +(qty - step).toFixed(2)); upd(); });
    $("#pt-plus").addEventListener("click", () => { input.value = +(qty + step).toFixed(2); upd(); });
    $("#pt-units").addEventListener("click", (e) => {
      const b = e.target.closest("[data-i]");
      if (!b) return;
      const next = unitOpts()[Number(b.dataset.i)];
      if (next.name === unit.name) return;
      qty = next.g === 1 ? Math.round(grams() || 100) : 1;
      unit = next;
      render();
    });
    $("#pt-newunit").addEventListener("click", () => { formOpen = !formOpen; render(); });
    $("#pt-star").addEventListener("click", async () => {
      await ensureSaved();
      const v = !food.is_mine;
      const { error } = await db.from("foods").update({ is_mine: v }).eq("id", food.id);
      check(error);
      food.is_mine = v;
      toast(v ? "Guardado en Mis alimentos" : "Quitado de Mis alimentos");
      render();
    });
    $("#pt-back").addEventListener("click", () => searchLocal($("#sh-q").value.trim()));
    $("#pt-add").addEventListener("click", async () => {
      const g = grams();
      if (!g || g <= 0) return toast("Pon una cantidad");
      await ensureSaved();
      const { error } = await db.from("meals").insert({
        date: sheetCtx.date, meal_type: sheetCtx.meal, food_id: food.id, grams: Math.round(g * 10) / 10,
        qty: unit.g === 1 ? null : qty, unit: unit.g === 1 ? null : unit.name,
      });
      check(error);
      closeSheet();
      toast(`Añadido a ${MEAL_TYPES.find(([k]) => k === sheetCtx?.meal)?.[1]?.toLowerCase() || "tu día"}`);
      refreshAfterFood();
    });
    upd();
  }

  function renderUnitForm() {
    const f = $("#pt-unitform");
    f.innerHTML = `
      <div class="unit-form">
        <div class="grid-2">
          <input id="un-name" placeholder="Nombre: scoop, cazo…" maxlength="20">
          <input id="un-g" type="number" inputmode="decimal" placeholder="Gramos que pesa">
        </div>
        <p class="note">Pésalo una vez: echa un scoop en la báscula y apunta los gramos. Después ya no tendrás que pesar.</p>
        <button class="btn white full" id="un-save" style="margin-top:10px">Guardar medida</button>
        ${food.units.length ? `<div class="unit-list">${food.units.map((u, i) => `<span>${esc(u.name)} · ${num(u.g, 0)} g <button data-del-u="${i}" aria-label="Borrar">✕</button></span>`).join("")}</div>` : ""}
      </div>`;
    const saveUnits = async (units) => {
      await ensureSaved();
      // una medida propia ⇒ es un alimento tuyo
      const { error } = await db.from("foods").update({ units, is_mine: true }).eq("id", food.id);
      check(error);
      food.units = units; food.is_mine = true;
    };
    $("#un-save").addEventListener("click", async () => {
      const name = $("#un-name").value.trim();
      const g = Number($("#un-g").value.replace(",", "."));
      if (!name || !g || g <= 0) return toast("Pon nombre y gramos");
      await saveUnits([...food.units.filter((u) => u.name.toLowerCase() !== name.toLowerCase()), { name, g }]);
      unit = { name, g, custom: true }; qty = 1; formOpen = false;
      toast(`Medida guardada: 1 ${name} = ${num(g, 0)} g`);
      render();
    });
    f.querySelectorAll("[data-del-u]").forEach((b) => b.addEventListener("click", async () => {
      const gone = food.units[Number(b.dataset.delU)];
      await saveUnits(food.units.filter((_, i) => i !== Number(b.dataset.delU)));
      if (unit.name === gone.name) { unit = unitOpts()[0]; qty = unit.g === 1 ? 100 : 1; }
      render();
    }));
  }

  render();
}

function showNewFood(name = "") {
  const box = $("#sh-results");
  box.innerHTML = `
    <div class="sh-label">Nuevo alimento · valores por 100 g</div>
    <div class="stack">
      <input id="nf-name" placeholder="Nombre" value="${esc(name)}">
      <div class="grid-2">
        <input id="nf-kcal" type="number" inputmode="decimal" placeholder="Calorías (kcal)">
        <input id="nf-p" type="number" inputmode="decimal" placeholder="Proteína (g)">
        <input id="nf-c" type="number" inputmode="decimal" placeholder="Carbohidratos (g)">
        <input id="nf-f" type="number" inputmode="decimal" placeholder="Grasa (g)">
        <input id="nf-sg" type="number" inputmode="decimal" placeholder="Ración (g, opcional)">
        <input id="nf-sn" placeholder="Nombre ración (opcional)">
      </div>
      <button class="btn primary full" id="nf-save">Guardar y elegir cantidad</button>
      <button class="btn link muted full" id="nf-back">‹ Volver</button>
    </div>`;
  const n = (id) => { const v = $(id).value.replace(",", "."); return v === "" ? null : Number(v); };
  $("#nf-back").addEventListener("click", () => searchLocal($("#sh-q").value.trim()));
  $("#nf-save").addEventListener("click", async () => {
    const food = {
      name: $("#nf-name").value.trim(), kcal_100g: n("#nf-kcal"), protein_100g: n("#nf-p") ?? 0,
      carbs_100g: n("#nf-c") ?? 0, fat_100g: n("#nf-f") ?? 0, serving_g: n("#nf-sg"),
      serving_name: $("#nf-sn").value.trim() || null, source: "manual",
    };
    if (!food.name || food.kcal_100g == null) return toast("Pon al menos nombre y calorías");
    const { data, error } = await db.from("foods").insert(food).select("*").single();
    check(error);
    showPortion(data);
  });
}

// =====================================================================
// PERFIL (datos para calcular calorías, peso y cerrar sesión)
// =====================================================================
let prevView = "hoy";
const GOALS = [["perder grasa", -400, "Perder grasa (−400 kcal; menos en días de carrera)"], ["mantener", 0, "Mantener"], ["ganar músculo", 250, "Ganar músculo (+250 kcal)"]];
// solo la actividad FUERA de los entrenos (los entrenos se suman aparte)
const ACTIVITY = [[1.25, "Sentado casi todo el día (estudio / oficina)"], [1.35, "Sentado, pero camino bastante"], [1.45, "De pie gran parte del día"], [1.6, "Trabajo físico"]];

const closestFactor = (f) => ACTIVITY.reduce((best, [v]) => (Math.abs(v - (f || 1.375)) < Math.abs(best - (f || 1.375)) ? v : best), ACTIVITY[0][0]);

function openProfile() {
  if (currentView !== "perfil") prevView = currentView;
  history.pushState({ detail: true }, "");
  openView("perfil");
}

async function viewPerfil() {
  await loadPlan().catch(console.error);
  setBack(TITLES[prevView] || "Atrás");
  const el = $("#view-perfil");
  const [prof, weights] = await Promise.all([
    db.from("profile").select("*").eq("id", 1).maybeSingle(),
    db.from("body_metrics").select("date,weight_kg").not("weight_kg", "is", null).order("date"),
  ]);
  check(prof.error); check(weights.error);
  const p = prof.data || {};
  const wPts = (weights.data || []).map((w) => ({ date: w.date, v: w.weight_kg }));
  const last = wPts.at(-1), first = wPts[0];
  const wDelta = wPts.length > 1
    ? deltaHtml(last.v, first.v, { unit: " kg", higherIsBetter: p.goal === "ganar músculo", suffix: `desde ${shortDate(first.date)}` })
    : `<span class="when">${last ? niceDate(last.date) : "Registra tu peso abajo"}</span>`;

  el.innerHTML = `
    ${hero("w", "Peso", last ? `${num(last.v)}<small>kg</small>` : "—", wDelta)}
    <div class="chart" id="w-chart" style="height:140px"></div>
    <div class="inline-field" style="margin-top:12px">
      <label for="w-new">Peso de hoy (kg)</label>
      <input id="w-new" type="number" step="0.1" inputmode="decimal" placeholder="${last ? num(last.v) : "70,0"}">
    </div>
    <button class="btn white full" id="w-save" style="margin-top:12px">Guardar peso</button>

    <h2 class="section-title">Tus datos</h2>
    <div class="stack">
      <div class="grid-2">
        <label class="fld">Año de nacimiento<input id="pf-year" type="number" inputmode="numeric" value="${p.birth_year ?? ""}" placeholder="2004"></label>
        <label class="fld">Altura (cm)<input id="pf-height" type="number" inputmode="decimal" value="${p.height_cm ?? ""}" placeholder="178"></label>
      </div>
      <label class="fld">Sexo
        <select id="pf-sex"><option value="">—</option><option value="h" ${p.sex === "h" ? "selected" : ""}>Hombre</option><option value="m" ${p.sex === "m" ? "selected" : ""}>Mujer</option></select></label>
      <label class="fld">Actividad fuera del entreno
        <select id="pf-act">${ACTIVITY.map(([v, l]) => `<option value="${v}" ${closestFactor(p.activity_factor) === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="fld">Objetivo
        <select id="pf-goal">${GOALS.map(([g, , l]) => `<option value="${g}" ${(p.goal || "mantener") === g ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="fld">Proteína (g por kg de peso)
        <select id="pf-prot">${[1.4, 1.6, 1.8, 2.0, 2.2].map((v) => `<option value="${v}" ${Number(p.protein_per_kg || 1.8) === v ? "selected" : ""}>${num(v)} g/kg</option>`).join("")}</select></label>
      <button class="btn primary full" id="pf-save">Guardar</button>
    </div>
    <p class="note">Con esto se calcula tu gasto diario (fórmula de Mifflin-St Jeor) y tu objetivo de calorías y proteína. Para quien entrena fuerza y resistencia se suele recomendar 1,6–2,2 g de proteína por kg.</p>

    <h2 class="section-title">Carrera objetivo</h2>
    <div class="stack">
      <div class="grid-2">
        <label class="fld">Nombre<input id="pf-race-name" value="${esc(p.race_name || "")}" placeholder="Maratón"></label>
        <label class="fld">Fecha<input id="pf-race-date" type="date" value="${p.race_date || ""}"></label>
      </div>
      <button class="btn white full" id="pf-race-save">Guardar carrera</button>
    </div>
    <p class="note">La recomendación de entreno de Hoy se adapta a las semanas que faltan: base, construcción, específica, afinado y semana de carrera. Déjala vacía si no preparas ninguna.</p>

    ${exportHtml()}
    ${importHtml()}

    <button class="btn outline full" id="logout2" style="margin-top:36px">${icon("logout")} Cerrar sesión</button>`;

  lineChart($("#w-chart"), wPts, {
    empty: "Registra tu peso varios días para ver la evolución",
    higherIsBetter: p.goal === "ganar músculo",
    onScrub: (i) => {
      if (i == null) { $("#w-value").innerHTML = last ? `${num(last.v)}<small>kg</small>` : "—"; $("#w-delta").innerHTML = wDelta; return; }
      $("#w-value").innerHTML = `${num(wPts[i].v)}<small>kg</small>`;
      $("#w-delta").innerHTML = `<span class="when">${niceDate(wPts[i].date)}</span>`;
    },
  });
  $("#w-save").addEventListener("click", async () => {
    const v = Number($("#w-new").value.replace(",", "."));
    if (!v || v < 30 || v > 250) return toast("Escribe tu peso en kg");
    const { error } = await db.from("body_metrics").upsert({ date: localISO(), weight_kg: v }, { onConflict: "date" });
    check(error);
    toast("Peso guardado");
    viewPerfil();
  });
  $("#pf-save").addEventListener("click", async () => {
    const goal = $("#pf-goal").value;
    const val = (id) => { const v = $(id).value.replace(",", "."); return v === "" ? null : Number(v); };
    const { error } = await db.from("profile").upsert({
      id: 1, birth_year: val("#pf-year"), height_cm: val("#pf-height"), sex: $("#pf-sex").value || null,
      activity_factor: Number($("#pf-act").value), goal, kcal_adjust: GOALS.find(([g]) => g === goal)[1],
      protein_per_kg: Number($("#pf-prot").value),
    }, { onConflict: "id" });
    check(error);
    toast("Perfil guardado");
  });
  $("#pf-race-save").addEventListener("click", async () => {
    const { error } = await db.from("profile").upsert({
      id: 1, race_date: $("#pf-race-date").value || null, race_name: $("#pf-race-name").value.trim() || null,
    }, { onConflict: "id" });
    check(error);
    toast("Carrera guardada");
  });
  bindExport();
  bindImport();
  $("#logout2").addEventListener("click", async () => { if (confirm("¿Cerrar sesión?")) await db.auth.signOut(); });
}

// =====================================================================
// EXPORTAR PARA CLAUDE: resumen en texto de todos tus datos, listo para pegar en una conversación
// =====================================================================
// ---------- contexto para Claude (va al principio del export) ----------
const ABOUT_KEY = "mi-tracker-sobre-mi";
const PLAN_KEY = "mi-tracker-plan-claude";
const getAbout = () => { try { return localStorage.getItem(ABOUT_KEY) || ""; } catch { return ""; } };
const setAbout = (v) => { try { localStorage.setItem(ABOUT_KEY, v); } catch {} };

const PLAN_FORMAT = `\`\`\`json
{
  "mi_tracker_plan": 1,
  "sesiones": [
    { "fecha": "AAAA-MM-DD", "tipo": "carrera", "subtipo": "suave | calidad | larga",
      "titulo": "Rodaje suave", "detalle": "8 km a 6:30–7:00 /km",
      "pasos": [ { "nombre": "Calentamiento", "km": 2, "ritmo": "6:40-7:00", "zona": "Z1–Z2" },
                 { "nombre": "Series", "repeticiones": 5, "km": 1, "ritmo": "4:55-5:05", "zona": "Z4",
                   "recuperacion": { "minutos": 2 } },
                 { "nombre": "Vuelta a la calma", "km": 1, "ritmo": "6:40-7:00" } ] },
    { "fecha": "AAAA-MM-DD", "tipo": "fuerza", "titulo": "Tren superior",
      "ejercicios": [ { "nombre": "Dominadas", "series": 4, "reps": 8, "kg": -15 },
                      { "nombre": "Plancha", "series": 3, "segundos": 45 } ] },
    { "fecha": "AAAA-MM-DD", "tipo": "descanso", "titulo": "Descanso", "detalle": "Paseo y movilidad" }
  ]
}
\`\`\``;

function contextBlock({ today, p, weight, pr, runs, wos, target, days }) {
  const age = p.birth_year ? Number(today.slice(0, 4)) - p.birth_year : null;
  const dt = p.race_date ? Math.round((new Date(p.race_date + "T12:00") - new Date(today + "T12:00")) / 864e5) : null;
  const ph = racePhase(dt);
  const weeks = days / 7;
  const rl = runs.filter((r) => /running/i.test(r.type || ""));
  const kmWeek = rl.reduce((s, r) => s + (r.distance_m || 0), 0) / 1000 / weeks;
  const routine = (() => { try { return routineIds().map((id) => exById(id)?.name).filter(Boolean); } catch { return []; } })();
  const mp = pr?.race_marathon_s ? pr.race_marathon_s / 42.195 : null;
  const about = getAbout().trim();
  const L = [];
  L.push(`## Contexto (léelo antes de responder)`);
  L.push(`Actúa como mi entrenador personal de running y calistenia y mi asesor de nutrición deportiva. Abajo tienes mis datos reales sacados de mi app (Mi Tracker) y de mi reloj Garmin.`);
  L.push(`- **Quién soy:** ${[age ? `${age} años` : null, p.sex === "h" ? "hombre" : p.sex === "m" ? "mujer" : null, p.height_cm ? `${p.height_cm} cm` : null, weight ? `${weight} kg` : null].filter(Boolean).join(", ") || "(perfil sin rellenar)"}.`);
  if (p.race_date) L.push(`- **Objetivo principal:** ${p.race_name || "Maratón"} el ${p.race_date}: faltan ${dt} días (${Math.round(dt / 7)} semanas). Fase actual del plan: **${ph.name || "—"}** (Base → Construcción → Específica → Afinado → Semana de carrera).${pr?.race_marathon_s ? ` Garmin predice ${fmtTime(pr.race_marathon_s)} (≈ ${fmtPace(mp)} /km).` : ""}`);
  L.push(`- **Cómo entreno ahora:** running ≈ ${num(rl.length / weeks)} salidas y ${num(kmWeek)} km por semana; calistenia ≈ ${num(wos.length / weeks)} sesiones por semana.${routine.length ? ` Mi rutina habitual de calistenia: ${routine.join(", ")}.` : ""} Las dominadas las hago con banda (lastre negativo, p. ej. −15 kg).`);
  L.push(`- **Otros objetivos:** ${p.goal ? `peso: ${p.goal}` : "peso: sin definir"}${target?.target ? `; la app me pone ${Math.round(target.target)} kcal y ${Math.round(target.protein)} g de proteína al día` : ""}. Quiero mejorar en calistenia sin que afecte a la maratón.`);
  L.push(`- **Reloj:** Garmin Forerunner 165. No duermo con él, así que hay pocos datos de sueño, HRV y pulso en reposo; para la recuperación fíjate más en mi check-in diario.`);
  if (about) L.push(`- **Sobre mí (mis notas):** ${about.replace(/\n+/g, " ")}`);
  L.push(`\n**Cómo quiero que respondas:** en español, claro y práctico, con números concretos (ritmos, km, series, gramos). Si algo no se puede saber con estos datos, dímelo o pregúntame. Ten en cuenta la fase de la maratón y mi fatiga antes de proponer cargas.`);
  L.push(`\n**Si me propones entrenamientos para los próximos días**, añade al final de tu respuesta un bloque JSON con este formato exacto para que pueda importarlo en mi app (fechas reales a partir de ${today}; si un día hay carrera y fuerza, pon DOS sesiones con la misma fecha, una de cada tipo). El JSON tiene que ser válido: sin comentarios, sin comas al final y con comillas rectas.`);
  L.push(PLAN_FORMAT);
  const names = (exercises || []).map((e) => e.name);
  if (names.length) L.push(`En las carreras, cada paso lleva "km" o "minutos" y el ritmo como "m:ss-m:ss" por km: así se envían a mi reloj Garmin como entrenamiento guiado. Para los ejercicios usa exactamente uno de estos nombres siempre que encaje: ${names.join(", ")}. Si propones uno nuevo, añade "familia": "empuje" | "tirón" | "pierna" | "core" | "skill".`);
  return L.join("\n");
}

// ---------- importar un plan de Claude ----------
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
function getPlan() { try { return JSON.parse(localStorage.getItem(PLAN_KEY) || "null"); } catch { return null; } }
function setPlan(v) { try { v ? localStorage.setItem(PLAN_KEY, JSON.stringify(v)) : localStorage.removeItem(PLAN_KEY); } catch {} }

// ---------- lector de planes tolerante ----------
// Acepta la respuesta entera de Claude (o solo el JSON), aunque tenga comentarios, comas de más,
// comillas tipográficas, varios bloques o fechas tipo 12/12/2026. Devuelve sesiones + avisos.
function stripJsonNoise(src) {
  let out = "", inStr = false;
  const s = String(src).replace(/[“”„″]/g, '"').replace(/ /g, " ");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) { out += c; if (c === "\\") { out += s[++i] ?? ""; } else if (c === '"') inStr = false; continue; }
    if (c === '"') { inStr = true; out += c; continue; }
    if (c === "/" && s[i + 1] === "/") { while (i < s.length && s[i] !== "\n") i++; out += "\n"; continue; }
    if (c === "/" && s[i + 1] === "*") { i = s.indexOf("*/", i + 2); if (i < 0) break; i++; continue; }
    out += c;
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}
function balancedEnd(t, i) {
  let depth = 0, inStr = false;
  for (let j = i; j < t.length; j++) {
    const c = t[j];
    if (inStr) { if (c === "\\") j++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") { depth--; if (depth === 0) return j; }
  }
  return -1;
}
function normDate(f) {
  f = String(f || "").trim();
  let m;
  if ((m = f.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  if ((m = f.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}
function normSession(x) {
  if (!x || typeof x !== "object") return null;
  const fecha = normDate(x.fecha || x.date || x.dia || x["día"]);
  let tipo = norm(x.tipo || x.type || "");
  if (!tipo) tipo = x.pasos || x.km ? "carrera" : x.ejercicios ? "fuerza" : "descanso";
  if (/run|correr|rodaje|carrera|tirada|series|calidad/.test(tipo)) tipo = "carrera";
  else if (/fuerza|calist|gym|strength|pierna/.test(tipo)) tipo = "fuerza";
  else if (/descan|rest|libre/.test(tipo)) tipo = "descanso";
  return { ...x, fecha, tipo };
}

function parsePlanDetailed(text) {
  const t = String(text || "");
  const notes = [];
  const cands = [];
  for (const m of t.matchAll(/```[a-zA-Z]*\s*([\s\S]*?)(```|$)/g)) cands.push(m[1]);
  for (let i = 0; i < t.length; i++) {
    if (t[i] !== "{" && t[i] !== "[") continue;
    const end = balancedEnd(t, i);
    if (end < 0) continue;
    const c = t.slice(i, end + 1);
    if (/"(sesiones|sessions|fecha|date)"/.test(c)) { cands.push(c); i = end; }
  }
  let raw = [], lastErr = null;
  const seen = new Set();
  for (const c of cands) {
    let j;
    try { j = JSON.parse(stripJsonNoise(c)); } catch (e) {
      const pos = Number((String(e.message).match(/position (\d+)/) || [])[1]);
      lastErr = Number.isFinite(pos) ? `JSON roto cerca de la línea ${stripJsonNoise(c).slice(0, pos).split("\n").length}` : "JSON roto o cortado";
      continue;
    }
    const list = Array.isArray(j) ? j : j.sesiones || j.sessions || j.plan?.sesiones || j.entrenos || (j.fecha || j.date ? [j] : null);
    if (!Array.isArray(list)) continue;
    for (const x of list) { const k = JSON.stringify(x); if (!seen.has(k)) { seen.add(k); raw.push(x); } }
  }
  if (!raw.length) {
    return { sessions: [], notes, error: lastErr
      ? `${lastErr}. Seguramente el texto se copió incompleto o Claude cometió un error de formato.`
      : "No encuentro ningún plan en el texto. Asegúrate de copiar la respuesta entera de Claude, incluido el bloque que empieza por { \"mi_tracker_plan\"." };
  }
  const ses = [];
  raw.forEach((x, i) => {
    const s = normSession(x);
    if (!s) return;
    if (!s.fecha) { notes.push(`La sesión ${i + 1} («${s.titulo || s.tipo}») no tiene una fecha válida: no se importa.`); return; }
    ses.push(s);
  });
  // varias sesiones el mismo día: la carrera manda y el resto va como "extra"
  const byDate = new Map();
  for (const s of ses) {
    const cur = byDate.get(s.fecha);
    if (!cur) { byDate.set(s.fecha, { ...s, extra: [] }); continue; }
    const main = cur.tipo !== "carrera" && s.tipo === "carrera" ? { ...s, extra: [{ ...cur, extra: undefined }, ...(cur.extra || [])] } : cur;
    if (main === cur) cur.extra.push(s);
    byDate.set(s.fecha, main);
  }
  const out = [...byDate.values()].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((s) => (s.extra.length ? s : (({ extra, ...r }) => r)(s)));
  const today = localISO();
  const past = out.filter((s) => s.fecha < today).length;
  if (past) notes.push(`${past} ${past === 1 ? "sesión es" : "sesiones son"} de días pasados: se guardan, pero no se envían al reloj.`);
  const dup = out.filter((s) => s.extra?.length).length;
  if (dup) notes.push(`${dup} ${dup === 1 ? "día tiene" : "días tienen"} dos sesiones (p. ej. carrera + fuerza): se guardan juntas.`);
  const loose = out.filter((s) => s.tipo === "carrera" && !(s.pasos || []).some((p) => p.km || p.minutos)).length;
  if (loose) notes.push(`${loose} ${loose === 1 ? "carrera no trae" : "carreras no traen"} pasos con km o minutos: se interpretan desde el texto y puede que lleguen al reloj sin ritmos.`);
  return { sessions: out, notes, error: null };
}
function parsePlan(text) { const r = parsePlanDetailed(text); return r.sessions.length ? r.sessions : null; }

// ---------- plan en la base de datos (para que el robot lo mande al reloj) ----------
let planRows = [];        // [{ date, tipo, titulo, data, garmin_status, garmin_workout_id }]
let planInDb = true;

async function loadPlan() {
  const { data, error } = await db.from("planned_sessions")
    .select("date,tipo,titulo,data,garmin,garmin_status,garmin_workout_id").eq("deleted", false).order("date");
  if (error) {
    // la tabla aún no existe: se usa el plan guardado en el móvil
    planInDb = false;
    planRows = (getPlan()?.sesiones || []).map((x) => ({ date: x.fecha, tipo: norm(x.tipo), titulo: x.titulo, data: x }));
    return planRows;
  }
  planInDb = true;
  planRows = data || [];
  return planRows;
}

function planSessionFor(date) { return planRows.find((r) => r.date === date)?.data || null; }

// pasos para el reloj: de los pasos estructurados de Claude o, si no hay, del texto del plan
function paceRange(t) {
  const m = String(t || "").match(/(\d{1,2}):(\d{2})\s*(?:[-–]\s*(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  const a = +m[1] * 60 + +m[2], b = m[3] ? +m[3] * 60 + +m[4] : null;
  return b ? [Math.max(a, b), Math.min(a, b)] : [a + 5, a - 5];
}
const stepKind = (n) => { n = norm(n); return /calent/.test(n) ? "warmup" : /calma|enfri/.test(n) ? "cooldown" : /recup/.test(n) ? "recovery" : "run"; };
const km = (v) => Math.round(parseFloat(String(v).replace(",", ".")) * 1000);

function stepsFromDetail(d) {
  let m;
  if ((m = d.match(/^(\d+(?:[.,]\d+)?) km suaves? \+ (\d+) × (\d+(?:[.,]\d+)?) km a ([\d:]+) \/km(?: \((.+?)\))? \+ (\d+(?:[.,]\d+)?) km/))) {
    const rec = m[5] || "";
    const recStep = /km/.test(rec) ? { k: "recovery", dist: km((rec.match(/(\d+(?:[.,]\d+)?) km/) || [0, 1])[1]), desc: "Recuperación suave" }
      : { k: "recovery", secs: Math.round(parseFloat((rec.match(/(\d+(?:[.,]\d+)?) min/) || [0, 2])[1]) * 60), desc: "Recuperación trotando" };
    return [{ k: "warmup", dist: km(m[1]), desc: "Calentamiento suave" },
      { k: "repeat", n: +m[2], steps: [{ k: "interval", dist: km(m[3]), pace: paceRange(m[4]), desc: "Serie" }, recStep] },
      { k: "cooldown", dist: km(m[6]), desc: "Vuelta a la calma" }];
  }
  if ((m = d.match(/^(\d+) km suave \+ (\d+) × \((\d+) min [^/]+\/ (\d+) min [^)]+\) \+ (\d+) km/))) {
    return [{ k: "warmup", dist: km(m[1]) }, { k: "repeat", n: +m[2], steps: [{ k: "interval", secs: +m[3] * 60, desc: "Alegre" }, { k: "recovery", secs: +m[4] * 60, desc: "Suave" }] }, { k: "cooldown", dist: km(m[5]) }];
  }
  if ((m = d.match(/^(\d+) km: los últimos (\d+) km a ([\d:]+) \/km, el resto a (.+)$/))) {
    return [{ k: "run", dist: km(+m[1] - +m[2]), pace: paceRange(m[4]), desc: "Suave" }, { k: "interval", dist: km(m[2]), pace: paceRange(m[3]), desc: "Ritmo maratón" }];
  }
  if ((m = d.match(/^(\d+(?:[.,]\d+)?)(?:–(\d+))? km a (.+)$/))) {
    const k = m[2] ? (parseFloat(m[1]) + +m[2]) / 2 : parseFloat(m[1].replace(",", "."));
    return [{ k: "run", dist: Math.round(k * 1000), pace: paceRange(m[3]), desc: "Rodaje" }];
  }
  if ((m = d.match(/^(\d+)–(\d+) min/))) return [{ k: "run", secs: Math.round(((+m[1] + +m[2]) / 2) * 60), pace: paceRange(d), desc: "Rodaje" }];
  return d ? [{ k: "run", desc: d.slice(0, 90) }] : [];
}

function garminSteps(s) {
  const t = norm(s.tipo);
  if (t !== "carrera" && t !== "running") return null;
  const pasos = Array.isArray(s.pasos) ? s.pasos : [];
  if (pasos.some((p) => p.km || p.minutos || p.repeticiones)) {
    return pasos.map((p) => {
      const step = { k: stepKind(p.nombre), dist: p.km ? km(p.km) : undefined, secs: !p.km && p.minutos ? Math.round(p.minutos * 60) : undefined,
        pace: paceRange(p.ritmo), desc: [p.nombre, p.que, p.zona].filter(Boolean).join(" · ").slice(0, 90) };
      if (+p.repeticiones > 1) {
        const r = p.recuperacion || {};
        return { k: "repeat", n: +p.repeticiones, steps: [{ ...step, k: "interval" },
          { k: "recovery", dist: r.km ? km(r.km) : undefined, secs: !r.km ? Math.round((r.minutos || 2) * 60) : undefined, pace: paceRange(r.ritmo), desc: "Recuperación" }] };
      }
      return step;
    });
  }
  return stepsFromDetail(s.detalle || "");
}


// ejercicios escritos dentro del texto de una sesión ("…pierna: sentadillas 3×15, búlgara 3×8/pierna, plancha lateral 2×25 s")
function strengthFromText(text) {
  const out = [];
  const pieces = String(text || "").replace(/(\d),(\d)/g, "$1.$2").split(/[,;.]|:|\s+y\s+(?=[a-záéíóúñ])/i);
  for (const raw of pieces) {
    const m = raw.trim().match(/^(.*?[a-záéíóúñ)].*?)\s+(\d+)\s*[×xX]\s*(\d+)\s*(s\b|seg|segundos)?\s*(\/\s*pierna|por pierna|por lado|\/\s*lado)?/i);
    if (!m) continue;
    let name = m[1].replace(/^(después|luego|y|fuerza|pierna con peso corporal|core)\s+/i, "").trim();
    if (!name || /\bkm\b|\bmin\b|ritmo|series de/i.test(name)) continue;
    const tok = foodTokens(name);
    let best = null, bs = 0;
    for (const e of exercises || []) {
      const et = foodTokens(e.name);
      const hit = tok.filter((t) => et.some((x) => x === t || (t.length > 3 && x.startsWith(t)) || (x.length > 3 && t.startsWith(x)))).length;
      const sc = hit ? hit / tok.length + hit / et.length : 0;
      if (sc > bs) { bs = sc; best = e; }
    }
    const iso = !!m[4] || (best && bs >= 1 && best.is_isometric);
    out.push({ nombre: best && bs >= 1 ? best.name : cap(name), series: +m[2], ...(iso ? { segundos: +m[3] } : { reps: +m[3] }),
      familia: /pierna|sentadilla|b[uú]lgara|zancada|gemelo|gl[uú]teo|peso muerto|step/i.test(name) ? "pierna" : /plancha|core|abdominal|dragon/i.test(name) ? "core" : undefined });
  }
  return out;
}

// sesión de fuerza "de verdad" para un día del plan: la fuerza aparte, o la que viene escrita en el texto de la carrera
function strengthSessionFor(s) {
  if (!s) return null;
  if (norm(s.tipo) === "fuerza" && (s.ejercicios || []).length) return s;
  const ex = (s.extra || []).find((e) => norm(e.tipo) === "fuerza" && (e.ejercicios || []).length);
  if (ex) return ex;
  const parsed = strengthFromText(s.detalle);
  return parsed.length >= 2 ? { tipo: "fuerza", titulo: /pierna/i.test(s.titulo || s.detalle || "") ? "Pierna" : "Fuerza", ejercicios: parsed } : null;
}

function claudeStrength(s) {
  const items = (s.ejercicios || []).map((e) => {
    const ex = (exercises || []).find((x) => norm(x.name) === norm(e.nombre));
    const iso = e.segundos != null || !!ex?.is_isometric;
    const sets = Number(e.series) || 3, numv = Number(iso ? e.segundos : e.reps) || (iso ? 30 : 8);
    const kg = Number(e.kg) || 0;
    return { id: ex?.id || null, name: ex?.name || e.nombre, family: e.familia, iso, sets, num: numv, kg,
      target: `${sets} × ${numv}${iso ? " s" : ""}${kg ? ` (${kgTxt(kg)})` : ""}`, last: null };
  });
  const min = Number(s.minutos) || Math.max(15, Math.round((items.reduce((a, i) => a + i.sets, 0) * 2.2 + 8) / 5) * 5);
  return { type: "custom", name: s.titulo || "Sesión", focus: "plan de Claude", items, min, light: false };
}

// convierte una sesión importada al formato de la tarjeta de Hoy (manteniendo tu estado de recuperación)
function recoFromClaude(base, s) {
  const tipo = norm(s.tipo);
  const sub = norm(s.subtipo);
  if (tipo === "carrera" || tipo === "running") {
    const kind = /calidad|series|umbral|tempo|ritmo/.test(sub) ? "hard" : /larga/.test(sub) ? "long" : "easy";
    const steps = (s.pasos || []).map((x) => ({ name: x.nombre || "Bloque", what: x.que || [x.repeticiones > 1 ? `${x.repeticiones} ×` : "", x.km ? `${x.km} km` : x.minutos ? `${x.minutos} min` : "", x.recuperacion ? `(recuperación ${x.recuperacion.km ? x.recuperacion.km + " km" : (x.recuperacion.minutos || 2) + " min"})` : ""].filter(Boolean).join(" "), pace: x.ritmo ? `${x.ritmo} /km` : "", zone: x.zona || "", hard: /z3|z4|z5/i.test(x.zona || "") || +x.repeticiones > 1 }));
    const runPlan = steps.length ? { steps, km: Number(s.km) || 0, min: Number(s.minutos) || 0, tips: s.consejos ? [].concat(s.consejos) : [] } : buildRunPlan({ kind, detail: s.detalle || "" }, "", null);
    const extraStr = strengthSessionFor(s);
    return { ...base, title: s.titulo || "Carrera", detail: s.detalle || "", kind, runPlan, plan: extraStr ? claudeStrength(extraStr) : null, why: s.motivo || "Sesión de tu plan de Claude.", alt: `La app recomendaba: ${base.title}.`, fromClaude: true };
  }
  if (tipo === "fuerza" || tipo === "calistenia") {
    const plan = claudeStrength(s);
    return { ...base, title: `Fuerza · ${s.titulo || "Sesión"}`, detail: `${plan.min - 5}–${plan.min + 5} min · plan de Claude`, kind: "cali",
      plan, runPlan: null,
      why: s.motivo || "Sesión de tu plan de Claude.", alt: `La app recomendaba: ${base.title}.`, fromClaude: true };
  }
  return { ...base, title: s.titulo || "Descanso", detail: s.detalle || "Descanso", kind: "rest", runPlan: null, plan: null, why: s.motivo || "", alt: `La app recomendaba: ${base.title}.`, fromClaude: true };
}

let importDraft = null;   // resultado del lector pendiente de confirmar
let importText = "";

function importPreviewHtml() {
  const r = importDraft;
  if (!r) return "";
  if (r.error) {
    return `
      <div class="imp-box err">
        <b>No he podido leer el plan</b>
        <p>${esc(r.error)}</p>
        <button class="btn outline full" id="im-fixmsg">Copiar mensaje para que Claude lo corrija</button>
      </div>`;
  }
  const ICON = { carrera: "🏃", fuerza: "💪", descanso: "😴" };
  const desc = (s) => s.tipo === "carrera"
    ? (() => { const g = garminSteps(s) || []; const ok = g.some((x) => x.dist || x.secs || x.k === "repeat"); return ok ? "⌚ irá al reloj" : "⌚ sin pasos claros"; })()
    : s.tipo === "fuerza" ? `${(s.ejercicios || []).length} ejercicios` : "";
  return `
    <div class="imp-box">
      <b>He encontrado ${r.sessions.length} ${r.sessions.length === 1 ? "sesión" : "sesiones"}</b>
      <div class="imp-list">${r.sessions.map((s) => `
        <div><span>${niceDate(s.fecha)}</span><b>${ICON[s.tipo] || "•"} ${esc(s.titulo || s.tipo)}${(s.extra || []).map((e) => ` + ${ICON[e.tipo] || ""} ${esc(e.titulo || e.tipo)}`).join("")}</b><em>${desc(s)}</em></div>`).join("")}</div>
      ${r.notes.length ? `<div class="imp-notes">${r.notes.map((n) => `<p>⚠️ ${esc(n)}</p>`).join("")}</div>` : ""}
      <div class="grid-2" style="margin-top:10px">
        <button class="btn primary full" id="im-save">Guardar plan</button>
        <button class="btn outline full" id="im-cancel">Cancelar</button>
      </div>
    </div>`;
}

function importHtml() {
  const today = localISO();
  const next = planRows.filter((x) => x.date >= today);
  const watch = (x) => x.tipo !== "carrera" ? "" : x.garmin_workout_id ? " · ⌚ en el reloj" : String(x.garmin_status || "").startsWith("error") ? " · ⌚ error" : planInDb ? " · ⌚ pendiente" : "";
  return `
    <h2 class="section-title">Entrenador</h2>
    <button class="btn primary full co-open" style="margin-top:8px">✨ Pedir cambios al plan</button>
    <h2 class="section-title">Importar plan de Claude</h2>
    <p class="note" style="margin-top:4px">Copia la respuesta entera de Claude y pégala aquí. Antes de guardar verás qué ha entendido la app.</p>
    <textarea id="im-text" placeholder="Pega aquí la respuesta de Claude" style="margin-top:10px;min-height:90px">${esc(importText)}</textarea>
    <div class="grid-2" style="margin-top:10px">
      <button class="btn primary full" id="im-go">Revisar</button>
      <button class="btn outline full" id="im-paste">Pegar y revisar</button>
    </div>
    <button class="btn link full" id="im-file" style="margin-top:4px">o abrir un archivo (.json / .md / .txt)</button>
    <input type="file" id="im-file-input" accept=".json,.md,.txt,text/plain,application/json,text/markdown" hidden>
    ${importPreviewHtml()}
    ${planRows.length ? `
      <div class="routine" style="margin-top:14px">
        <div class="rt-head"><b>Plan cargado</b><button class="btn link muted" id="im-del">Borrar plan</button></div>
        <div class="grid-2" style="margin-bottom:10px">
          <button class="btn outline full" id="im-exp-copy">Copiar plan</button>
          <button class="btn outline full" id="im-exp-share">Compartir / guardar</button>
        </div>
        <div class="rt-list">${next.length ? next.slice(0, 14).map((x) => `<span><b>${niceDate(x.date)} · ${esc(x.titulo || x.tipo)}</b><em>${esc(x.tipo || "")}${watch(x)}</em></span>`).join("") : `<span><b>No quedan sesiones futuras</b><em></em></span>`}</div>
      </div>
      ${planInDb ? `<p class="note">Las carreras del plan se envían a tu reloj en la próxima sincronización (L-V 10:30, sáb 14:00, dom 13:30). Ábrelas en el reloj en Entrenamiento → Calendario.</p>` : `<p class="note">El plan está guardado solo en este móvil: falta crear la tabla en Supabase para mandarlo al reloj.</p>`}` : ""}`;
}

// ---------- exportar el plan cargado (mismo formato que se importa) ----------
function planToJson(fromDate = null) {
  const sesiones = [];
  for (const r of planRows) {
    if (fromDate && r.date < fromDate) continue;
    const { extra, ...main } = r.data || {};
    sesiones.push({ ...main, fecha: r.date });
    for (const e of extra || []) { const { extra: _x, ...ex } = e; sesiones.push({ ...ex, fecha: r.date }); }
  }
  return { mi_tracker_plan: 1, exportado: localISO(), sesiones };
}
const planToText = (fromDate) => "```json\n" + JSON.stringify(planToJson(fromDate), null, 2) + "\n```";

// resumen legible del plan para el export a Claude
function planSummaryLines(fromDate) {
  return planRows.filter((r) => !fromDate || r.date >= fromDate).flatMap((r) => [r.data, ...((r.data?.extra) || [])].filter(Boolean).map((s) => {
    const t = norm(s.tipo);
    const what = t === "carrera" ? (s.detalle || (s.pasos || []).map((p) => [p.nombre, p.repeticiones > 1 ? `${p.repeticiones}×` : "", p.km ? `${p.km} km` : p.minutos ? `${p.minutos} min` : "", p.ritmo ? `a ${p.ritmo}` : ""].filter(Boolean).join(" ")).join(" + "))
      : t === "fuerza" ? (s.ejercicios || []).map((e) => `${e.nombre} ${e.series || 3}×${e.segundos != null ? e.segundos + "s" : e.reps || "?"}${e.kg ? ` (${e.kg} kg)` : ""}`).join(", ")
      : s.detalle || "";
    return `- ${r.date} · ${s.tipo} · ${s.titulo || ""}${what ? ` — ${what}` : ""}`;
  }));
}

// =====================================================================
// ENTRENADOR IA (chat): hablas con el entrenador y, si le pides cambios,
// los aplica al plan al momento (con botón para deshacer). Gemini vía la Edge Function "coach".
// Las conversaciones se guardan en el móvil y se borran solas a los 7 días.
// =====================================================================
const COACH_STORE = "coach_convs_v1";
const COACH_TTL = 7 * 24 * 3600 * 1000;
const COACH_TIMEOUT = 120 * 1000;
const COACH_MAX_AUTO_REMOVE = 3;   // si quiere quitar más días que esto, pide confirmación
let coachConvs = [];               // [{ id, created, updated, msgs: [...] }]
let coachCur = null;               // id de la conversación abierta
let coachBusy = null;              // { convId, ctrl } mientras espera respuesta

function coachLoad() {
  try { coachConvs = JSON.parse(localStorage.getItem(COACH_STORE)) || []; } catch { coachConvs = []; }
  // conversación de la versión anterior del chat
  try {
    const old = JSON.parse(localStorage.getItem("coach_chat_v1"));
    if (Array.isArray(old) && old.length) coachConvs.push({ id: "c" + Date.now(), created: Date.now(), updated: Date.now(), msgs: old });
    localStorage.removeItem("coach_chat_v1");
  } catch {}
  const now = Date.now();
  coachConvs = coachConvs.filter((c) => c.msgs?.length && now - (c.updated || 0) < COACH_TTL);   // borrar las de hace más de 7 días
  coachConvs.sort((a, b) => b.updated - a.updated);
  if (!coachConvs.some((c) => c.id === coachCur)) coachCur = coachConvs[0]?.id || null;
  coachSave();
}
const coachSave = () => { try { localStorage.setItem(COACH_STORE, JSON.stringify(coachConvs)); } catch {} };
const coachConv = () => coachConvs.find((c) => c.id === coachCur) || null;
const coachMsgs = () => coachConv()?.msgs || [];
const coachTitle = (c) => (c.msgs.find((m) => m.role === "user")?.text || "Conversación").slice(0, 60);

function sessionsLabel(list) {
  const ICON = { carrera: "🏃", fuerza: "💪", descanso: "😴" };
  return list.map((s) => `${ICON[norm(s.tipo)] || "•"} ${s.titulo || s.tipo}`).join(" + ");
}
const sessionsSig = (l) => JSON.stringify((l || []).map((s) => [norm(s.tipo), s.titulo, s.detalle, s.pasos, s.ejercicios]));

// abrir el chat (desde el calendario o el perfil), opcionalmente con un texto ya escrito
function openCoach(initial = "") {
  closeSheet();
  openView("coach").then(() => { if (initial) { $("#cc-text").value = initial; $("#cc-text").focus(); } });
}

const COACH_EXAMPLES = ["¿Qué me toca esta semana?", "Esta semana estoy cansado, bájame la carga", "El jueves no puedo entrenar", "Mueve la tirada larga al domingo", "Añade una sesión de pierna esta semana"];

function coachBubble(m, i) {
  if (m.role === "user") return `<div class="cc-msg me"><div class="cc-b">${esc(m.text)}</div></div>`;
  const ch = m.changes || [];
  return `<div class="cc-msg bot"><div class="cc-b${m.error ? " err" : ""}">
    ${esc(m.text).replace(/\n/g, "<br>")}
    ${ch.length ? `<div class="cc-ch">
      <div class="cc-ch-h">${m.state === "pending" ? "Cambios propuestos" : m.state === "undone" ? "Cambios deshechos" : "✓ Plan actualizado"} · ${ch.length} ${ch.length === 1 ? "día" : "días"}</div>
      ${ch.map((d) => `<div class="cc-row${m.state === "undone" ? " off" : ""}"><span>${niceDate(d.date)}</span><b>${esc(d.neu || "— se quita")}</b>${d.old ? `<em>antes: ${esc(d.old)}</em>` : `<em>nuevo</em>`}</div>`).join("")}
      ${m.state === "pending" ? `<div class="cc-act"><button class="btn primary" data-apply="${i}">Aplicar</button><button class="btn outline" data-discard="${i}">Descartar</button></div>`
        : m.state === "applied" ? `<div class="cc-act"><button class="btn link muted" data-undo="${i}">↩ Deshacer</button></div>` : ""}
    </div>` : ""}
  </div></div>`;
}

async function viewCoach() {
  if (!coachConvs.length && !coachCur) coachLoad();
  const v = $("#view-coach");
  const msgs = coachMsgs();
  const busyHere = coachBusy && coachBusy.convId === coachCur;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  v.innerHTML = `
    <div class="cc-top">
      <button class="btn link muted" id="cc-hist">🕘 Historial${coachConvs.length > 1 ? ` (${coachConvs.length})` : ""}</button>
      ${msgs.length ? `<button class="btn link" id="cc-new">＋ Nueva</button>` : ""}
    </div>
    <div class="cc-list" id="cc-list">
      ${msgs.length ? "" : `<div class="cc-empty">
        <div class="cc-hi">✨</div>
        <b>Tu entrenador</b>
        <p>Pregúntale lo que quieras o pídele cambios: conoce tus carreras, tu fuerza, tu plan y tu maratón. Si le pides cambiar algo, lo cambia en tu plan (y en el reloj con la siguiente sincronización).</p>
      </div>`}
      ${msgs.map(coachBubble).join("")}
      ${busyHere ? `<div class="cc-msg bot"><div class="cc-b cc-typing"><i></i><i></i><i></i></div></div>` : ""}
    </div>
    <div class="cc-bar">
      ${msgs.length ? "" : `<div class="chips cc-ex" id="cc-ex">${COACH_EXAMPLES.map((t) => `<button class="chip" data-t="${esc(t)}">${esc(t)}</button>`).join("")}</div>`}
      <p class="cc-hint" id="cc-hint"></p>
      <div class="cc-in">
        <button class="cc-mic" id="cc-mic" aria-label="Dictar">🎤</button>
        <textarea id="cc-text" rows="1" placeholder="Escribe un mensaje…"></textarea>
        ${busyHere ? `<button class="cc-send stop" id="cc-stop" aria-label="Parar">■</button>` : `<button class="cc-send" id="cc-send" aria-label="Enviar" ${coachBusy ? "disabled" : ""}>↑</button>`}
      </div>
    </div>
    <div id="cc-space"></div>`;
  // la barra de escribir va fija encima de las pestañas; se deja hueco para que no tape el último mensaje
  const fit = () => {
    const tb = document.querySelector(".tabbar")?.getBoundingClientRect().height || 0;
    v.style.setProperty("--cc-tb", tb + "px");
    $("#cc-space").style.height = ($(".cc-bar")?.getBoundingClientRect().height || 0) + 8 + "px";
  };
  const ta = $("#cc-text"), hint = $("#cc-hint");
  const grow = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 140) + "px"; ta.style.overflowY = ta.scrollHeight > 140 ? "auto" : "hidden"; fit(); };
  ta.addEventListener("input", grow);
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !("ontouchstart" in window)) { e.preventDefault(); coachSend(); } });
  $("#cc-send")?.addEventListener("click", coachSend);
  $("#cc-stop")?.addEventListener("click", () => coachBusy?.ctrl.abort("stop"));
  $("#cc-ex")?.addEventListener("click", (e) => { const b = e.target.closest("[data-t]"); if (b) { ta.value = b.dataset.t; coachSend(); } });
  $("#cc-new")?.addEventListener("click", () => { coachCur = null; viewCoach(); });
  $("#cc-hist").addEventListener("click", openCoachHistory);
  $("#cc-list").addEventListener("click", (e) => {
    const a = e.target.closest("[data-apply]"), d = e.target.closest("[data-discard]"), u = e.target.closest("[data-undo]");
    if (a) coachApply(coachConv(), +a.dataset.apply);
    if (d) { const m = coachMsgs()[+d.dataset.discard]; m.state = "discarded"; m.changes = []; coachSave(); viewCoach(); }
    if (u) coachUndo(coachConv(), +u.dataset.undo);
  });

  // dictado: micrófono de la app. En iPhone el reconocimiento de voz es delicado:
  // se graba por tramos (cada vez que haces una pausa se vuelve a encender solo) hasta que tocas 🎤 otra vez,
  // y si al parar el iPhone no responde, se corta a la fuerza conservando lo dictado.
  let rec = null, mic = "off", kept = "", gotAudio = false, watchdog = null, stopTimer = null;
  const micBtn = $("#cc-mic");
  const micUi = (on, msg) => { micBtn.classList.toggle("on", on); hint.textContent = msg; fit(); };
  const micDone = (msg) => {
    clearTimeout(watchdog); clearTimeout(stopTimer);
    if (rec) { rec.onresult = rec.onend = rec.onerror = rec.onaudiostart = null; try { rec.abort(); } catch {} }
    rec = null; mic = "off";
    micUi(false, msg ?? (ta.value.trim() ? "Revisa el texto y pulsa ↑ para enviar" : ""));
  };
  const micStart = () => {
    rec = new SR();
    rec.lang = "es-ES"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    rec.onaudiostart = () => { gotAudio = true; };
    rec.onresult = (e) => {
      gotAudio = true;
      let fin = "", tmp = "";
      for (const r of e.results) (r.isFinal ? (fin += r[0].transcript) : (tmp += r[0].transcript));
      ta.value = (kept + " " + fin + tmp).replace(/\s+/g, " ").trim();
      if (fin) rec._fin = fin;
      grow();
    };
    rec.onend = () => {
      if (rec?._fin) kept = (kept + " " + rec._fin).trim();
      if (mic === "on" && micBtn.isConnected) { try { micStart(); } catch { micDone(); } }   // pausa: sigue escuchando (si sigues en el chat)
      else micDone();
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;   // silencio: onend vuelve a encenderlo
      if (e.error === "not-allowed" || e.error === "service-not-allowed") micDone("El iPhone no deja usar el micro aquí: toca el cuadro y usa el 🎤 del teclado");
      else micDone("Error del micro: prueba otra vez o usa el 🎤 del teclado");
    };
    rec.start();
  };
  micBtn.addEventListener("click", () => {
    if (!SR) { hint.textContent = "Toca el cuadro y usa el 🎤 del teclado"; ta.focus(); fit(); return; }
    if (mic === "on") {                     // parar
      mic = "stopping"; micUi(true, "Terminando…");
      try { rec?.stop(); } catch {}
      stopTimer = setTimeout(() => micDone(), 1500);   // si el iPhone no contesta, se corta igual
      return;
    }
    if (mic === "stopping") return micDone();
    kept = ta.value.trim(); gotAudio = false; mic = "on";
    try { micStart(); } catch { return micDone("No he podido encender el micro: usa el 🎤 del teclado"); }
    micUi(true, "Escuchando… habla y toca 🎤 otra vez para terminar");
    // si en 10 s el micro ni siquiera se ha encendido, se avisa (sin borrar nada)
    watchdog = setTimeout(() => { if (mic === "on" && !gotAudio) micDone("El micro de la app no responde: toca el cuadro y usa el 🎤 del teclado"); }, 10000);
  });
  fit();
  window.scrollTo(0, document.body.scrollHeight);
}

function openCoachHistory() {
  coachLoad();
  const sh = $("#sheet");
  sh.innerHTML = `
    <div class="sheet-head"><b>Historial</b><button class="icon-btn" id="sh-close" aria-label="Cerrar">✕</button></div>
    <div class="sheet-body">
      <p class="note" style="margin-top:0">Las conversaciones se borran solas a los 7 días.</p>
      <div class="cc-hl">${coachConvs.length ? coachConvs.map((c) => `
        <div class="cc-hi-row${c.id === coachCur ? " cur" : ""}" data-open="${c.id}">
          <div><b>${esc(coachTitle(c))}</b><span>${niceDate(localISO(new Date(c.updated)))} · ${c.msgs.length} mensajes · se borra en ${Math.max(1, Math.ceil((c.updated + COACH_TTL - Date.now()) / 86400000))} d</span></div>
          <button class="x" data-del="${c.id}" aria-label="Borrar">✕</button>
        </div>`).join("") : `<p class="note">Aún no hay conversaciones.</p>`}</div>
      <button class="btn primary full" id="cc-h-new" style="margin-top:12px">＋ Nueva conversación</button>
    </div>`;
  sh.classList.remove("hidden");
  document.body.classList.add("noscroll");
  $("#sh-close").addEventListener("click", closeSheet);
  $("#cc-h-new").addEventListener("click", () => { coachCur = null; closeSheet(); viewCoach(); });
  sh.querySelector(".cc-hl").addEventListener("click", (e) => {
    const del = e.target.closest("[data-del]");
    if (del) {
      if (coachBusy?.convId === del.dataset.del) return toast("Espera a que termine de responder");
      coachConvs = coachConvs.filter((c) => c.id !== del.dataset.del);
      if (coachCur === del.dataset.del) coachCur = coachConvs[0]?.id || null;
      coachSave(); openCoachHistory(); viewCoach(); return;
    }
    const op = e.target.closest("[data-open]");
    if (op) { coachCur = op.dataset.open; closeSheet(); viewCoach(); }
  });
}

async function coachSend() {
  const ta = $("#cc-text");
  const text = ta?.value.trim();
  if (!text || coachBusy) return;
  let conv = coachConv();
  if (!conv) { conv = { id: "c" + Date.now(), created: Date.now(), updated: Date.now(), msgs: [] }; coachConvs.unshift(conv); coachCur = conv.id; }
  const historial = conv.msgs.slice(-12).filter((m) => !m.error).map((m) => ({ role: m.role === "user" ? "user" : "model", text: m.text }));
  conv.msgs.push({ role: "user", text });
  conv.updated = Date.now();
  const ctrl = new AbortController();
  coachBusy = { convId: conv.id, ctrl };
  const timer = setTimeout(() => ctrl.abort("timeout"), COACH_TIMEOUT);
  coachSave(); viewCoach();
  const done = (msg) => { conv.msgs.push(msg); conv.updated = Date.now(); coachBusy = null; clearTimeout(timer); coachSave(); };
  try {
    const today = localISO();
    await loadPlan();
    const contexto = (await buildExport(28)).replace(/\n## Mi pregunta[\s\S]*$/, "") + `\n\n## Plan actual completo desde hoy (JSON)\n${planToText(today)}`;
    const { data: { session } } = await db.auth.getSession();
    const res = await fetch(`${SUPABASE_URL}/functions/v1/coach`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${session?.access_token || ""}` },
      body: JSON.stringify({ modo: "chat", peticion: text, historial, contexto, hoy: today }),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) throw new Error(data.error || `error ${res.status}`);
    let out = {};
    const raw = String(data.texto || ""), j0 = raw.indexOf("{"), j1 = raw.lastIndexOf("}");
    try { out = JSON.parse(stripJsonNoise(j0 >= 0 ? raw.slice(j0, j1 + 1) : raw)); } catch {}
    const msg = { role: "coach", text: String(out.respuesta || out.explicacion || "").trim(), changes: [] };

    // los días que cambian
    const parsed = Array.isArray(out.cambios) && out.cambios.length ? parsePlanDetailed(JSON.stringify({ mi_tracker_plan: 1, sesiones: out.cambios })) : { sessions: [] };
    const nuevas = (parsed.sessions || []).filter((s) => s.fecha >= today);
    const quitar = (Array.isArray(out.quitar) ? out.quitar : []).map(String).filter((d) => d >= today && planRows.some((r) => r.date === d) && !nuevas.some((s) => s.fecha === d));
    const oldBy = {}; for (const r of planRows) oldBy[r.date] = [r.data, ...((r.data?.extra) || [])].filter(Boolean);
    const changes = [];
    for (const s of nuevas) {
      const neu = [s, ...(s.extra || [])];
      if (sessionsSig(neu) !== sessionsSig(oldBy[s.fecha])) changes.push({ date: s.fecha, neu: sessionsLabel(neu), old: oldBy[s.fecha] ? sessionsLabel(oldBy[s.fecha]) : "" });
    }
    for (const d of quitar) changes.push({ date: d, neu: "", old: sessionsLabel(oldBy[d]) });
    changes.sort((a, b) => (a.date < b.date ? -1 : 1));
    if (!msg.text) msg.text = changes.length ? "Te he ajustado el plan." : "No he entendido bien, ¿me lo dices de otra forma?";
    if (changes.length) {
      msg.changes = changes;
      msg.proposal = nuevas.filter((s) => changes.some((c) => c.date === s.fecha));
      msg.state = quitar.length > COACH_MAX_AUTO_REMOVE ? "pending" : "applying";
      if (msg.state === "pending") msg.text += `\n\nOjo: esto quita ${quitar.length} días del plan, así que espero a que lo confirmes.`;
    }
    done(msg);
    if (msg.state === "applying") await coachApply(conv, conv.msgs.length - 1);
    else if (currentView === "coach") viewCoach();
  } catch (e) {
    const why = ctrl.signal.aborted
      ? (ctrl.signal.reason === "stop" ? "Respuesta parada." : "Ha tardado demasiado en responder. Prueba otra vez o con una pregunta más corta.")
      : "No he podido responder: " + (e.message || String(e));
    done({ role: "coach", text: why, error: true });
    if (currentView === "coach") viewCoach();
  }
}

const planRowFor = (x) => ({ date: x.fecha, tipo: x.tipo, titulo: x.titulo || null, data: x, garmin: garminSteps(x), deleted: false, garmin_status: garminSteps(x) ? "pendiente" : null });

// aplica la propuesta guardando cómo estaba antes, para poder deshacer
async function coachApply(conv, i) {
  const m = conv.msgs[i], today = localISO();
  try {
    await loadPlan();
    const touched = m.changes.map((c) => c.date);
    m.before = planRows.filter((r) => touched.includes(r.date)).map((r) => ({ ...r.data, fecha: r.date }));
    const byDate = {}; for (const s of m.proposal || []) byDate[s.fecha] = s;
    const ups = touched.filter((d) => byDate[d]).map((d) => planRowFor(byDate[d]));
    const gone = touched.filter((d) => !byDate[d] && d >= today);
    if (ups.length) check((await db.from("planned_sessions").upsert(ups, { onConflict: "date" })).error);
    if (gone.length) check((await db.from("planned_sessions").update({ deleted: true }).in("date", gone)).error);
    m.state = "applied"; delete m.proposal;
    await loadPlan();
  } catch (e) {
    m.state = "pending";
    m.text += "\n\nNo he podido guardarlo: " + (e.message || e);
  }
  coachSave();
  if (currentView === "coach") viewCoach();
}

async function coachUndo(conv, i) {
  const m = conv.msgs[i];
  try {
    const before = m.before || [];
    const had = new Set(before.map((s) => s.fecha));
    const toDelete = m.changes.map((c) => c.date).filter((d) => !had.has(d));
    if (before.length) check((await db.from("planned_sessions").upsert(before.map(planRowFor), { onConflict: "date" })).error);
    if (toDelete.length) check((await db.from("planned_sessions").update({ deleted: true }).in("date", toDelete)).error);
    m.state = "undone"; await loadPlan(); coachSave(); viewCoach();
    toast("Cambios deshechos");
  } catch (e) { toast("No se pudo deshacer: " + (e.message || e)); }
}

function bindImport() {
  document.querySelectorAll("#view-perfil .co-open").forEach((b) => b.addEventListener("click", () => openCoach()));
  const review = (text) => {
    importText = text;
    importDraft = parsePlanDetailed(text);
    viewPerfil().then(() => document.querySelector(".imp-box")?.scrollIntoView({ block: "center" }));
  };
  const save = async () => {
    const ses = importDraft?.sessions || [];
    if (!ses.length) return;
    const rows = ses.map((x) => ({ date: x.fecha, tipo: x.tipo, titulo: x.titulo || null, data: x,
      garmin: garminSteps(x), deleted: false, garmin_status: garminSteps(x) ? "pendiente" : null }));
    const { error } = await db.from("planned_sessions").upsert(rows, { onConflict: "date" });
    if (error) {
      // sin tabla todavía: se guarda en el móvil
      const plan = getPlan();
      const merged = new Map((plan?.sesiones || []).map((x) => [x.fecha, x]));
      ses.forEach((x) => merged.set(x.fecha, x));
      setPlan({ imported_at: new Date().toISOString(), sesiones: [...merged.values()].sort((a, b) => a.fecha.localeCompare(b.fecha)) });
    }
    toast(`Plan guardado: ${ses.length} ${ses.length === 1 ? "sesión" : "sesiones"}`);
    importDraft = null; importText = "";
    viewPerfil();
  };
  const doImport = review;
  $("#im-save")?.addEventListener("click", save);
  $("#im-cancel")?.addEventListener("click", () => { importDraft = null; viewPerfil(); });
  $("#im-fixmsg")?.addEventListener("click", async () => {
    const msg = `Mi app no ha podido leer el plan (${importDraft.error}). Devuélveme SOLO el bloque \`\`\`json con el formato "mi_tracker_plan" que te pasé: JSON válido, sin comentarios, sin comas al final, con comillas rectas y fechas AAAA-MM-DD. Si un día hay carrera y fuerza, pon dos sesiones con la misma fecha.`;
    try { await navigator.clipboard.writeText(msg); toast("Copiado: pégaselo a Claude"); } catch { toast("No se pudo copiar"); }
  });
  $("#im-file").addEventListener("click", () => $("#im-file-input").click());
  $("#im-file-input").addEventListener("change", async (e) => { const f = e.target.files?.[0]; if (f) review(await f.text()); });
  $("#im-go").addEventListener("click", () => doImport($("#im-text").value));
  $("#im-paste").addEventListener("click", async () => {
    try { const t = await navigator.clipboard.readText(); $("#im-text").value = t; doImport(t); }
    catch { toast("No se pudo leer el portapapeles: pégalo a mano en el cuadro"); }
  });
  $("#im-exp-copy")?.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(planToText()); toast(`Plan copiado (${planToJson().sesiones.length} sesiones)`); }
    catch { toast("No se pudo copiar: prueba con «Compartir / guardar»"); }
  });
  $("#im-exp-share")?.addEventListener("click", async () => {
    const file = new File([JSON.stringify(planToJson(), null, 2)], `plan-${localISO()}.json`, { type: "application/json" });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Mi plan de entrenamiento" });
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast("Plan descargado"); }
    } catch (err) { if (err?.name !== "AbortError") toast("No se pudo exportar"); }
  });
  $("#im-del")?.addEventListener("click", async () => {
    if (!confirm("¿Borrar el plan importado? También se quitará del reloj en la próxima sincronización.")) return;
    setPlan(null);
    if (planInDb) { const { error } = await db.from("planned_sessions").update({ deleted: true }).eq("deleted", false); check(error); }
    viewPerfil();
  });
}

let exportDays = 28;

async function buildExport(days) {
  const today = localISO();
  const from = addDays(today, -(days - 1));
  const [prof, weight, runs, wos, daily, cks, meals, preds, target] = await Promise.all([
    db.from("profile").select("*").eq("id", 1).maybeSingle(),
    db.from("body_metrics").select("date,weight_kg").not("weight_kg", "is", null).order("date", { ascending: false }).limit(1).maybeSingle(),
    db.from("garmin_activities").select("date,name,type,distance_m,duration_s,avg_hr,max_hr,training_label,aerobic_te,anaerobic_te,hr_zones_s,vo2max,elevation_gain_m")
      .gte("date", from).order("start_time"),
    db.from("workouts").select("date,rpe,notes,workout_sets(exercise_id,set_number,reps,seconds,extra_weight_kg)").gte("date", from).order("date"),
    db.from("garmin_daily").select("date,sleep_seconds,sleep_score,hrv_last_night,hrv_status,resting_hr,body_battery_high,steps").gte("date", from).order("date"),
    db.from("daily_checkin").select("date,energy,soreness_legs,soreness_upper,stress,notes").gte("date", from).order("date"),
    db.from("meals").select("date,grams,food:foods(kcal_100g,protein_100g,carbs_100g,fat_100g)").gte("date", from),
    db.from("garmin_daily").select("date,race_5k_s,race_10k_s,race_half_s,race_marathon_s").not("race_marathon_s", "is", null).order("date", { ascending: false }).limit(1).maybeSingle(),
    dayTarget(today),
  ]);
  await loadExercises();
  const p = prof.data || {};
  const L = [];
  const t = (rows, head) => rows.length ? [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n") : "_(sin datos)_";
  const h = (sec) => (sec ? `${Math.floor(sec / 3600)}:${String(Math.round((sec % 3600) / 60)).padStart(2, "0")}` : "–");

  L.push(`# Mis datos de entrenamiento (Mi Tracker)`);
  L.push(`Exportado el ${today} · periodo: ${from} a ${today} (${days} días).`);
  L.push("\n" + contextBlock({ today, p, weight: weight.data?.weight_kg, pr: preds.data, runs: runs.data || [], wos: wos.data || [], target, days }));

  L.push(`\n## Perfil y objetivo`);
  const age = p.birth_year ? Number(today.slice(0, 4)) - p.birth_year : null;
  L.push(`- ${[age ? `${age} años` : null, p.height_cm ? `${p.height_cm} cm` : null, weight.data ? `${weight.data.weight_kg} kg (${weight.data.date})` : null, p.sex === "h" ? "hombre" : p.sex === "m" ? "mujer" : null].filter(Boolean).join(" · ") || "perfil sin rellenar"}`);
  if (p.goal) L.push(`- Objetivo de peso: ${p.goal}`);
  if (p.race_date) {
    const dt = Math.round((new Date(p.race_date + "T12:00") - new Date(today + "T12:00")) / 864e5);
    L.push(`- Carrera objetivo: ${p.race_name || "Maratón"} el ${p.race_date} (faltan ${dt} días · fase: ${racePhase(dt).name || "—"})`);
  }
  const pr = preds.data;
  if (pr) L.push(`- Predicciones de Garmin (${pr.date}): 5K ${fmtTime(pr.race_5k_s)} · 10K ${fmtTime(pr.race_10k_s)} · media ${fmtTime(pr.race_half_s)} · maratón ${fmtTime(pr.race_marathon_s)}`);
  const vo2 = (runs.data || []).filter((r) => r.vo2max).at(-1);
  if (vo2) L.push(`- VO2 máx. (Garmin): ${vo2.vo2max}`);

  const rl = (runs.data || []).filter((r) => /running/i.test(r.type || ""));
  const other = (runs.data || []).filter((r) => !/running/i.test(r.type || ""));
  const totKm = rl.reduce((s, r) => s + (r.distance_m || 0), 0) / 1000;
  L.push(`\n## Carreras (${rl.length} · ${num(totKm)} km)`);
  L.push(t(rl.map((r) => {
    const z = Array.isArray(r.hr_zones_s) ? r.hr_zones_s : [];
    const zt = z.reduce((s, x) => s + (x || 0), 0);
    const zp = zt ? z.map((x) => Math.round(((x || 0) / zt) * 100)).join("/") : "–";
    return [r.date, num((r.distance_m || 0) / 1000, 2), h(r.duration_s), fmtPace(paceSec(r.duration_s, r.distance_m)), r.avg_hr ?? "–", TE_LABELS[r.training_label] || "–", r.aerobic_te ?? "–", zp];
  }), ["Fecha", "km", "tiempo", "ritmo /km", "FC media", "tipo", "TE aeróbico", "% Z1/Z2/Z3/Z4/Z5"]));
  if (other.length) L.push(`\nOtras actividades del reloj: ${other.map((r) => `${r.date} ${r.name || r.type} (${h(r.duration_s)})`).join(" · ")}`);

  L.push(`\n## Fuerza / calistenia (${(wos.data || []).length} sesiones)`);
  L.push((wos.data || []).map((w) => {
    const by = {};
    for (const x of [...(w.workout_sets || [])].sort((a, b) => a.set_number - b.set_number)) (by[x.exercise_id] ??= []).push(x);
    const parts = Object.entries(by).map(([id, sets]) => {
      const ex = exById(id);
      const vals = sets.map((x) => (ex?.is_isometric ? `${x.seconds}s` : x.reps) + (x.extra_weight_kg ? `(${x.extra_weight_kg > 0 ? "+" : ""}${x.extra_weight_kg}kg)` : "")).join(", ");
      return `${ex?.name || "?"}: ${vals}`;
    });
    return `- ${w.date}${w.rpe ? ` (RPE ${w.rpe})` : ""}: ${parts.join(" · ")}${w.notes ? ` — nota: ${w.notes}` : ""}`;
  }).join("\n") || "_(sin datos)_");
  L.push(`(lastre negativo = banda de asistencia, p. ej. −15 kg)`);

  L.push(`\n## Sueño y recuperación (Garmin)`);
  const dd = (daily.data || []).filter((d) => d.sleep_seconds || d.resting_hr || d.hrv_last_night);
  L.push(dd.length ? t(dd.map((d) => [d.date, d.sleep_seconds ? num(d.sleep_seconds / 3600) : "–", d.sleep_score ?? "–", d.hrv_last_night ?? "–", d.hrv_status ? String(d.hrv_status).toLowerCase() : "–", d.resting_hr ?? "–", d.body_battery_high ?? "–", d.steps ?? "–"]),
    ["Fecha", "sueño h", "calidad", "HRV", "estado HRV", "FC reposo", "Body Battery máx", "pasos"]) : "_(casi no duermo con el reloj, así que hay pocos datos de sueño)_");

  L.push(`\n## Check-in diario (1 = poco, 5 = mucho)`);
  L.push(t((cks.data || []).map((c) => [c.date, c.energy ?? "–", c.soreness_legs ?? "–", c.soreness_upper ?? "–", c.stress ?? "–", c.notes ? c.notes.replace(/\|/g, "/") : ""]),
    ["Fecha", "energía", "agujetas piernas", "agujetas tren sup.", "estrés", "notas"]));

  L.push(`\n## Comida (totales por día)`);
  const md = {};
  for (const m of meals.data || []) { const x = macroOf(m.food, m.grams); const d = (md[m.date] ??= { kcal: 0, p: 0, c: 0, f: 0 }); d.kcal += x.kcal; d.p += x.p; d.c += x.c; d.f += x.f; }
  L.push(t(Object.keys(md).sort().map((d) => [d, Math.round(md[d].kcal), Math.round(md[d].p), Math.round(md[d].c), Math.round(md[d].f)]), ["Fecha", "kcal", "proteína g", "carbos g", "grasa g"]));
  if (target.target) L.push(`Objetivo actual de la app: ${Math.round(target.target)} kcal · ${Math.round(target.protein)} g proteína · ${Math.round(target.carbs)} g carbos · ${Math.round(target.fat)} g grasa.`);

  // el plan que tienes cargado (desde hoy), para que Claude lo tenga en cuenta o lo modifique
  await loadPlan().catch(() => {});
  const planLines = planSummaryLines(today);
  if (planLines.length) {
    L.push(`\n## Mi plan cargado (desde hoy)\nEs el plan que tengo en la app (y en el reloj). Si lo cambias, devuélvelo completo en el formato JSON del principio.`);
    L.push(planLines.join("\n"));
  }

  L.push(`\n## Mi pregunta\n(escribe aquí tu pregunta)`);
  return L.join("\n");
}

function exportHtml() {
  return `
    <h2 class="section-title">Exportar para Claude</h2>
    <p class="note" style="margin-top:4px">Prepara un resumen de tus datos (carreras, fuerza, sueño, check-in y comida) para pegarlo en una conversación con Claude y hacerle preguntas.</p>
    <label class="fld" style="margin-top:10px">Sobre mí (se añade al contexto)
      <textarea id="ex-about" placeholder="Ej.: entreno por las tardes, me cuesta ir suave, tengo molestias en el gemelo izquierdo, quiero bajar de 3:45…" style="min-height:70px">${esc(getAbout())}</textarea></label>
    <div class="chips" id="ex-range">${[[14, "2 semanas"], [28, "4 semanas"], [90, "3 meses"]].map(([d, l]) => `<button class="chip ${d === exportDays ? "active" : ""}" data-d="${d}">${l}</button>`).join("")}</div>
    <div class="grid-2" style="margin-top:10px">
      <button class="btn primary full" id="ex-copy">Copiar</button>
      <button class="btn outline full" id="ex-share">Compartir / guardar</button>
    </div>
    <p class="note" id="ex-status"></p>`;
}

function bindExport() {
  $("#ex-about").addEventListener("input", (e) => setAbout(e.target.value));
  $("#ex-range").addEventListener("click", (e) => {
    const b = e.target.closest("[data-d]");
    if (!b) return;
    exportDays = Number(b.dataset.d);
    $("#ex-range").querySelectorAll(".chip").forEach((x) => x.classList.toggle("active", x === b));
  });
  const status = (t) => ($("#ex-status").textContent = t);
  $("#ex-copy").addEventListener("click", async () => {
    status("Preparando…");
    try {
      // el texto se genera dentro de la promesa para que Safari permita copiar tras la espera
      const text = buildExport(exportDays);
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((x) => new Blob([x], { type: "text/plain" })) })]);
      } else {
        await navigator.clipboard.writeText(await text);
      }
      const n = (await text).length;
      status(`Copiado (${n.toLocaleString("es-ES")} caracteres). Pégalo en Claude y escribe tu pregunta al final.`);
      toast("Copiado ✓");
    } catch (err) {
      console.error(err);
      status("No se pudo copiar. Prueba con «Compartir / guardar».");
    }
  });
  $("#ex-share").addEventListener("click", async () => {
    status("Preparando…");
    try {
      const text = await buildExport(exportDays);
      const file = new File([text], `mi-tracker-${localISO()}.md`, { type: "text/markdown" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Mis datos de entrenamiento" });
        status("");
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        status("Archivo descargado. Adjúntalo en Claude.");
      }
    } catch (err) {
      if (err?.name !== "AbortError") { console.error(err); status("No se pudo exportar."); } else status("");
    }
  });
}

const VIEWS = { hoy: viewHoy, entrenar: viewEntrenar, carreras: viewCarreras, comida: viewComida, progreso: viewProgreso, perfil: viewPerfil, coach: viewCoach };

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
