// Tiny WebAudio synth: no audio files, every sound is an oscillator blip
// shaped by an envelope. Created lazily on the first user gesture.
let ctx = null;
let enabled = true;

export function setSound(on) { enabled = on; }
export function soundOn() { return enabled; }

function tone(freq, dur, type = "sine", gain = 0.08, slideTo = null, delay = 0) {
  if (!enabled) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch { /* audio is decoration; never break the game for it */ }
}

export function playEvent(event) {
  switch (event) {
    case "step": tone(220, 0.05, "triangle", 0.015); break;
    case "bump": tone(90, 0.09, "square", 0.03, 60); break;
    case "barred": tone(140, 0.16, "square", 0.04, 110); tone(140, 0.16, "square", 0.04, 110, 0.18); break;
    case "ember": tone(880, 0.14, "sine", 0.07); tone(1320, 0.2, "sine", 0.06, null, 0.09); break;
    case "pit": tone(300, 0.3, "sawtooth", 0.05, 70); break;
    case "wisp": tone(1200, 0.35, "sine", 0.07, 300); break;
    case "hint": tone(660, 0.12, "sine", 0.05); tone(990, 0.16, "sine", 0.05, null, 0.1); break;
    case "won": [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, "triangle", 0.08, null, i * 0.13)); break;
    case "lost": [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, "triangle", 0.07, null, i * 0.16)); break;
  }
}
