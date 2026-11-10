// Our own transition sounds, made in the browser with the Web Audio API. They play alongside YouTube's audio and
// never touch it: YouTube allows no changes to its audio and only one player playing at a time. So every
// transition takes the shape DJs and producers build with, using only the song's volume and this layer:
//   strip   the playing song is taken away in two stages while noise rises (or, going down, a soft wash falls),
//   build   on a beat grid, while the next song already runs silently a little before its drop: kicks and a
//           snare roll that doubles in speed, the riser climbing with it,
//   breath  half a beat of silence,
//   drop    the next song comes in on the downbeat, landing on a kick, a sub sliding down and a crash.
// It is all drums and noise, with no pitch, so it never clashes with a song's key. The clay controls make their
// own small sounds here too: a squish as a finger presses in, a pop as the clay springs back.
let ctx = null;
let noise = null;
let master = null; // every transition sound goes through this, so Mute can silence them all
let muted = false;
let clicks = true; // the controls' squish and pop; the setup screen can switch them off

// Call from a click: browsers only let a page make sound after the user has interacted with it.
export function unlockFx() {
  try {
    ctx ??= new AudioContext();
    if (!master) {
      master = new GainNode(ctx, { gain: muted ? 0 : 1 });
      master.connect(ctx.destination);
    }
    ctx.resume().catch(() => {});
  } catch {
    ctx = null; // no Web Audio here: the songs still play, just without the transition sounds
  }
}

export function muteFx(on) {
  muted = on;
  if (master) master.gain.value = on ? 0 : 1;
}

export function clickSounds(on) {
  clicks = on;
}

// A finger pressing into clay: a soft low thump and a short squelch.
export function squishFx() {
  if (!ctx || !clicks) return;
  const t = ctx.currentTime;
  const thump = new OscillatorNode(ctx, { type: "sine" });
  thump.frequency.setValueAtTime(150, t);
  thump.frequency.exponentialRampToValueAtTime(55, t + 0.09);
  blip(thump, 0.45, t, 0.12);
  const squelch = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer() });
  const filter = new BiquadFilterNode(ctx, { type: "bandpass", Q: 2.5 });
  filter.frequency.setValueAtTime(280, t);
  filter.frequency.exponentialRampToValueAtTime(1100, t + 0.07);
  squelch.connect(filter);
  blip(squelch, 0.22, t, 0.09, filter);
}

// The clay springing back: a small upward pop.
export function popFx() {
  if (!ctx || !clicks) return;
  const t = ctx.currentTime;
  const pop = new OscillatorNode(ctx, { type: "sine" });
  pop.frequency.setValueAtTime(260, t);
  pop.frequency.exponentialRampToValueAtTime(480, t + 0.05);
  blip(pop, 0.14, t, 0.07);
}

// The focus timer's bell: two soft notes a fifth apart. It rings even with button sounds off; Mute silences it.
export function chimeFx() {
  if (!ctx) return;
  const t = ctx.currentTime;
  blip(new OscillatorNode(ctx, { type: "sine", frequency: 660 }), 0.2, t, 1.2);
  blip(new OscillatorNode(ctx, { type: "sine", frequency: 990 }), 0.16, t + 0.18, 1.4);
}

// Plays `source` (heard through `node`) with a fast rise to `level` and a fall over `seconds`.
function blip(source, level, at, seconds, node = source) {
  const gain = new GainNode(ctx, { gain: 0.0001 });
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  node.connect(gain).connect(master);
  source.start(at);
  source.stop(at + seconds + 0.02);
}

// The sound under each kind of strip: noise through a filter that sweeps while the song fades, its level at
// the cut, and the level it holds while the next song gets ready.
const STRIPS = {
  drop: { type: "bandpass", q: 2, from: 400, to: 5000, peak: 0.07, hold: 0.05 }, // rises: the build is coming
  blend: { type: "highpass", q: 0.7, from: 7000, to: 4000, peak: 0.07, hold: 0.025, swell: true }, // a reversed cymbal into the cut
  cut: { type: "highpass", q: 0.7, from: 7000, to: 4000, peak: 0.05, hold: 0.025, swell: true },
  ease: { type: "lowpass", q: 0.7, from: 2500, to: 400, peak: 0.04, hold: 0.025 }, // falls away softly
};

// Starts the strip now; it peaks `strip` seconds from now, when the playing song cuts. `beat` is one beat in
// seconds. Call build(inSeconds) once the next song is playing silently, with the time left until its drop;
// release(seconds) lets the sound go (a fall); cancel() silences all of it at once (you skipped mid-build).
export function bridge(kind, strip, beat) {
  if (!ctx) return { build() {}, release() {}, cancel() {} };
  const shape = STRIPS[kind] ?? STRIPS.blend;
  const t = ctx.currentTime;
  const out = new GainNode(ctx); // everything this transition plays goes through here, so it can be cut short
  out.connect(master);
  const span = Math.max(0.1, strip);
  const source = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer(), loop: true });
  const filter = new BiquadFilterNode(ctx, { type: shape.type, Q: shape.q });
  filter.frequency.setValueAtTime(shape.from, t);
  filter.frequency.exponentialRampToValueAtTime(shape.to, t + span);
  const gain = new GainNode(ctx, { gain: 0.0001 });
  gain.gain.setValueAtTime(0.0001, t);
  // A reversed cymbal stays quiet and swells only at the end; a riser climbs all the way.
  if (shape.swell) gain.gain.setValueAtTime(0.0001, t + span * 0.6);
  gain.gain.exponentialRampToValueAtTime(shape.peak, t + span);
  gain.gain.setTargetAtTime(shape.hold, t + span, 0.25);
  source.connect(filter).connect(gain).connect(out);
  source.start(t);
  source.stop(t + span + 12); // gives up if the next song never starts
  let done = false;
  const fade = (at, seconds) => {
    hold(gain.gain, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    source.stop(at + seconds + 0.05);
  };
  return {
    build(inSeconds) {
      if (done) return;
      done = true;
      const now = ctx.currentTime;
      const drop = now + Math.max(0, inSeconds);
      if (kind === "drop") {
        // One bar before the drop, or what is left of it: kicks on the beat, a snare roll that goes from eighths
        // to sixteenths to thirty-seconds, the riser climbing, then half a beat of silence.
        const breath = drop - beat / 2;
        const from = Math.max(now, drop - 4 * beat);
        for (let k = 4; k >= 1; k--) if (drop - k * beat >= from - 0.001) kick(out, drop - k * beat, 0.35 + 0.05 * (4 - k));
        for (let at = from, n = 0; at < breath - 0.01; n++) {
          const beatsLeft = (drop - at) / beat;
          const step = beatsLeft > 2 ? beat / 2 : beatsLeft > 1 ? beat / 4 : beat / 8;
          snare(out, at, 0.05 + 0.2 * (1 - beatsLeft / 4));
          at += step;
        }
        filter.frequency.cancelScheduledValues(now);
        filter.frequency.setValueAtTime(Math.max(shape.to, filter.frequency.value), now);
        filter.frequency.exponentialRampToValueAtTime(9000, breath);
        hold(gain.gain, now);
        gain.gain.exponentialRampToValueAtTime(0.09, breath);
        gain.gain.setValueAtTime(0.0001, breath + 0.01);
        source.stop(breath + 0.05);
        kick(out, drop, 0.7);
        subDrop(out, drop);
        crash(out, drop);
      } else if (kind === "ease") {
        fade(now, Math.max(0.5, inSeconds));
      } else {
        // A one-beat fill: a clap on the off-beat, then the kick that brings the next song in.
        fade(now, Math.max(0.05, drop - beat / 2 - now));
        clap(out, drop - beat / 2, 0.22);
        kick(out, drop, 0.5);
      }
    },
    release(seconds = 0.3) {
      if (done) return;
      done = true;
      fade(ctx.currentTime, seconds);
    },
    cancel() {
      done = true;
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      setTimeout(() => out.disconnect(), 500);
    },
  };
}

// Pins an automated value where it is now, so a new ramp starts from there.
function hold(param, at) {
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(at);
  else {
    param.cancelScheduledValues(at);
    param.setValueAtTime(param.value, at);
  }
}

function kick(dest, at, level) {
  const tone = new OscillatorNode(ctx, { type: "sine" });
  tone.frequency.setValueAtTime(150, at);
  tone.frequency.exponentialRampToValueAtTime(45, at + 0.12);
  const gain = new GainNode(ctx, { gain: 0.0001 });
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
  tone.connect(gain).connect(dest);
  tone.start(at);
  tone.stop(at + 0.32);
}

function snare(dest, at, level) {
  burst(dest, at, level, { type: "bandpass", frequency: 1800, Q: 0.8 }, 0.09);
}

function clap(dest, at, level) {
  for (const offset of [0, 0.011, 0.023]) burst(dest, at + offset, level, { type: "bandpass", frequency: 1200, Q: 1.2 }, 0.12);
}

function crash(dest, at) {
  burst(dest, at, 0.12, { type: "highpass", frequency: 5000, Q: 0.7 }, 1.4);
}

// The "whoom" under a drop: a sub that slides down and pulls the next song in.
function subDrop(dest, at) {
  const tone = new OscillatorNode(ctx, { type: "sine" });
  tone.frequency.setValueAtTime(110, at);
  tone.frequency.exponentialRampToValueAtTime(35, at + 0.9);
  const gain = new GainNode(ctx, { gain: 0.0001 });
  gain.gain.setValueAtTime(0.4, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 1);
  tone.connect(gain).connect(dest);
  tone.start(at);
  tone.stop(at + 1.05);
}

function burst(dest, at, level, filterOptions, decay) {
  const source = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer() });
  const filter = new BiquadFilterNode(ctx, filterOptions);
  const gain = new GainNode(ctx, { gain: 0.0001 });
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  source.connect(filter).connect(gain).connect(dest);
  source.start(at);
  source.stop(at + decay + 0.02);
}

function noiseBuffer() {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noise;
}
