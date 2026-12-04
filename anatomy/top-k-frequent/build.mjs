import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";
import { TESTS, simulate } from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "top-k-frequent.html");
for (const t of TESTS) if ([...simulate(t.nums, t.k).answer].sort().join() !== [...t.want].sort().join()) throw new Error("model disagrees with tests");

const WIDTH = 600;
const HEIGHT = 340;

// World layout (z up). Back: feed rail of input chips. Middle: tally pucks. Front: heap tray.
const PLATE = { x: -106, y: -82, w: 212, d: 164, r: 8 };
const PLATE_H = 10, FOOT_H = 5;
const FEED = { x: -92, y: -70, w: 184, d: 22, r: 3 };
const FEED_H = 3;
const FEED_Y = FEED.y + FEED.d / 2;
const FEED_X = Array.from({ length: 9 }, (_, i) => -76 + i * 19);
const HOME_Y = -18, HOME_X = [-60, 0, 60];
const LANE_Y = 16;
const BAY_Y = 50, STAGE_X = -50, BAY_X = [0, 50];
const STOP_PARK = 86;
const PUCK = 13, PUCK_H = 4;
const CHIP_R = 8.4, CHIP_H = 3.6;
const TRAY = { x: -74, y: BAY_Y - 21, w: 176, d: 42, r: 4 };
const LABEL = { x: -96, y: 22, w: 22, d: 14, r: 1.2 };

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [HOME_X[0], HOME_Y, PUCK_H + CHIP_H * 4 + 16], [HOME_X[2], HOME_Y, PUCK_H + CHIP_H * 4 + 16]],
  WIDTH, HEIGHT, { pad: 14, azimuth: 40 },
);

const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (pts, style) => k.dotsSvg(pts, style);
const byDepth = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const sq = (x, y, half, r = 4) => ({ x: x - half, y: y - half, w: half * 2, d: half * 2, r });

function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 20))) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid", inner: L(k.sideSeam(PLATE, -4, P), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // front ruler strip
  const strip = { x: -60, y: PLATE.y + PLATE.d - 14, w: 150, d: 6, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const t = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 4, 5, strip.y + 0.8, 0.6, [1.8, 3.4], P);
  out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + 3, 0.6]), at([strip.x + strip.w - 2, strip.y + 3, 0.6])], { size: 0.45 }));
  // side ruler along the left edge
  const side = { x: PLATE.x + 9, y: -66, w: 6, d: 76, r: 1 };
  out.push(S(k.slabOf(side, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const st = k.topTicks(side.y + 4, side.y + side.d - 4, 4, 5, side.x + 0.8, 0.6, [1.8, 3.4], P, "y");
  out.push(L(st.minor, { tone: "lo" }), L(st.major, { tone: "mid" }));
  out.push(D([at([side.x + 3, side.y + 2, 0.6]), at([side.x + 3, side.y + side.d - 2, 0.6])], { size: 0.45 }));
  // label plate
  out.push(S(k.slabOf(LABEL, 0, 0.8, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(LABEL, 1.6), 0.8, P, 4), { tone: "faint" }));
  out.push(D([at([LABEL.x + 2.2, LABEL.y + 7, 0.8]), at([LABEL.x + LABEL.w - 2.2, LABEL.y + 7, 0.8])], { size: 0.4 }));
  [[4, 14], [7, 10], [10, 12]].forEach(([dy, len]) => out.push(L(k.lineOnTop([LABEL.x + 4, LABEL.y + dy], [LABEL.x + 4 + len, LABEL.y + dy], 0.8, P), { tone: "lo", free: true })));
  return out.join("");
}

function feedRail() {
  const out = [];
  out.push(S(k.slabOf(FEED, 0, FEED_H, P, 4, 0.6), { tone: "mid", inner: L(k.sideSeam(FEED, 1.4, P, 4), { tone: "faint" }) }));
  out.push(L(FEED_X.map((x) => k.ring(x, FEED_Y, CHIP_R + 0.8, FEED_H, P, 32)).join(""), { tone: "faint" }));
  out.push(L(k.lineOnTop([FEED.x, FEED.y + 2], [FEED.x + FEED.w, FEED.y + 2], FEED_H, P), { tone: "faint" }));
  for (const x of [FEED.x - 6, FEED.x + FEED.w]) {
    out.push(S(k.slabOf({ x, y: FEED.y - 2, w: 6, d: FEED.d + 4, r: 1.2 }, 0, 7, P, 3, 0.5), { tone: "mid" }));
    out.push(D([at([x + 3, FEED.y + 3, 7]), at([x + 3, FEED.y + FEED.d - 3, 7])], { size: 0.45 }));
  }
  // thumb screw on the front face of each end stop (clamps the rail)
  for (const x of [FEED.x - 3, FEED.x + FEED.w + 3]) {
    const y0 = FEED.y + FEED.d + 2;
    out.push(S(k.slabOf({ x: x - 1.4, y: y0, w: 2.8, d: 2.4, r: 0.8 }, 1.6, 3.6, P, 2), { tone: "mid", crease: "none" }));
    out.push(S(k.cylinder(x, y0 + 4.2, 2.4, 0.6, 6, P, 20), { tone: "mid" }));
    out.push(L(k.knurl(x, y0 + 4.2, 2.4, 0.6, 6.6, 16, P), { tone: "lo" }));
    out.push(D([at([x, y0 + 4.2, 6.6])], { size: 0.45, tone: "lo" }));
  }
  return out.join("");
}

function benchInlays() {
  const out = [];
  // home pads: one per distinct value
  for (const x of HOME_X) {
    const pad = sq(x, HOME_Y, PUCK + 3, 5);
    out.push(S(k.slabOf(pad, 0, 0.5, P, 5), { tone: "lo", crease: "none", flat: true }));
    out.push(L(k.planOutline(k.insetPlan(pad, 1.4), 0.5, P, 5), { tone: "faint" }));
    out.push(D(k.corners(pad, 2.4).map(([px, py]) => at([px, py, 0.5])), { size: 0.4, tone: "lo" }));
  }
  // lane groove from the pads to the tray
  out.push(L(k.planOutline({ x: -76, y: LANE_Y - 2, w: 152, d: 4, r: 2 }, 0, P, 4), { tone: "faint" }));
  // heap tray: stage, root bay, bay 1, k-stop park, on one sunk panel
  out.push(S(k.slabOf(TRAY, 0, 0.5, P, 5), { tone: "lo", crease: "none", flat: true }));
  out.push(L(k.planOutline(k.insetPlan(TRAY, 1.4), 0.5, P, 5), { tone: "faint" }));
  out.push(L(k.planOutline(sq(STAGE_X, BAY_Y, PUCK + 2, 4), 0.5, P, 4), { tone: "lo" }));
  out.push(L(k.planOutline(sq(BAY_X[1], BAY_Y, PUCK + 2, 4), 0.5, P, 4), { tone: "mid" }));
  out.push(L(k.planOutline(sq(BAY_X[0], BAY_Y, PUCK + 2, 4), 0.5, P, 4), { tone: "lit" }));
  // tray bushings: guide posts at three corners (the fourth is the k-stop's park)
  for (const [x, y] of byDepth([[TRAY.x + 4.5, TRAY.y + 4.5], [TRAY.x + TRAY.w - 4.5, TRAY.y + 4.5], [TRAY.x + 4.5, TRAY.y + TRAY.d - 4.5]])) {
    out.push(S(k.cylinder(x, y, 3, 0.5, 1.4, P, 20), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 1.9, 1.9, 2.6, P, 18, 0.3), { tone: "mid" }));
    out.push(L(k.ring(x, y, 0.8, 4.5, P, 12), { tone: "lo" }));
  }
  // k-stop guide grooves
  for (const dy of [-11, 11]) out.push(L(k.planOutline({ x: BAY_X[1] - 10, y: BAY_Y + dy - 1, w: TRAY.x + TRAY.w - 1.4 - (BAY_X[1] - 10), d: 2, r: 1 }, 0.5, P, 3), { tone: "faint" }));
  return out.join("");
}

function chipArt() {
  const out = [];
  out.push(S(k.cylinder(0, 0, CHIP_R, 0, CHIP_H, P, 40, 0.5), { tone: "hi", crease: "lo", inner: L(k.sideArc(0, 0, CHIP_R, CHIP_H / 2, P, 32), { tone: "faint" }) }));
  out.push(L(k.ring(0, 0, CHIP_R - 1.8, CHIP_H, P, 36), { tone: "faint" }));
  out.push(k.faceTextSvg(k.topMatrix([0, 2.2], CHIP_H, P, "x"), "0", { size: 6.4, tone: "mid", anchor: "middle" }));
  return out.join("");
}

function puckArt() {
  const out = [`<path class="iso-halo" d="${k.haloOf(sq(0, 0, PUCK - 2), 0, 0.1, P)}" style="filter:blur(3px)"/>`];
  const base = sq(0, 0, PUCK, 4);
  out.push(S(k.slabOf(base, 0, PUCK_H, P, 5, 0.6), { tone: "mid", inner: L(k.sideSeam(base, 1.6, P, 5), { tone: "faint" }) }));
  out.push(L(k.ring(0, 0, CHIP_R + 1, PUCK_H, P, 36), { tone: "lo" }));
  out.push(S(k.slabOf({ x: -2, y: PUCK - 0.4, w: 4, d: 2.8, r: 0.8 }, 0.8, 2.4, P, 2), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(0, PUCK + 3.6, 2, 0.4, 3.2, P, 18), { tone: "mid" }));
  out.push(L(k.knurl(0, PUCK + 3.6, 2, 0.4, 3.6, 14, P), { tone: "lo" }));
  out.push(D(k.corners(base, 3).map(([x, y]) => at([x, y, PUCK_H])), { size: 0.45, tone: "lo" }));
  return out.join("");
}

function stopArt() {
  const out = [];
  const block = sq(0, 0, 12, 2);
  out.push(S(k.slabOf(block, 0, 7, P, 3, 0.6), { tone: "mid", inner: L(k.sideSeam(block, 2.4, P, 3), { tone: "faint" }) }));
  out.push(S(k.cylinder(0, 0, 4.2, 7, 3.4, P, 28), { tone: "mid" }));
  out.push(L(k.knurl(0, 0, 4.2, 7, 10.4, 24, P), { tone: "lo" }));
  out.push(L(k.lineOnTop([0, 0], [3.4, 0], 10.4, P), { tone: "hi" }));
  out.push(D([at([0, 0, 10.4])], { size: 0.5, tone: "hi" }));
  return out.join("");
}

// Live parts are drawn at the world origin and moved with translateAlong; relative to origin screen point.
const O = at([0, 0, 0]);
const shift = (svg) => svg;
const live = [
  ...[0, 1, 2].map((p) => `<g data-puck="${p}">${shift(puckArt())}</g>`),
  ...FEED_X.map((_, i) => `<g data-chip="${i}">${shift(chipArt())}</g>`),
  `<g data-stop>${shift(stopArt())}</g>`,
].join("");

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label: "A tally bench. Input chips sit on a feed rail at the back; each one drops onto the puck for its value, so a stack's height is that value's count. Then each stack in turn is tested against the root of a two-bay heap tray at the front: if it is taller than the root, the root is pushed out and the newcomer takes a bay; otherwise it goes back. The stacks left in the bays are the answer.",
  body: [plate(), feedRail(), benchInlays(), `<g data-layer="live">${live}</g>`],
});

const model = readFileSync(join(HERE, "model.mjs"), "utf8").split("if (import.meta")[0].replace(/^export /gm, "");

const script = `
${model}
const P = ${JSON.stringify(P)};
const O = ${JSON.stringify(O)};
const G = ${JSON.stringify({ FEED_X, FEED_Y, FEED_H, HOME_X, HOME_Y, LANE_Y, BAY_Y, STAGE_X, BAY_X, STOP_PARK, PUCK_H, CHIP_H })};
const stage = document.querySelector(".iso-stage");
const svgEl = stage.querySelector("svg");
const layer = svgEl.querySelector('[data-layer="live"]');
const pucks = [...layer.querySelectorAll("[data-puck]")];
const chips = [...layer.querySelectorAll("[data-chip]")];
const stopEl = layer.querySelector("[data-stop]");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const T_COUNT = 0.75, T_MOVE = 0.8, T_LEAD = 0.8, T_HOLD = 3.2, T_STOP = 0.8;

let test = 0, run = null;
function load(i) {
  test = (i + TESTS.length) % TESTS.length;
  const t = TESTS[test];
  run = simulate(t.nums, t.k);
  // timeline: [lead][k-stop if k = 1][steps...][hold]
  let clock = T_LEAD + (t.k === 1 ? T_STOP : 0);
  run.times = run.steps.map((s) => { const from = clock; clock += s.kind === "count" ? T_COUNT : s.kind === "move" ? T_MOVE : T_HOLD; return [from, clock]; });
  run.total = clock;
  chips.forEach((el, c) => {
    el.style.display = c < t.nums.length ? "" : "none";
    el.querySelector("text").textContent = c < t.nums.length ? String(t.nums[c]) : "";
  });
  pucks.forEach((el, p) => { el.style.display = p < run.values.length ? "" : "none"; });
  stage.setAttribute("aria-valuetext", "test " + (test + 1) + ": nums " + JSON.stringify(t.nums) + ", k " + t.k + ", answer " + JSON.stringify(run.answer));
}

const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const placeOf = (pl) => pl.at === "home" ? [G.HOME_X[pl.p], G.HOME_Y] : pl.at === "stage" ? [G.STAGE_X, G.BAY_Y] : [G.BAY_X[pl.i], G.BAY_Y];
// Pucks travel on the bench along lanes so they never pass through each other.
function route(from, to) {
  const a = placeOf(from), b = placeOf(to);
  if (a[1] === b[1] && a[1] === G.BAY_Y && Math.abs(a[0] - b[0]) <= 50) return [a, b];
  return [a, [a[0], G.LANE_Y], [b[0], G.LANE_Y], b];
}
function along(path, u) {
  const lens = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  let d = ease(u) * lens.reduce((s, x) => s + x, 0);
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i] || i === lens.length - 1) { const f = lens[i] ? Math.min(1, d / lens[i]) : 1; return [path[i][0] + (path[i + 1][0] - path[i][0]) * f, path[i][1] + (path[i + 1][1] - path[i][1]) * f]; }
    d -= lens[i];
  }
}

// The whole bench at time t, rebuilt from the model's steps.
function stateAt(t) {
  const n = TESTS[test].nums.length;
  const puck = run.values.map((_, p) => ({ at: "home", p }));
  const puckXY = puck.map(placeOf);
  const chip = Array.from({ length: n }, (_, c) => ({ feed: c }));
  const counts = run.values.map(() => 0);
  let say = "", heap = [], phase = "count", flying = -1, flyU = 0;
  run.steps.forEach((s, i) => {
    const [a, b] = run.times[i];
    if (t < a) return;
    const u = (t - a) / (b - a) > 0.999 ? 1 : (t - a) / (b - a);
    if (s.kind === "count") {
      chip[s.chip] = { puck: s.puck, level: s.level };
      if (u < 1) { flying = s.chip; flyU = u; }
      if (u >= 1) { s.counts.forEach((c, p) => (counts[p] = c)); say = "count"; }
    } else if (s.kind === "move") {
      puckXY[s.puck] = along(route(puck[s.puck], s.to), u);
      puck[s.puck] = s.to;
      if (u >= 1) { say = s.say; heap = s.heap; }
    } else { phase = "done"; heap = s.heap; }
    if (s.kind === "move" && u >= 1 && phase !== "done") phase = "heap";
  });
  return { puckXY, chip, counts, say, heap, phase, flying, flyU };
}

const posOf = (st, c) => {
  const ch = st.chip[c];
  const feed = [G.FEED_X[c], G.FEED_Y, G.FEED_H];
  if (ch.feed !== undefined) return feed;
  const [x, y] = st.puckXY[ch.puck];
  const dest = [x, y, G.PUCK_H + ch.level * G.CHIP_H];
  if (st.flying !== c) return dest;
  const u = ease(st.flyU);
  return [feed[0] + (dest[0] - feed[0]) * u, feed[1] + (dest[1] - feed[1]) * u, feed[2] + (dest[2] - feed[2]) * u + Math.sin(Math.PI * u) * 26];
};

let order = "";
function draw(t) {
  const st = stateAt(t);
  const tk = TESTS[test];
  const items = [];
  st.puckXY.forEach(([x, y], p) => { const w = [x, y, 0]; pucks[p].setAttribute("transform", translateAlong(P, w)); items.push([depthOf([x, y, 0], P), pucks[p]]); });
  for (let c = 0; c < tk.nums.length; c++) {
    const w = posOf(st, c);
    chips[c].setAttribute("transform", translateAlong(P, w));
    // stacked chips sort with their puck, bottom to top; a flying chip sorts by where it is over the floor
    items.push([depthOf([w[0], w[1], 0], P) + w[2] * 1e-4 + 1e-5, chips[c]]);
  }
  const ts = run.times[0][0];
  const sx = tk.k === 1 ? G.STOP_PARK + (G.BAY_X[1] - G.STOP_PARK) * ease((t - (ts - T_STOP)) / T_STOP) : G.STOP_PARK;
  stopEl.setAttribute("transform", translateAlong(P, [sx, G.BAY_Y, 0]));
  items.push([depthOf([sx, G.BAY_Y, 0], P), stopEl]);
  items.sort((a, b) => a[0] - b[0]);
  const key = items.map(([, el]) => el.dataset.chip ?? el.dataset.puck ?? "s").join(",");
  if (key !== order) { order = key; items.forEach(([, el]) => layer.appendChild(el)); }
  const tally = run.values.map((v, p) => v + ":" + st.counts[p]).filter((_, p) => st.counts[p]).join(" ");
  const heapTxt = "[" + st.heap.map((p) => run.values[p] + "×" + run.counts[p]).join(" ") + "]";
  const text = "t" + (test + 1) + " k=" + tk.k + " · " + (st.phase === "count" ? (st.say ? tally : "nums " + JSON.stringify(tk.nums)) : st.phase === "heap" ? st.say : "heap " + heapTxt + " → " + JSON.stringify(run.answer));
  if (readout.textContent !== text) readout.textContent = text;
}

let frame = 0, last = 0, clock = 0, target = null, shown = 0, touring = true, visible = false, idle = 0;
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  if (touring) {
    clock += dt;
    if (clock > run.total) { clock = 0; load(test + 1); }
    shown = clock;
  } else {
    shown = still.matches ? target : shown + (target - shown) * (1 - Math.exp(-dt / 0.18));
    if (Math.abs(target - shown) < 0.002) shown = target;
  }
  draw(shown);
  frame = visible && (touring || shown !== target) ? requestAnimationFrame(tick) : 0;
}
const go = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const hold = (t) => {
  touring = false; target = Math.max(0, Math.min(run.total, t));
  clearTimeout(idle);
  idle = setTimeout(() => { if (still.matches) return; touring = true; clock = shown; go(); }, 3600);
  go();
};
const stepEnds = () => [0, ...run.times.map(([, b]) => b)];
new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) go(); }, { rootMargin: "120px 0px" }).observe(stage);
stage.addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch") return;
  const box = svgEl.getBoundingClientRect();
  hold(Math.min(1, Math.max(0, ((e.clientX - box.left) / box.width - 0.15) / 0.7)) * run.total);
});
stage.addEventListener("click", () => { load(test + 1); shown = 0; hold(run.total); });
stage.addEventListener("keydown", (e) => {
  const ends = stepEnds();
  const now = touring ? shown : target;
  let to = null;
  if (e.key === "ArrowRight") to = ends.find((x) => x > now + 1e-6) ?? run.total;
  if (e.key === "ArrowLeft") to = [...ends].reverse().find((x) => x < now - 1e-6) ?? 0;
  if (e.key === "Home") to = 0;
  if (e.key === "End") to = run.total;
  if (/^[1-4]$/.test(e.key)) { load(+e.key - 1); shown = 0; to = 0; }
  if (e.key === " " || e.key === "Enter") { load(test + 1); shown = 0; to = 0; }
  if (to === null) return;
  e.preventDefault();
  hold(to);
});
load(0);
if (still.matches) { touring = false; target = shown = run.total; }
draw(shown);
`;

const body = k.plateHtml({
  fig: "Fig 3",
  title: "Top K frequent",
  hint: "Hover to scrub · click for next test",
  readout: "t1 k=2 · nums [1,1,1,2,2,3]",
  keys: [
    { mark: "raised", label: "Tally pucks: a stack's height is that value's count" },
    { mark: "lit", label: "Root bay: the smallest count kept so far" },
  ],
  caption: "Counter tallies every value in one pass, then heapq.nlargest keeps a heap of k stacks; a newcomer evicts the root only when strictly taller, so the bench does O(n log k) work and ties keep the earlier value.",
  body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Top K frequent bench: arrow keys step through the run, 1 to 4 or Enter pick a test" aria-valuemin="0" aria-valuemax="1" aria-valuenow="0" style="touch-action:pan-y">${svg}</div>`,
});

writeFileSync(OUT, k.pageHtml({ title: "Top K frequent", theme: "dark", body, script: kitScript() + script }));
console.log("wrote", OUT);
