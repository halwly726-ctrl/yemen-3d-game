import { VOICE_CLIPS } from "./voice";

export type Sfx = "pick" | "serve" | "coin" | "order" | "angry" | "win" | "lose" | "drop" | "deny";

const KEY = "yemeni-restaurant-muted";
const MUSIC_LEVEL = 0.22;

// Maqam Hijaz on D
const SCALE = [293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 523.25, 587.33];

const PHRASES: (number | null)[][] = [
  [0, null, 1, 2, null, 2, 3, null, 4, null, 3, 2, 1, null, 0, null],
  [0, null, 1, 2, null, 2, 3, null, 4, null, 3, 2, 1, null, 0, null],
  [4, null, 4, 5, 4, null, 3, 2, 3, null, 2, 1, 2, null, null, null],
  [7, null, 6, 5, 4, null, 5, 4, 3, null, 2, 3, 2, 1, 0, null],
];

// maqsum rhythm
const DRUMS = ["D", "T", null, "T", "D", null, "T", null];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private fx!: GainNode;
  private voice!: GainNode;
  private clips = new Map<string, AudioBuffer>();
  private talking = new Set<AudioBufferSourceNode>();
  private talkingUntil = 0;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private plucks = new Map<number, AudioBuffer>();
  private noiseBuf: AudioBuffer | null = null;
  muted: boolean;

  constructor() {
    try {
      this.muted = localStorage.getItem(KEY) === "1";
    } catch {
      this.muted = false;
    }
  }

  /** Must be called from a user gesture. */
  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      this.music = this.ctx.createGain();
      this.music.gain.value = MUSIC_LEVEL;
      this.music.connect(this.master);
      this.fx = this.ctx.createGain();
      this.fx.gain.value = 0.5;
      this.fx.connect(this.master);
      this.voice = this.ctx.createGain();
      this.voice.connect(this.master);
      void this.loadVoices(this.ctx);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private async loadVoices(ctx: AudioContext) {
    await Promise.all(
      Object.entries(VOICE_CLIPS).map(async ([name, url]) => {
        try {
          // the build inlines clips as data URLs; the dev server serves real files
          const data = url.startsWith("data:")
            ? Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0)).buffer
            : await (await fetch(url)).arrayBuffer();
          this.clips.set(name, await ctx.decodeAudioData(data));
        } catch {
          /* that line simply stays silent */
        }
      }),
    );
  }

  /**
   * Speaks clips one after another. Important lines (orders) wait for their turn,
   * other remarks are skipped while somebody is already talking.
   * Returns when the line starts and how long it lasts, or null if it isn't played.
   */
  speak(names: string[], rate: number, important: boolean, lead = 0.05) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return null;
    const now = ctx.currentTime;
    const busy = this.talkingUntil > now;
    if (busy && (!important || this.talkingUntil - now > 3.5)) return null;
    const buffers = names.map((n) => this.clips.get(n)).filter((b): b is AudioBuffer => !!b);
    if (!buffers.length) return null;

    const start = busy ? this.talkingUntil + 0.3 : now + lead;
    let at = start;
    for (const buffer of buffers) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      source.connect(this.voice);
      source.onended = () => this.talking.delete(source);
      source.start(at);
      this.talking.add(source);
      at += buffer.duration / rate + 0.05;
    }
    this.talkingUntil = at;

    // lower the music while someone talks
    const music = this.music.gain;
    music.cancelScheduledValues(now);
    music.setTargetAtTime(0.06, start, 0.08);
    music.setTargetAtTime(MUSIC_LEVEL, at, 0.25);
    return { delay: start - now, duration: at - start };
  }

  stopSpeaking() {
    if (!this.ctx) return;
    for (const source of this.talking) source.stop();
    this.talking.clear();
    this.talkingUntil = 0;
    this.music.gain.cancelScheduledValues(this.ctx.currentTime);
    this.music.gain.setTargetAtTime(MUSIC_LEVEL, this.ctx.currentTime, 0.1);
  }

  setMuted(m: boolean) {
    this.muted = m;
    try {
      localStorage.setItem(KEY, m ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.03);
  }

  private pluckBuffer(freq: number) {
    let buf = this.plucks.get(freq);
    if (buf || !this.ctx) return buf;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 1.1);
    buf = this.ctx.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);
    const period = Math.round(sr / freq);
    const ring = new Float32Array(period);
    for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;
    for (let i = 0; i < len; i++) {
      const k = i % period;
      const v = ring[k];
      ring[k] = (v + ring[(k + 1) % period]) * 0.4975;
      out[i] = v * Math.min(1, (len - i) / (sr * 0.1));
    }
    this.plucks.set(freq, buf);
    return buf;
  }

  private pluck(freq: number, t: number, gain: number, dest: AudioNode) {
    const buf = this.pluckBuffer(freq);
    if (!buf || !this.ctx) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(dest);
    src.start(t);
  }

  private tone(freq: number, t: number, dur: number, type: OscillatorType, gain: number, dest: AudioNode, to?: number) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private tek(t: number, gain: number) {
    if (!this.ctx) return;
    if (!this.noiseBuf) {
      this.noiseBuf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.1), this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 3200;
    f.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(this.music);
    src.start(t);
  }

  sfx(name: Sfx) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const d = this.fx;
    switch (name) {
      case "pick":
        this.pluck(587.33, t, 0.8, d);
        this.tone(880, t, 0.08, "sine", 0.18, d);
        break;
      case "drop":
        this.tone(420, t, 0.14, "triangle", 0.3, d, 180);
        break;
      case "serve":
        [587.33, 739.99, 880].forEach((f, i) => this.pluck(f, t + i * 0.07, 0.8, d));
        break;
      case "coin":
        this.tone(987.77, t, 0.09, "square", 0.12, d);
        this.tone(1318.5, t + 0.08, 0.28, "square", 0.12, d);
        break;
      case "order":
        this.tone(1046.5, t, 0.22, "sine", 0.2, d);
        this.tone(783.99, t + 0.12, 0.3, "sine", 0.18, d);
        break;
      case "angry":
        this.tone(220, t, 0.45, "sawtooth", 0.18, d, 90);
        this.tone(233, t, 0.45, "sawtooth", 0.14, d, 96);
        break;
      case "deny":
        this.tone(200, t, 0.1, "square", 0.08, d);
        break;
      case "win":
        [293.66, 369.99, 440, 587.33, 739.99, 880].forEach((f, i) => this.pluck(f, t + i * 0.11, 0.9, d));
        this.tone(587.33, t + 0.7, 0.8, "triangle", 0.18, d);
        break;
      case "lose":
        [440, 392, 369.99, 311.13, 293.66].forEach((f, i) => this.pluck(f, t + i * 0.2, 0.9, d));
        break;
    }
  }

  startMusic() {
    if (!this.ctx || this.timer !== null) return;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    const eighth = 60 / 98 / 2;
    this.timer = window.setInterval(() => {
      const ctx = this.ctx!;
      if (this.nextTime < ctx.currentTime - 0.5) this.nextTime = ctx.currentTime + 0.05;
      while (this.nextTime < ctx.currentTime + 0.15) {
        const s = this.step % (16 * PHRASES.length);
        const phrase = PHRASES[Math.floor(s / 16)];
        const note = phrase[s % 16];
        if (note !== null) {
          this.pluck(SCALE[note], this.nextTime, 0.75, this.music);
          if (s % 4 === 0) this.pluck(SCALE[note] * 2, this.nextTime + 0.02, 0.18, this.music);
        }
        if (s % 8 === 0) this.pluck(146.83, this.nextTime, 0.8, this.music);
        const drum = DRUMS[s % 8];
        if (drum === "D") this.tone(130, this.nextTime, 0.2, "sine", 0.5, this.music, 58);
        else if (drum === "T") this.tek(this.nextTime, 0.45);
        this.nextTime += eighth;
        this.step++;
      }
    }, 30);
  }

  stopMusic() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  dispose() {
    this.stopMusic();
    void this.ctx?.close();
    this.ctx = null;
  }
}
