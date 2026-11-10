// Run with Node 24: node --test "player/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { clayTones, hexToRgb, luminance, paletteFrom, shades, toHsl } from "./display.js";

const pixels = (...groups) => Uint8ClampedArray.from(groups.flatMap(([n, rgb]) => Array.from({ length: n }, () => [...rgb, 255]).flat()));
const hue = (hex) => Math.round(toHsl(hexToRgb(hex))[0]);

test("paletteFrom finds an image's main colours, most present first, and none in a grey one", () => {
  const colors = paletteFrom(pixels([70, [220, 40, 40]], [30, [40, 60, 220]], [40, [128, 128, 128]], [20, [5, 5, 5]]));
  assert.equal(colors.length, 2);
  assert.equal(hue(colors[0]), 0); // the red
  assert.ok(Math.abs(hue(colors[1]) - 233) <= 2, colors[1]); // the blue
  assert.deepEqual(paletteFrom(pixels([999, [120, 120, 125]], [1, [255, 0, 0]])), []);
  const face = paletteFrom(pixels([60, [180, 100, 60]], [40, [190, 130, 60]], [20, [40, 60, 220]]));
  assert.deepEqual(face.map(hue), [hue(face[0]), 233]); // the second brown is too close to the first, so the blue comes next
});

test("clayTones turns any colour into dark sandy clay that light text reads on, over a darker edge and table", () => {
  const ink = luminance(hexToRgb("#f3e7d7"));
  const contrast = (l) => (ink + 0.05) / (l + 0.05);
  for (const hex of ["#1a237e", "#ffd400", "#e8553d", "#0d4a60", "#7a1fa2", "#2e7d32"]) {
    const { clay, edge, table } = clayTones(hex);
    const [c, e, t] = [clay, edge, table].map((x) => luminance(hexToRgb(x)));
    assert.ok(t < e && e < c, `${hex}: table, edge and clay get lighter in that order`);
    assert.ok(contrast(c) >= 4.5, `${hex}: the page's light text on its clay`);
    assert.ok(Math.abs(hue(clay) - hue(hex)) <= 4, `${hex}: keeps its hue`);
  }
});

test("shades gives the colour and two neighbours on the colour wheel", () => {
  const [base, up, down] = shades("#e8553d");
  assert.deepEqual([hue(base), hue(up), hue(down)], [8, 40, 336]);
});
