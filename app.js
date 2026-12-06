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

$("#logout").addEventListener("click", async () => {
  if (confirm("¿Cerrar sesión?")) await db.auth.signOut();
});

db.auth.onAuthStateChange((event, session) => {
  // setTimeout: Supabase recomienda no llamar a la base de datos dentro de este callback
  if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "INITIAL_SESSION") setTimeout(() => showApp(session), 0);
});

// =====================================================================
// Navegación
// =====================================================================
const TITLES = { hoy: "Hoy", entrenar: "Entrenar", carreras: "Carreras", progreso: "Progreso" };
let currentView = "hoy";

document.querySelectorAll(".tabbar button").forEach((b) => b.addEventListener("click", () => openView(b.dataset.view)));

async function openView(name) {
  currentView = name;
  document.querySelectorAll(".tabbar button").forEach((b) => b.classList.toggle("active", b.dataset.view === name));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("hidden", v.id !== "view-" + name));
  $("#view-title").textContent = TITLES[name];
  pgDetail = null;   // al cambiar de pestaña, Progreso vuelve a la lista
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
  { key: "sleep_quality", label: "Sueño", lo: "fatal", hi: "genial", positive: true },
];
const goodness = (f, n) => (f.positive ? n : 6 - n);
// agujetas del día = las peores de las dos zonas (los check-ins antiguos solo tienen "soreness")
const sorenessOf = (c) => (c.soreness_legs || c.soreness_upper ? Math.max(c.soreness_legs || 0, c.soreness_upper || 0) : c.soreness);
function readiness(c) {
  if (!c || !c.energy || !sorenessOf(c) || !c.stress || !c.sleep_quality) return null;
  const score = c.energy + (6 - sorenessOf(c)) + (6 - c.stress) + c.sleep_quality; // 4..20
  return Math.round(((score - 4) / 16) * 100);
}
function readinessText(p) {
  if (p == null) return "";
  if (p >= 69) return "Día para apretar";
  if (p >= 38) return "Entreno normal";
  return "Día suave o descanso";
}
const readinessClass = (p) => (p >= 69 ? "up" : p >= 38 ? "warn" : "down");

let hoyRange = 30;
let editingCheckin = false;
let checkin = {};

async function viewHoy() {
  const el = $("#view-hoy");
  const today = localISO();
  const monday = mondayOf(today);

  const [cks, gd, runs, wos, gsleep] = await Promise.all([
    db.from("daily_checkin").select("*").gte("date", addDays(today, -400)).order("date"),
    db.from("garmin_daily").select("*").eq("date", today).maybeSingle(),
    db.from("garmin_activities").select("date,distance_m,duration_s,avg_hr").ilike("type", "%running%").gte("date", monday).order("start_time", { ascending: false }),
    db.from("workouts").select("id").gte("date", monday),
    db.from("garmin_daily").select("date,sleep_seconds").gte("date", addDays(today, -400)).not("sleep_seconds", "is", null),
  ]);
  [cks, gd, runs, wos, gsleep].forEach((r) => check(r.error));

  const all = cks.data || [];
  const todayCk = all.find((c) => c.date === today);
  const prevCk = [...all].reverse().find((c) => c.date < today && readiness(c) != null);
  checkin = todayCk ? { ...todayCk } : { date: today };
  const done = !!todayCk && !editingCheckin;
  const pToday = readiness(todayCk);
  const pPrev = readiness(prevCk);
  const g = gd.data || {};

  const heroDelta = pToday == null
    ? `<span class="when">Haz el check-in de abajo para calcularla</span>`
    : `<span class="${readinessClass(pToday)}">${readinessText(pToday)}</span>` +
      (pPrev != null ? ` · ${deltaHtml(pToday, pPrev, { decimals: 0, suffix: prevCk.date === addDays(today, -1) ? "vs ayer" : "vs último" })}` : "");

  // descanso: horas (las del check-in o, si no hay, las del reloj) y calidad 1-5
  const since = addDays(today, -(hoyRange - 1));
  const watchHours = Object.fromEntries((gsleep.data || []).filter((r) => r.sleep_seconds).map((r) => [r.date, r.sleep_seconds / 3600]));
  const byDate = Object.fromEntries(all.map((c) => [c.date, c]));
  const restDates = [...new Set([...Object.keys(byDate), ...Object.keys(watchHours)])].filter((d) => d >= since).sort();
  const hoursPts = restDates.map((d) => ({ date: d, v: byDate[d]?.sleep_hours ?? watchHours[d] })).filter((p) => p.v != null).map((p) => ({ ...p, v: Number(p.v) }));
  const qualPts = restDates.map((d) => ({ date: d, v: byDate[d]?.sleep_quality })).filter((p) => p.v != null);
  const avg = (pts) => (pts.length ? pts.reduce((s, p) => s + p.v, 0) / pts.length : null);
  const rangeWord = { 7: "7 días", 30: "1 mes", 90: "3 meses", 365: "1 año" }[hoyRange];
  const rest = {
    hours: { pts: hoursPts, fmt: (v) => `${num(v)}<small>h</small>`, avg: avg(hoursPts), avgFmt: (v) => `${num(v)} h` },
    qual: { pts: qualPts, fmt: (v) => `${v}<small>/5</small>`, avg: avg(qualPts), avgFmt: (v) => `${num(v)}/5` },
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

  el.innerHTML = `
    ${hero("h", "Preparación", pToday ?? "—", heroDelta)}
    <div class="mini-grid">
      ${miniTile("rh", "Horas de sueño", rest.hours)}
      ${miniTile("rq", "Calidad del descanso", rest.qual)}
    </div>
    ${rangesHtml("h-ranges", [[7, "1S"], [30, "1M"], [90, "3M"], [365, "1A"]], hoyRange)}

    <h2 class="section-title">Check-in ${done ? `<button id="ck-edit" class="btn link">Editar</button>` : ""}</h2>
    <div id="ck"></div>

    <h2 class="section-title">Anoche</h2>
    <div class="rows">
      ${g.sleep_seconds ? [
        row({ ic: "moon", t: "Sueño", s: g.sleep_score ? `Puntuación ${g.sleep_score}` : "", rt: `${num(g.sleep_seconds / 3600)} h`, rs: g.deep_sleep_seconds ? `${num(g.deep_sleep_seconds / 3600)} h profundo` : "" }),
        row({ ic: "wave", t: "HRV", s: g.hrv_status ? cap(String(g.hrv_status).toLowerCase()) : "", rt: g.hrv_last_night ? `${g.hrv_last_night} ms` : "–", rs: g.hrv_weekly_avg ? `media 7 d: ${g.hrv_weekly_avg}` : "" }),
        row({ ic: "heart", t: "Pulso en reposo", rt: g.resting_hr ? `${g.resting_hr} ppm` : "–" }),
        row({ ic: "battery", t: "Body Battery", rt: g.body_battery_high ?? "–", rs: "máximo" }),
      ].join("") : `<p class="empty">Duerme con el reloj y mañana a las 7:30 verás aquí tu sueño, HRV y pulso en reposo.</p>`}
    </div>

    <h2 class="section-title">Esta semana</h2>
    ${kv([
      ["Km corridos", num(weekKm)],
      ["Carreras", (runs.data || []).length],
      ["Calistenia", (wos.data || []).length],
      ["Última carrera", lastRun ? shortDate(lastRun.date) : "–"],
    ])}`;

  renderCheckin(done, g);

  for (const [id, r] of [["rh", rest.hours], ["rq", rest.qual]]) {
    const value = $(`#${id}-value`), sub = $(`#${id}-sub`);
    const v0 = value.innerHTML, s0 = sub.innerHTML;
    lineChart($(`#${id}-chart`), r.pts, {
      empty: "Haz check-ins para ver la evolución",
      onScrub: (i) => {
        if (i == null) { value.innerHTML = v0; sub.innerHTML = s0; return; }
        value.innerHTML = r.fmt(r.pts[i].v);
        sub.textContent = shortDate(r.pts[i].date);
      },
    });
  }
  bindRanges("h-ranges", (r) => { hoyRange = Number(r); viewHoy(); });
  $("#ck-edit")?.addEventListener("click", () => { editingCheckin = true; viewHoy(); });
}

function renderCheckin(done, g) {
  const box = $("#ck");
  if (done) {
    box.innerHTML = kv([
      ...CHECKIN_FIELDS.map((f) => [f.label.replace("Agujetas tren superior", "Agujetas arriba"), checkin[f.key] ? `${checkin[f.key]}/5` : "–"]),
      ["Horas dormidas", checkin.sleep_hours ? `${num(checkin.sleep_hours)} h` : "–"],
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
    <div class="inline-field">
      <label for="ck-sleep">Horas dormidas</label>
      <input id="ck-sleep" type="number" step="0.25" min="0" max="16" inputmode="decimal" placeholder="7,5"
        value="${checkin.sleep_hours ?? (g.sleep_seconds ? (g.sleep_seconds / 3600).toFixed(1) : "")}">
    </div>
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
    const sleep = $("#ck-sleep").value.replace(",", ".");
    const { error } = await db.from("daily_checkin").upsert({
      date: localISO(),
      energy: checkin.energy, stress: checkin.stress, sleep_quality: checkin.sleep_quality,
      soreness_legs: checkin.soreness_legs, soreness_upper: checkin.soreness_upper,
      soreness: Math.max(checkin.soreness_legs, checkin.soreness_upper),
      sleep_hours: sleep === "" ? null : Number(sleep),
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
const saveDraft = () => localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));

async function viewEntrenar() {
  await loadExercises();
  const el = $("#view-entrenar");
  const today = localISO();
  const monthStart = today.slice(0, 8) + "01";
  const prevMonthStart = localISO(new Date(new Date(monthStart + "T12:00:00").setMonth(new Date(monthStart + "T12:00:00").getMonth() - 1)));

  const [hist, count] = await Promise.all([
    db.from("workouts")
      .select("id,date,rpe,notes,workout_sets(exercise_id,set_number,reps,seconds,extra_weight_kg)")
      .order("date", { ascending: false }).order("id", { ascending: false }).limit(20),
    db.from("workouts").select("date").gte("date", prevMonthStart),
  ]);
  check(hist.error); check(count.error);

  const thisMonth = count.data.filter((w) => w.date >= monthStart).length;
  const lastMonth = count.data.filter((w) => w.date < monthStart).length;
  const prevName = new Date(prevMonthStart + "T12:00:00").toLocaleDateString("es-ES", { month: "long" });

  el.innerHTML = `
    ${hero("e", "Calistenia · este mes", `${thisMonth}<small>${thisMonth === 1 ? "sesión" : "sesiones"}</small>`,
      deltaHtml(thisMonth, lastMonth, { decimals: 0, suffix: `vs ${prevName}` }))}

    <h2 class="section-title">Nuevo entreno <button id="wo-reset" class="btn link muted">Descartar</button></h2>
    <div class="stack" style="margin-top:8px">
      <input type="date" id="wo-date" value="${draft.date}">
    </div>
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

    <h2 class="section-title">Historial</h2>
    <div class="rows" id="history">
      ${hist.data.length ? hist.data.map(workoutRowHtml).join("") : `<p class="empty">Tus entrenos de calistenia aparecerán aquí.</p>`}
    </div>

    <h2 class="section-title">Crear ejercicio</h2>
    <div class="stack" style="margin-top:8px">
      <input id="nx-name" placeholder="Nombre (p. ej. Flexiones con palmada)">
      <div class="grid-2">
        <select id="nx-family">${FAMILY_ORDER.map((f) => `<option value="${f}">${cap(f)}</option>`).join("")}</select>
        <label class="inline-field" style="border:0;padding:0 4px"><span class="muted">Isométrico</span><input id="nx-iso" type="checkbox"></label>
      </div>
      <button id="nx-save" class="btn outline full">Crear ejercicio</button>
    </div>`;

  renderBlocks();

  $("#wo-date").addEventListener("change", (e) => { draft.date = e.target.value; saveDraft(); });
  $("#wo-rpe").addEventListener("change", (e) => { draft.rpe = e.target.value; saveDraft(); });
  $("#wo-notes").addEventListener("input", (e) => { draft.notes = e.target.value; saveDraft(); });
  $("#add-ex").addEventListener("change", (e) => {
    if (!e.target.value) return;
    draft.blocks.push({ exercise_id: Number(e.target.value), sets: [{ reps: "", seconds: "", kg: "", rpe: "" }] });
    e.target.value = "";
    saveDraft();
    renderBlocks();
  });
  $("#wo-reset").addEventListener("click", () => {
    if (confirm("¿Descartar el entreno en curso?")) { draft = newDraft(); saveDraft(); viewEntrenar(); }
  });
  $("#wo-save").addEventListener("click", saveWorkout);
  $("#nx-save").addEventListener("click", createExercise);
  $("#history").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-del-wo]");
    if (!b || !confirm("¿Borrar este entreno?")) return;
    const { error } = await db.from("workouts").delete().eq("id", b.dataset.delWo);
    check(error);
    toast("Entreno borrado");
    viewEntrenar();
  });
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
        <div class="set-row set-head"><span>#</span><span>${iso ? "Seg" : "Reps"}</span><span>Lastre kg</span><span>RPE</span><span></span></div>
        ${b.sets.map((s, si) => `
          <div class="set-row">
            <span class="n">${si + 1}</span>
            <input type="number" inputmode="numeric" min="0" data-b="${bi}" data-s="${si}" data-f="${iso ? "seconds" : "reps"}" value="${esc(iso ? s.seconds : s.reps)}">
            <input type="number" inputmode="decimal" step="0.5" data-b="${bi}" data-s="${si}" data-f="kg" value="${esc(s.kg)}" placeholder="0">
            <input type="number" inputmode="numeric" min="1" max="10" data-b="${bi}" data-s="${si}" data-f="rpe" value="${esc(s.rpe)}">
            <button class="x" data-act="del-set" data-b="${bi}" data-s="${si}" aria-label="Borrar serie">✕</button>
          </div>`).join("")}
        <button class="btn link" data-act="add-set" data-b="${bi}">＋ Añadir serie</button>
      </div>`;
  }).join("");
  $("#wo-finish").classList.toggle("hidden", !draft.blocks.length);
  $("#wo-reset").classList.toggle("hidden", !draft.blocks.length);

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
    if (t.dataset.act === "add-set") {
      const sets = draft.blocks[bi].sets;
      sets.push({ ...(sets[sets.length - 1] || { reps: "", seconds: "", kg: "", rpe: "" }) });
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
      .map((s) => (ex?.is_isometric ? `${s.seconds}s` : s.reps) + (s.extra_weight_kg ? `+${s.extra_weight_kg}kg` : ""));
    return `${esc(ex?.name || "¿?")} · ${vals.join(" / ")}`;
  });
  const total = (w.workout_sets || []).length;
  return row({
    ic: "dumbbell",
    t: niceDate(w.date),
    s: lines.join("<br>") + (w.notes ? `<br>📝 ${esc(w.notes)}` : ""),
    rt: `${total} series`,
    rs: w.rpe ? `RPE ${w.rpe}` : "",
    extra: `<button class="del" data-del-wo="${w.id}" aria-label="Borrar entreno">${icon("trash")}</button>`,
  });
}

async function saveWorkout() {
  const sets = [];
  draft.blocks.forEach((b) => {
    const iso = exById(b.exercise_id)?.is_isometric;
    b.sets.forEach((s) => {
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
    const { data: wo, error } = await db.from("workouts")
      .insert({ date: draft.date, rpe: draft.rpe ? Number(draft.rpe) : null, notes: draft.notes.trim() || null })
      .select("id").single();
    check(error);
    const counters = {};
    const rows = sets.map((s) => ({ ...s, workout_id: wo.id, set_number: (counters[s.exercise_id] = (counters[s.exercise_id] || 0) + 1) }));
    const { error: e2 } = await db.from("workout_sets").insert(rows);
    check(e2);
    draft = newDraft();
    saveDraft();
    toast("Entreno guardado 💪");
    viewEntrenar();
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

async function viewCarreras() {
  const el = $("#view-carreras");
  const today = localISO();
  const { data: runs, error } = await db.from("garmin_activities")
    .select("activity_id,date,name,distance_m,duration_s,avg_hr,aerobic_te,elevation_gain_m")
    .ilike("type", "%running%")
    .gte("date", addDays(today, -(2 * 365)))
    .order("start_time", { ascending: false });
  check(error);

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

  // Sin datos del periodo anterior no tiene sentido comparar (p. ej. antes de sincronizar)
  const heroDelta = prev.length
    ? deltaHtml(kmCur, kmPrev, { unit: " km", suffix: "vs periodo anterior" })
    : `<span class="when">${cur.length} carreras · sin datos del periodo anterior</span>`;
  el.innerHTML = `
    ${hero("c", `Kilómetros · ${RANGE_NAME[R]}`, `${num(kmCur)}<small>km</small>`, heroDelta)}
    <div class="chart" id="c-chart"></div>
    ${rangesHtml("c-ranges", RUN_RANGES, R)}

    <h2 class="section-title">Estadísticas</h2>
    ${kv([
      ["Carreras", cur.length],
      ["Ritmo medio", curPace ? `${fmtPace(curPace)} /km` : "–"],
      ["Tiempo", hm(sec(cur))],
      ["Pulso medio", avgHr ? `${avgHr} ppm` : "–"],
      ["Más larga", longest ? `${num(longest)} km` : "–"],
      ["Desnivel", elev ? `${num(elev, 0)} m` : "–"],
    ])}
    ${curPace && prevPace ? `<p class="note">Ritmo vs periodo anterior: ${deltaHtml(curPace, prevPace, { unit: " s/km", decimals: 0, higherIsBetter: false })}</p>` : ""}

    <h2 class="section-title">Actividad</h2>
    <div class="rows">
      ${cur.slice(0, 40).map((r) => row({
        ic: "run",
        t: `${num(r.distance_m / 1000, 2)} km`,
        s: `${niceDate(r.date)} · ${hm(r.duration_s)}`,
        rt: `${fmtPace(paceSec(r.duration_s, r.distance_m))} /km`,
        rs: `${r.avg_hr ?? "–"} ppm${r.aerobic_te ? ` · TE ${num(r.aerobic_te)}` : ""}`,
      })).join("") || `<p class="empty">Sin carreras en este periodo.</p>`}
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
  bindRanges("c-ranges", (r) => { runRange = Number(r); viewCarreras(); });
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
    day.kg = Math.max(day.kg, s.extra_weight_kg || 0);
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

function sparkline(values) {
  if (values.length < 2 || values.every((v) => v === 0)) return `<svg width="64" height="26"></svg>`;
  const max = Math.max(...values), min = Math.min(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 62 + 1},${25 - ((v - min) / (max - min || 1)) * 23}`).join(" ");
  const color = values.at(-1) >= values[0] ? "var(--up)" : "var(--down)";
  return `<svg width="64" height="26" viewBox="0 0 64 26"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

async function viewProgreso() {
  await loadExercises();
  const stats = await loadExerciseStats();
  setBack(pgDetail ? "Progreso" : null);
  if (pgDetail && stats[pgDetail] && exById(pgDetail)) return renderExerciseDetail(stats, exById(pgDetail));
  pgDetail = null;
  setBack(null);
  renderExerciseList(stats);
}

// ---------- Lista ----------
function renderExerciseList(stats) {
  const el = $("#view-progreso");
  const today = localISO();
  const monday = mondayOf(today);
  const lastMonday = addDays(monday, -7);
  const withData = exercises.filter((e) => stats[e.id]);

  if (!withData.length) {
    el.innerHTML = `
      ${hero("p", "Series esta semana", "0", `<span class="when">Registra entrenos en la pestaña Entrenar y aquí aparecerá cada ejercicio con su evolución.</span>`)}`;
    return;
  }

  // series totales por semana (todas las del ejercicio) para la gráfica de arriba
  const weeks = [];
  const nWeeks = Math.max(2, Math.ceil(Math.min(pgListRange, 365) / 7));
  for (let i = nWeeks - 1; i >= 0; i--) weeks.push(addDays(monday, -7 * i));
  const setsInWeek = (w) => withData.reduce((s, e) => s + sumBetween(stats[e.id], w, addDays(w, 6), (d) => d.sets.length), 0);
  const pts = weeks.map((w) => ({ date: w, v: setsInWeek(w) }));
  const thisWeek = setsInWeek(monday), lastWeek = setsInWeek(lastMonday);
  const heroDelta = deltaHtml(thisWeek, lastWeek, { decimals: 0, suffix: "vs semana pasada" });

  // ordenar: los entrenados más recientemente primero
  const lastDate = (e) => Object.keys(stats[e.id]).sort().at(-1);
  withData.sort((a, b) => lastDate(b).localeCompare(lastDate(a)));

  el.innerHTML = `
    ${hero("p", "Series esta semana", thisWeek, heroDelta)}
    <div class="chart" id="pl-chart"></div>
    ${rangesHtml("pl-ranges", [[30, "1M"], [90, "3M"], [180, "6M"], [365, "1A"]], pgListRange)}

    <h2 class="section-title">Mis ejercicios</h2>
    <div class="rows" id="pl-list">
      ${withData.map((e) => {
        const u = unitsOf(e);
        const days = stats[e.id];
        const wk = sumBetween(days, monday, today, (d) => d.total);
        const prevWk = sumBetween(days, lastMonday, addDays(monday, -1), (d) => d.total);
        const spark = [7, 6, 5, 4, 3, 2, 1, 0].map((i) => sumBetween(days, addDays(monday, -7 * i), addDays(monday, -7 * i + 6), (d) => d.total));
        const diff = wk - prevWk;
        return `
          <div class="row tap" data-ex="${e.id}">
            <div class="main"><div class="t">${esc(e.name)}</div>
              <div class="s">${cap(e.family || "")} · ${Object.keys(days).length} sesiones</div></div>
            <div class="spark">${sparkline(spark)}</div>
            <div class="r"><div class="t">${wk}${u.short}</div>
              <div class="s ${diff > 0 ? "up" : diff < 0 ? "down" : ""}">${diff > 0 ? "+" : diff < 0 ? "−" : ""}${Math.abs(diff)} esta sem.</div></div>
          </div>`;
      }).join("")}
    </div>`;

  lineChart($("#pl-chart"), pts, {
    onScrub: (i) => {
      if (i == null) { $("#p-value").textContent = thisWeek; $("#p-delta").innerHTML = heroDelta; return; }
      $("#p-value").textContent = pts[i].v;
      $("#p-delta").innerHTML = `<span class="when">Semana del ${shortDate(pts[i].date)}</span>`;
    },
  });
  bindRanges("pl-ranges", (r) => { pgListRange = Number(r); viewProgreso(); });
  $("#pl-list").addEventListener("click", (e) => {
    const r = e.target.closest("[data-ex]");
    if (r) openExercise(Number(r.dataset.ex));
  });
}

function openExercise(id) {
  pgDetail = id;
  history.pushState({ ex: id }, "");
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
      ["Lastre máx.", maxKg ? `${num(maxKg, 1)} kg` : "–"],
      ["Sesiones", dates.length],
      ["Series/sesión", num(totalSets / dates.length, 1)],
      ["Frecuencia", `${num(last4w / 4, 1)}/sem`],
    ])}

    <h2 class="section-title">Sesiones</h2>
    <div class="rows">
      ${[...dates].reverse().slice(0, 30).map((d) => {
        const day = days[d];
        const detail = day.sets.map((s) => `${s.v}${s.kg ? `<span class="muted"> +${num(s.kg, s.kg % 1 ? 1 : 0)} kg</span>` : ""}`).join(" · ");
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
$("#back").addEventListener("click", () => {
  if (history.state?.ex) history.back();
  else { pgDetail = null; viewProgreso(); }
});
window.addEventListener("popstate", () => {
  if (currentView === "progreso" && pgDetail) { pgDetail = null; viewProgreso(); }
});


const VIEWS = { hoy: viewHoy, entrenar: viewEntrenar, carreras: viewCarreras, progreso: viewProgreso };

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
