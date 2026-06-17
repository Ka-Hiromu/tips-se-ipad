// Tips_SE iPad — UI / パッドグリッド / 配線
import { AudioEngine } from "./engine.js";
import * as store from "./storage.js";

const engine = new AudioEngine();

const DEFAULT_PRESET = () => ({
  rows: 4, cols: 4, masterGain: 1.0, defaultFadeOut: 0.3, pads: [],
});

let preset = DEFAULT_PRESET();
let editMode = false;

const $ = (sel) => document.querySelector(sel);
const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };

// ---- プリセット/パッド ----
function ensurePads() {
  const n = preset.rows * preset.cols;
  const byIndex = new Map(preset.pads.map(p => [p.index, p]));
  preset.pads = Array.from({ length: n }, (_, i) => byIndex.get(i) || newPad(i));
}
function newPad(i) {
  return { index: i, soundId: "", name: "", gain: 1.0, loop: false,
           exclusive: false, fadeIn: 0, fadeOut: 0 };
}
const savePreset = () => store.savePreset(preset);

// ---- 起動 ----
async function boot() {
  if ("serviceWorker" in navigator) {
    try { await navigator.serviceWorker.register("./sw.js"); } catch (e) {}
  }
  const saved = await store.loadPreset();
  if (saved) preset = Object.assign(DEFAULT_PRESET(), saved);
  ensurePads();
  buildGrid();
  $("#master").value = Math.round(preset.masterGain * 100);
  $("#masterVal").textContent = `${Math.round(preset.masterGain * 100)}%`;

  // iOSのオーディオ解錠: 最初のタップで AudioContext を起動し、音源を復元
  $("#unlock").addEventListener("click", onUnlock, { once: true });
}

async function onUnlock() {
  $("#unlockMsg").textContent = "起動中…";
  await engine.start();
  engine.setMasterGain(preset.masterGain);
  await reloadAllClips();
  $("#unlock").classList.add("hidden");
}

async function reloadAllClips() {
  const assigned = preset.pads.filter(p => p.soundId);
  let done = 0;
  for (const p of assigned) {
    try {
      const blob = await store.getSound(p.soundId);
      if (blob) {
        const ab = await blob.arrayBuffer();
        await engine.loadClip(p.soundId, ab);
        engine.setPadGain(p.soundId, p.gain);
      }
    } catch (e) { console.warn("load failed", p.index, e); }
    done++;
    $("#unlockMsg").textContent = `読み込み中… ${done}/${assigned.length}`;
    refreshPad(p.index);
  }
}

// ---- グリッド構築 ----
function buildGrid() {
  const grid = $("#grid");
  grid.innerHTML = "";
  grid.style.gridTemplateColumns = `repeat(${preset.cols}, 1fr)`;
  grid.style.gridTemplateRows = `repeat(${preset.rows}, 1fr)`;
  for (const p of preset.pads) grid.appendChild(buildPad(p));
}

function buildPad(p) {
  const cell = el("div", "pad");
  cell.dataset.index = p.index;
  cell.id = `pad-${p.index}`;

  const num = el("div", "pad-num");
  num.textContent = p.index + 1;
  cell.appendChild(num);

  const label = el("div", "pad-label");
  cell.appendChild(label);

  const fader = el("input", "pad-fader");
  fader.type = "range"; fader.min = 0; fader.max = 150; fader.value = Math.round(p.gain * 100);
  fader.addEventListener("input", (e) => {
    e.stopPropagation();
    p.gain = (+fader.value) / 100;
    engine.setPadGain(p.soundId, p.gain);
    savePreset();
  });
  fader.addEventListener("pointerdown", (e) => e.stopPropagation());
  cell.appendChild(fader);

  cell.addEventListener("click", () => onPadTap(p));
  paintPad(cell, p);
  return cell;
}

function paintPad(cell, p) {
  const label = cell.querySelector(".pad-label");
  const fader = cell.querySelector(".pad-fader");
  if (p.soundId) {
    const tags = [];
    if (p.loop) tags.push("⟳");
    if (p.exclusive) tags.push("EXCL");
    label.textContent = (p.name || "(音源)") + (tags.length ? "  " + tags.join(" ") : "");
    cell.classList.remove("empty");
    fader.style.display = "";
    fader.value = Math.round(p.gain * 100);
  } else {
    label.textContent = editMode ? "＋ 音源を割当" : "（空き）";
    cell.classList.add("empty");
    fader.style.display = "none";
  }
}

function refreshPad(index) {
  const cell = $(`#pad-${index}`);
  if (cell) paintPad(cell, preset.pads[index]);
}

// ---- 操作 ----
function onPadTap(p) {
  if (editMode) { openPadSheet(p); return; }
  if (!p.soundId) return;
  if (!engine.hasClip(p.soundId)) return;
  engine.toggle(p.soundId, { loop: p.loop, fadeIn: p.fadeIn,
                             fadeOut: p.fadeOut, exclusive: p.exclusive });
}

function setEditMode(on) {
  editMode = on;
  $("#editToggle").classList.toggle("active", on);
  document.body.classList.toggle("edit", on);
  for (const p of preset.pads) refreshPad(p.index);
}

// ---- パッド設定シート ----
let sheetPad = null;
function openPadSheet(p) {
  sheetPad = p;
  $("#sheetTitle").textContent = `パッド ${p.index + 1}`;
  $("#fName").value = p.name;
  $("#fGain").value = Math.round(p.gain * 100);
  $("#fLoop").checked = p.loop;
  $("#fExcl").checked = p.exclusive;
  $("#fIn").value = p.fadeIn;
  $("#fOut").value = p.fadeOut;
  $("#sheetAssigned").style.display = p.soundId ? "" : "none";
  $("#padSheet").classList.remove("hidden");
}
function closePadSheet() { $("#padSheet").classList.add("hidden"); sheetPad = null; }

function applyPadSheet() {
  const p = sheetPad; if (!p) return;
  p.name = $("#fName").value.trim();
  p.gain = (+$("#fGain").value) / 100;
  p.loop = $("#fLoop").checked;
  p.exclusive = $("#fExcl").checked;
  p.fadeIn = +$("#fIn").value || 0;
  p.fadeOut = +$("#fOut").value || 0;
  engine.setPadGain(p.soundId, p.gain);
  savePreset();
  refreshPad(p.index);
}

// ---- 音源割当 ----
async function assignFileToPad(p, file) {
  const id = `snd_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  await store.putSound(id, file);
  // 旧音源を破棄
  if (p.soundId) { engine.unloadClip(p.soundId); store.delSound(p.soundId); }
  p.soundId = id;
  if (!p.name) p.name = file.name.replace(/\.[^.]+$/, "");
  try {
    const ab = await file.arrayBuffer();
    await engine.loadClip(id, ab);
    engine.setPadGain(id, p.gain);
  } catch (e) {
    alert("この音源は再生できません: " + file.name);
  }
  savePreset();
  refreshPad(p.index);
}

function clearPad(p) {
  if (p.soundId) { engine.unloadClip(p.soundId); store.delSound(p.soundId); }
  Object.assign(p, newPad(p.index));
  savePreset();
  refreshPad(p.index);
}

// ---- アプリ設定（グリッド等） ----
function openAppSheet() {
  $("#aRows").value = preset.rows;
  $("#aCols").value = preset.cols;
  $("#aFadeOut").value = preset.defaultFadeOut;
  $("#appSheet").classList.remove("hidden");
}
function applyAppSheet() {
  preset.rows = Math.max(1, Math.min(8, +$("#aRows").value || 4));
  preset.cols = Math.max(1, Math.min(8, +$("#aCols").value || 4));
  preset.defaultFadeOut = +$("#aFadeOut").value || 0;
  ensurePads();
  buildGrid();
  savePreset();
}

// ---- 再生状態の反映 ----
function tickPlaying() {
  for (const p of preset.pads) {
    const cell = $(`#pad-${p.index}`);
    if (!cell) continue;
    const playing = p.soundId && engine.isPlaying(p.soundId);
    cell.classList.toggle("playing", !!playing);
  }
  $("#voices").textContent = `再生中: ${engine.activeVoiceCount()}`;
}

// ---- イベント配線 ----
function wire() {
  $("#stopAll").addEventListener("click", () => engine.stopAll(preset.defaultFadeOut));
  $("#master").addEventListener("input", () => {
    const v = (+$("#master").value) / 100;
    preset.masterGain = v;
    engine.setMasterGain(v);
    $("#masterVal").textContent = `${$("#master").value}%`;
    savePreset();
  });
  $("#editToggle").addEventListener("click", () => setEditMode(!editMode));
  $("#appMenu").addEventListener("click", openAppSheet);

  // パッド設定シート
  $("#sheetApply").addEventListener("click", () => { applyPadSheet(); closePadSheet(); });
  $("#sheetClose").addEventListener("click", closePadSheet);
  $("#sheetClear").addEventListener("click", () => {
    if (sheetPad && confirm("このパッドをクリアしますか？")) { clearPad(sheetPad); closePadSheet(); }
  });
  $("#sheetAssign").addEventListener("click", () => $("#fileInput").click());
  $("#fileInput").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (file && sheetPad) { await assignFileToPad(sheetPad, file); openPadSheet(sheetPad); }
    e.target.value = "";
  });

  // アプリ設定シート
  $("#appApply").addEventListener("click", () => { applyAppSheet(); $("#appSheet").classList.add("hidden"); });
  $("#appClose").addEventListener("click", () => $("#appSheet").classList.add("hidden"));

  setInterval(tickPlaying, 100);
}

wire();
boot();

// デバッグ用ハンドル（開発時の自動テストから利用）
window.__TIPS = {
  engine, store,
  get preset() { return preset; },
  assignFileToPad, onUnlock, setEditMode,
};
