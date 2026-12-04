import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";
import { trapSteps } from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "trapping-rain-water.html");

// Truth: the first test input of the problem, run through the real two-pointer loop.
const HEIGHT = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1];
const STATES = trapSteps(HEIGHT);
if (STATES.at(-1).water !== 6) throw new Error("model disagrees with the test: trap(...) -> 6");

const WIDTH = 600;
const VIEW_H = 340;
const N = HEIGHT.length;
const STEP = 16;
const X0 = -(N * STEP) / 2; // -96
const U = 12; // one unit of height
const Z0 = 5; // tank floor
const WALL_TOP = 56;
const RAIL_TOP = 60;
const BACK = -16; // inner face of the back wall
const FRONT = 18; // inner face of the glass
const GLASS = 20; // outer face of the glass
const MAST_Y = 29; // masts stand on sleds that run on a rail along the base, in front of the glass
const SLED_Z = 3;
const SLED_TOP = 7;
const MAST_TOP = 50;
const OFFSET = 13; // each sled rides just outside its column's outer edge, so the column itself stays in view
const PLATE = { x: -124, y: -34, w: 248, d: 86, r: 8 };
const PLATE_H = 10;
const FOOT_H = 5;

const colX = (i) => X0 + STEP * i;
const centre = (i) => colX(i) + STEP / 2;

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [-104, -24, RAIL_TOP], [104, -24, RAIL_TOP], [104, 22, RAIL_TOP]],
  WIDTH,
  VIEW_H,
  { pad: 18, azimuth: 62, elevation: 46 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));

function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 20))) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // index ruler under the columns: a major tick at every column boundary
  const strip = { x: X0 - 2, y: 39, w: N * STEP + 4, d: 6, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(X0, X0 + N * STEP, STEP / 2, 2, strip.y + 0.6, 0.6, [1.8, 3.4], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 1, strip.y + 4.6, 0.6]), at([strip.x + strip.w - 1, strip.y + 4.6, 0.6])], { size: 0.4 }));
  // label plate
  const label = { x: -119, y: 37, w: 16, d: 10, r: 1.2 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P), { tone: "faint" }));
  [[3, 11], [5.2, 8], [7.4, 9.5]].forEach(([dy, len]) =>
    out.push(L(k.lineOnTop([label.x + 3, label.y + dy], [label.x + 3 + len, label.y + dy], 0.8, P), { tone: "lo", free: true })),
  );
  return out.join("");
}

function tankBack() {
  const out = [];
  out.push(S(k.slabOf({ x: -104, y: -24, w: 208, d: 48, r: 2 }, 0, Z0, P, 4, 0.8), { tone: "lo" }));
  out.push(D([-98, 98].flatMap((x) => [at([x, -21, Z0]), at([x, 22, Z0])]), { size: 0.45 }));
  // far end wall
  out.push(S(k.slabOf({ x: -100, y: -20, w: 4, d: 40, r: 0.6 }, Z0, WALL_TOP - Z0, P, 3, 0.4), { tone: "mid" }));
  // back wall with level lines, one per unit of height, edge to edge
  const levels = [1, 2, 3, 4].map((n) => k.segment([X0, BACK, Z0 + n * U], [-X0, BACK, Z0 + n * U], P)).join("");
  out.push(S(k.slabOf({ x: X0, y: -20, w: N * STEP, d: 4, r: 0 }, Z0, WALL_TOP - Z0, P, 1), { tone: "mid", inner: L(levels, { tone: "faint" }) }));
  out.push(rail(-22));
  return out.join("");
}

function rail(y) {
  const plan = { x: -104, y, w: 208, d: 6, r: 1 };
  return (
    S(k.slabOf(plan, WALL_TOP, RAIL_TOP - WALL_TOP, P, 3, 0.5), { tone: "mid" }) +
    L(k.lineOnTop([plan.x, y + 3], [plan.x + plan.w, y + 3], RAIL_TOP, P), { tone: "faint" }) +
    D([-100, -50, 0, 50, 100].map((x) => at([x, y + 1.4, RAIL_TOP])), { size: 0.4 })
  );
}

function bar(i) {
  const h = HEIGHT[i];
  if (!h) return "";
  const plan = { x: colX(i) + 0.4, y: BACK, w: STEP - 0.8, d: FRONT - BACK, r: 0.8 };
  return (
    S(k.slabOf(plan, Z0, h * U, P, 3, 0.5), { tone: "hi", crease: "lo" }) +
    L(k.planOutline(k.insetPlan(plan, 2.4), Z0 + h * U, P, 3), { tone: "faint" })
  );
}

const waterPlan = (i) => ({ x: colX(i) + 0.4, y: BACK, w: STEP - 0.8, d: FRONT - BACK, r: 0.8 });

function tankFront() {
  const out = [];
  // near end: a glass pane between two corner posts, so column 11 stays in view
  out.push(S(k.slabOf({ x: 96, y: -20, w: 4, d: 4, r: 0.6 }, Z0, WALL_TOP - Z0, P, 2, 0.4), { tone: "mid" }));
  out.push(S(k.slabOf({ x: 96, y: -16, w: 2, d: 32, r: 0 }, Z0, WALL_TOP - Z0, P, 1), { tone: "lo", crease: "none", className: "glass" }));
  out.push(S(k.slabOf({ x: 96, y: 16, w: 4, d: 4, r: 0.6 }, Z0, WALL_TOP - Z0, P, 2, 0.4), { tone: "mid" }));
  out.push(D([[100, -18, 12], [100, 18, 12], [100, -18, 48], [100, 18, 48]].map(at), { size: 0.45 }));
  out.push(S(k.slabOf({ x: X0, y: FRONT, w: N * STEP, d: GLASS - FRONT, r: 0 }, Z0, WALL_TOP - Z0, P, 1), { tone: "lo", crease: "none", className: "glass" }));
  out.push(S(k.slabOf({ x: X0, y: GLASS, w: N * STEP, d: 3, r: 0.6 }, Z0, 4, P, 3, 0.4), { tone: "mid" }));
  out.push(D([-80, -40, 0, 40, 80].map((x) => at([x, GLASS + 1.5, Z0 + 4])), { size: 0.4 }));
  out.push(rail(16));
  return out.join("");
}

// The base rail the two sleds run on, with an end stop at each end.
function sledRail() {
  const out = [];
  const plan = { x: -110, y: 25, w: 220, d: 8, r: 1.2 };
  out.push(S(k.slabOf(plan, 0, SLED_Z, P, 3, 0.5), { tone: "mid" }));
  out.push(L(k.lineOnTop([plan.x, MAST_Y], [plan.x + plan.w, MAST_Y], SLED_Z, P), { tone: "faint" }));
  out.push(D([-100, -50, 0, 50, 100].map((x) => at([x, 26.6, SLED_Z])), { size: 0.4 }));
  for (const x of [-114, 110]) {
    out.push(S(k.slabOf({ x, y: 24, w: 4, d: 10, r: 1 }, 0, 6, P, 3, 0.4), { tone: "mid" }));
    out.push(D([at([x + 2, 26.5, 6]), at([x + 2, 31.5, 6])], { size: 0.4 }));
  }
  return out.join("");
}

// A sled built at x = 0 and moved with translateAlong; the collar is its own group so it can slide on the mast.
function carriage(side) {
  const out = [];
  const sled = { x: -4.5, y: 23.5, w: 9, d: 11, r: 1.2 };
  out.push(S(k.slabOf(sled, SLED_Z, SLED_TOP - SLED_Z, P, 3, 0.5), { tone: "mid" }));
  out.push(D([[-3, 25], [3, 25], [-3, 33], [3, 33]].map(([x, y]) => at([x, y, SLED_TOP])), { size: 0.4 }));
  out.push(S(k.cylinder(0, MAST_Y, 2.4, SLED_TOP, 1.6, P, 20), { tone: "mid" }));
  out.push(S(k.cylinder(0, MAST_Y, 1.3, SLED_TOP + 1.6, MAST_TOP - SLED_TOP - 1.6, P, 18), { tone: "mid", crease: "none" }));
  out.push(L([1, 2, 3].map((n) => k.sideArc(0, MAST_Y, 1.3, Z0 + n * U, P, 10)).join(""), { tone: "lo" }));
  out.push(`<g data-part="collar-${side}">${S(k.cylinder(0, MAST_Y, 2.8, -1.2, 2.4, P, 24, 0.3), { tone: "mid", lit: true })}</g>`);
  out.push(S(k.cylinder(0, MAST_Y, 2, MAST_TOP, 1.6, P, 18), { tone: "mid" }));
  out.push(D([at([0, MAST_Y, MAST_TOP + 1.6])], { size: 0.45, tone: "hi" }));
  return out.join("");
}

const first = STATES[0];
const xOf = (side, col) => centre(col) + (side === "L" ? -OFFSET : OFFSET);
const zOf = (max) => Z0 + max * U;
const columns = HEIGHT.map((_, i) => bar(i) + `<g data-water="${i}"></g>`);

const svg = k.figureSvg({
  width: WIDTH,
  height: VIEW_H,
  label:
    "A glass-sided tank on a base plate holds twelve bars, the elevation map 0 1 0 2 1 0 1 3 2 1 2 1. Two sleds run on a rail in front of the glass, one from each end; each carries a graduated mast with a sliding collar that records the tallest bar its side has seen. At every step the sled whose collar is lower fills its column with water up to its collar and moves one column inward. When they meet, 6 units of water are trapped.",
  body: [
    plate(),
    tankBack(),
    ...columns,
    tankFront(),
    sledRail(),
    `<g data-part="carriage-L" transform="${k.translateAlong(P, [xOf("L", first.l), 0, 0])}">${carriage("L")}</g>`,
    `<g data-part="carriage-R" transform="${k.translateAlong(P, [xOf("R", first.r), 0, 0])}">${carriage("R")}</g>`,
  ],
});

const readoutOf = (s) => `l ${s.l} · r ${s.r} · leftMax ${s.lm} · rightMax ${s.rm} · water ${s.water}`;

const live = `
const P = ${JSON.stringify(P)};
const H = ${JSON.stringify(HEIGHT)};
const STATES = ${JSON.stringify(STATES)};
const U = ${U}, Z0 = ${Z0}, STEP = ${STEP}, X0 = ${X0}, OFFSET = ${OFFSET}, BACK = ${BACK}, FRONT = ${FRONT};
const LAST = STATES.length - 1;
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const readout = document.querySelector("[data-readout]");
const car = { L: svg.querySelector('[data-part="carriage-L"]'), R: svg.querySelector('[data-part="carriage-R"]') };
const collar = { L: svg.querySelector('[data-part="collar-L"]'), R: svg.querySelector('[data-part="collar-R"]') };
const water = [...svg.querySelectorAll("[data-water]")];
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (v) => v * v * (3 - 2 * v);
const phase = (f, a, b) => ease(clamp((f - a) / (b - a), 0, 1));
const centre = (i) => X0 + STEP * i + STEP / 2;
const xOf = (side, col) => centre(col) + (side === "L" ? -OFFSET : OFFSET);
const said = (s) => "l " + s.l + " · r " + s.r + " · leftMax " + s.lm + " · rightMax " + s.rm + " · water " + s.water;
// One step of the loop, as the machine does it: the collar reads the bar, water fills to the collar, the carriage moves in.
function pose(t) {
  const i = Math.min(Math.floor(t), LAST), f = t - i;
  const a = STATES[i], b = STATES[Math.min(i + 1, LAST)];
  const side = b.side;
  const lift = phase(f, 0, 0.3), fill = phase(f, 0.25, 0.65), move = phase(f, 0.6, 1);
  const level = a.level.map((v) => v);
  if (side) level[b.col] = { from: H[b.col], to: b.level[b.col], k: fill };
  return {
    x: { L: xOf("L", a.l + (side === "L" ? move : 0)), R: xOf("R", a.r - (side === "R" ? move : 0)) },
    max: { L: a.lm + (side === "L" ? (b.lm - a.lm) * lift : 0), R: a.rm + (side === "R" ? (b.rm - a.rm) * lift : 0) },
    level, side: side || "L", state: f < 0.6 ? a : b,
  };
}
const drawn = water.map(() => null);
function waterSvg(i, top) {
  const base = Z0 + H[i] * U;
  if (top - base < 0.05) return "";
  const plan = { x: X0 + STEP * i + 0.4, y: BACK, w: STEP - 0.8, d: FRONT - BACK, r: 0.8 };
  return solidSvg(slabOf(plan, base, top - base, P, 3), { tone: "lo", crease: "none", className: "water" });
}
let t = 0, target = 0, frame = 0, last = 0, clock = 0, touring = !still.matches, visible = false, idleTimer = 0, lastText = "", lit = "";
function draw() {
  const p = pose(t);
  for (const s of ["L", "R"]) {
    car[s].setAttribute("transform", translateAlong(P, [p.x[s], 0, 0]));
    collar[s].setAttribute("transform", translateAlong(P, [0, 0, Z0 + p.max[s] * U]));
  }
  if (lit !== p.side) {
    lit = p.side;
    for (const s of ["L", "R"]) collar[s].firstElementChild.toggleAttribute("data-lit", s === lit);
  }
  p.level.forEach((v, i) => {
    const top = v === null ? 0 : typeof v === "number" ? Z0 + v * U : Z0 + (v.from + (v.to - v.from) * v.k) * U;
    const key = Math.round(top * 20);
    if (drawn[i] === key) return;
    drawn[i] = key;
    water[i].innerHTML = v === null ? "" : waterSvg(i, top);
  });
  const text = said(p.state);
  if (text !== lastText) { lastText = text; readout.textContent = text; }
}
const describe = () => {
  const s = STATES[target];
  stage.setAttribute("aria-valuenow", String(target));
  stage.setAttribute("aria-valuetext", "step " + target + " of " + LAST + ": " + said(s));
};
// tour: one loop iteration every 1.7 s, hold on the answer, then rewind
const tourAt = (c) => { const cycle = LAST * 1.7 + 4.5; const s = c % cycle; return Math.min(LAST, Math.floor(s / 1.7) + 1) * (s < cycle - 0.9 ? 1 : 0); };
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  if (touring) { clock += dt; const next = tourAt(clock); if (next !== target) { target = next; describe(); } }
  const gap = target - t;
  const rate = Math.max(0.9, Math.abs(gap) * 3);
  t = still.matches ? target : Math.abs(gap) <= rate * dt ? target : t + Math.sign(gap) * rate * dt;
  draw();
  const settled = !touring && t === target;
  frame = visible && !settled ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const steer = (next) => {
  touring = false;
  const to = clamp(Math.round(next), 0, LAST);
  if (to !== target) { target = to; describe(); }
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { touring = !still.matches; clock = target * 1.7 - 0.01; run(); }, 3600);
  run();
};
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
if (still.matches) { touring = false; target = LAST; t = LAST; describe(); }
stage.addEventListener("pointermove", (event) => {
  const box = svg.getBoundingClientRect();
  steer(clamp(((event.clientX - box.left) / box.width - 0.15) / 0.7, 0, 1) * LAST);
});
stage.addEventListener("pointerdown", (event) => {
  const box = svg.getBoundingClientRect();
  steer(clamp(((event.clientX - box.left) / box.width - 0.15) / 0.7, 0, 1) * LAST);
});
stage.addEventListener("keydown", (event) => {
  let to = null;
  if (event.key === "ArrowRight" || event.key === "ArrowUp") to = target + 1;
  if (event.key === "ArrowLeft" || event.key === "ArrowDown") to = target - 1;
  if (event.key === "Home") to = 0;
  if (event.key === "End") to = LAST;
  if (to === null) return;
  event.preventDefault();
  steer(to);
});
draw();
`;

const EXTRA_CSS = `<style>
.iso-page{margin:8px auto 16px;width:min(700px,100% - 16px)}
.iso-stage{touch-action:pan-y;outline:none}
.iso-plate{overflow:hidden}
@media (max-width:520px){.iso-stage .iso-svg{width:118%;margin:0 -9%}}
.iso-stage:focus-visible{outline:1px solid var(--anatomy-muted);outline-offset:6px}
.glass>.iso-fill,.glass>.iso-shade,.glass>.iso-top{fill:#9fb4c4;fill-opacity:.05}
.glass>.iso-edge{stroke-opacity:.7}
.water>.iso-fill{fill:#5f87a6;fill-opacity:.42}
.water>.iso-shade{fill:#6f97b6;fill-opacity:.18}
.water>.iso-top{fill:#a9c6dc;fill-opacity:.5}
.water>.iso-edge{stroke:#8fb2cc;stroke-opacity:.8}
</style>`;

const body = k.plateHtml({
  fig: "Fig 15",
  title: "Trapping rain water",
  hint: "Hover or use arrow keys to step",
  readout: readoutOf(first),
  keys: [
    { mark: "lit", label: "Collar of the sled that moves: its side's max" },
    { mark: "raised", label: "Bars: height = [0,1,0,2,1,0,1,3,2,1,2,1]" },
  ],
  caption:
    "The sled with the lower collar moves: that column's water level is already fixed by its own max, because the far side is at least as tall. Eleven steps, O(1) extra space, 6 units trapped.",
  body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Two-pointer trapping rain water: arrow keys step the loop" aria-valuemin="0" aria-valuemax="${STATES.length - 1}" aria-valuenow="0">${svg}</div>`,
});

const html = k.pageHtml({ title: "Trapping rain water", theme: "dark", body, script: kitScript() + live, width: 700 }).replace("</head>", `${EXTRA_CSS}</head>`);
writeFileSync(OUT, html);
console.log("wrote", OUT);
