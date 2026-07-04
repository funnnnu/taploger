// タップロガー（taploger） - タップだけで記録するAI日記

const EMOTIONS = ["嬉しい","楽しい","感謝","わくわく","落ち着き","疲れた","イライラ","不安","悲しい","ひま"];
// [OPUS 2026-07-05] やったこと・食べたものは編集可能なリストに（友達/家族を削除、ご飯もの→丼）
const DEFAULT_ACTIVITIES = "仕事,勉強,運動,散歩,ゲーム,動画,読書,創作,料理,掃除,外食,買い物,たっぷり寝た";
const DEFAULT_FOODS = "丼,パン,麺類,定食,肉,魚,野菜,和食,洋食,中華,お菓子,甘いもの,お酒,コーヒー,ジュース";
const PURCHASE_CATS = ["🍚 食費","🍜 外食","🧻 日用品","🎮 趣味","👕 服","🚃 交通","📦 その他"];
const PURCHASE_AMTS = ["〜500円","〜1,000円","〜3,000円","〜5,000円","〜10,000円","それ以上"];
const AMT_VALUE = { "〜500円": 250, "〜1,000円": 750, "〜3,000円": 2000, "〜5,000円": 4000, "〜10,000円": 7500, "それ以上": 15000 };
const SLEEPS = ["4h以下","5h","6h","7h","8h","9h以上"];
const STUDIES = ["なし","30分","1h","2h","3h","4h以上"];
const DEFAULT_PEOPLE = "家族,友達,同僚";
const DEFAULT_HABITS = "運動,読書";
const MOOD_EMOJI = { 1: "😞", 2: "😕", 3: "😐", 4: "🙂", 5: "😄" };
const MOOD_LABEL = { 1: "とても悪い", 2: "いまいち", 3: "ふつう", 4: "良い", 5: "とても良い" };
// [OPUS 2026-07-05] 記録項目のメタ（入力方式・ON/OFFで使用）
const ITEMS = [
  { key: "mood", id: "step-mood", label: "気分" },
  { key: "emotion", id: "step-emotion", label: "感情" },
  { key: "weather", id: "step-weather", label: "天気" },
  { key: "sleep", id: "step-sleep", label: "睡眠" },
  { key: "study", id: "step-study", label: "勉強" },
  { key: "activity", id: "step-activity", label: "やったこと" },
  { key: "food", id: "step-food", label: "食べたもの" },
  { key: "people", id: "step-people", label: "会った人" },
  { key: "habit", id: "step-habit", label: "継続" },
  { key: "purchase", id: "step-purchase", label: "買い物" },
];

const store = {
  loadEntries() { return JSON.parse(localStorage.getItem("aidiary.entries") || "{}"); },
  saveEntries(e) { localStorage.setItem("aidiary.entries", JSON.stringify(e)); },
  loadSettings() { return JSON.parse(localStorage.getItem("aidiary.settings") || "{}"); },
  saveSettings(s) { localStorage.setItem("aidiary.settings", JSON.stringify(s)); },
  loadXp() { return Number(localStorage.getItem("aidiary.xp") || 0); },
  saveXp(x) { localStorage.setItem("aidiary.xp", String(x)); },
  loadTodos() { return JSON.parse(localStorage.getItem("aidiary.todos") || "[]"); },
  saveTodos(t) { localStorage.setItem("aidiary.todos", JSON.stringify(t)); },
};

const keyOf = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const todayKey = () => keyOf(new Date());
const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
};
const listFrom = (val, def) => (val || def).split(",").map(s => s.trim()).filter(Boolean);
const peopleList = () => listFrom(store.loadSettings().people, DEFAULT_PEOPLE);
const habitList = () => listFrom(store.loadSettings().habits, DEFAULT_HABITS);
const activityList = () => listFrom(store.loadSettings().activities, DEFAULT_ACTIVITIES); // [OPUS 2026-07-05]
const foodList = () => listFrom(store.loadSettings().foods, DEFAULT_FOODS);
const inputMode = () => store.loadSettings().inputMode || "step"; // "step" | "all"
const isItemOn = key => (store.loadSettings().items || {})[key] !== false;

// ---- 入力状態（selectedDate の日を編集する） ----
const state = {
  date: todayKey(),
  mood: null,
  emotions: new Set(),
  weather: null,
  sleep: null,
  study: null,
  foods: new Set(),
  people: new Set(),
  habits: new Set(),
  activities: new Set(),
  purchases: [],
  pendingCat: null,
};

// ---- チップ生成 ----
function buildChips(containerId, items, cls) {
  const el = document.getElementById(containerId);
  el.innerHTML = "";
  items.forEach(label => {
    const b = document.createElement("button");
    b.className = `chip ${cls}`;
    b.textContent = label;
    b.dataset.value = label;
    el.appendChild(b);
  });
}
buildChips("emotionRow", EMOTIONS, "emotion");
buildChips("purchaseCatRow", PURCHASE_CATS, "pcat");
buildChips("purchaseAmtRow", PURCHASE_AMTS, "pamt");
buildChips("sleepRow", SLEEPS, "sleep");
buildChips("studyRow", STUDIES, "study");
function rebuildDynamicRows() {
  buildChips("peopleRow", peopleList(), "person");
  buildChips("habitRow", habitList(), "habit");
  buildChips("activityRow", activityList(), "activity"); // [OPUS 2026-07-05] 編集可能に
  buildChips("foodRow", foodList(), "food");
}
rebuildDynamicRows();

// ---- 単一選択・複数選択の配線 ----
// [OPUS 2026-07-04] 単一選択はタップで自動的に次のステップへ進む（advance=true）
function singleSelect(rowId, cls, apply, advance) {
  document.getElementById(rowId).addEventListener("click", e => {
    const b = e.target.closest(`.${cls}`); if (!b) return;
    document.querySelectorAll(`.${cls}`).forEach(x => x.classList.remove("selected"));
    b.classList.add("selected");
    apply(b);
    if (advance && inputMode() === "step") setTimeout(() => nextStep(), 220); // [OPUS 2026-07-04/05] ステップ時のみ自動で次へ
  });
}
singleSelect("moodRow", "mood", b => { state.mood = Number(b.dataset.mood); }, true);
singleSelect("sleepRow", "sleep", b => { state.sleep = b.dataset.value; }, true);
singleSelect("studyRow", "study", b => { state.study = b.dataset.value; }, true);
singleSelect("weatherRow", "weather", b => {
  state.weather = b.dataset.weather;
  document.getElementById("weatherHint").textContent = "";
}, true);

function toggleSet(rowId, set) {
  document.getElementById(rowId).addEventListener("click", e => {
    const b = e.target.closest(".chip"); if (!b) return;
    const v = b.dataset.value;
    if (set.has(v)) { set.delete(v); b.classList.remove("selected"); }
    else { set.add(v); b.classList.add("selected"); }
  });
}
toggleSet("emotionRow", state.emotions);
toggleSet("activityRow", state.activities);
toggleSet("foodRow", state.foods);
toggleSet("peopleRow", state.people);
toggleSet("habitRow", state.habits);

// ---- 買い物（カテゴリ→金額の2タップ） ----
document.getElementById("purchaseCatRow").addEventListener("click", e => {
  const b = e.target.closest(".pcat"); if (!b) return;
  document.querySelectorAll(".pcat").forEach(x => x.classList.remove("selected"));
  b.classList.add("selected");
  state.pendingCat = b.dataset.value;
  document.getElementById("purchaseAmtRow").classList.remove("hidden");
});
document.getElementById("purchaseAmtRow").addEventListener("click", e => {
  const b = e.target.closest(".pamt"); if (!b || !state.pendingCat) return;
  state.purchases.push({ cat: state.pendingCat, amt: b.dataset.value });
  state.pendingCat = null;
  document.querySelectorAll(".pcat").forEach(x => x.classList.remove("selected"));
  document.getElementById("purchaseAmtRow").classList.add("hidden");
  renderPurchases();
});
function renderPurchases() {
  const ul = document.getElementById("purchaseList");
  ul.innerHTML = "";
  state.purchases.forEach((p, i) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = `${p.cat} ${p.amt}`;
    const del = document.createElement("button");
    del.textContent = "✕";
    del.onclick = () => { state.purchases.splice(i, 1); renderPurchases(); };
    li.append(span, del);
    ul.appendChild(li);
  });
}

// ---- 天気の自動取得 (Open-Meteo) ----
function autoWeather() {
  if (!navigator.geolocation) { document.getElementById("weatherHint").textContent = "（タップで選択）"; return; }
  navigator.geolocation.getCurrentPosition(async pos => {
    try {
      const { latitude, longitude } = pos.coords;
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=weather_code`);
      const j = await r.json();
      const code = j.current.weather_code;
      const w = code === 0 || code === 1 ? "晴れ" : code <= 3 ? "くもり" : (code >= 71 && code <= 77) || code === 85 || code === 86 ? "雪" : "雨";
      if (!state.weather && state.date === todayKey()) {
        state.weather = w;
        const btn = document.querySelector(`.weather[data-weather="${w}"]`);
        if (btn) btn.classList.add("selected");
        document.getElementById("weatherHint").textContent = "（自動取得）";
      }
    } catch { document.getElementById("weatherHint").textContent = "（タップで選択）"; }
  }, () => { document.getElementById("weatherHint").textContent = "（タップで選択）"; });
}

// ---- 日付をフォームに読み込む ----
function loadDateIntoForm(dateKey) {
  state.date = dateKey;
  state.mood = null; state.weather = null; state.sleep = null; state.study = null;
  state.emotions = new Set(); state.activities = new Set(); state.foods = new Set();
  state.people = new Set(); state.habits = new Set();
  state.purchases = []; state.pendingCat = null;

  rebuildDynamicRows();
  rewireSets(); // 行を作り直して現在のSetに配線（リスナー重複防止）
  document.querySelectorAll("#tab-record .chip").forEach(c => c.classList.remove("selected"));
  document.getElementById("purchaseAmtRow").classList.add("hidden");
  document.getElementById("weatherHint").textContent = "";
  document.getElementById("memoInput").value = "";
  document.getElementById("aiCard").classList.add("hidden");
  document.getElementById("memoCard").classList.add("hidden");
  document.getElementById("aiBtn").classList.add("hidden");
  document.getElementById("timeHint").textContent = "";

  const isToday = dateKey === todayKey();
  const d = new Date(dateKey + "T00:00:00");
  document.getElementById("todayHeading").textContent =
    d.toLocaleDateString("ja-JP", { month: "long", day: "numeric", weekday: "short" }) + (isToday ? " の記録" : " の記録（過去の編集）");
  document.getElementById("backToToday").classList.toggle("hidden", isToday);

  const entry = store.loadEntries()[dateKey];
  if (entry) {
    state.mood = entry.mood ?? null;
    state.weather = entry.weather ?? null;
    state.sleep = entry.sleep ?? null;
    state.study = entry.study ?? null;
    state.emotions = new Set(entry.emotions || []);
    state.activities = new Set(entry.activities || []);
    state.foods = new Set(entry.foods || []);
    state.people = new Set(entry.people || []);
    state.habits = new Set(entry.habits || []);
    state.purchases = entry.purchases || [];
    rewireSets(); // Setを差し替えたので配線し直し
    markSelected(".mood", String(entry.mood), "mood");
    markSelected(".sleep", entry.sleep);
    markSelected(".study", entry.study);
    if (entry.weather) document.querySelector(`.weather[data-weather="${entry.weather}"]`)?.classList.add("selected");
    state.emotions.forEach(v => mark("emotion", v));
    state.activities.forEach(v => mark("activity", v));
    state.foods.forEach(v => mark("food", v));
    state.people.forEach(v => mark("person", v));
    state.habits.forEach(v => mark("habit", v));
    document.getElementById("memoInput").value = entry.memo || "";
    document.getElementById("memoCard").classList.remove("hidden");
    document.getElementById("aiBtn").classList.remove("hidden");
    if (entry.times?.length) document.getElementById("timeHint").textContent = `（記録時刻: ${entry.times.join(" / ")}）`;
    if (entry.aiDiary) {
      document.getElementById("aiText").textContent = entry.aiDiary;
      document.getElementById("aiCard").classList.remove("hidden");
    }
  } else {
    // 曜日テンプレート適用（やったこと）
    const tpl = (store.loadSettings().templates || {})[d.getDay()] || [];
    tpl.forEach(v => { state.activities.add(v); mark("activity", v); });
    if (isToday) autoWeather();
  }
  renderPurchases();
  renderRecordLayout(); // [OPUS 2026-07-05] 入力方式（ステップ/一覧）に応じて表示
}
function mark(cls, value) {
  document.querySelector(`.${cls}[data-value="${CSS.escape(value)}"]`)?.classList.add("selected");
}
function markSelected(sel, value, moodCls) {
  if (value == null) return;
  if (moodCls) document.querySelector(`.mood[data-mood="${value}"]`)?.classList.add("selected");
  else document.querySelector(`${sel}[data-value="${CSS.escape(value)}"]`)?.classList.add("selected");
}
function rewireSets() {
  // Setオブジェクトを差し替えた後、既存リスナーは古いSetを見るため付け直す
  // （リスナー多重登録を避けるため行を作り直す）
  ["emotionRow","activityRow","foodRow","peopleRow","habitRow"].forEach(id => {
    const old = document.getElementById(id);
    const clone = old.cloneNode(true);
    old.replaceWith(clone);
  });
  toggleSet("emotionRow", state.emotions);
  toggleSet("activityRow", state.activities);
  toggleSet("foodRow", state.foods);
  toggleSet("peopleRow", state.people);
  toggleSet("habitRow", state.habits);
}

document.getElementById("backToToday").addEventListener("click", () => loadDateIntoForm(todayKey()));

// ---- [OPUS 2026-07-04/05] 入力方式：ステップ式 or 一覧 ----
let STEPS = [];
function buildSteps() {
  STEPS = ITEMS.filter(it => isItemOn(it.key)).map(it => ({ id: it.id, label: it.label }));
  STEPS.push({ id: "step-finish", label: "完了" });
}
let stepIdx = 0;

// 入力方式・項目ON/OFFに応じて記録画面のレイアウトを切り替える
function renderRecordLayout() {
  const allCards = ITEMS.map(it => it.id).concat(["step-finish"]);
  const lead = document.querySelector("#step-finish .finish-lead");
  if (inputMode() === "all") {
    document.getElementById("wizardProgress").classList.add("hidden");
    document.getElementById("wizardNav").classList.add("hidden");
    lead && lead.classList.add("hidden");
    ITEMS.forEach(it => document.getElementById(it.id).classList.toggle("hidden", !isItemOn(it.key)));
    document.getElementById("step-finish").classList.remove("hidden");
  } else {
    document.getElementById("wizardProgress").classList.remove("hidden");
    document.getElementById("wizardNav").classList.remove("hidden");
    lead && lead.classList.remove("hidden");
    allCards.forEach(id => document.getElementById(id).classList.add("hidden"));
    buildSteps();
    showStep(0);
  }
}

function showStep(i) {
  stepIdx = Math.max(0, Math.min(STEPS.length - 1, i));
  STEPS.forEach((s, idx) => document.getElementById(s.id).classList.toggle("hidden", idx !== stepIdx));

  const isFinish = stepIdx === STEPS.length - 1;
  const pct = stepIdx / (STEPS.length - 1) * 100;
  document.getElementById("wpFill").style.width = `${pct}%`;
  document.getElementById("wpLabel").textContent =
    isFinish ? "完了！記録できます 🎉" : `${stepIdx + 1} / ${STEPS.length}　${STEPS[stepIdx].label}`;

  document.getElementById("wizPrev").classList.toggle("hidden", stepIdx === 0);
  document.getElementById("wizNext").classList.toggle("hidden", isFinish);
  document.getElementById("wizSkip").classList.toggle("hidden", isFinish);
  window.scrollTo(0, 0);
}
function nextStep() { showStep(stepIdx + 1); }
function prevStep() { showStep(stepIdx - 1); }

document.getElementById("wizNext").addEventListener("click", nextStep);
document.getElementById("wizPrev").addEventListener("click", prevStep);
document.getElementById("wizSkip").addEventListener("click", () => {
  // [OPUS 2026-07-04] スキップ = この項目を入力せず次へ（未選択のまま進む）
  toast(`「${STEPS[stepIdx].label}」をスキップ`);
  nextStep();
});

// ---- 保存・ストリーク・XP ----
function calcStreak(entries) {
  let streak = 0;
  const d = new Date();
  if (!entries[todayKey()]) d.setDate(d.getDate() - 1);
  for (;;) {
    if (!entries[keyOf(d)]) break;
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}
function levelFromXp(xp) { return Math.floor(Math.sqrt(xp / 20)) + 1; }
function refreshHeader() {
  const entries = store.loadEntries();
  const xp = store.loadXp();
  const lv = levelFromXp(xp);
  document.getElementById("streakNum").textContent = calcStreak(entries);
  document.getElementById("levelNum").textContent = lv;
  const cur = Math.pow(lv - 1, 2) * 20, next = Math.pow(lv, 2) * 20;
  document.getElementById("xpFill").style.width = `${Math.min(100, (xp - cur) / (next - cur) * 100)}%`;
}

document.getElementById("saveBtn").addEventListener("click", () => {
  // [OPUS 2026-07-04] 各項目スキップ可にしたため、気分の必須チェックを撤廃
  const entries = store.loadEntries();
  const isNew = !entries[state.date];
  const prev = entries[state.date] || {};
  const times = prev.times || [];
  times.push(nowTime());
  entries[state.date] = {
    date: state.date,
    mood: state.mood,
    emotions: [...state.emotions],
    weather: state.weather,
    sleep: state.sleep,
    study: state.study,
    activities: [...state.activities],
    foods: [...state.foods],
    people: [...state.people],
    habits: [...state.habits],
    purchases: state.purchases,
    memo: prev.memo || "",
    aiDiary: prev.aiDiary || null,
    times,
    ts: Date.now(),
  };
  store.saveEntries(entries);
  if (isNew) store.saveXp(store.loadXp() + 10);
  refreshHeader();
  document.getElementById("memoCard").classList.remove("hidden");
  document.getElementById("aiBtn").classList.remove("hidden");
  document.getElementById("timeHint").textContent = `（記録時刻: ${times.join(" / ")}）`;
  toast(isNew ? "記録しました！ +10XP 🎉" : "記録を更新しました ✅");
});

document.getElementById("memoSaveBtn").addEventListener("click", () => {
  const entries = store.loadEntries();
  const entry = entries[state.date];
  if (!entry) { toast("先にこの日を記録してね"); return; }
  entry.memo = document.getElementById("memoInput").value;
  store.saveEntries(entries);
  toast("メモを保存しました ✍️");
});

// ---- AI日記生成 ----
document.getElementById("aiBtn").addEventListener("click", async () => {
  const settings = store.loadSettings();
  if (!settings.apiKey) { toast("設定タブでAPIキーを入れてね"); switchTab("settings"); return; }
  const entries = store.loadEntries();
  const entry = entries[state.date];
  if (!entry) { toast("先にこの日を記録してね"); return; }

  const btn = document.getElementById("aiBtn");
  btn.disabled = true; btn.textContent = "✍️ 書いています…";
  try {
    const data = {
      日付: entry.date,
      記録時刻: entry.times,
      気分: MOOD_LABEL[entry.mood],
      感情: entry.emotions,
      天気: entry.weather,
      睡眠時間: entry.sleep,
      勉強時間: entry.study,
      やったこと: entry.activities,
      食べたもの: entry.foods,
      会った人: entry.people,
      続けられた習慣: entry.habits,
      買ったもの: (entry.purchases || []).map(p => `${p.cat} ${p.amt}`),
      メモ: entry.memo || undefined,
      連続記録日数: calcStreak(entries),
    };
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": settings.apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model: settings.model || "claude-opus-4-8",
        max_tokens: 2000,
        system: "あなたはユーザーに寄り添う日記パートナーです。タップ入力された1日のデータとメモをもとに、(1)「今日の日記」として本人視点の自然な日記を150〜250字で書き、(2)最後に「🤖ひとこと」として温かい短いコメントを1〜2文添えてください。データにない出来事は創作しないでください。",
        messages: [{ role: "user", content: `この日のデータ:\n${JSON.stringify(data, null, 2)}` }],
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `APIエラー (${res.status})`);
    }
    const j = await res.json();
    const text = j.content.filter(b => b.type === "text").map(b => b.text).join("\n");
    entry.aiDiary = text;
    store.saveEntries(entries);
    store.saveXp(store.loadXp() + 5);
    refreshHeader();
    document.getElementById("aiText").textContent = text;
    document.getElementById("aiCard").classList.remove("hidden");
    toast("日記ができました！ +5XP ✨");
  } catch (e) {
    toast(`失敗: ${e.message}`);
  } finally {
    btn.disabled = false; btn.textContent = "✨ AIに日記を書いてもらう";
  }
});

// ---- カレンダー ----
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth(); // 0-11
let calSelected = todayKey();

function renderCalendar() {
  document.getElementById("calTitle").textContent = `${calYear}年${calMonth + 1}月`;
  const grid = document.getElementById("calGrid");
  grid.innerHTML = "";
  const entries = store.loadEntries();
  const first = new Date(calYear, calMonth, 1);
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  for (let i = 0; i < first.getDay(); i++) grid.appendChild(document.createElement("div"));
  for (let day = 1; day <= daysInMonth; day++) {
    const key = `${calYear}-${String(calMonth+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
    const cell = document.createElement("button");
    cell.className = "cal-cell";
    if (key === todayKey()) cell.classList.add("today");
    if (key === calSelected) cell.classList.add("cal-selected");
    const num = document.createElement("div");
    num.className = "cal-num";
    num.textContent = day;
    const mark = document.createElement("div");
    mark.className = "cal-mark";
    mark.textContent = entries[key] ? (MOOD_EMOJI[entries[key].mood] || "・") : "";
    cell.append(num, mark);
    cell.onclick = () => { calSelected = key; renderCalendar(); renderDayDetail(key); };
    grid.appendChild(cell);
  }
}
document.getElementById("calPrev").addEventListener("click", () => {
  calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; }
  renderCalendar();
});
document.getElementById("calNext").addEventListener("click", () => {
  calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; }
  renderCalendar();
});

function detailLine(label, value) {
  if (!value || (Array.isArray(value) && !value.length)) return null;
  const p = document.createElement("p");
  const b = document.createElement("b");
  b.textContent = label + ": ";
  p.appendChild(b);
  p.append(Array.isArray(value) ? value.join("、") : value);
  return p;
}

function renderDayDetail(key) {
  const box = document.getElementById("dayDetail");
  box.innerHTML = "";
  const entry = store.loadEntries()[key];
  const card = document.createElement("div");
  card.className = "card day-detail-card";
  const h = document.createElement("h3");
  h.textContent = `${key} の記録`;
  card.appendChild(h);

  if (!entry) {
    const p = document.createElement("p");
    p.className = "hint";
    p.textContent = "この日の記録はまだありません。";
    card.appendChild(p);
  } else {
    [
      detailLine("記録時刻", entry.times),
      detailLine("気分", entry.mood ? `${MOOD_EMOJI[entry.mood]} ${MOOD_LABEL[entry.mood]}` : null),
      detailLine("感情", entry.emotions),
      detailLine("天気", entry.weather),
      detailLine("睡眠", entry.sleep),
      detailLine("勉強", entry.study),
      detailLine("やったこと", entry.activities),
      detailLine("食べたもの", entry.foods),
      detailLine("会った人", entry.people),
      detailLine("続けた習慣", entry.habits),
      detailLine("買ったもの", (entry.purchases || []).map(p => `${p.cat} ${p.amt}`)),
      detailLine("メモ", entry.memo),
    ].filter(Boolean).forEach(el => card.appendChild(el));
    if (entry.aiDiary) {
      const ai = document.createElement("div");
      ai.className = "ai-text detail-ai";
      ai.textContent = entry.aiDiary;
      card.appendChild(ai);
    }
  }
  const edit = document.createElement("button");
  edit.className = "sub-btn";
  edit.textContent = entry ? "✏️ この日を編集する" : "✏️ この日を書く";
  edit.onclick = () => { loadDateIntoForm(key); switchTab("record"); };
  card.appendChild(edit);
  box.appendChild(card);
}

// ---- TODO（[OPUS 2026-07-04] タグ付け・タグ別表示） ----
const DEFAULT_TODO_TAGS = ["仕事","家事","買い物","勉強","趣味","その他"];
function loadTodoTags() { return JSON.parse(localStorage.getItem("aidiary.todotags") || "null") || DEFAULT_TODO_TAGS.slice(); }
function saveTodoTags(t) { localStorage.setItem("aidiary.todotags", JSON.stringify(t)); }
function allTodoTags() {
  const set = loadTodoTags().slice();
  store.loadTodos().forEach(t => { const g = t.tag || "その他"; if (!set.includes(g)) set.push(g); });
  return set;
}
let newTodoTag = "その他";   // 新規TODOに付けるタグ
let todoFilter = "__all__";  // 一覧フィルタ

function renderTagPicker() {
  const row = document.getElementById("todoTagRow");
  row.innerHTML = "";
  if (!allTodoTags().includes(newTodoTag)) newTodoTag = "その他";
  allTodoTags().forEach(tag => {
    const b = document.createElement("button");
    b.className = "chip tag-chip" + (tag === newTodoTag ? " selected" : "");
    b.textContent = tag;
    b.onclick = () => { newTodoTag = tag; renderTagPicker(); };
    row.appendChild(b);
  });
  const add = document.createElement("button");
  add.className = "chip tag-add";
  add.textContent = "＋タグ";
  add.onclick = () => {
    const name = (prompt("新しいタグ名") || "").trim();
    if (!name) return;
    const tags = loadTodoTags();
    if (!tags.includes(name)) { tags.push(name); saveTodoTags(tags); }
    newTodoTag = name;
    renderTagPicker(); renderFilter();
  };
  row.appendChild(add);
}

function renderFilter() {
  const row = document.getElementById("todoFilterRow");
  row.innerHTML = "";
  const mk = (val, label) => {
    const b = document.createElement("button");
    b.className = "chip filter-chip" + (todoFilter === val ? " selected" : "");
    b.textContent = label;
    b.onclick = () => { todoFilter = val; renderFilter(); renderTodos(); };
    return b;
  };
  row.appendChild(mk("__all__", "すべて"));
  allTodoTags().forEach(tag => row.appendChild(mk(tag, tag)));
}

function makeTodoItem(t) {
  const li = document.createElement("li");
  li.className = "todo-item" + (t.done ? " done" : "");
  const label = document.createElement("span");
  label.className = "todo-text";
  label.textContent = (t.done ? "✅ " : "⬜ ") + t.text;
  label.onclick = () => {
    const all = store.loadTodos();
    const target = all.find(x => x.id === t.id);
    target.done = !target.done;
    if (target.done) { store.saveXp(store.loadXp() + 3); toast("完了！ +3XP 🎉"); refreshHeader(); }
    store.saveTodos(all);
    renderTodos();
  };
  const badge = document.createElement("span");
  badge.className = "todo-tag-badge";
  badge.textContent = t.tag || "その他";
  const del = document.createElement("button");
  del.textContent = "✕";
  del.onclick = () => { store.saveTodos(store.loadTodos().filter(x => x.id !== t.id)); renderTodos(); };
  li.append(label, badge, del);
  return li;
}

function renderTodos() {
  const ul = document.getElementById("todoList");
  ul.innerHTML = "";
  const todos = store.loadTodos();
  if (!todos.length) {
    ul.appendChild(emptyState("✅", "TODOはまだありません。タグを選んで追加してみよう！")); // [OPUS 2026-07-04]
    return;
  }
  if (todoFilter !== "__all__") {
    const list = todos.filter(t => (t.tag || "その他") === todoFilter);
    if (!list.length) {
      const p = document.createElement("p"); p.className = "hint";
      p.textContent = "このタグのTODOはありません。"; ul.appendChild(p); return;
    }
    list.forEach(t => ul.appendChild(makeTodoItem(t)));
  } else {
    // タグごとにまとめて表示
    const groups = {};
    todos.forEach(t => { const g = t.tag || "その他"; (groups[g] = groups[g] || []).push(t); });
    allTodoTags().forEach(tag => {
      const g = groups[tag]; if (!g) return;
      const head = document.createElement("div");
      head.className = "todo-group-head";
      head.textContent = `# ${tag}（${g.length}）`;
      ul.appendChild(head);
      g.forEach(t => ul.appendChild(makeTodoItem(t)));
    });
  }
}

function renderTodoTab() { renderTagPicker(); renderFilter(); renderTodos(); }

function addTodo() {
  const input = document.getElementById("todoInput");
  const text = input.value.trim();
  if (!text) return;
  const todos = store.loadTodos();
  todos.push({ id: Date.now(), text, done: false, tag: newTodoTag });
  store.saveTodos(todos);
  input.value = "";
  renderFilter(); // 新タグが使われた場合に備えて更新
  renderTodos();
}
document.getElementById("todoAddBtn").addEventListener("click", addTodo);
document.getElementById("todoInput").addEventListener("keydown", e => { if (e.key === "Enter") addTodo(); });

// ---- [OPUS 2026-07-04] 統計・グラフ（外部ライブラリ不使用の純SVG） ----
const SVGNS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs) {
  const el = document.createElementNS(SVGNS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
}
function lastNDateKeys(n) {
  const arr = [];
  const d = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const t = new Date(d); t.setDate(d.getDate() - i);
    arr.push(keyOf(t));
  }
  return arr;
}

function renderMoodChart() {
  const box = document.getElementById("moodChart");
  box.innerHTML = "";
  const entries = store.loadEntries();
  const days = lastNDateKeys(30);
  const points = days.map((k, i) => ({ i, mood: entries[k]?.mood ?? null, key: k }));
  const recorded = points.filter(p => p.mood != null);
  if (recorded.length < 2) {
    box.appendChild(emptyState("📈", "記録が2日分たまると、気分の推移グラフが出ます。")); // [OPUS 2026-07-04]
    return;
  }
  const W = 320, H = 170, padL = 26, padR = 10, padT = 10, padB = 22;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const x = i => padL + (i / 29) * plotW;
  const y = m => padT + (5 - m) / 4 * plotH;
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
  // ガイド線＋気分絵文字
  const guide = { 5: "😄", 4: "🙂", 3: "😐", 2: "😕", 1: "😞" };
  for (let m = 1; m <= 5; m++) {
    svg.appendChild(svgEl("line", { x1: padL, y1: y(m), x2: W - padR, y2: y(m), stroke: "#eee", "stroke-width": 1 }));
    const t = svgEl("text", { x: 2, y: y(m) + 4, "font-size": 11 });
    t.textContent = guide[m];
    svg.appendChild(t);
  }
  // 折れ線
  const pts = recorded.map(p => `${x(p.i)},${y(p.mood)}`).join(" ");
  svg.appendChild(svgEl("polyline", { points: pts, fill: "none", stroke: "#6c5ce7", "stroke-width": 2.5, "stroke-linejoin": "round" }));
  // 点
  recorded.forEach(p => svg.appendChild(svgEl("circle", { cx: x(p.i), cy: y(p.mood), r: 3.5, fill: "#6c5ce7" })));
  // x軸ラベル（最初と最後）
  const mk = k => k.slice(5).replace("-", "/");
  const t1 = svgEl("text", { x: padL, y: H - 6, "font-size": 10, fill: "#8a8a9e" }); t1.textContent = mk(recorded[0].key);
  const t2 = svgEl("text", { x: W - padR, y: H - 6, "font-size": 10, fill: "#8a8a9e", "text-anchor": "end" }); t2.textContent = mk(recorded[recorded.length-1].key);
  svg.append(t1, t2);
  box.appendChild(svg);
  // 平均
  const avg = recorded.reduce((s, p) => s + p.mood, 0) / recorded.length;
  const cap = document.createElement("p");
  cap.className = "chart-cap";
  cap.textContent = `平均気分 ${avg.toFixed(1)} / 5（${recorded.length}日分）`;
  box.appendChild(cap);
}

// エントリから「要因」を取り出す
function factorsOf(e) {
  const f = [];
  if (e.weather) f.push(`天気:${e.weather}`);
  (e.activities || []).forEach(a => f.push(`${a}`));
  (e.people || []).forEach(p => f.push(`${p}に会う`));
  (e.habits || []).forEach(h => f.push(`${h}(継続)`));
  return f;
}
function renderCorrelation() {
  const box = document.getElementById("corrList");
  box.innerHTML = "";
  const withMood = Object.values(store.loadEntries()).filter(e => e.mood != null);
  if (withMood.length < 3) {
    box.appendChild(emptyState("🔎", "記録が3日分たまると、気分と要因の相関が出ます。")); // [OPUS 2026-07-04]
    return;
  }
  const overall = withMood.reduce((s, e) => s + e.mood, 0) / withMood.length;
  const map = {};
  withMood.forEach(e => factorsOf(e).forEach(f => {
    (map[f] = map[f] || []).push(e.mood);
  }));
  const rows = Object.entries(map)
    .filter(([, arr]) => arr.length >= 2)
    .map(([f, arr]) => ({ f, n: arr.length, avg: arr.reduce((s, m) => s + m, 0) / arr.length }))
    .map(r => ({ ...r, diff: r.avg - overall }))
    .sort((a, b) => b.diff - a.diff);
  if (!rows.length) {
    const p = document.createElement("p"); p.className = "hint";
    p.textContent = "同じ要因が2回以上たまると表示されます。"; box.appendChild(p); return;
  }
  const cap = document.createElement("p");
  cap.className = "chart-cap";
  cap.textContent = `全体平均 ${overall.toFixed(1)} と比べた差`;
  box.appendChild(cap);
  const top = [...rows.slice(0, 5), ...rows.slice(-5)].filter((v, i, a) => a.indexOf(v) === i);
  top.forEach(r => {
    const row = document.createElement("div");
    row.className = "corr-row";
    const name = document.createElement("span"); name.className = "corr-name"; name.textContent = r.f;
    const bar = document.createElement("div"); bar.className = "corr-bar";
    const fill = document.createElement("div");
    const pos = r.diff >= 0;
    fill.className = "corr-fill " + (pos ? "pos" : "neg");
    fill.style.width = `${Math.min(100, Math.abs(r.diff) / 2 * 100)}%`;
    bar.appendChild(fill);
    const val = document.createElement("span"); val.className = "corr-val";
    val.textContent = `${pos ? "+" : ""}${r.diff.toFixed(1)}（${r.avg.toFixed(1)}, ${r.n}回）`;
    row.append(name, bar, val);
    box.appendChild(row);
  });
}

function renderSleepCorr() {
  const box = document.getElementById("sleepCorr");
  box.innerHTML = "";
  const withMood = Object.values(store.loadEntries()).filter(e => e.mood != null && e.sleep);
  if (withMood.length < 2) {
    const p = document.createElement("p"); p.className = "hint";
    p.textContent = "睡眠と気分の記録がたまると表示されます。"; box.appendChild(p); return;
  }
  const order = ["4h以下","5h","6h","7h","8h","9h以上"];
  const map = {};
  withMood.forEach(e => (map[e.sleep] = map[e.sleep] || []).push(e.mood));
  order.filter(k => map[k]).forEach(k => {
    const arr = map[k];
    const avg = arr.reduce((s, m) => s + m, 0) / arr.length;
    const row = document.createElement("div");
    row.className = "corr-row";
    const name = document.createElement("span"); name.className = "corr-name"; name.textContent = k;
    const bar = document.createElement("div"); bar.className = "corr-bar";
    const fill = document.createElement("div"); fill.className = "corr-fill pos"; fill.style.width = `${avg / 5 * 100}%`;
    bar.appendChild(fill);
    const val = document.createElement("span"); val.className = "corr-val"; val.textContent = `${avg.toFixed(1)}（${arr.length}日）`;
    row.append(name, bar, val);
    box.appendChild(row);
  });
}

function renderHabitStats() {
  const box = document.getElementById("habitStats");
  box.innerHTML = "";
  const habits = habitList();
  const entries = store.loadEntries();
  const days = lastNDateKeys(30);
  const recordedDays = days.filter(k => entries[k]);
  if (!habits.length) {
    box.appendChild(emptyState("🔁", "設定タブで「継続してること」を登録すると、達成率が見られます。",
      "設定を開く", () => switchTab("settings"))); // [OPUS 2026-07-04]
    return;
  }
  const goals = loadHabitGoals(); // [OPUS 2026-07-04] 週の目標
  const week = lastNDateKeys(7);
  habits.forEach(h => {
    const doneDays = recordedDays.filter(k => (entries[k].habits || []).includes(h));
    const rate = recordedDays.length ? Math.round(doneDays.length / recordedDays.length * 100) : 0;
    // 現在の連続日数（直近の記録日から遡って達成が続く数）
    let streak = 0;
    for (let i = days.length - 1; i >= 0; i--) {
      const e = entries[days[i]];
      if (!e) continue;
      if ((e.habits || []).includes(h)) streak++; else break;
    }
    // [OPUS 2026-07-04] 今週の達成回数と目標
    const wk = week.filter(k => entries[k] && (entries[k].habits || []).includes(h)).length;
    const goal = goals[h] || 0;
    const wkText = goal ? `　今週 ${wk}/${goal}回${wk >= goal ? " ✅" : ""}` : `　今週 ${wk}回`;
    const wrap = document.createElement("div");
    wrap.className = "habit-stat";
    const head = document.createElement("div"); head.className = "habit-head";
    const nm = document.createElement("b"); nm.textContent = h;
    const meta = document.createElement("span"); meta.className = "hint";
    meta.textContent = `達成率 ${rate}%　🔥${streak}日連続${wkText}`;
    head.append(nm, meta);
    const bar = document.createElement("div"); bar.className = "habit-bar";
    const fill = document.createElement("div"); fill.className = "habit-fill"; fill.style.width = `${rate}%`;
    bar.appendChild(fill);
    // 直近30日ドット
    const dots = document.createElement("div"); dots.className = "habit-dots";
    days.forEach(k => {
      const dot = document.createElement("span");
      const e = entries[k];
      dot.className = "hdot " + (!e ? "none" : (e.habits || []).includes(h) ? "done" : "miss");
      dots.appendChild(dot);
    });
    wrap.append(head, bar, dots);
    box.appendChild(wrap);
  });
}

// ---- [OPUS 2026-07-05] 支出のドーナツグラフ（月ごと・カテゴリ別） ----
let moneyYear = new Date().getFullYear(), moneyMonth = new Date().getMonth();
const CAT_COLORS = ["#7b6ef0", "#ffb84d", "#48c78e", "#f26d6d", "#4aa3e0", "#b18cf0", "#f0a35e"];
function renderMoneyChart() {
  const box = document.getElementById("moneyChart");
  box.innerHTML = "";
  document.getElementById("moneyTitle").textContent = `${moneyYear}年${moneyMonth + 1}月`;
  const entries = store.loadEntries();
  const prefix = `${moneyYear}-${String(moneyMonth + 1).padStart(2, "0")}-`;
  const totals = {};
  Object.keys(entries).forEach(k => {
    if (!k.startsWith(prefix)) return;
    (entries[k].purchases || []).forEach(p => { totals[p.cat] = (totals[p.cat] || 0) + (AMT_VALUE[p.amt] || 0); });
  });
  const rows = Object.entries(totals).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (!rows.length) { box.appendChild(emptyState("💰", "この月の買い物記録はありません。")); return; }
  const total = rows.reduce((s, [, v]) => s + v, 0);
  const size = 180, r = 68, cx = size / 2, cy = size / 2, sw = 26;
  const svg = svgEl("svg", { viewBox: `0 0 ${size} ${size}`, class: "chart-svg money-svg" });
  if (rows.length === 1) {
    svg.appendChild(svgEl("circle", { cx, cy, r, fill: "none", stroke: CAT_COLORS[0], "stroke-width": sw }));
  } else {
    let a0 = -Math.PI / 2;
    rows.forEach(([, v], i) => {
      const frac = v / total, a1 = a0 + frac * 2 * Math.PI, large = frac > 0.5 ? 1 : 0;
      const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0), x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      svg.appendChild(svgEl("path", { d: `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`, fill: "none", stroke: CAT_COLORS[i % CAT_COLORS.length], "stroke-width": sw }));
      a0 = a1;
    });
  }
  const t1 = svgEl("text", { x: cx, y: cy - 2, "text-anchor": "middle", "font-size": 12, fill: "#8a8a9e" }); t1.textContent = "合計";
  const t2 = svgEl("text", { x: cx, y: cy + 17, "text-anchor": "middle", "font-size": 18, "font-weight": "bold", fill: "#2d3436" }); t2.textContent = `¥${total.toLocaleString()}`;
  svg.append(t1, t2);
  const wrap = document.createElement("div"); wrap.className = "money-wrap"; wrap.appendChild(svg);
  const legend = document.createElement("div"); legend.className = "money-legend";
  rows.forEach(([cat, v], i) => {
    const row = document.createElement("div"); row.className = "money-lg";
    const dot = document.createElement("span"); dot.className = "money-dot"; dot.style.background = CAT_COLORS[i % CAT_COLORS.length];
    const nm = document.createElement("span"); nm.className = "money-lg-name"; nm.textContent = cat;
    const val = document.createElement("span"); val.className = "money-lg-val"; val.textContent = `¥${v.toLocaleString()}（${Math.round(v / total * 100)}%）`;
    row.append(dot, nm, val); legend.appendChild(row);
  });
  wrap.appendChild(legend); box.appendChild(wrap);
}
document.getElementById("moneyPrev").addEventListener("click", () => { moneyMonth--; if (moneyMonth < 0) { moneyMonth = 11; moneyYear--; } renderMoneyChart(); });
document.getElementById("moneyNext").addEventListener("click", () => { moneyMonth++; if (moneyMonth > 11) { moneyMonth = 0; moneyYear++; } renderMoneyChart(); });

function renderStats() {
  renderMoodChart();
  renderCorrelation();
  renderSleepCorr();
  renderHabitStats();
  renderMoneyChart(); // [OPUS 2026-07-05]
}

// ---- 設定 ----
let tplSelectedDay = null;

function loadSettingsUI() {
  const s = store.loadSettings();
  document.getElementById("apiKeyInput").value = s.apiKey || "";
  document.getElementById("modelSelect").value = s.model || "claude-opus-4-8";
  document.getElementById("peopleInput").value = s.people || DEFAULT_PEOPLE;
  document.getElementById("habitsInput").value = s.habits || DEFAULT_HABITS;
  document.getElementById("activitiesInput").value = s.activities || DEFAULT_ACTIVITIES; // [OPUS 2026-07-05]
  document.getElementById("foodsInput").value = s.foods || DEFAULT_FOODS;
  tplSelectedDay = null;
  document.querySelectorAll(".tplday").forEach(x => x.classList.remove("selected"));
  document.getElementById("tplActRow").classList.add("hidden");
  renderHabitGoals(); // [OPUS 2026-07-04] 習慣の目標UIを反映
  renderInputMode();  // [OPUS 2026-07-05]
  renderItemsToggles();
}

// [OPUS 2026-07-05] 入力方式の2択
function renderInputMode() {
  const cur = inputMode();
  document.querySelectorAll("#inputModeRow .modeopt").forEach(b =>
    b.classList.toggle("selected", b.dataset.mode === cur));
}
document.getElementById("inputModeRow").addEventListener("click", e => {
  const b = e.target.closest(".modeopt"); if (!b) return;
  const s = store.loadSettings(); s.inputMode = b.dataset.mode; store.saveSettings(s);
  renderInputMode();
  loadDateIntoForm(state.date); // 記録画面へ反映
  toast(b.dataset.mode === "all" ? "まとめて入力に切替えました" : "ステップ入力に切替えました");
});

// [OPUS 2026-07-05] 記録する項目のON/OFF
function renderItemsToggles() {
  const row = document.getElementById("itemsRow");
  row.innerHTML = "";
  ITEMS.forEach(it => {
    const on = isItemOn(it.key);
    const b = document.createElement("button");
    b.className = "chip itemopt" + (on ? " selected" : "");
    b.textContent = it.label;
    if (it.key === "mood") { b.classList.add("locked"); b.title = "気分は必須です"; }
    b.onclick = () => {
      if (it.key === "mood") { toast("気分は必須項目です"); return; }
      const s = store.loadSettings();
      s.items = s.items || {};
      s.items[it.key] = !isItemOn(it.key);
      store.saveSettings(s);
      renderItemsToggles();
      loadDateIntoForm(state.date);
    };
    row.appendChild(b);
  });
}

document.getElementById("tplDayRow").addEventListener("click", e => {
  const b = e.target.closest(".tplday"); if (!b) return;
  document.querySelectorAll(".tplday").forEach(x => x.classList.remove("selected"));
  b.classList.add("selected");
  tplSelectedDay = Number(b.dataset.day);
  renderTplActRow();
});

function renderTplActRow() {
  const row = document.getElementById("tplActRow");
  row.classList.remove("hidden");
  row.innerHTML = "";
  const tpl = new Set((store.loadSettings().templates || {})[tplSelectedDay] || []);
  activityList().forEach(a => {
    const b = document.createElement("button");
    b.className = "chip" + (tpl.has(a) ? " selected" : "");
    b.textContent = a;
    b.onclick = () => {
      const s = store.loadSettings();
      s.templates = s.templates || {};
      const cur = new Set(s.templates[tplSelectedDay] || []);
      if (cur.has(a)) { cur.delete(a); b.classList.remove("selected"); }
      else { cur.add(a); b.classList.add("selected"); }
      s.templates[tplSelectedDay] = [...cur];
      store.saveSettings(s);
    };
    row.appendChild(b);
  });
}

document.getElementById("saveSettingsBtn").addEventListener("click", () => {
  const s = store.loadSettings();
  s.apiKey = document.getElementById("apiKeyInput").value.trim();
  s.model = document.getElementById("modelSelect").value;
  s.people = document.getElementById("peopleInput").value.trim();
  s.habits = document.getElementById("habitsInput").value.trim();
  s.activities = document.getElementById("activitiesInput").value.trim(); // [OPUS 2026-07-05]
  s.foods = document.getElementById("foodsInput").value.trim();
  store.saveSettings(s);
  loadDateIntoForm(state.date); // チップを反映
  toast("設定を保存しました ✅");
});

// ---- [OPUS 2026-07-04] 自動バックアップ／復元 ----
function fullData() {
  const s = store.loadSettings();
  const { apiKey, ...safeSettings } = s; // APIキーはバックアップに含めない
  return { version: 1, exportedAt: Date.now(), entries: store.loadEntries(), todos: store.loadTodos(), settings: safeSettings, xp: store.loadXp() };
}
function autoSnapshot() {
  // 端末内の自動スナップショット（アプリ内の事故対策。ブラウザのデータ削除には非対応）
  try { localStorage.setItem("aidiary.autobackup", JSON.stringify({ ...fullData(), auto: true })); } catch {}
}
function daysAgoText(ts) {
  if (!ts) return "まだ一度もありません";
  const d = Math.floor((Date.now() - ts) / 86400000);
  return d <= 0 ? "今日" : `${d}日前`;
}
function refreshBackupStatus() {
  const el = document.getElementById("backupStatus");
  if (el) el.textContent = `最終バックアップ: ${daysAgoText(store.loadSettings().lastBackup)}`;
}
function markBackupDone() {
  const s = store.loadSettings(); s.lastBackup = Date.now(); store.saveSettings(s);
  refreshBackupStatus();
}
async function exportBackup() {
  const data = JSON.stringify(fullData(), null, 2);
  const filename = `taploger-backup-${todayKey()}.json`;
  const cap = window.Capacitor;
  // [OPUS 2026-07-05] スマホ（Capacitor）ではファイル書き出し＋共有シートで保存
  if (cap?.isNativePlatform?.() && cap.Plugins?.Filesystem) {
    try {
      const { Filesystem, Share } = cap.Plugins;
      await Filesystem.writeFile({ path: filename, data, directory: "CACHE", encoding: "utf8" });
      const { uri } = await Filesystem.getUri({ path: filename, directory: "CACHE" });
      markBackupDone();
      if (cap.Plugins.Share) {
        await Share.share({ title: "タップロガーのバックアップ", text: filename, url: uri });
        toast("保存先を選んでください 💾");
      } else {
        toast("アプリ領域に保存しました");
      }
    } catch (e) {
      if (String(e.message || e).includes("cancel")) return; // 共有キャンセルは無視
      toast(`保存に失敗: ${e.message || e}`);
    }
    return;
  }
  // ブラウザは従来どおりダウンロード
  const blob = new Blob([data], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  markBackupDone();
  toast("バックアップを保存しました 💾");
}
document.getElementById("exportBtn").addEventListener("click", exportBackup);

document.getElementById("importBtn").addEventListener("click", () => document.getElementById("importFile").click());
document.getElementById("importFile").addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data.entries) throw new Error("形式が違います");
      if (!confirm("現在のデータを、このファイルの内容で置き換えます。よろしいですか？")) return;
      store.saveEntries(data.entries || {});
      store.saveTodos(data.todos || []);
      if (typeof data.xp === "number") store.saveXp(data.xp);
      if (data.settings) {
        const cur = store.loadSettings();
        store.saveSettings({ ...data.settings, apiKey: cur.apiKey }); // APIキーは現端末のものを維持
      }
      toast("復元しました ✅");
      loadDateIntoForm(todayKey());
      refreshHeader();
      loadSettingsUI();
      refreshBackupStatus();
    } catch (err) {
      toast(`復元に失敗: ${err.message}`);
    } finally {
      e.target.value = "";
    }
  };
  reader.readAsText(file);
});

// バックアップ促し（オフラインPWAでは端末外への自動保存ができないため、7日以上でお知らせ）
function maybeRemindBackup() {
  const s = store.loadSettings();
  const has = Object.keys(store.loadEntries()).length > 0;
  const stale = !s.lastBackup || (Date.now() - s.lastBackup) > 7 * 86400000;
  if (has && stale) setTimeout(() => toast("💾 設定タブでバックアップを保存しましょう"), 1200);
}
// データ保存のたびに自動スナップショットを取る
const _saveEntries = store.saveEntries.bind(store);
store.saveEntries = e => { _saveEntries(e); autoSnapshot(); };
const _saveTodos = store.saveTodos.bind(store);
store.saveTodos = t => { _saveTodos(t); autoSnapshot(); };

// ---- タブ切り替え・トースト ----
function switchTab(name) {
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll(".tabbtn").forEach(b => b.classList.remove("active"));
  document.getElementById(`tab-${name}`).classList.add("active");
  document.querySelector(`.tabbtn[data-tab="${name}"]`).classList.add("active");
  if (name === "calendar") { renderCalendar(); renderDayDetail(calSelected); }
  if (name === "stats") renderStats(); // [OPUS 2026-07-04]
  if (name === "todo") renderTodoTab(); // [OPUS 2026-07-04]
  if (name === "settings") { loadSettingsUI(); refreshBackupStatus(); } // [OPUS 2026-07-04]
  window.scrollTo(0, 0);
}
document.querySelectorAll(".tabbtn").forEach(b => b.addEventListener("click", () => switchTab(b.dataset.tab)));

let toastTimer;
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), 2500);
}

// ---- [OPUS 2026-07-04] 空の状態（データ0）の見せ方 ----
function emptyState(emoji, msg, ctaText, ctaFn) {
  const box = document.createElement("div");
  box.className = "empty-state";
  const e = document.createElement("div"); e.className = "es-emoji"; e.textContent = emoji;
  const p = document.createElement("p"); p.textContent = msg;
  box.append(e, p);
  if (ctaText) {
    const b = document.createElement("button"); b.className = "sub-btn"; b.textContent = ctaText;
    b.onclick = ctaFn; box.appendChild(b);
  }
  return box;
}

// ---- [OPUS 2026-07-04] 習慣の目標（週あたり回数） ----
function loadHabitGoals() { return store.loadSettings().habitGoals || {}; }
function saveHabitGoal(habit, n) {
  const s = store.loadSettings();
  s.habitGoals = s.habitGoals || {};
  if (n) s.habitGoals[habit] = n; else delete s.habitGoals[habit];
  store.saveSettings(s);
}
function renderHabitGoals() {
  const row = document.getElementById("habitGoalsRow");
  if (!row) return;
  row.innerHTML = "";
  const habits = habitList();
  if (!habits.length) {
    row.appendChild(emptyState("🔁", "先に「継続してることリスト」を登録してください。"));
    return;
  }
  const goals = loadHabitGoals();
  habits.forEach(h => {
    const wrap = document.createElement("div"); wrap.className = "goal-row";
    const nm = document.createElement("span"); nm.className = "goal-name"; nm.textContent = h;
    const opts = document.createElement("div"); opts.className = "choices goal-opts";
    [0, 1, 2, 3, 4, 5, 6, 7].forEach(n => {
      const b = document.createElement("button");
      b.className = "chip goal-chip" + ((goals[h] || 0) === n ? " selected" : "");
      b.textContent = n === 0 ? "なし" : `${n}回`;
      b.onclick = () => { saveHabitGoal(h, n); renderHabitGoals(); };
      opts.appendChild(b);
    });
    wrap.append(nm, opts);
    row.appendChild(wrap);
  });
}

// ---- [OPUS 2026-07-04] 週次・月次のAIふり返り ----
async function runReview(period) {
  const settings = store.loadSettings();
  if (!settings.apiKey) { toast("設定タブでAPIキーを入れてね"); switchTab("settings"); return; }
  const days = period === "week" ? lastNDateKeys(7) : lastNDateKeys(30);
  const entries = store.loadEntries();
  const recs = days.map(k => entries[k]).filter(Boolean);
  if (recs.length < 2) { toast("記録が2日分たまると使えます"); return; }
  const btnW = document.getElementById("reviewWeekBtn"), btnM = document.getElementById("reviewMonthBtn");
  const target = period === "week" ? btnW : btnM, orig = target.textContent;
  btnW.disabled = btnM.disabled = true; target.textContent = "✍️ 作成中…";
  try {
    const summary = recs.map(e => ({
      日付: e.date, 気分: MOOD_LABEL[e.mood], 感情: e.emotions, 睡眠: e.sleep, 勉強: e.study,
      やったこと: e.activities, 食べたもの: e.foods, 会った人: e.people, 習慣: e.habits,
    }));
    const label = period === "week" ? "1週間" : "1か月";
    const next = period === "week" ? "週" : "月";
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": settings.apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({
        model: settings.model || "claude-opus-4-8", max_tokens: 2000,
        system: `あなたはユーザーに寄り添うコーチです。直近${label}のタップ記録データをもとに、(1)全体の傾向、(2)気分と行動・睡眠などの関係で気づいたこと、(3)来${next}に向けた前向きな一言、を合計200〜300字でやさしくまとめてください。データにないことは断定しないでください。`,
        messages: [{ role: "user", content: `直近${label}のデータ:\n${JSON.stringify(summary, null, 2)}` }],
      }),
    });
    if (!res.ok) { const er = await res.json().catch(() => ({})); throw new Error(er.error?.message || `APIエラー(${res.status})`); }
    const j = await res.json();
    const text = j.content.filter(b => b.type === "text").map(b => b.text).join("\n");
    const el = document.getElementById("reviewText"); el.textContent = text; el.classList.remove("hidden");
    store.saveXp(store.loadXp() + 5); refreshHeader();
    toast("ふり返りができました ✨");
  } catch (e) { toast(`失敗: ${e.message}`); }
  finally { btnW.disabled = btnM.disabled = false; target.textContent = orig; }
}
document.getElementById("reviewWeekBtn").addEventListener("click", () => runReview("week"));
document.getElementById("reviewMonthBtn").addEventListener("click", () => runReview("month"));

// ---- [OPUS 2026-07-04] 初回オンボーディング ----
let obIdx = 0;
function initOnboarding() {
  const slides = document.querySelectorAll(".ob-slide");
  const dots = document.getElementById("obDots");
  dots.innerHTML = "";
  slides.forEach(() => { const d = document.createElement("span"); d.className = "ob-dot"; dots.appendChild(d); });
  const show = i => {
    obIdx = i;
    slides.forEach((s, j) => s.classList.toggle("hidden", j !== i));
    [...dots.children].forEach((d, j) => d.classList.toggle("on", j === i));
    document.getElementById("obNext").textContent = i === slides.length - 1 ? "はじめる 🚀" : "次へ";
  };
  const finish = () => { localStorage.setItem("aidiary.onboarded", "1"); document.getElementById("onboarding").classList.add("hidden"); };
  document.getElementById("obNext").onclick = () => { if (obIdx < slides.length - 1) show(obIdx + 1); else finish(); };
  document.getElementById("obSkip").onclick = finish;
  if (!localStorage.getItem("aidiary.onboarded")) { document.getElementById("onboarding").classList.remove("hidden"); show(0); }
}

// ---- 起動 ----
loadDateIntoForm(todayKey());
refreshHeader();
maybeRemindBackup(); // [OPUS 2026-07-04] 一定期間バックアップが無ければお知らせ
initOnboarding();    // [OPUS 2026-07-04] 初回のみ案内を表示

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
