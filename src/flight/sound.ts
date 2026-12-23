import type { CategoryId } from "@/content/types";

/**
 * Sound. Off until the visitor turns it on, and the choice is remembered.
 * Every sound is made in the browser with the Web Audio API, so there are no
 * files to license and nothing downloads. Nothing on the site depends on it.
 */
export type Sound = "on" | "off";
const SOUND_KEY = "dv-sound";

let setting: Sound = "off";
let loaded = false;

export function getSound(): Sound {
  if (!loaded && typeof localStorage !== "undefined") {
    loaded = true;
    try {
      if (localStorage.getItem(SOUND_KEY) === "on") setting = "on";
    } catch {
      /* storage may be blocked: sound stays off */
    }
  }
  return setting;
}

export function setSound(s: Sound) {
  setting = s;
  try {
    localStorage.setItem(SOUND_KEY, s);
  } catch {
    /* the choice still applies to this visit */
  }
  if (s === "on") start();
  fadeMaster();
  window.dispatchEvent(new Event("dv:sound"));
}

export function subscribeSound(cb: () => void) {
  window.addEventListener("dv:sound", cb);
  return () => window.removeEventListener("dv:sound", cb);
}

/** A remembered "on" starts at the visitor's first gesture, as browsers require. */
export function resumeSound() {
  if (getSound() !== "on") return;
  const begin = () => {
    window.removeEventListener("pointerdown", begin);
    window.removeEventListener("keydown", begin);
    start();
    fadeMaster();
  };
  window.addEventListener("pointerdown", begin);
  window.addEventListener("keydown", begin);
}

/** What the flight is doing, each value 0..1. */
export type SoundMix = { engine: number; rumble: number; wind: number; world: CategoryId | null };

/** Each world's ambience: two low tones, and how much they waver. */
const AMBIENCE: Record<CategoryId | "space", { tones: [number, number]; level: number; waver: number }> = {
  space: { tones: [55, 82.4], level: 0.05, waver: 0.2 },
  "client-systems": { tones: [110, 164.8], level: 0.06, waver: 0.15 },
  "tools-products": { tones: [73.4, 110], level: 0.07, waver: 0.1 },
  "creative-games": { tones: [130.8, 196], level: 0.05, waver: 0.35 },
  "concept-lab": { tones: [61.7, 92.5], level: 0.07, waver: 0.5 },
  partnerships: { tones: [146.8, 220], level: 0.045, waver: 0.2 },
};

type Voices = {
  ctx: AudioContext;
  master: GainNode;
  engine: { gain: GainNode; filter: BiquadFilterNode; low: OscillatorNode };
  rumble: GainNode;
  wind: { gain: GainNode; filter: BiquadFilterNode };
  ambience: { gain: GainNode; tones: [OscillatorNode, OscillatorNode]; waver: GainNode };
};

let voices: Voices | null = null;

function start() {
  if (voices) return void voices.ctx.resume();
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  // Two seconds of noise, looped: the source of the rumble and the wind.
  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = noiseBuffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  noise.loop = true;
  noise.start();

  const gain = (to: AudioNode, value = 0) => {
    const g = ctx.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  };
  const filter = (type: BiquadFilterType, frequency: number, q: number, to: AudioNode) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    f.connect(to);
    return f;
  };
  const tone = (type: OscillatorType, frequency: number, to: AudioNode) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = frequency;
    o.connect(to);
    o.start();
    return o;
  };

  // The engine: a low hum whose pitch and brightness rise with speed.
  const engineGain = gain(master);
  const engineFilter = filter("lowpass", 120, 3, engineGain);
  const low = tone("sawtooth", 38, engineFilter);
  tone("sine", 57, engineGain);

  // The launch rumble: noise, filtered down to a roar felt more than heard.
  const rumble = gain(master);
  noise.connect(filter("lowpass", 90, 0.7, rumble));

  // Wind through the atmosphere on entry and departure.
  const windGain = gain(master);
  const windFilter = filter("bandpass", 600, 0.8, windGain);
  noise.connect(windFilter);

  // Each world's ambience, wavering slowly.
  const ambienceGain = gain(master);
  const tones: [OscillatorNode, OscillatorNode] = [tone("sine", 55, ambienceGain), tone("triangle", 82.4, ambienceGain)];
  const waver = ctx.createGain();
  waver.gain.value = 0;
  waver.connect(ambienceGain.gain);
  tone("sine", 0.13, waver);

  voices = { ctx, master, engine: { gain: engineGain, filter: engineFilter, low }, rumble, wind: { gain: windGain, filter: windFilter }, ambience: { gain: ambienceGain, tones, waver } };
  document.addEventListener("visibilitychange", fadeMaster);
  document.addEventListener("click", click, true);
}

/** Fades everything in or out: off, or the tab hidden, is silence. */
function fadeMaster() {
  if (!voices) return;
  const on = setting === "on" && document.visibilityState === "visible";
  if (on) voices.ctx.resume();
  voices.master.gain.setTargetAtTime(on ? 0.8 : 0, voices.ctx.currentTime, 0.25);
}

/** A soft click for the cockpit's controls and links. */
function click(e: Event) {
  if (!voices || setting !== "on" || !(e.target as Element).closest?.("a, button")) return;
  const { ctx, master } = voices;
  const now = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(1500, now);
  o.frequency.exponentialRampToValueAtTime(700, now + 0.05);
  g.gain.setValueAtTime(0.06, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
  o.connect(g).connect(master);
  o.start(now);
  o.stop(now + 0.08);
}

let lastMix = 0;

/** Follows the flight. Called every frame; changes glide, so the mix never jumps. */
export function updateSound(mix: SoundMix) {
  if (!voices || setting !== "on") return;
  const now = voices.ctx.currentTime;
  if (now - lastMix < 0.1) return;
  lastMix = now;
  const glide = (param: AudioParam, value: number, time = 0.4) => param.setTargetAtTime(value, now, time);
  const { engine, rumble, wind, ambience } = voices;
  glide(engine.gain.gain, 0.04 + mix.engine * 0.12);
  glide(engine.filter.frequency, 120 + mix.engine * 900);
  glide(engine.low.frequency, 38 + mix.engine * 26);
  glide(rumble.gain, mix.rumble * 0.5, 0.2);
  glide(wind.gain.gain, mix.wind * 0.18);
  glide(wind.filter.frequency, 450 + mix.wind * 700);
  const a = AMBIENCE[mix.world ?? "space"];
  glide(ambience.tones[0].frequency, a.tones[0], 1.5);
  glide(ambience.tones[1].frequency, a.tones[1], 1.5);
  glide(ambience.gain.gain, a.level, 1.5);
  glide(ambience.waver.gain, a.level * a.waver, 1.5);
}
