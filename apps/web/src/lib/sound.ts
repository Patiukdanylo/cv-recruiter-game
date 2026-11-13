import { useUi } from '../store/ui';

/**
 * Tiny synth sound effects (WebAudio, no files to download). Browsers only allow audio after a tap,
 * so the context is created lazily and resumed on the first pointer event.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): AudioContext | null {
  if (useUi.getState().muted) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  return ctx;
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    audio();
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
}

type Tone = { f: number; to?: number; t?: number; d: number; type?: OscillatorType; v?: number };

function tones(list: Tone[]) {
  const a = audio();
  if (!a || !master) return;
  const now = a.currentTime;
  for (const n of list) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = n.type ?? 'sine';
    const t0 = now + (n.t ?? 0);
    o.frequency.setValueAtTime(n.f, t0);
    if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, t0 + n.d);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(n.v ?? 0.5, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.d);
    o.connect(g).connect(master);
    o.start(t0);
    o.stop(t0 + n.d + 0.02);
  }
}

function noise(d: number, v = 0.25, t = 0, hp = 800) {
  const a = audio();
  if (!a || !master) return;
  const len = Math.floor(a.sampleRate * d);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = hp;
  const g = a.createGain();
  g.gain.value = v;
  src.connect(f).connect(g).connect(master);
  src.start(a.currentTime + t);
}

export const sfx = {
  click: () => tones([{ f: 900, d: 0.05, type: 'triangle', v: 0.25 }]),
  right: () =>
    tones([
      { f: 660, d: 0.12, type: 'triangle' },
      { f: 990, t: 0.09, d: 0.22, type: 'triangle' },
    ]),
  wrong: () =>
    tones([
      { f: 220, to: 150, d: 0.28, type: 'square', v: 0.18 },
      { f: 196, to: 140, t: 0.12, d: 0.3, type: 'square', v: 0.14 },
    ]),
  tick: () => tones([{ f: 1500, d: 0.035, type: 'square', v: 0.12 }]),
  whoosh: () => noise(0.35, 0.18, 0, 1200),
  pop: () => tones([{ f: 420, to: 880, d: 0.12, type: 'sine', v: 0.35 }]),
  door: () => {
    noise(0.12, 0.3, 0, 300);
    tones([{ f: 140, to: 90, d: 0.25, type: 'sine', v: 0.4 }]);
  },
  step: () => noise(0.05, 0.08, 0, 2000),
  fanfare: () =>
    tones(
      [523, 659, 784, 1047, 784, 1047].map((f, i) => ({
        f,
        t: i * 0.13 + (i > 3 ? 0.1 : 0),
        d: i === 5 ? 0.7 : 0.18,
        type: 'triangle' as OscillatorType,
        v: 0.35,
      })),
    ),
  overtake: () =>
    tones([
      { f: 520, to: 1040, d: 0.18, type: 'sawtooth', v: 0.08 },
      { f: 1040, t: 0.16, d: 0.12, type: 'triangle', v: 0.2 },
    ]),
};

/** The boss "talking": one bleep per syllable-ish chunk, pitch wobbling (cartoon gibberish). */
export function yap(text: string, deep = true) {
  const a = audio();
  if (!a) return;
  const chunks = text.replace(/[^a-z ]/gi, '').split(/(?<=[aeiouy])/i).filter((c) => c.trim());
  const base = deep ? 150 : 260;
  tones(
    chunks.slice(0, 40).map((c, i) => ({
      f: base + ((c.charCodeAt(0) * 37) % 90),
      t: i * 0.075,
      d: 0.06,
      type: 'square' as OscillatorType,
      v: 0.07,
    })),
  );
}

export function setMuted(muted: boolean) {
  useUi.getState().set({ muted });
  try {
    localStorage.setItem('cv-muted', muted ? '1' : '0');
  } catch {
    /* private mode: fine */
  }
  if (muted && ctx) void ctx.suspend().catch(() => {});
}
