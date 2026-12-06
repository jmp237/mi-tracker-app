import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { Chart, registerables } from "https://cdn.jsdelivr.net/npm/chart.js@4.4.7/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

Chart.register(...registerables);
const db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

// =====================================================================
// Utilidades
// =====================================================================
const $ = (sel, root = document) => root.querySelector(sel);
const icon = (name) => `<svg class="i"><use href="#i-${name}"/></svg>`;
const cardTitle = (title, extra = "") => `<div class="card-title"><h3>${title}</h3>${extra}</div>`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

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
function niceDate(iso) {
  return new Date(iso + "T12:00:00").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });
}
function pace(seconds, meters) {
  if (!seconds || !meters) return "–";
  const s = seconds / (meters / 1000);
  return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
}
function hm(seconds) {
  if (!seconds) return "–";
  const h = Math.floor(seconds / 3600), m = Math.round((seconds % 3600) / 60);
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m} min`;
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

// Estilo común de las gráficas: una sola serie, rejilla discreta
const css = getComputedStyle(document.documentElement);
const ACCENT = css.getPropertyValue("--accent").trim();
const MUTED = css.getPropertyValue("--muted").trim();
const LINE = css.getPropertyValue("--line").trim();
Chart.defaults.color = MUTED;
Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
const charts = {};
function drawChart(id, config) {
  charts[id]?.destroy();
  const canvas = document.getElementById(id);
  if (canvas) charts[id] = new Chart(canvas, config);
}
function baseOptions(yTitle) {
  return {
    responsive: true, maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 6 } },
      y: { beginAtZero: true, grid: { color: LINE }, border: { display: false }, title: { display: !!yTitle, text: yTitle } },
    },
  };
}

// =====================================================================
// Sesión (login)
// =====================================================================
async function showApp(session) {
  $("#login").classList.toggle("hidden", !!session);
  $("#main").classList.toggle("hidden", !session);
  $("#today-label").textContent = new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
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
// Navegación por pestañas
// =====================================================================
const TITLES = { hoy: "Hoy", entrenar: "Entrenar", carreras: "Carreras", progreso: "Progreso" };
let currentView = "hoy";

document.querySelectorAll(".tabbar button").forEach((b) =>
  b.addEventListener("click", () => openView(b.dataset.view))
);

async function openView(name) {
  currentView = name;
  document.querySelectorAll(".tabbar button").forEach((b) => b.classList.toggle("active", b.dataset.view === name));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("hidden", v.id !== "view-" + name));
  $("#view-title").textContent = TITLES[name];
  window.scrollTo(0, 0);
  try {
    await VIEWS[name]();
  } catch (err) {
    console.error(err);
  }
}

// =====================================================================
// Ejercicios (se cargan una vez)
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
function exerciseOptions(selected = "") {
  const groups = {};
  for (const e of exercises) (groups[e.family || "otros"] ??= []).push(e);
  const fams = [...FAMILY_ORDER.filter((f) => groups[f]), ...Object.keys(groups).filter((f) => !FAMILY_ORDER.includes(f))];
  return fams.map((f) =>
    `<optgroup label="${esc(f[0].toUpperCase() + f.slice(1))}">` +
    groups[f].map((e) => `<option value="${e.id}" ${String(e.id) === String(selected) ? "selected" : ""}>${esc(e.name)}${e.is_isometric ? " (seg)" : ""}</option>`).join("") +
    `</optgroup>`
  ).join("");
}

// =====================================================================
// VISTA: HOY
// =====================================================================
const CHECKIN_FIELDS = [
  { key: "energy", label: "Energía", lo: "agotado", hi: "a tope", positive: true },
  { key: "soreness", label: "Agujetas", lo: "nada", hi: "muchas", positive: false },
  { key: "stress", label: "Estrés", lo: "tranquilo", hi: "mucho", positive: false },
  { key: "sleep_quality", label: "Sueño", lo: "fatal", hi: "genial", positive: true },
];
let checkin = {};
let editingCheckin = false;

// 1..5 → clase de color (c1 rojo … c5 verde) según si "más" es bueno o malo
const goodness = (f, n) => (f.positive ? n : 6 - n);
const colorOf = (score) => (score >= 15 ? "var(--good)" : score >= 10 ? "var(--ok)" : "var(--bad)");

function readiness(c) {
  if (!c.energy || !c.soreness || !c.stress || !c.sleep_quality) return null;
  const score = c.energy + (6 - c.soreness) + (6 - c.stress) + c.sleep_quality; // 4..20
  if (score >= 15) return { title: "Día para apretar", txt: "Estás fresco: buen momento para series duras o un rodaje con calidad.", score };
  if (score >= 10) return { title: "Entreno normal", txt: "Entrena según lo previsto, sin buscar récords.", score };
  return { title: "Día suave", txt: "Prioriza recuperar: movilidad, rodaje muy suave o descanso.", score };
}

function ringHtml(r) {
  const R = 44, C = 2 * Math.PI * R;
  const pct = r ? (r.score - 4) / 16 : 0;
  return `
    <div class="ring">
      <svg viewBox="0 0 104 104">
        <circle class="track" cx="52" cy="52" r="${R}" fill="none" stroke-width="10"/>
        <circle class="val" cx="52" cy="52" r="${R}" fill="none" stroke-width="10"
          stroke="${r ? colorOf(r.score) : "transparent"}" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/>
      </svg>
      <div class="center"><div><b>${r ? Math.round(pct * 100) : "–"}</b><br><span>${r ? "preparación" : "sin datos"}</span></div></div>
    </div>`;
}

async function viewHoy() {
  const el = $("#view-hoy");
  const today = localISO();
  const monday = mondayOf(today);

  const [ck, gd, runs, wos] = await Promise.all([
    db.from("daily_checkin").select("*").eq("date", today).maybeSingle(),
    db.from("garmin_daily").select("*").eq("date", today).maybeSingle(),
    db.from("garmin_activities").select("*").ilike("type", "%running%").gte("date", monday).order("start_time", { ascending: false }),
    db.from("workouts").select("id,date").gte("date", monday),
  ]);
  [ck, gd, runs, wos].forEach((r) => check(r.error));

  checkin = ck.data ? { ...ck.data } : { date: today };
  const done = !!ck.data && !editingCheckin;
  const g = gd.data || {};
  const weekKm = (runs.data || []).reduce((s, r) => s + (r.distance_m || 0), 0) / 1000;
  const lastRun = (runs.data || [])[0];
  const r = readiness(checkin);

  const checkinForm = `
    ${CHECKIN_FIELDS.map((f) => `
      <div class="scale-row">
        <div class="label"><b>${f.label}</b><span>1 ${f.lo} · 5 ${f.hi}</span></div>
        <div class="scale" data-key="${f.key}">
          ${[1, 2, 3, 4, 5].map((n) => `<button data-n="${n}" class="c${goodness(f, n)} ${checkin[f.key] === n ? "sel" : ""}">${n}</button>`).join("")}
        </div>
      </div>`).join("")}
    <div class="inline-field">
      <label for="ck-sleep">Horas dormidas</label>
      <input id="ck-sleep" type="number" step="0.25" min="0" max="16" inputmode="decimal" placeholder="7.5"
        value="${checkin.sleep_hours ?? (g.sleep_seconds ? (g.sleep_seconds / 3600).toFixed(1) : "")}">
    </div>
    <textarea id="ck-notes" placeholder="¿Algo que destacar? (opcional)">${esc(checkin.notes || "")}</textarea>
    <button id="ck-save" class="btn primary full" style="margin-top:12px">Guardar check-in</button>`;

  const checkinSummary = `
    <div class="chips">
      ${CHECKIN_FIELDS.map((f) => `<span class="chip">${f.label}<b>${checkin[f.key] ?? "–"}</b></span>`).join("")}
      ${checkin.sleep_hours ? `<span class="chip">Dormido<b>${checkin.sleep_hours} h</b></span>` : ""}
    </div>
    ${checkin.notes ? `<p class="muted" style="margin-top:10px;font-size:14px">📝 ${esc(checkin.notes)}</p>` : ""}`;

  el.innerHTML = `
    <div class="card">
      <div class="ready">
        ${ringHtml(r)}
        <div>
          <h4>${r ? r.title : "¿Cómo estás hoy?"}</h4>
          <p>${r ? r.txt : "Rellena el check-in (15 segundos) y te digo si toca apretar o recuperar."}</p>
        </div>
      </div>
    </div>

    <div class="card">
      ${cardTitle("Check-in", done ? `<button id="ck-edit" class="btn ghost small">Editar</button>` : "")}
      ${done ? checkinSummary : checkinForm}
    </div>

    <div class="card">
      ${cardTitle("Anoche", `<span class="pill">Garmin</span>`)}
      ${g.sleep_seconds ? `
        <div class="stats">
          <div class="stat"><div class="v">${(g.sleep_seconds / 3600).toFixed(1)}<small>h</small></div><div class="l">Sueño</div></div>
          <div class="stat"><div class="v">${g.sleep_score ?? "–"}</div><div class="l">Puntuación</div></div>
          <div class="stat"><div class="v">${g.hrv_last_night ?? "–"}<small>ms</small></div><div class="l">HRV</div></div>
          <div class="stat"><div class="v">${g.resting_hr ?? "–"}<small>ppm</small></div><div class="l">Pulso reposo</div></div>
          <div class="stat"><div class="v">${g.body_battery_high ?? "–"}</div><div class="l">Body Battery</div></div>
          <div class="stat"><div class="v">${g.deep_sleep_seconds ? (g.deep_sleep_seconds / 3600).toFixed(1) : "–"}<small>h</small></div><div class="l">Profundo</div></div>
        </div>`
        : `<div class="empty"><span class="big">🌙</span>Duerme con el reloj y mañana a las 7:30 verás aquí tu sueño, HRV y pulso en reposo.</div>`}
    </div>

    <div class="card">
      ${cardTitle("Esta semana")}
      <div class="stats">
        <div class="stat"><div class="v">${weekKm.toFixed(1)}<small>km</small></div><div class="l">corridos</div></div>
        <div class="stat"><div class="v">${(runs.data || []).length}</div><div class="l">carreras</div></div>
        <div class="stat"><div class="v">${(wos.data || []).length}</div><div class="l">calistenia</div></div>
      </div>
      ${lastRun ? `<div class="row" style="margin-top:10px">
        <div class="badge">${icon("run")}</div>
        <div class="main"><div class="t">Última carrera</div><div class="s">${niceDate(lastRun.date)}</div></div>
        <div class="r"><div class="t">${(lastRun.distance_m / 1000).toFixed(2)} km</div><div class="s">${pace(lastRun.duration_s, lastRun.distance_m)} /km · ${lastRun.avg_hr ?? "–"} ppm</div></div>
      </div>` : ""}
    </div>`;

  $("#ck-edit")?.addEventListener("click", () => { editingCheckin = true; viewHoy(); });

  el.querySelectorAll(".scale").forEach((sc) =>
    sc.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      checkin[sc.dataset.key] = Number(b.dataset.n);
      sc.querySelectorAll("button").forEach((x) => x.classList.toggle("sel", x === b));
    })
  );
  $("#ck-save")?.addEventListener("click", async () => {
    const missing = CHECKIN_FIELDS.filter((f) => !checkin[f.key]).map((f) => f.label);
    if (missing.length) return toast("Falta: " + missing.join(", "));
    const sleep = $("#ck-sleep").value;
    const row = {
      date: today,
      energy: checkin.energy, soreness: checkin.soreness,
      stress: checkin.stress, sleep_quality: checkin.sleep_quality,
      sleep_hours: sleep === "" ? null : Number(sleep),
      notes: $("#ck-notes").value.trim() || null,
    };
    const { error } = await db.from("daily_checkin").upsert(row, { onConflict: "date" });
    check(error);
    editingCheckin = false;
    toast("Check-in guardado ✓");
    viewHoy();
  });
}

// =====================================================================
// VISTA: ENTRENAR
// =====================================================================
const DRAFT_KEY = "mi-tracker-draft";
const newDraft = () => ({ date: localISO(), blocks: [], rpe: "", notes: "" });
let draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null") || newDraft();
const saveDraft = () => localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));

function setRowsHtml(block, bi) {
  const ex = exById(block.exercise_id);
  const iso = ex?.is_isometric;
  return `
    <div class="set-row set-head"><span>#</span><span>${iso ? "Seg" : "Reps"}</span><span>Lastre kg</span><span>RPE</span><span></span></div>
    ${block.sets.map((s, si) => `
      <div class="set-row">
        <span class="n">${si + 1}</span>
        <input type="number" inputmode="numeric" min="0" data-b="${bi}" data-s="${si}" data-f="${iso ? "seconds" : "reps"}" value="${esc(iso ? s.seconds : s.reps)}">
        <input type="number" inputmode="decimal" step="0.5" data-b="${bi}" data-s="${si}" data-f="kg" value="${esc(s.kg)}" placeholder="0">
        <input type="number" inputmode="numeric" min="1" max="10" data-b="${bi}" data-s="${si}" data-f="rpe" value="${esc(s.rpe)}">
        <button class="x" data-act="del-set" data-b="${bi}" data-s="${si}" aria-label="Borrar serie">✕</button>
      </div>`).join("")}`;
}

async function viewEntrenar() {
  await loadExercises();
  const el = $("#view-entrenar");

  const { data: history, error } = await db
    .from("workouts")
    .select("id,date,rpe,notes,workout_sets(exercise_id,set_number,reps,seconds,extra_weight_kg)")
    .order("date", { ascending: false })
    .order("id", { ascending: false })
    .limit(15);
  check(error);

  el.innerHTML = `
    <div class="card" id="draft-card">
      ${cardTitle("Nuevo entreno", `<button id="wo-reset" class="btn ghost small">Descartar</button>`)}
      <div class="stack">
        <input type="date" id="wo-date" value="${draft.date}">
        <div id="blocks" class="stack"></div>
        <select id="add-ex" class="btn dashed" style="text-align:center"><option value="">＋ Añadir ejercicio</option>${exerciseOptions()}</select>
        <div id="wo-finish" class="stack ${draft.blocks.length ? "" : "hidden"}">
          <select id="wo-rpe">
            <option value="">Esfuerzo de la sesión (RPE 1-10)</option>
            ${[...Array(10)].map((_, i) => `<option value="${i + 1}" ${String(draft.rpe) === String(i + 1) ? "selected" : ""}>RPE ${i + 1}</option>`).join("")}
          </select>
          <textarea id="wo-notes" placeholder="Notas (opcional)">${esc(draft.notes)}</textarea>
          <button id="wo-save" class="btn primary full">Guardar entreno</button>
        </div>
      </div>
    </div>

    <div class="card">
      ${cardTitle("Historial", (history || []).length ? `<span class="pill">últimos ${history.length}</span>` : "")}
      <div class="list">
        ${(history || []).length ? history.map(workoutRowHtml).join("") : `<div class="empty"><span class="big">💪</span>Tus entrenos de calistenia aparecerán aquí.</div>`}
      </div>
    </div>

    <div class="card">
      ${cardTitle("Crear ejercicio")}
      <div class="stack">
        <input id="nx-name" placeholder="Nombre (p. ej. Flexiones con palmada)">
        <div class="grid-2">
          <select id="nx-family">${FAMILY_ORDER.map((f) => `<option value="${f}">${f[0].toUpperCase() + f.slice(1)}</option>`).join("")}</select>
          <label class="row" style="padding:0 14px"><span class="s">Isométrico</span><input id="nx-iso" type="checkbox"></label>
        </div>
        <button id="nx-save" class="btn full">Crear ejercicio</button>
      </div>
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
    if (!draft.blocks.length || confirm("¿Descartar el entreno en curso?")) {
      draft = newDraft(); saveDraft(); viewEntrenar();
    }
  });
  $("#wo-save").addEventListener("click", saveWorkout);
  $("#nx-save").addEventListener("click", createExercise);

  el.querySelector(".list").addEventListener("click", async (e) => {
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
  wrap.innerHTML = draft.blocks.length
    ? draft.blocks.map((b, bi) => `
      <div class="exercise-block">
        <div class="head"><b>${esc(exById(b.exercise_id)?.name || "¿?")}<span class="fam">${esc(exById(b.exercise_id)?.family || "")}</span></b>
          <button class="btn ghost small" data-act="del-block" data-b="${bi}">Quitar</button></div>
        ${setRowsHtml(b, bi)}
        <button class="btn small" data-act="add-set" data-b="${bi}">＋ Serie</button>
      </div>`).join("")
    : `<div class="empty"><span class="big">🏋️</span>Empieza añadiendo un ejercicio.<br>Se guarda solo mientras entrenas.</div>`;
  $("#wo-finish")?.classList.toggle("hidden", !draft.blocks.length);
  $("#wo-reset")?.classList.toggle("hidden", !draft.blocks.length);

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
    return `${esc(ex?.name || "¿?")}: ${vals.join(" · ")}`;
  });
  return `
    <div class="row" style="align-items:flex-start">
      <div class="badge">${icon("dumbbell")}</div>
      <div class="main">
        <div class="t" style="text-transform:capitalize">${niceDate(w.date)}${w.rpe ? ` <span class="muted" style="font-weight:500">· RPE ${w.rpe}</span>` : ""}</div>
        <div class="s" style="margin-top:2px">${lines.join("<br>") || "Sin series"}</div>
        ${w.notes ? `<div class="s" style="margin-top:4px">📝 ${esc(w.notes)}</div>` : ""}
      </div>
      <button class="icon-btn" style="background:none" data-del-wo="${w.id}" aria-label="Borrar entreno">${icon("trash")}</button>
    </div>`;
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
        extra_weight_kg: s.kg === "" ? 0 : Number(s.kg),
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
// VISTA: CARRERAS
// =====================================================================
async function viewCarreras() {
  const el = $("#view-carreras");
  const today = localISO();
  const since = addDays(mondayOf(today), -7 * 11); // 12 semanas
  const { data: runs, error } = await db.from("garmin_activities")
    .select("activity_id,date,name,distance_m,duration_s,avg_hr,aerobic_te,avg_cadence,elevation_gain_m")
    .ilike("type", "%running%")
    .gte("date", addDays(today, -365))
    .order("start_time", { ascending: false });
  check(error);

  // km por semana (últimas 12)
  const weeks = [];
  for (let w = since; w <= today; w = addDays(w, 7)) weeks.push(w);
  const kmByWeek = Object.fromEntries(weeks.map((w) => [w, 0]));
  for (const r of runs) {
    const m = mondayOf(r.date);
    if (m in kmByWeek) kmByWeek[m] += (r.distance_m || 0) / 1000;
  }

  const last30 = runs.filter((r) => r.date >= addDays(today, -30));
  const km30 = last30.reduce((s, r) => s + (r.distance_m || 0), 0);
  const sec30 = last30.reduce((s, r) => s + (r.duration_s || 0), 0);

  el.innerHTML = `
    <div class="card">
      ${cardTitle("Últimos 30 días")}
      <div class="hero-num">${(km30 / 1000).toFixed(0)}<small>km</small></div>
      <div class="stats" style="margin-top:14px">
        <div class="stat"><div class="v">${last30.length}</div><div class="l">carreras</div></div>
        <div class="stat"><div class="v">${pace(sec30, km30)}</div><div class="l">ritmo medio /km</div></div>
        <div class="stat"><div class="v">${hm(sec30).replace(" ", "")}</div><div class="l">en total</div></div>
      </div>
    </div>
    <div class="card">
      ${cardTitle("Km por semana", `<span class="pill">12 semanas</span>`)}
      <div class="chart-box"><canvas id="ch-weekly"></canvas></div>
    </div>
    <div class="card">
      ${cardTitle("Carreras recientes")}
      <div class="list">
        ${runs.slice(0, 25).map((r) => `
          <div class="row">
            <div class="badge">${icon("run")}</div>
            <div class="main"><div class="t">${(r.distance_m / 1000).toFixed(2)} km</div>
              <div class="s" style="text-transform:capitalize">${niceDate(r.date)} · ${hm(r.duration_s)}</div></div>
            <div class="r"><div class="t">${pace(r.duration_s, r.distance_m)}<span class="s"> /km</span></div>
              <div class="s">${r.avg_hr ?? "–"} ppm${r.aerobic_te ? ` · TE ${Number(r.aerobic_te).toFixed(1)}` : ""}</div></div>
          </div>`).join("") || `<div class="empty">Sin carreras todavía.</div>`}
      </div>
    </div>`;

  drawChart("ch-weekly", {
    type: "bar",
    data: {
      labels: weeks.map((w) => new Date(w + "T12:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "short" })),
      datasets: [{ label: "km", data: weeks.map((w) => +kmByWeek[w].toFixed(1)), backgroundColor: ACCENT, borderRadius: 4, maxBarThickness: 18 }],
    },
    options: { ...baseOptions("km"), plugins: { legend: { display: false }, tooltip: { callbacks: { title: (i) => "Semana del " + i[0].label, label: (i) => ` ${i.raw} km` } } } },
  });
}

// =====================================================================
// VISTA: PROGRESO (calistenia)
// =====================================================================
let progressExercise = null;
async function viewProgreso() {
  await loadExercises();
  const el = $("#view-progreso");
  const { data: used, error } = await db.from("workout_sets").select("exercise_id");
  check(error);
  const ids = [...new Set((used || []).map((s) => s.exercise_id))];
  const options = exercises.filter((e) => ids.includes(e.id));

  if (!options.length) {
    el.innerHTML = `<div class="card"><div class="empty"><span class="big">📈</span>Cuando registres entrenos de calistenia, aquí verás cómo mejoras en cada ejercicio: récords, lastre y evolución.</div></div>`;
    return;
  }
  if (!options.some((e) => e.id === progressExercise)) progressExercise = options[0].id;

  el.innerHTML = `
    <div class="card">
      <select id="pg-ex">${options.map((e) => `<option value="${e.id}" ${e.id === progressExercise ? "selected" : ""}>${esc(e.name)}</option>`).join("")}</select>
      <div class="stats" id="pg-stats" style="margin-top:12px"></div>
    </div>
    <div class="card">
      <div class="card-title"><h3 id="pg-title">Mejor serie por sesión</h3></div>
      <div class="chart-box"><canvas id="ch-progress"></canvas></div>
    </div>`;
  $("#pg-ex").addEventListener("change", (e) => { progressExercise = Number(e.target.value); drawProgress(); });
  drawProgress();
}

async function drawProgress() {
  const ex = exById(progressExercise);
  const field = ex.is_isometric ? "seconds" : "reps";
  const unit = ex.is_isometric ? "seg" : "reps";
  const { data, error } = await db.from("workout_sets")
    .select("reps,seconds,extra_weight_kg,workouts!inner(date)")
    .eq("exercise_id", progressExercise);
  check(error);

  const byDate = {};
  for (const s of data) {
    const d = s.workouts.date;
    const v = s[field] || 0;
    const day = (byDate[d] ??= { best: 0, total: 0, kg: 0 });
    day.best = Math.max(day.best, v);
    day.total += v;
    day.kg = Math.max(day.kg, s.extra_weight_kg || 0);
  }
  const dates = Object.keys(byDate).sort();
  const best = Math.max(...dates.map((d) => byDate[d].best));
  const maxKg = Math.max(...dates.map((d) => byDate[d].kg));

  $("#pg-title").textContent = `Mejor serie por sesión (${unit})`;
  $("#pg-stats").innerHTML = `
    <div class="stat"><div class="v">${best}</div><div class="l">récord (${unit})</div></div>
    <div class="stat"><div class="v">${dates.length}</div><div class="l">sesiones</div></div>
    <div class="stat"><div class="v">${maxKg ? maxKg + " kg" : "–"}</div><div class="l">máx. lastre</div></div>`;

  drawChart("ch-progress", {
    type: "line",
    data: {
      labels: dates.map(niceDate),
      datasets: [{ label: unit, data: dates.map((d) => byDate[d].best), borderColor: ACCENT, backgroundColor: ACCENT, borderWidth: 2, pointRadius: 4, pointHoverRadius: 6, tension: 0.25 }],
    },
    options: { ...baseOptions(unit), plugins: { legend: { display: false }, tooltip: { callbacks: { label: (i) => ` ${i.raw} ${unit} (total sesión: ${byDate[dates[i.dataIndex]].total})` } } } },
  });
}

const VIEWS = { hoy: viewHoy, entrenar: viewEntrenar, carreras: viewCarreras, progreso: viewProgreso };

// =====================================================================
// Instalar como app (service worker)
// =====================================================================
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
