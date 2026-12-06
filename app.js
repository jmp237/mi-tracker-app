import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { Chart, registerables } from "https://cdn.jsdelivr.net/npm/chart.js@4.4.7/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

Chart.register(...registerables);
const db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

// =====================================================================
// Utilidades
// =====================================================================
const $ = (sel, root = document) => root.querySelector(sel);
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
  { key: "energy", label: "Energía", lo: "agotado", hi: "a tope" },
  { key: "soreness", label: "Agujetas / dolor", lo: "nada", hi: "muchas" },
  { key: "stress", label: "Estrés", lo: "tranquilo", hi: "mucho" },
  { key: "sleep_quality", label: "Cómo has dormido", lo: "fatal", hi: "genial" },
];
let checkin = {};

function readiness(c) {
  if (!c.energy || !c.soreness || !c.stress || !c.sleep_quality) return null;
  const score = c.energy + (6 - c.soreness) + (6 - c.stress) + c.sleep_quality; // 4..20
  if (score >= 15) return { txt: "Buen día para apretar 💥", score };
  if (score >= 10) return { txt: "Entreno normal 👍", score };
  return { txt: "Mejor un día suave o descanso 🧘", score };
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
  const g = gd.data || {};
  const weekKm = (runs.data || []).reduce((s, r) => s + (r.distance_m || 0), 0) / 1000;
  const lastRun = (runs.data || [])[0];
  const r = readiness(checkin);

  el.innerHTML = `
    <div class="card">
      <h3>Check-in de hoy</h3>
      ${CHECKIN_FIELDS.map((f) => `
        <div class="scale-row">
          <div class="label"><span>${f.label}</span><span class="muted">1 ${f.lo} · 5 ${f.hi}</span></div>
          <div class="scale" data-key="${f.key}">
            ${[1, 2, 3, 4, 5].map((n) => `<button data-n="${n}" class="${checkin[f.key] === n ? "sel" : ""}">${n}</button>`).join("")}
          </div>
        </div>`).join("")}
      <div class="grid-2" style="margin-bottom:10px">
        <label class="muted" style="align-self:center">Horas dormidas</label>
        <input id="ck-sleep" type="number" step="0.25" min="0" max="16" inputmode="decimal"
          value="${checkin.sleep_hours ?? (g.sleep_seconds ? (g.sleep_seconds / 3600).toFixed(2) : "")}">
      </div>
      <textarea id="ck-notes" placeholder="Notas (opcional)">${esc(checkin.notes || "")}</textarea>
      <button id="ck-save" class="btn primary full" style="margin-top:10px">${ck.data ? "Actualizar" : "Guardar"} check-in</button>
      ${r ? `<p style="margin:12px 0 0;text-align:center"><b>${r.txt}</b> <span class="muted">(${r.score}/20)</span></p>` : ""}
    </div>

    <div class="card">
      <h3>Anoche (Garmin)</h3>
      ${g.sleep_seconds ? `
        <div class="stats">
          <div class="stat"><div class="v">${hm(g.sleep_seconds)}</div><div class="l">Sueño</div></div>
          <div class="stat"><div class="v">${g.sleep_score ?? "–"}</div><div class="l">Puntuación</div></div>
          <div class="stat"><div class="v">${g.hrv_last_night ?? "–"}</div><div class="l">HRV (ms)</div></div>
          <div class="stat"><div class="v">${g.resting_hr ?? "–"}</div><div class="l">Pulso reposo</div></div>
          <div class="stat"><div class="v">${g.body_battery_high ?? "–"}</div><div class="l">Body Battery</div></div>
          <div class="stat"><div class="v">${hm(g.deep_sleep_seconds)}</div><div class="l">Profundo</div></div>
        </div>` : `<p class="empty">Sin datos de sueño todavía. Se actualizan cada mañana a las 7:30 (si dormiste con el reloj).</p>`}
    </div>

    <div class="card">
      <h3>Esta semana</h3>
      <div class="stats">
        <div class="stat"><div class="v">${weekKm.toFixed(1)}</div><div class="l">km corridos</div></div>
        <div class="stat"><div class="v">${(runs.data || []).length}</div><div class="l">carreras</div></div>
        <div class="stat"><div class="v">${(wos.data || []).length}</div><div class="l">calistenia</div></div>
      </div>
      ${lastRun ? `<div class="row" style="margin-top:10px">
        <div><div class="t">Última carrera</div><div class="s">${niceDate(lastRun.date)}</div></div>
        <div class="r"><div class="t">${(lastRun.distance_m / 1000).toFixed(2)} km</div><div class="s">${pace(lastRun.duration_s, lastRun.distance_m)} /km · ${lastRun.avg_hr ?? "–"} ppm</div></div>
      </div>` : ""}
    </div>`;

  el.querySelectorAll(".scale").forEach((sc) =>
    sc.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      checkin[sc.dataset.key] = Number(b.dataset.n);
      sc.querySelectorAll("button").forEach((x) => x.classList.toggle("sel", x === b));
    })
  );
  $("#ck-save").addEventListener("click", async () => {
    const sleep = $("#ck-sleep").value;
    const row = {
      date: today,
      energy: checkin.energy ?? null, soreness: checkin.soreness ?? null,
      stress: checkin.stress ?? null, sleep_quality: checkin.sleep_quality ?? null,
      sleep_hours: sleep === "" ? null : Number(sleep),
      notes: $("#ck-notes").value.trim() || null,
    };
    const { error } = await db.from("daily_checkin").upsert(row, { onConflict: "date" });
    check(error);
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
        <button class="btn ghost small" data-act="del-set" data-b="${bi}" data-s="${si}">✕</button>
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
      <h3>Nuevo entreno</h3>
      <input type="date" id="wo-date" value="${draft.date}">
      <div id="blocks" style="display:grid;gap:10px;margin:12px 0"></div>
      <select id="add-ex"><option value="">➕ Añadir ejercicio…</option>${exerciseOptions()}</select>
      <div class="grid-2" style="margin-top:12px">
        <select id="wo-rpe">
          <option value="">Esfuerzo sesión (RPE)</option>
          ${[...Array(10)].map((_, i) => `<option value="${i + 1}" ${String(draft.rpe) === String(i + 1) ? "selected" : ""}>RPE ${i + 1}</option>`).join("")}
        </select>
        <button id="wo-reset" class="btn danger">Descartar</button>
      </div>
      <textarea id="wo-notes" placeholder="Notas (opcional)" style="margin-top:8px">${esc(draft.notes)}</textarea>
      <button id="wo-save" class="btn primary full" style="margin-top:10px">Guardar entreno</button>
    </div>

    <div class="card">
      <h3>Historial</h3>
      <div class="list">
        ${(history || []).length ? history.map(workoutRowHtml).join("") : `<p class="empty">Aún no has registrado entrenos.</p>`}
      </div>
    </div>

    <div class="card">
      <h3>Crear ejercicio nuevo</h3>
      <input id="nx-name" placeholder="Nombre (p. ej. Flexiones con palmada)">
      <div class="grid-2" style="margin-top:8px">
        <select id="nx-family">${FAMILY_ORDER.map((f) => `<option>${f}</option>`).join("")}</select>
        <label class="row" style="padding:8px 12px"><span>Isométrico</span><input id="nx-iso" type="checkbox" style="width:auto"></label>
      </div>
      <button id="nx-save" class="btn full" style="margin-top:8px">Crear ejercicio</button>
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
        <div class="head"><b>${esc(exById(b.exercise_id)?.name || "¿?")}</b>
          <button class="btn ghost small" data-act="del-block" data-b="${bi}">Quitar</button></div>
        ${setRowsHtml(b, bi)}
        <button class="btn small" data-act="add-set" data-b="${bi}">+ Serie</button>
      </div>`).join("")
    : `<p class="empty">Añade el primer ejercicio 👇</p>`;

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
      <div>
        <div class="t">${niceDate(w.date)}${w.rpe ? ` <span class="muted">· RPE ${w.rpe}</span>` : ""}</div>
        <div class="s">${lines.join("<br>") || "Sin series"}</div>
        ${w.notes ? `<div class="s" style="margin-top:4px">📝 ${esc(w.notes)}</div>` : ""}
      </div>
      <button class="btn ghost small" data-del-wo="${w.id}">🗑</button>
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
      <h3>Últimos 30 días</h3>
      <div class="stats">
        <div class="stat"><div class="v">${(km30 / 1000).toFixed(0)}</div><div class="l">km</div></div>
        <div class="stat"><div class="v">${last30.length}</div><div class="l">carreras</div></div>
        <div class="stat"><div class="v">${pace(sec30, km30)}</div><div class="l">ritmo medio</div></div>
      </div>
    </div>
    <div class="card">
      <h3>Km por semana</h3>
      <div class="chart-box"><canvas id="ch-weekly"></canvas></div>
    </div>
    <div class="card">
      <h3>Carreras recientes</h3>
      <div class="list">
        ${runs.slice(0, 25).map((r) => `
          <div class="row">
            <div><div class="t">${(r.distance_m / 1000).toFixed(2)} km</div>
              <div class="s">${niceDate(r.date)} · ${hm(r.duration_s)}</div></div>
            <div class="r"><div class="t">${pace(r.duration_s, r.distance_m)} /km</div>
              <div class="s">${r.avg_hr ?? "–"} ppm${r.aerobic_te ? ` · TE ${Number(r.aerobic_te).toFixed(1)}` : ""}</div></div>
          </div>`).join("") || `<p class="empty">Sin carreras todavía.</p>`}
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
    el.innerHTML = `<div class="card"><p class="empty">Cuando registres entrenos de calistenia aquí verás cómo progresas en cada ejercicio.</p></div>`;
    return;
  }
  if (!options.some((e) => e.id === progressExercise)) progressExercise = options[0].id;

  el.innerHTML = `
    <div class="card">
      <select id="pg-ex">${options.map((e) => `<option value="${e.id}" ${e.id === progressExercise ? "selected" : ""}>${esc(e.name)}</option>`).join("")}</select>
      <div class="stats" id="pg-stats" style="margin-top:12px"></div>
    </div>
    <div class="card">
      <h3 id="pg-title">Mejor serie por sesión</h3>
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
