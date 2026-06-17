// Tips_SE iPad — WebAudio 低遅延ミキサー
// デスクトップ版 engine.py の思想を移植:
//   全音源を AudioBuffer として事前デコードし常駐 → 再生は source.start(0) で即発音。
//   常駐 AudioContext にノードを繋ぐだけなので、再生のたびにデバイスを開閉しない。

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.clips = new Map();    // id -> AudioBuffer（事前デコード済み）
    this.padGains = new Map(); // id -> GainNode（パッド毎の音量, 常駐）
    this.voices = new Map();   // id -> Set<voice>（再生中ボイス）
    this.masterGain = 1.0;
  }

  get ready() { return !!this.ctx && this.ctx.state === "running"; }

  // iOS では初回ユーザー操作で resume する必要がある
  async start() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx({ latencyHint: "interactive" });
      this.master = this.ctx.createGain();
      this.master.gain.value = this.masterGain;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state !== "running") await this.ctx.resume();
  }

  // 音源(ArrayBuffer)を AudioBuffer 化して常駐させる（＝事前デコード）
  async loadClip(id, arrayBuffer) {
    if (!this.ctx) await this.start();
    const buf = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
    this.clips.set(id, buf);
    if (!this.padGains.has(id)) {
      const g = this.ctx.createGain();
      g.gain.value = 1.0;
      g.connect(this.master);
      this.padGains.set(id, g);
    }
    return buf;
  }

  hasClip(id) { return this.clips.has(id); }

  unloadClip(id) {
    this.stop(id, 0);
    this.clips.delete(id);
    const g = this.padGains.get(id);
    if (g) { try { g.disconnect(); } catch (e) {} this.padGains.delete(id); }
  }

  setPadGain(id, gain) {
    const g = this.padGains.get(id);
    if (g) g.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.01);
  }

  setMasterGain(v) {
    this.masterGain = v;
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.01);
  }

  isPlaying(id) {
    const s = this.voices.get(id);
    return !!(s && s.size);
  }

  activeVoiceCount() {
    let n = 0;
    for (const s of this.voices.values()) n += s.size;
    return n;
  }

  // 再生。即ボイスを追加するだけ＝発音遅延ほぼゼロ。
  // 各ボイスは voiceGain を必ず挟み、フェードを常に適用できるようにする。
  play(id, { loop = false, fadeIn = 0, exclusive = false } = {}) {
    const buf = this.clips.get(id);
    if (!buf) return null;
    if (exclusive) this.stopAll(0.02);

    const now = this.ctx.currentTime;
    const padGain = this.padGains.get(id);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = loop;

    const vGain = this.ctx.createGain();
    if (fadeIn > 0) {
      vGain.gain.setValueAtTime(0.0001, now);
      vGain.gain.linearRampToValueAtTime(1.0, now + fadeIn);
    } else {
      vGain.gain.setValueAtTime(1.0, now);
    }
    src.connect(vGain);
    vGain.connect(padGain);

    let set = this.voices.get(id);
    if (!set) { set = new Set(); this.voices.set(id, set); }
    const voice = { src, vGain, set };
    set.add(voice);
    src.onended = () => { set.delete(voice); };
    src.start();
    return voice;
  }

  stop(id, fadeOut = 0) {
    const set = this.voices.get(id);
    if (!set) return;
    for (const v of Array.from(set)) this._stopVoice(v, fadeOut);
  }

  stopAll(fadeOut = 0) {
    for (const set of this.voices.values())
      for (const v of Array.from(set)) this._stopVoice(v, fadeOut);
  }

  toggle(id, opts = {}) {
    if (this.isPlaying(id)) this.stop(id, opts.fadeOut || 0);
    else this.play(id, opts);
  }

  _stopVoice(v, fadeOut) {
    const now = this.ctx.currentTime;
    try {
      if (fadeOut > 0) {
        // フェード中は鳴り続けるので、消えるのは onended に任せる
        v.vGain.gain.cancelScheduledValues(now);
        v.vGain.gain.setValueAtTime(Math.max(0.0001, v.vGain.gain.value), now);
        v.vGain.gain.linearRampToValueAtTime(0.0001, now + fadeOut);
        v.src.stop(now + fadeOut);
      } else {
        // 即時停止は onended を待たず同期的に除去して状態を即反映
        v.set.delete(v);
        v.src.stop();
      }
    } catch (e) { /* 二重stop等は無視 */ }
  }
}
