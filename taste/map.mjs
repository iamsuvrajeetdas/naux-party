// Writes the taste map: an interactive 3D page of the graph from graph.mjs and the finds from discover.mjs.
// Run with Node 24:  node taste/map.mjs imports/lets-go.graph.json imports/lets-go.discover.json <out.html> ["Playlist name"]
// The page holds the playlist itself, so write it outside the repo (or into imports/, which git ignores).
import { readFileSync, writeFileSync } from "node:fs";
import { RING, SEGMENTS } from "./graph.mjs";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function payload(graph, discover) {
  const nodes = graph.nodes.map((n) => n.kind === "song" ? { i: n.id, k: "s", l: n.label, a: n.artist, m: n.mood, y: n.year }
    : n.kind === "artist" ? { i: n.id, k: "a", l: n.label, n: n.songs, ms: n.moods } : { i: n.id, k: "m", m: n.mood });
  const links = graph.links.map((l) => [l.source, l.target, l.kind === "core" ? "c" : "a"]);
  for (const [mood, picks] of Object.entries(discover.picks)) {
    for (const p of picks) {
      nodes.push({ i: `new:${p.id}`, k: "n", l: p.title, a: p.channel, m: mood, v: p.id });
      links.push([`new:${p.id}`, `mood:${mood}`, "c"]);
    }
  }
  return { nodes, links };
}

export function hubArtist(graph) {
  return graph.nodes.filter((n) => n.kind === "artist").sort((a, b) => b.moods.length - a.moods.length || b.songs - a.songs)[0];
}

export function page(graph, discover, name) {
  const data = payload(graph, discover);
  const hub = hubArtist(graph);
  const songs = graph.nodes.filter((n) => n.kind === "song");
  const picksTotal = Object.values(discover.picks).flat().length;
  const bySize = [...graph.segments].sort((a, b) => b.count - a.count);
  const partners = (code) => graph.bridges.filter((b) => b.between.includes(code)).slice(0, 3)
    .map((b) => { const other = b.between.find((c) => c !== code); return `${SEGMENTS[other].name} <span class="num">${b.weight}</span>`; });
  const card = (s) => `
    <article class="mood" id="mood-${s.code}">
      <header><span class="dot" style="--c: var(--m-${s.code})"></span><h3>${esc(s.name)}</h3><span class="num">${s.count} songs · ${s.share}%</span></header>
      <p class="feel">${esc(s.mood)}</p>
      <h4>Core songs</h4><ol>${s.core.map((c) => `<li>${esc(c)}</li>`).join("")}</ol>
      <h4>Signature artists</h4><p>${esc(s.seeds.join(", "))}</p>
      <h4>Branches to</h4><p>${partners(s.code).join(" · ") || "none"}</p>
      <h4>New on YouTube</h4><ul class="finds">${(discover.picks[s.code] ?? []).map((p) => `<li><a href="https://youtu.be/${esc(p.id)}" target="_blank" rel="noopener">${esc(p.title)}</a><span>${esc(p.channel)}</span></li>`).join("") || "<li>Nothing new from a trusted channel yet.</li>"}</ul>
    </article>`;
  const maxBridge = graph.bridges[0]?.weight ?? 1;
  const bridgeRows = graph.bridges.slice(0, 10).map((b) => `
      <li><span class="pair">${b.between.map((c) => `<span class="dot" style="--c: var(--m-${c})"></span>${SEGMENTS[c].name}`).join(" <span class='and'>and</span> ")}</span>
        <span class="bar"><span style="width: ${Math.max(4, Math.round((100 * b.weight) / maxBridge))}%"></span></span>
        <span class="num">${b.weight}</span><span class="via">through ${esc(b.artists.join(", "))}</span></li>`).join("");
  const table = bySize.map((s) => `
      <h3><span class="dot" style="--c: var(--m-${s.code})"></span>${esc(s.name)} <span class="num">${s.count}</span></h3>
      <div class="scroll"><table><thead><tr><th>Song</th><th>Artists</th><th class="num">Year</th></tr></thead><tbody>${songs.filter((n) => n.mood === s.code)
        .map((n) => `<tr><td>${esc(n.label)}</td><td>${esc(n.artist)}</td><td class="num">${n.year || ""}</td></tr>`).join("")}</tbody></table></div>`).join("");

  return `<title>${esc(name)} Taste Map</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap">
<style>
  /* Layout: the 3D map leads, with the mood filters right above it; then the eight mood cores, where they meet, and every song. */
  :root {
    color-scheme: dark;
    --bg: #121211; --surface: #1a1a19; --panel: #20201e; --line: #31312d;
    --ink: #f0efec; --ink-2: #c3c2b7; --ink-3: #94938a;
    --display: "Syne", "Avenir Next", system-ui, sans-serif;
    --body: "Inter", system-ui, -apple-system, "Segoe UI", sans-serif;
    --mono: "IBM Plex Mono", ui-monospace, "SF Mono", monospace;
    ${Object.entries(SEGMENTS).map(([c, s]) => `--m-${c}: ${s.color};`).join(" ")}
  }
  body { background: var(--bg); color: var(--ink); font: 15px/1.55 var(--body); }
  .wrap { max-width: 1180px; margin: 0 auto; padding-block: 28px 64px; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); display: grid; gap: 28px; }
  .eyebrow { font: 500 12px/1 var(--mono); letter-spacing: 0.12em; text-transform: uppercase; color: var(--ink-3); margin: 0 0 10px; }
  h1 { font: 800 clamp(34px, 6vw, 60px)/1 var(--display); letter-spacing: -0.02em; margin: 0; text-wrap: balance; }
  .lede { max-width: 62ch; color: var(--ink-2); margin: 14px 0 0; font-size: 17px; }
  .hub { margin: 10px 0 0; color: var(--ink); }
  .hub strong { font-weight: 600; }
  .num { font-family: var(--mono); font-variant-numeric: tabular-nums; color: var(--ink-3); font-size: 13px; }
  .dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: var(--c); flex: none; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chips button { display: inline-flex; align-items: center; gap: 8px; font: 500 13px/1 var(--body); color: var(--ink); background: var(--panel); border: 1px solid var(--line); border-radius: 999px; padding: 8px 12px; cursor: pointer; }
  .chips button[aria-pressed="true"] { border-color: var(--ink-2); background: #2a2a27; }
  .chips button:focus-visible, a:focus-visible, summary:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .stage { position: relative; height: clamp(420px, 70vh, 760px); border-radius: 14px; overflow: hidden; background: var(--surface); border: 1px solid var(--line); }
  #map { position: absolute; inset: 0; }
  .hub-label { position: absolute; transform: translate(-50%, -150%); pointer-events: none; font: 600 12px/1 var(--mono); letter-spacing: 0.08em; text-transform: uppercase; color: var(--ink); text-shadow: 0 0 6px #000, 0 0 2px #000; white-space: nowrap; }
  .hint { position: absolute; right: 12px; top: 12px; font: 12px/1.3 var(--body); color: var(--ink-3); pointer-events: none; text-align: right; }
  .detail { position: absolute; left: 12px; bottom: 12px; max-width: min(340px, calc(100% - 24px)); background: rgba(24, 24, 22, 0.94); border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; font-size: 14px; }
  .detail h3 { margin: 0 0 4px; font: 600 16px/1.3 var(--body); }
  .detail p { margin: 2px 0; color: var(--ink-2); }
  .detail a { color: var(--ink); }
  .key { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 13px; color: var(--ink-3); margin: 0; }
  .key span { display: inline-flex; align-items: center; gap: 6px; }
  .scene-tooltip, .float-tooltip-kap { font: 13px/1.4 var(--body) !important; background: rgba(24, 24, 22, 0.94); color: var(--ink); border: 1px solid var(--line); border-radius: 8px; padding: 6px 9px; }
  h2 { font: 700 26px/1.15 var(--display); margin: 0 0 14px; text-wrap: balance; }
  .moods { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 270px), 1fr)); gap: 16px; }
  .mood { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 16px; min-width: 0; }
  .mood header { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .mood h3 { font: 700 20px/1.1 var(--display); margin: 0; flex: 1; }
  .feel { color: var(--ink-2); margin: 6px 0 4px; }
  .mood h4 { font: 500 11px/1 var(--mono); letter-spacing: 0.1em; text-transform: uppercase; color: var(--ink-3); margin: 14px 0 6px; }
  .mood ol, .mood ul { margin: 0; padding-left: 18px; display: grid; gap: 3px; }
  .mood p { margin: 0; }
  .finds { list-style: none; padding: 0 !important; gap: 7px !important; }
  .finds a { color: var(--ink); text-decoration-color: var(--ink-3); text-underline-offset: 3px; overflow-wrap: anywhere; }
  .finds span { display: block; font-size: 12px; color: var(--ink-3); }
  .bridges { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
  .bridges li { display: grid; grid-template-columns: minmax(0, 15rem) minmax(60px, 1fr) 3.5rem; gap: 4px 12px; align-items: center; }
  .pair { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .and { color: var(--ink-3); }
  .bar { height: 8px; background: var(--line); border-radius: 4px; overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--ink-2); border-radius: 4px; }
  .via { grid-column: 1 / -1; font-size: 13px; color: var(--ink-3); }
  details { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; }
  summary { cursor: pointer; font-weight: 600; }
  details h3 { display: flex; align-items: center; gap: 8px; font: 700 17px/1.2 var(--display); margin: 22px 0 8px; }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: 14px; }
  th, td { text-align: left; padding: 5px 10px 5px 0; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { font: 500 11px/1 var(--mono); letter-spacing: 0.1em; text-transform: uppercase; color: var(--ink-3); }
  .method { color: var(--ink-3); font-size: 14px; max-width: 75ch; }
  @media (max-width: 560px) { .bridges li { grid-template-columns: minmax(0, 1fr) 3rem; } .bar { grid-column: 1 / -1; grid-row: 2; } }
</style>

<div class="wrap">
  <header>
    <p class="eyebrow">Spotify playlist · ${songs.length} songs · ${graph.nodes.filter((n) => n.kind === "artist").length} artists who branch</p>
    <h1>${esc(name)} Taste Map</h1>
    <p class="lede">Every song sits on one of eight mood cores. Artists who show up in more than one mood are the branches between them, and the songs with the most branches inside a mood are its core.</p>
    <p class="hub">The center of your graph is <strong>${esc(hub.label)}</strong>: ${hub.songs} songs across ${hub.moods.length} moods. ${picksTotal} new songs on YouTube sit on the outer branches.</p>
  </header>

  <section aria-label="Map">
    <div class="chips" role="group" aria-label="Show a mood">
      <button type="button" data-mood="" aria-pressed="true">All moods</button>
      ${RING.map((c) => `<button type="button" data-mood="${c}" aria-pressed="false"><span class="dot" style="--c: var(--m-${c})"></span>${SEGMENTS[c].name} <span class="num">${graph.segments.find((s) => s.code === c).count}</span></button>`).join("")}
    </div>
    <div class="stage" style="margin-top: 12px">
      <div id="map" role="img" aria-label="3D map of ${songs.length} songs around eight mood hubs, linked by shared artists"></div>
      <div id="labels"></div>
      <p class="hint">Drag to turn · scroll or pinch to zoom<br>Click a dot for details</p>
      <div class="detail" id="detail" hidden></div>
    </div>
    <p class="key" style="margin-top: 10px"><span><span class="dot" style="--c: var(--ink-2)"></span>small dot: one of your songs, in its mood's color</span><span><span class="dot" style="--c: #ffffff"></span>white dot: a new song on YouTube</span><span><span class="dot" style="--c: #6f6e68"></span>grey dot: an artist who branches between songs</span></p>
  </section>

  <section aria-labelledby="cores"><h2 id="cores">The eight mood cores</h2><div class="moods">${bySize.map(card).join("")}</div></section>

  <section aria-labelledby="meet"><h2 id="meet">Where your moods meet</h2><ul class="bridges">${bridgeRows}</ul>
    <p class="method" style="margin-top: 12px">A branch is a pair of songs in two moods that share an artist. The more branches two moods share, the smoother a set can move between them.</p></section>

  <details><summary>All ${songs.length} songs by mood</summary>${table}</details>

  <p class="method">How this was made: each song's mood was set by ear and knowledge of the song or artist, since Spotify no longer gives apps its audio measurements. Branches come from shared artists, which on Spotify include film composers and lyricists. New songs come from the YouTube Data API, kept only from the artists' own channels or real labels, released since June 2025 (any year for Throwback), playable in India, and not already in the playlist.</p>
</div>

<script type="application/json" id="graph-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script src="https://cdn.jsdelivr.net/npm/3d-force-graph@1.79.1/dist/3d-force-graph.min.js"></script>
<script>
(() => {
  const COLORS = ${JSON.stringify(Object.fromEntries(Object.entries(SEGMENTS).map(([c, s]) => [c, s.color])))};
  const NAMES = ${JSON.stringify(Object.fromEntries(Object.entries(SEGMENTS).map(([c, s]) => [c, s.name])))};
  const RING = ${JSON.stringify(RING)};
  const DIM = "#2c2c29", ARTIST = "#6f6e68", NEW = "#ffffff";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const raw = JSON.parse(document.getElementById("graph-data").textContent);
  const nodes = raw.nodes;
  const byId = new Map(nodes.map((n) => [n.i, n]));
  const links = raw.links.map(([source, target, k]) => ({ source, target, k }));
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Mood hubs stay fixed on a ring, in the order whose neighbors are always told apart.
  const R = 240;
  RING.forEach((c, j) => {
    const hub = byId.get("mood:" + c);
    const a = (j / RING.length) * 2 * Math.PI;
    Object.assign(hub, { fx: R * Math.cos(a), fy: R * Math.sin(a), fz: 0 });
  });

  let focus = "";
  const touches = (n) => !focus || (n.k === "a" ? n.ms.includes(focus) : n.m === focus);
  const color = (n) => !touches(n) ? DIM : n.k === "a" ? ARTIST : n.k === "n" ? NEW : COLORS[n.m];
  const end = (x) => typeof x === "object" ? x : byId.get(x);
  const visible = (l) => touches(end(l.source)) && touches(end(l.target));
  const tip = (n) => n.k === "m" ? "<b>" + NAMES[n.m] + "</b>"
    : n.k === "a" ? "<b>" + esc(n.l) + "</b><br>" + n.n + " songs · " + n.ms.map((m) => NAMES[m]).join(", ")
    : "<b>" + esc(n.l) + "</b><br>" + esc(n.a) + "<br>" + (n.k === "n" ? "New on YouTube · " : "") + NAMES[n.m];

  const el = document.getElementById("map");
  const Graph = new ForceGraph3D(el, { controlType: "orbit" })
    .backgroundColor("#1a1a19")
    .showNavInfo(false)
    .nodeId("i")
    .nodeVal((n) => n.k === "m" ? 70 : n.k === "a" ? 1.5 + n.n * 0.6 : n.k === "n" ? 2.4 : 1.2)
    .nodeColor(color)
    .nodeOpacity(0.95)
    .nodeResolution(12)
    .nodeLabel(tip)
    .linkColor((l) => l.k === "c" ? COLORS[(typeof l.source === "object" ? l.source : byId.get(l.source)).m] : "#4a4a45")
    .linkOpacity(0.22)
    .linkVisibility((l) => visible(l))
    .onNodeClick(show)
    .graphData({ nodes, links });
  Graph.d3Force("link").distance((l) => l.k === "c" ? 34 : 26).strength((l) => l.k === "c" ? 0.5 : 0.06);
  Graph.d3Force("charge").strength(-14);
  Graph.cameraPosition({ x: 0, y: -320, z: 680 }, { x: 0, y: 0, z: 0 });
  const controls = Graph.controls();
  if (controls && !still) { controls.autoRotate = true; controls.autoRotateSpeed = 0.5; }

  new ResizeObserver(() => Graph.width(el.clientWidth).height(el.clientHeight)).observe(el);

  // A name label over each mood hub, following it as the map turns.
  const labels = document.getElementById("labels");
  const tags = RING.map((c) => { const t = document.createElement("div"); t.className = "hub-label"; t.textContent = NAMES[c]; labels.append(t); return [c, t]; });
  (function place() {
    for (const [c, t] of tags) {
      const h = byId.get("mood:" + c);
      const p = Graph.graph2ScreenCoords(h.x ?? h.fx, h.y ?? h.fy, h.z ?? h.fz);
      t.style.left = p.x + "px"; t.style.top = p.y + "px";
      t.style.opacity = !focus || focus === c ? "1" : "0.35";
    }
    requestAnimationFrame(place);
  })();

  const detail = document.getElementById("detail");
  function show(n) {
    if (controls) controls.autoRotate = false;
    detail.hidden = false;
    detail.innerHTML = n.k === "m" ? "<h3>" + NAMES[n.m] + "</h3><p>A mood core. Click its name above the map to show only this mood.</p>"
      : n.k === "a" ? "<h3>" + esc(n.l) + "</h3><p>" + n.n + " songs in your playlist</p><p>Moods: " + n.ms.map((m) => NAMES[m]).join(", ") + "</p>"
      : n.k === "n" ? "<h3>" + esc(n.l) + "</h3><p>" + esc(n.a) + "</p><p>New for " + NAMES[n.m] + " · <a href='https://youtu.be/" + esc(n.v) + "' target='_blank' rel='noopener'>Play on YouTube</a></p>"
      : "<h3>" + esc(n.l) + "</h3><p>" + esc(n.a) + "</p><p>" + NAMES[n.m] + (n.y ? " · " + n.y : "") + "</p>";
  }

  for (const b of document.querySelectorAll(".chips button")) {
    b.addEventListener("click", () => {
      focus = b.dataset.mood;
      for (const x of document.querySelectorAll(".chips button")) x.setAttribute("aria-pressed", String(x === b));
      Graph.nodeColor((n) => color(n)).linkVisibility((l) => visible(l)); // new functions, so the map redraws
      const hub = focus && byId.get("mood:" + focus);
      Graph.cameraPosition(hub ? { x: hub.fx * 1.9, y: hub.fy * 1.9, z: 300 } : { x: 0, y: -320, z: 680 }, hub ? { x: hub.fx, y: hub.fy, z: 0 } : { x: 0, y: 0, z: 0 }, still ? 0 : 900);
    });
  }
})();
</script>
`;
}

if (import.meta.main) {
  const [graphFile, discoverFile, out, name = "Let's Go"] = process.argv.slice(2);
  const html = page(JSON.parse(readFileSync(graphFile, "utf8")), JSON.parse(readFileSync(discoverFile, "utf8")), name);
  writeFileSync(out, html);
  console.log(`wrote ${out} (${Math.round(html.length / 1024)} KB)`);
}
