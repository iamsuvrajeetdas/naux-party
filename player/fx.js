// Our own transition sounds, made in the browser with the Web Audio API: a rising noise sweep under the
// fade-out and a low hit as the next song starts. They play alongside YouTube's audio and never touch it.
let ctx = null;

// Call from a click: browsers only let a page make sound after the user has interacted with it.
export function unlockFx() {
  try {
    ctx ??= new AudioContext();
    ctx.resume().catch(() => {});
  } catch {
    ctx = null; // no Web Audio here: the songs still play, just without the transition sounds
  }
}

export function riser(seconds) {
  if (!ctx || seconds < 0.3) return;
  const t = ctx.currentTime;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = new AudioBufferSourceNode(ctx, { buffer });
  const band = new BiquadFilterNode(ctx, { type: "bandpass", Q: 4 });
  band.frequency.setValueAtTime(300, t);
  band.frequency.exponentialRampToValueAtTime(6000, t + seconds);
  const gain = new GainNode(ctx);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.12, t + seconds * 0.9);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  noise.connect(band).connect(gain).connect(ctx.destination);
  noise.start(t);
}

export function impact() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const tone = new OscillatorNode(ctx, { type: "sine" });
  tone.frequency.setValueAtTime(120, t);
  tone.frequency.exponentialRampToValueAtTime(40, t + 0.35);
  const gain = new GainNode(ctx);
  gain.gain.setValueAtTime(0.5, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
  tone.connect(gain).connect(ctx.destination);
  tone.start(t);
  tone.stop(t + 0.5);
}
