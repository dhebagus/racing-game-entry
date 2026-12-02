// Synthesised sound: no audio files. A sawtooth engine hum follows speed,
// filtered noise hisses when the car skids, and short beeps mark the
// countdown, laps, pickups and crashes. Starts on the first user gesture.

export function createAudio() {
  return {
    ctx: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    skidGain: null,
    muted: false,
    ready: false,
  };
}

/** Build the graph on first gesture; browsers forbid audio before one. */
function ensure(audio) {
  if (audio.ctx) return true;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = audio.muted ? 0 : 0.5;
    audio.master.connect(audio.ctx.destination);
    // Engine: two detuned saws through a low-pass.
    audio.engineOsc = audio.ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc.frequency.value = 60;
    const engineOsc2 = audio.ctx.createOscillator();
    engineOsc2.type = 'sawtooth';
    engineOsc2.frequency.value = 91;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    audio.engineGain = audio.ctx.createGain();
    audio.engineGain.gain.value = 0;
    audio.engineOsc.connect(filter);
    engineOsc2.connect(filter);
    filter.connect(audio.engineGain);
    audio.engineGain.connect(audio.master);
    audio.engineOsc.start();
    engineOsc2.start();
    audio.engineOsc2 = engineOsc2;
    // Skid: looped white noise through a band-pass.
    const len = audio.ctx.sampleRate;
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = audio.ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const band = audio.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1100;
    band.Q.value = 0.8;
    audio.skidGain = audio.ctx.createGain();
    audio.skidGain.gain.value = 0;
    noise.connect(band);
    band.connect(audio.skidGain);
    audio.skidGain.connect(audio.master);
    noise.start();
    audio.ready = true;
    return true;
  } catch {
    return false;
  }
}

/** Call from any user gesture (key, click) so audio may start. */
export function unlockAudio(audio) {
  if (ensure(audio) && audio.ctx.state === 'suspended') audio.ctx.resume();
}

/** Engine pitch and skid hiss follow the player's car each frame. */
export function updateEngine(audio, speed, drifting, racing) {
  if (!audio.ready || audio.muted) return;
  const ratio = Math.min(Math.abs(speed) / 640, 1);
  const target = racing ? 0.05 + ratio * 0.11 : 0;
  audio.engineGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.08);
  audio.engineOsc.frequency.setTargetAtTime(55 + ratio * 165, audio.ctx.currentTime, 0.08);
  audio.engineOsc2.frequency.setTargetAtTime(83 + ratio * 240, audio.ctx.currentTime, 0.08);
  audio.skidGain.gain.setTargetAtTime(drifting ? 0.12 : 0, audio.ctx.currentTime, 0.05);
}

function beep(audio, freq, dur, type = 'sine', vol = 0.25) {
  if (!audio.ready || audio.muted) return;
  const t = audio.ctx.currentTime;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t);
  osc.stop(t + dur);
}

export function playCountBeep(audio) { beep(audio, 440, 0.15, 'square', 0.2); }
export function playGoBeep(audio) { beep(audio, 880, 0.4, 'square', 0.25); }
export function playLapBeep(audio) { beep(audio, 660, 0.12, 'sine', 0.2); setTimeout(() => beep(audio, 990, 0.18, 'sine', 0.2), 120); }
export function playPickupBeep(audio) { beep(audio, 1320, 0.1, 'sine', 0.18); }
export function playCrashBeep(audio) { beep(audio, 110, 0.4, 'sawtooth', 0.3); }

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master) audio.master.gain.value = muted ? 0 : 0.5;
}
