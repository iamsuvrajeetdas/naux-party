// The show's moving backdrop. Its colours come from each song's YouTube thumbnail, which is only read for its
// colours and never shown. It drifts faster for higher-energy songs and swells gently at the song's tempo; it
// can't follow the actual beat, because the page never touches YouTube's audio.

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const css = (rgb, alpha = 1) => `rgb(${rgb.map((v) => Math.round(v)).join(" ")} / ${alpha})`;
export const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const rgbToHex = (rgb) => `#${rgb.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("")}`;

// [hue 0-360, saturation 0-1, lightness 0-1]
export function toHsl(rgb) {
  const [r, g, b] = rgb.map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}

export function fromHsl([h, s, l]) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map((v) => (v + l - c / 2) * 255);
}

// Relative luminance, as WCAG contrast uses it.
export function luminance(rgb) {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const vivid = ([h, s, l]) => [h, Math.max(s, 0.72), clamp(l, 0.5, 0.62)];
const hueGap = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

// Up to three main colours of an image from its RGBA pixels, the most present first and at least 40 degrees of
// hue apart (so a face doesn't give two near-identical browns); [] for a grey image.
export function paletteFrom(data) {
  const buckets = Array.from({ length: 12 }, () => ({ weight: 0, rgb: [0, 0, 0] })); // 30 degrees of hue each
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    const rgb = [data[i], data[i + 1], data[i + 2]];
    const [h, s, l] = toHsl(rgb);
    if (s < 0.25 || l < 0.12 || l > 0.9) continue; // greys, near-black and near-white say nothing
    const weight = s * (1 - Math.abs(2 * l - 1));
    const bucket = buckets[Math.floor(h / 30) % 12];
    bucket.weight += weight;
    rgb.forEach((v, j) => { bucket.rgb[j] += v * weight; });
    total += weight;
  }
  if (total < (data.length / 4) * 0.02) return [];
  const picked = [];
  for (const b of buckets.filter((b) => b.weight >= total * 0.06).sort((a, b) => b.weight - a.weight)) {
    const hsl = vivid(toHsl(b.rgb.map((v) => v / b.weight)));
    if (picked.length < 3 && picked.every((p) => hueGap(p[0], hsl[0]) >= 40)) picked.push(hsl);
  }
  return picked.map((hsl) => rgbToHex(fromHsl(hsl)));
}

// The colour and its two neighbours on the colour wheel, for an image with fewer than three colours.
export function shades(hex) {
  const [h, s, l] = vivid(toHsl(hexToRgb(hex)));
  return [0, 32, -32].map((d) => rgbToHex(fromHsl([(h + d + 360) % 360, s, l])));
}

// The colour, lightened until small text in it reads well on the near-black page (about 6.5:1).
export function readable(hex) {
  if (luminance(hexToRgb(hex)) >= 0.3) return hex;
  let [h, s, l] = toHsl(hexToRgb(hex));
  while (luminance(fromHsl([h, s, l])) < 0.3 && l < 0.96) l += 0.02;
  return rgbToHex(fromHsl([h, s, l]));
}

const thumbnails = new Map();

// The main colours of a video's thumbnail; [] when it can't be read.
export function artColors(id) {
  if (!thumbnails.has(id)) {
    thumbnails.set(id, new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous"; // i.ytimg.com allows it, so the pixels can be read
      img.onload = () => {
        try {
          const canvas = Object.assign(document.createElement("canvas"), { width: 48, height: 27 });
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, 48, 27);
          resolve(paletteFrom(ctx.getImageData(0, 0, 48, 27).data));
        } catch {
          resolve([]); // the browser refused to share the pixels
        }
      };
      img.onerror = () => resolve([]);
      img.src = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
    }));
  }
  return thumbnails.get(id);
}

// Draws soft blobs of the song's colours on `canvas`. With `still` (reduced motion) it draws one frame per change.
export function startBackdrop(canvas, still) {
  const ctx = canvas.getContext("2d");
  const blobs = [
    { ax: 0.9, ay: 1.1, px: 0, py: 0.5, r: 0.62 },
    { ax: 1.3, ay: 0.7, px: 2.1, py: 1.7, r: 0.5 },
    { ax: 0.6, ay: 1.4, px: 4.2, py: 3.1, r: 0.56 },
    { ax: 1.1, ay: 0.9, px: 5.3, py: 4.4, r: 0.4 },
  ];
  const dark = Array.from({ length: 3 }, () => [24, 24, 26]);
  let from = dark;
  let to = dark;
  let mixedAt = -1e9;
  let bpm = 100;
  let energy = 6;
  let hitAt = -1e9;
  let frame = 0;

  const fit = () => {
    canvas.width = Math.ceil(canvas.clientWidth / 2) || 1; // half resolution: the blobs are soft anyway
    canvas.height = Math.ceil(canvas.clientHeight / 2) || 1;
  };
  const mix = (now) => {
    const k = clamp((now - mixedAt) / 1400, 0, 1);
    const e = k * k * (3 - 2 * k);
    return to.map((c, i) => c.map((v, j) => from[i][j] + (v - from[i][j]) * e));
  };

  function draw(now) {
    const { width: w, height: h } = canvas;
    const t = now / 1000;
    const colors = mix(now);
    const swell = still ? 0 : 0.5 - 0.5 * Math.cos((2 * Math.PI * t * bpm) / 60);
    const hit = still ? 0 : Math.max(0, 1 - (now - hitAt) / 900);
    const speed = 0.05 + energy * 0.014;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = css(colors[0].map((v) => v * 0.14));
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "screen";
    blobs.forEach((b, i) => {
      const x = w * (0.5 + 0.42 * Math.sin(t * speed * b.ax + b.px));
      const y = h * (0.5 + 0.38 * Math.cos(t * speed * b.ay + b.py));
      const r = Math.max(w, h) * b.r * (1 + 0.06 * swell + 0.18 * hit);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, css(colors[i % 3], 0.8 + 0.2 * hit));
      g.addColorStop(1, css(colors[i % 3], 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }

  function loop(now) {
    draw(now);
    frame = requestAnimationFrame(loop);
  }

  addEventListener("resize", () => {
    fit();
    draw(performance.now());
  });
  fit();
  return {
    // Three colours; they blend in over a second and a half unless `instant`.
    setColors(hexes, instant = false) {
      const now = performance.now();
      from = instant ? hexes.map(hexToRgb) : mix(now);
      to = hexes.map(hexToRgb);
      mixedAt = instant || still ? -1e9 : now;
      if (still) draw(now);
    },
    setTempo(beatsPerMinute, level) {
      bpm = beatsPerMinute;
      energy = level;
    },
    hit() {
      hitAt = performance.now();
    },
    run(on) {
      cancelAnimationFrame(frame);
      if (!on) return;
      fit();
      if (still) draw(performance.now());
      else frame = requestAnimationFrame(loop);
    },
  };
}
