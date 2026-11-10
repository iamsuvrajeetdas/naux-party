// Run with Node 24: node --test "player/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { hexToRgb, luminance, paletteFrom, readable, shades, toHsl } from "./display.js";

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

test("readable lightens a dark colour until small text in it reads on the page, and keeps a light one", () => {
  const navy = readable("#1a237e");
  assert.ok(luminance(hexToRgb(navy)) >= 0.3, navy);
  assert.equal(hue(navy), hue("#1a237e"));
  assert.equal(readable("#ffd400"), "#ffd400");
});

test("shades gives the colour and two neighbours on the colour wheel", () => {
  const [base, up, down] = shades("#e8553d");
  assert.deepEqual([hue(base), hue(up), hue(down)], [8, 40, 336]);
});
