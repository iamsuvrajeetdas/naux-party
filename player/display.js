// The page's colours. They come from each song's YouTube thumbnail, which is only read for its colours and never
// shown, and are turned into dark, sandy clay tones.

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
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

// Dark, sandy clay tones of a colour, like tea-coloured clay: the clay itself (light text reads on it), its darker
// edge, and the near-black table it sits on. The hue stays; the saturation is kept low, like earth.
export function clayTones(hex) {
  const [h, s] = toHsl(hexToRgb(hex));
  const earthy = clamp(s, 0.2, 0.42);
  return {
    clay: rgbToHex(fromHsl([h, earthy, 0.3])),
    edge: rgbToHex(fromHsl([h, earthy * 0.9, 0.19])),
    table: rgbToHex(fromHsl([h, earthy * 0.55, 0.1])),
  };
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
