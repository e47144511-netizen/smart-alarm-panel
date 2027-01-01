import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.4.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js";
import { getFirestore, collection, doc, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, limit, serverTimestamp, writeBatch } from "https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js";

const $ = id => document.getElementById(id);
const statusBox = $("status-message");
const say = msg => { statusBox.textContent = msg; };
const configured = !firebaseConfig.apiKey.startsWith("REPLACE_");
let auth, db, tasks = [], logs = [], settings = {}, chatMessages = [], notes = [], commands = [], unsubscribers = [];

if (!configured) {
  $("connection-status").textContent = "پیکربندی Firebase هنوز وارد نشده است.";
  say("فایل firebase-config.js باید با مشخصات پروژه Firebase پر شود.");
} else {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  onAuthStateChanged(auth, user => {
    unsubscribers.forEach(fn => fn()); unsubscribers = [];
    $("login-section").hidden = !!user;
    $("app-section").hidden = !user;
    $("connection-status").textContent = user ? `وارد شده: ${user.email}` : "وارد نشده‌اید.";
    if (user) startListeners();
  });
}

$("login-form").addEventListener("submit", async e => {
  e.preventDefault();
  if (!configured) return say("ابتدا firebase-config.js را پر کنید.");
  try { await signInWithEmailAndPassword(auth, $("login-email").value.trim(), $("login-password").value); say("ورود موفق بود."); }
  catch (err) { say("ورود ناموفق: " + err.message); }
});
$("logout-button").addEventListener("click", () => signOut(auth));

function startListeners() {
  unsubscribers.push(onSnapshot(query(collection(db, "tasks"), orderBy("scheduledAt", "asc")), snap => {
    tasks = snap.docs.map(d => ({ id: d.id, ...d.data() })); renderTasks();
  }, err => say("خطای خواندن tasks: " + err.message)));
  unsubscribers.push(onSnapshot(query(collection(db, "logs"), orderBy("timestamp", "desc"), limit(100)), snap => {
    logs = snap.docs.map(d => ({ id: d.id, ...d.data() })); renderLogs();
  }, err => say("خطای خواندن logs: " + err.message)));
  unsubscribers.push(onSnapshot(doc(db, "settings", "global"), snap => {
    settings = snap.exists() ? snap.data() : {}; renderSettings();
  }, err => say("خطای خواندن settings: " + err.message)));
  unsubscribers.push(onSnapshot(query(collection(db, "chatMessages"), orderBy("createdAtMs", "desc"), limit(100)), snap => {
    chatMessages = snap.docs.map(d => ({ id: d.id, ...d.data() })); renderChat();
  }, err => say("خطای خواندن chatMessages: " + err.message)));
  unsubscribers.push(onSnapshot(query(collection(db, "notes"), orderBy("createdAtMs", "desc"), limit(100)), snap => {
    notes = snap.docs.map(d => ({ id: d.id, ...d.data() })); renderNotes();
  }, err => say("خطای خواندن notes: " + err.message)));
  unsubscribers.push(onSnapshot(query(collection(db, "commands"), orderBy("createdAtMs", "desc"), limit(100)), snap => {
    commands = snap.docs.map(d => ({ id: d.id, ...d.data() })); renderCommands();
  }, err => say("خطای خواندن commands: " + err.message)));
}

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt = v => {
  if (!v) return "—";
  const d = typeof v.toDate === "function" ? v.toDate() : new Date(v);
  return isNaN(d) ? String(v) : d.toLocaleString("fa-IR");
};
function renderTasks() {
  const filter = $("status-filter").value;
  const shown = tasks.filter(t => filter === "all" || t.status === filter);
  $("task-list").innerHTML = shown.length ? shown.map(t => `
    <article class="task" data-task-id="${esc(t.id)}" aria-label="برنامه ${esc(t.title)}">
      <strong>${esc(t.title)}</strong>
      <div>${esc(t.description || "")}</div>
      <div class="meta">${esc(fmt(t.scheduledAt))}<br>
      <span class="badge">${esc(t.status)}</span><span class="badge">${esc(t.alertType)}</span>
      <span class="badge">${esc(t.repeat)}</span><span class="badge">${esc(t.priority)}</span>
      <span class="badge">id: ${esc(t.id)}</span></div>
      <div class="row">
        <button class="small" data-action="done" data-id="${esc(t.id)}" aria-label="انجام شد ${esc(t.title)}">انجام شد</button>
        <button class="small secondary" data-action="snooze" data-id="${esc(t.id)}" aria-label="اسنوز ${esc(t.title)}">اسنوز</button>
        <button class="small secondary" data-action="cancel" data-id="${esc(t.id)}" aria-label="لغو ${esc(t.title)}">لغو</button>
        <button class="small secondary" data-action="edit" data-id="${esc(t.id)}" aria-label="ویرایش ${esc(t.title)}">ویرایش</button>
        <button class="small danger" data-action="delete" data-id="${esc(t.id)}" aria-label="حذف ${esc(t.title)}">حذف</button>
      </div>
    </article>`).join("") : "<p>برنامه‌ای نیست.</p>";
}
$("status-filter").addEventListener("change", renderTasks);
$("task-list").addEventListener("click", async e => {
  const btn = e.target.closest("button[data-action]"); if (!btn) return;
  const id = btn.dataset.id, task = tasks.find(t => t.id === id); if (!task) return;
  try {
    if (btn.dataset.action === "edit") return fillForm(task);
    if (btn.dataset.action === "delete") { await deleteDoc(doc(db, "tasks", id)); return say("برنامه حذف شد."); }
    const patch = { updatedBy: "user", updatedAt: new Date().toISOString() };
    if (btn.dataset.action === "done") patch.status = "completed";
    if (btn.dataset.action === "cancel") patch.status = "cancelled";
    if (btn.dataset.action === "snooze") {
      patch.status = "snoozed";
      patch.scheduledAt = new Date(Date.now() + Number(settings.defaultSnoozeMinutes || 10) * 60000).toISOString();
    }
    await updateDoc(doc(db, "tasks", id), patch);
    await addDoc(collection(db, "logs"), { taskId: id, event: patch.status === "completed" ? "done" : patch.status === "snoozed" ? "snoozed" : "dismissed", note: "panel", timestamp: new Date().toISOString() });
    say("برنامه به‌روز شد.");
  } catch (err) { say("خطا: " + err.message); }
});

function fillForm(t) {
  $("task-id").value = t.id; $("task-title").value = t.title || ""; $("task-description").value = t.description || "";
  const d = new Date(t.scheduledAt);
  $("task-date").value = d.toISOString().slice(0,10);
  $("task-time").value = d.toTimeString().slice(0,5);
  $("task-repeat").value = t.repeat || "none"; $("task-alert-type").value = t.alertType || "notification";
  $("task-priority").value = t.priority || "normal"; $("form-title").textContent = "ویرایش برنامه";
  $("task-title").focus();
}
function resetForm() { $("task-form").reset(); $("task-id").value = ""; $("form-title").textContent = "افزودن برنامه"; }
$("reset-form-button").addEventListener("click", resetForm);
$("task-form").addEventListener("submit", async e => {
  e.preventDefault();
  const local = new Date(`${$("task-date").value}T${$("task-time").value}:00`);
  const data = {
    title: $("task-title").value.trim(), description: $("task-description").value.trim(),
    scheduledAt: local.toISOString(), repeat: $("task-repeat").value, alertType: $("task-alert-type").value,
    priority: $("task-priority").value, status: "pending", updatedBy: "user", updatedAt: new Date().toISOString()
  };
  try {
    const id = $("task-id").value;
    if (id) await updateDoc(doc(db, "tasks", id), data); else await addDoc(collection(db, "tasks"), data);
    resetForm(); say("برنامه ذخیره شد.");
  } catch (err) { say("خطا در ذخیره: " + err.message); }
});

function cleanTask(input, updatedBy = "ai") {
  const allowed = {
    repeat: ["none","daily","weekdays","weekly"], alertType: ["notification","alarm","fake_call"],
    priority: ["low","normal","high"], status: ["pending","ringing","snoozed","completed","done","dismissed","missed","cancelled"]
  };
  if (!input.title || !input.scheduledAt || isNaN(new Date(input.scheduledAt))) throw new Error("هر تسک title و scheduledAt معتبر لازم دارد.");
  const out = {
    title: String(input.title), description: String(input.description || ""),
    scheduledAt: new Date(input.scheduledAt).toISOString(),
    repeat: allowed.repeat.includes(input.repeat) ? input.repeat : "none",
    alertType: allowed.alertType.includes(input.alertType) ? input.alertType : "notification",
    priority: allowed.priority.includes(input.priority) ? input.priority : "normal",
    status: allowed.status.includes(input.status) ? input.status : "pending",
    updatedBy, updatedAt: new Date().toISOString()
  };
  return out;
}
$("export-json-button").addEventListener("click", () => {
  $("json-output").value = JSON.stringify({ exportedAt: new Date().toISOString(), tasks, settings, chatMessages: chatMessages.slice(0,50), notes: notes.slice(0,50), commands: commands.slice(0,50), logs: logs.slice(0,50) }, null, 2);
  say("خروجی JSON آماده شد.");
});
$("apply-json-button").addEventListener("click", async () => {
  try {
    const payload = JSON.parse($("json-input").value);
    const batch = writeBatch(db);
    for (const item of payload.tasks || []) {
      const data = cleanTask(item, "ai");
      if (item.id) batch.set(doc(db, "tasks", String(item.id)), data, { merge: true });
      else batch.set(doc(collection(db, "tasks")), data);
    }
    for (const id of payload.deleteTaskIds || []) batch.delete(doc(db, "tasks", String(id)));
    if (payload.settings) batch.set(doc(db, "settings", "global"), { ...payload.settings, lastAgentCheckAt: new Date().toISOString() }, { merge: true });
    else batch.set(doc(db, "settings", "global"), { lastAgentCheckAt: new Date().toISOString() }, { merge: true });
    await batch.commit(); say("دستور JSON اعمال شد.");
  } catch (err) { say("خطای JSON: " + err.message); }
});

function renderSettings() {
  $("setting-ai-auto-adjust").checked = !!settings.aiAutoAdjust;
  $("setting-snooze").value = settings.defaultSnoozeMinutes || 10;
  $("setting-quiet-start").value = settings.quietHoursStart || "23:00";
  $("setting-quiet-end").value = settings.quietHoursEnd || "07:00";
  $("last-app-sync").textContent = fmt(settings.lastAppSyncAt);
  $("last-agent-check").textContent = fmt(settings.lastAgentCheckAt);
}
$("settings-form").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    await setDoc(doc(db, "settings", "global"), {
      aiAutoAdjust: $("setting-ai-auto-adjust").checked,
      defaultSnoozeMinutes: Number($("setting-snooze").value),
      quietHoursStart: $("setting-quiet-start").value,
      quietHoursEnd: $("setting-quiet-end").value
    }, { merge: true });
    say("تنظیمات ذخیره شد.");
  } catch (err) { say("خطا در تنظیمات: " + err.message); }
});
function renderLogs() {
  $("log-list").innerHTML = logs.length ? logs.map(l => `<div class="task"><strong>${esc(l.event)}</strong><div class="meta">${esc(fmt(l.timestamp))} — task: ${esc(l.taskId || "")}<br>${esc(l.note || "")}</div></div>`).join("") : "<p>گزارشی نیست.</p>";
}

function renderChat() {
  const shown = [...chatMessages].reverse();
  $("chat-list").innerHTML = shown.length ? shown.map(m => `<div class="task"><strong>${m.sender === "ai" ? "میوز" : "عرفان"}</strong><div>${esc(m.text || "")}</div><div class="meta">${esc(fmt(m.createdAt || m.createdAtMs))} <span class="badge">${esc(m.status || "")}</span><span class="badge">${esc(m.kind || "text")}</span><span class="badge">id: ${esc(m.id)}</span></div></div>`).join("") : "<p>پیامی نیست.</p>";
}
$("chat-form").addEventListener("submit", async e => {
  e.preventDefault();
  const text = $("chat-text").value.trim(); if (!text) return;
  try {
    const ref = doc(collection(db, "chatMessages"));
    await setDoc(ref, { id: ref.id, sender: "ai", text, kind: "text", status: "sent", createdAt: serverTimestamp(), createdAtMs: Date.now(), replyToId: null, source: "panel" });
    $("chat-text").value = ""; say("پاسخ میوز ارسال شد.");
  } catch (err) { say("خطا در ارسال پاسخ: " + err.message); }
});
function renderNotes() {
  $("note-list").innerHTML = notes.length ? notes.map(n => `<div class="task"><strong>${esc(n.title || "یادداشت")}</strong><div>${esc(n.text || "")}</div><div class="meta">${esc(fmt(n.createdAt || n.createdAtMs))}<br><span class="badge">${esc(n.category || "other")}</span><span class="badge">${esc(n.source || "")}</span><span class="badge">id: ${esc(n.id)}</span>${n.contextNote ? `<br>توضیح: ${esc(n.contextNote)}` : ""}</div></div>`).join("") : "<p>یادداشتی نیست.</p>";
}
function renderCommands() {
  $("command-list").innerHTML = commands.length ? commands.map(c => `<div class="task"><strong>${esc(c.type)}</strong><div class="meta">${esc(fmt(c.createdAtMs))}<br><span class="badge">${esc(c.status)}</span><span class="badge">${esc(c.createdBy || "")}</span><span class="badge">id: ${esc(c.id)}</span><br>${esc(JSON.stringify(c.params || {}))}${c.resultText ? `<br>نتیجه: ${esc(c.resultText)}` : ""}${c.errorText ? `<br>خطا: ${esc(c.errorText)}` : ""}</div></div>`).join("") : "<p>فرمانی نیست.</p>";
}
$("command-form").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const params = JSON.parse($("command-params").value || "{}");
    if (!params || Array.isArray(params) || typeof params !== "object") throw new Error("پارامترها باید آبجکت JSON باشند.");
    const ref = doc(collection(db, "commands"));
    await setDoc(ref, { id: ref.id, type: $("command-type").value, params, status: "pending", createdBy: "ai", createdAtMs: Date.now(), startedAtMs: null, finishedAtMs: null, resultText: "", errorText: "" });
    say("فرمان در انتظار ساخته شد.");
  } catch (err) { say("خطا در ساخت فرمان: " + err.message); }
});
