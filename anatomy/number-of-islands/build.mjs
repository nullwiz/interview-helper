import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";
import { trace, GRID } from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "number-of-islands.html");

const WIDTH = 600;
const HEIGHT = 400;

// World layout: column c -> x, row r -> y, z up. One cell pitch is 24 units.
const PITCH = 24;
const CELL = 20;
const ROWS = GRID.length, COLS = GRID[0].length;
const TRAY = { x: -18, y: -18, w: (COLS - 1) * PITCH + 36, d: (ROWS - 1) * PITCH + 36, r: 5 };
const TRAY_TOP = 7;
const POCKET_FLOOR = 3;
const UP = 11; // raised land block height
const DOWN = 1.6; // sunk (visited) block height
const PEG_H = 4;
const PLATE = { x: -52, y: -40, w: 204, d: 186, r: 8 };
const PLATE_H = 12, FOOT_H = 5;
const RAIL_L = -30, RAIL_R = (COLS - 1) * PITCH + 30;
const RAIL_Y0 = -30, RAIL_Y1 = (ROWS - 1) * PITCH + 28;
const BEAM_Z = 36, BEAM_H = 6;
const BEAM_OFF = 9; // beam sits behind the head; the head hangs on its front face
const HEAD_Z = 30, HEAD_H = 16;
const PROBE_REST = 26, PROBE_DIP = TRAY_TOP + UP + PEG_H; // tip touches the new peg
const QUEUE = { x: 0, y: (ROWS - 1) * PITCH + 34, w: 66, d: 13, r: 2 };
const QUEUE_SLOTS = 3;
const DIAL = [104, (ROWS - 1) * PITCH + 46];
const DIAL_R = 14, DIAL_H = 8;

const model = trace(GRID);
const cellPlan = (r, c) => ({ x: c * PITCH - CELL / 2, y: r * PITCH - CELL / 2, w: CELL, d: CELL, r: 2 });
const blockPlan = (r, c) => k.insetPlan(cellPlan(r, c), 1.2);

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [RAIL_L - 6, -BEAM_OFF - 4, BEAM_Z + BEAM_H + 2], [RAIL_R + 6, -BEAM_OFF - 4, BEAM_Z + BEAM_H + 2], [0, 0, HEAD_Z + HEAD_H + 2]],
  WIDTH,
  HEIGHT,
  { pad: 26, azimuth: 40 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const depth = ([x, y]) => k.depthOf([x, y, 0], P);
const byDepth = (points) => [...points].sort((a, b) => depth(a) - depth(b));

function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 22))) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // label plate, front left
  const label = { x: -42, y: QUEUE.y - 1, w: 32, d: 15, r: 1.5 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 4), { tone: "faint" }));
  [[22, 4.6], [16, 7.6], [19, 10.6]].forEach(([len, y]) => out.push(L(k.lineOnTop([label.x + 4, label.y + y], [label.x + 4 + len, label.y + y], 0.8, P), { tone: "lo", free: true })));
  out.push(D([at([label.x + 2, label.y + 2, 0.8]), at([label.x + label.w - 2, label.y + label.d - 2, 0.8])], { size: 0.4 }));
  return out.join("");
}

function rails() {
  const out = [];
  for (const x of [RAIL_L, RAIL_R]) {
    out.push(S(k.slabOf({ x: x - 2.5, y: RAIL_Y0, w: 5, d: RAIL_Y1 - RAIL_Y0, r: 1 }, 0, 3, P, 3, 0.4), { tone: "mid" }));
    out.push(D([RAIL_Y0 + 6, (RAIL_Y0 + RAIL_Y1) / 2, RAIL_Y1 - 6].map((y) => at([x, y, 3])), { size: 0.4 }));
    for (const y of [RAIL_Y0 - 5, RAIL_Y1]) {
      out.push(S(k.slabOf({ x: x - 5, y, w: 10, d: 5, r: 1.2 }, 0, 7, P, 3, 0.5), { tone: "mid" }));
      out.push(D([at([x - 2.5, y + 2.5, 7]), at([x + 2.5, y + 2.5, 7])], { size: 0.45 }));
    }
  }
  // row ruler beside the right rail: a major tick at every row centre
  const strip = { x: RAIL_R + 6, y: -18, w: 7, d: (ROWS - 1) * PITCH + 36, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(-PITCH / 2 - 0.0, (ROWS - 1) * PITCH + PITCH / 2, PITCH / 6, 6, strip.x + 0.8, 0.6, [2, 3.6], P, "y");
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  return out.join("");
}

function truck(x, g) {
  // runs on a rail at x; g is the beam's centre y
  const out = [];
  const shoe = { x: x - 5, y: g - 9, w: 10, d: 18, r: 1.5 };
  out.push(S(k.slabOf(shoe, 3, 6, P, 3, 0.5), { tone: "mid" }));
  out.push(D([at([x, g - 6, 9]), at([x, g + 6, 9])], { size: 0.45 }));
  out.push(S(k.slabOf({ x: x - 3, y: g - 3, w: 6, d: 6, r: 1 }, 9, BEAM_Z - 9, P, 3, 0.4), { tone: "mid", inner: L(k.sideSeam({ x: x - 3, y: g - 3, w: 6, d: 6, r: 1 }, 22, P, 3), { tone: "faint" }) }));
  if (x === RAIL_R) {
    // row index: a thin blade from the shoe reaching over the row ruler
    out.push(S(k.slabOf({ x: x + 4.5, y: g - 1, w: 9, d: 2, r: 0.5 }, 1.4, 0.8, P, 2), { tone: "hi", crease: "lo" }));
  }
  return out.join("");
}

function beam(g) {
  const out = [];
  const plan = { x: RAIL_L - 6, y: g - 4, w: RAIL_R - RAIL_L + 12, d: 8, r: 1.5 };
  out.push(S(k.slabOf(plan, BEAM_Z, BEAM_H, P, 3, 0.6), { tone: "mid" }));
  out.push(L(k.lineOnTop([plan.x, g], [plan.x + plan.w, g], BEAM_Z + BEAM_H, P), { tone: "faint" }));
  out.push(D([RAIL_L, RAIL_R].flatMap((x) => [at([x, g - 2, BEAM_Z + BEAM_H]), at([x, g + 2, BEAM_Z + BEAM_H])]), { size: 0.45 }));
  return out.join("");
}

function head(hx, y) {
  // carriage hanging on the beam's front face, centred over (hx, y)
  const out = [];
  const body = { x: hx - 7, y: y - 5, w: 14, d: 10, r: 2 };
  out.push(S(k.slabOf(body, HEAD_Z, HEAD_H, P, 4, 0.6), { tone: "hi", crease: "lo", inner: L(k.sideSeam(body, HEAD_Z + 4, P, 4), { tone: "faint" }) }));
  out.push(D([at([hx - 4, y - 2.5, HEAD_Z + HEAD_H]), at([hx + 4, y - 2.5, HEAD_Z + HEAD_H]), at([hx - 4, y + 2.5, HEAD_Z + HEAD_H]), at([hx + 4, y + 2.5, HEAD_Z + HEAD_H])], { size: 0.4 }));
  out.push(S(k.cylinder(hx, y, 2.6, HEAD_Z + HEAD_H, 2.2, P, 20), { tone: "mid" }));
  out.push(L(k.knurl(hx, y, 2.6, HEAD_Z + HEAD_H, HEAD_Z + HEAD_H + 2.2, 14, P), { tone: "lo" }));
  return out.join("");
}

function probe(hx, y) {
  // built at the rest height; dips with translateAlong
  const out = [];
  out.push(S(k.cylinder(hx, y, 1.3, PROBE_REST + 2, HEAD_Z + 6 - PROBE_REST - 2, P, 16), { tone: "hi", crease: "none", lit: true }));
  out.push(S(k.cylinder(hx, y, 2.4, PROBE_REST, 2, P, 20), { tone: "hi", lit: true }));
  return out.join("");
}

function tray() {
  const out = [`<path class="iso-halo" d="${k.haloOf(TRAY, 0, TRAY_TOP, P)}" style="filter:blur(4px)"/>`];
  out.push(S(k.slabOf(TRAY, 0, TRAY_TOP, P, 6, 0.8), { tone: "mid", inner: L(k.sideSeam(TRAY, 2.5, P, 6), { tone: "faint" }) }));
  out.push(D(k.corners(TRAY, 4).map(([x, y]) => at([x, y, TRAY_TOP])), { size: 0.45 }));
  // water pockets: a hole in the tray top with a floor 4 units down
  const defs = [];
  GRID.forEach((row, r) => [...row].forEach((v, c) => {
    const plan = cellPlan(r, c);
    if (v === "1") {
      out.push(L(k.planOutline(k.insetPlan(plan, -0.6), TRAY_TOP, P, 3), { tone: "lo" }));
      return;
    }
    const id = `noi-pocket-${r}-${c}`;
    const hole = k.planOutline(plan, TRAY_TOP, P, 3);
    defs.push(`<clipPath id="${id}"><path d="${hole}"/></clipPath>`);
    out.push(`<path class="iso-shade" data-shade="0" d="${hole}"/>`);
    out.push(`<g clip-path="url(#${id})"><path class="iso-shade" data-shade="2" d="${k.planOutline(plan, POCKET_FLOOR, P, 3)}"/>${L(k.planOutline(plan, POCKET_FLOOR, P, 3), { tone: "lo" })}${L(k.planOutline(k.insetPlan(plan, 4), POCKET_FLOOR, P, 3), { tone: "faint" })}</g>`);
    out.push(L(hole, { tone: "mid" }));
  }));
  return `<defs>${defs.join("")}</defs>` + out.join("");
}

function block(r, c, h, peg) {
  const plan = blockPlan(r, c);
  const top = TRAY_TOP + h;
  let s = S(k.slabOf(plan, TRAY_TOP, h, P, 3, 0.6), { tone: "hi", crease: "lo" });
  s += L(k.planOutline(k.insetPlan(plan, 2.6), top, P, 3), { tone: "faint" });
  if (peg) {
    const [x, y] = [c * PITCH, r * PITCH];
    s += S(k.cylinder(x, y, 2.4, top, PEG_H, P, 20), { tone: "hi", crease: "lo" });
    s += L(k.ring(x, y, 1, top + PEG_H, P, 12), { tone: "mid" });
  }
  return s;
}

function queueBar() {
  const out = [];
  out.push(S(k.slabOf(QUEUE, 0, 4, P, 3, 0.5), { tone: "mid" }));
  const slot = (i) => QUEUE.x + 11 + i * 22;
  for (let i = 0; i < QUEUE_SLOTS; i++) out.push(L(k.ring(slot(i), QUEUE.y + QUEUE.d / 2, 5, 4, P, 28), { tone: "lo" }));
  out.push(D([at([QUEUE.x + 2.2, QUEUE.y + 2.2, 4]), at([QUEUE.x + QUEUE.w - 2.2, QUEUE.y + QUEUE.d - 2.2, 4])], { size: 0.4 }));
  return { svg: out.join(""), slot };
}

function token(x, y) {
  return S(k.cylinder(x, y, 4, 4, 3, P, 24, 0.4), { tone: "hi", crease: "lo" }) + L(k.ring(x, y, 1.6, 7, P, 12), { tone: "lo" });
}

function dial() {
  const [x, y] = DIAL;
  const top = DIAL_H;
  const out = [];
  out.push(S(k.cylinder(x, y, DIAL_R, 0, DIAL_H, P, 64, 0.8), { tone: "hi", crease: "lo" }));
  out.push(L(k.knurl(x, y, DIAL_R, top - 3, top, 60, P, 0.3), { tone: "lo" }));
  out.push(L(k.sideArc(x, y, DIAL_R, top - 3, P, 40), { tone: "faint" }));
  out.push(L(k.ring(x, y, DIAL_R - 2, top, P, 56), { tone: "lo" }));
  const ticks = k.radialTicks(x, y, DIAL_R - 2, 10, 5, top, [1.4, 2.6], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(L(k.ring(x, y, 1.4, top, P, 14), { tone: "mid" }));
  return out.join("");
}

const needleAt = (count) => {
  const a = (count / 10) * Math.PI * 2;
  const [x, y] = DIAL;
  return k.lineOnTop([x - Math.sin(a) * 2.6, y + Math.cos(a) * 2.6], [x + Math.sin(a) * (DIAL_R - 3.4), y - Math.cos(a) * (DIAL_R - 3.4)], DIAL_H + 0.2, P);
};

// Cells drawn far to near so a raised block hides the one behind it.
const cells = [];
GRID.forEach((row, r) => [...row].forEach((v, c) => v === "1" && cells.push([r, c])));
const ordered = [...cells].sort((a, b) => depth([a[1] * PITCH, a[0] * PITCH]) - depth([b[1] * PITCH, b[0] * PITCH]));
const q = queueBar();
const g0 = -BEAM_OFF;

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "A tray of 4 by 5 cells on a bench: raised blocks are land, sunken pockets are water. A gantry scans the cells row by row. On an unvisited block it drops a peg, the island counter dial clicks up one, and a breadth-first flood sinks every block connected up, down, left or right, with each queued cell shown as a token in the queue bar.",
  body: [
    plate(),
    rails(),
    `<g data-part="truck-l" transform="${k.translateAlong(P, [0, 0, 0])}">${truck(RAIL_L, g0)}</g>`,
    tray(),
    ...ordered.map(([r, c]) => `<g data-cell="${r}-${c}">${block(r, c, UP, false)}</g>`),
    `<g data-part="beam" transform="${k.translateAlong(P, [0, 0, 0])}">${beam(g0)}${truck(RAIL_R, g0)}</g>`,
    `<g data-part="probe">${probe(0, 0)}</g>`,
    `<g data-part="head">${head(0, 0)}</g>`,
    q.svg,
    ...Array.from({ length: QUEUE_SLOTS }, (_, i) => `<g data-token="${i}" style="opacity:0">${token(q.slot(i), QUEUE.y + QUEUE.d / 2)}</g>`),
    dial(),
    `<path data-part="needle" class="iso-line" data-tone="hi" data-free="start" d="${needleAt(0)}" style="stroke-width:1.1"/>`,
  ],
});

// Compact step list for the page: kind, head cell, queue length, islands, owner grid.
const STEPS = model.steps.map((s) => ({ k: s.kind, at: s.at, q: s.queue.length, n: s.islands, o: s.owner.flat() }));
const FOUND = model.steps.map((s, i) => (s.kind === "found" ? [s.at.join("-"), i] : null)).filter(Boolean);

const live = `
const P = ${JSON.stringify(P)};
const STEPS = ${JSON.stringify(STEPS)};
const FOUND = new Map(${JSON.stringify(FOUND)});
const COLS = ${COLS}, PITCH = ${PITCH}, CELL = ${CELL}, TRAY_TOP = ${TRAY_TOP}, UP = ${UP}, DOWN = ${DOWN}, PEG_H = ${PEG_H};
const BEAM_OFF = ${BEAM_OFF}, PROBE_REST = ${PROBE_REST}, PROBE_DIP = ${PROBE_DIP};
const DIAL = ${JSON.stringify(DIAL)}, DIAL_R = ${DIAL_R}, DIAL_H = ${DIAL_H};
const S = (paths, style) => solidSvg(paths, style);
const L = (d, style) => lineSvg(d, style);
const cellPlan = ${cellPlan.toString()};
const blockPlan = (r, c) => insetPlan(cellPlan(r, c), 1.2);
const block = ${block.toString().replace(/k\./g, "")};
const needleAt = ${needleAt.toString().replace(/k\./g, "")};
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const part = (name) => svg.querySelector('[data-part="' + name + '"]');
const beamEl = part("beam"), truckEl = part("truck-l"), headEl = part("head"), probeEl = part("probe"), needle = part("needle");
const tokens = [...svg.querySelectorAll("[data-token]")];
const cells = [...svg.querySelectorAll("[data-cell]")].map((el) => { const [r, c] = el.dataset.cell.split("-").map(Number); return { el, r, c, h: UP, peg: false, drawn: UP + ":0" }; });
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const BEAT = 0.85, HOLD = 2.6, LAST = STEPS.length - 1;
let step = 0, clock = 0, touring = !still.matches, frame = 0, last = 0, visible = false, idleTimer = 0;
const head = { x: 0, y: 0 }, tip = { z: PROBE_REST }, count = { v: 0 };
const tokenA = tokens.map(() => 0);
const WORD = { water: "water, skip", visited: "already sunk, skip", found: "new island, peg", pop: "pop, flood neighbours" };
const ease = (v, to, dt, tau) => { if (still.matches) return to; const n = v + (to - v) * (1 - Math.exp(-dt / tau)); return Math.abs(to - n) < 0.002 ? to : n; };
function stepAt(t) { const span = STEPS.length * BEAT + HOLD; return Math.min(LAST, Math.floor((t % span) / BEAT)); }
function describe() {
  const s = STEPS[step];
  const v = "step " + (step + 1) + " of " + STEPS.length + ": cell row " + s.at[0] + " column " + s.at[1] + ", " + WORD[s.k] + ", queue " + s.q + ", islands " + s.n;
  stage.setAttribute("aria-valuenow", String(step + 1));
  stage.setAttribute("aria-valuetext", v);
}
function draw(dt) {
  const s = STEPS[step];
  const tx = s.at[1] * PITCH, ty = s.at[0] * PITCH;
  head.x = ease(head.x, tx, dt, 0.18); head.y = ease(head.y, ty, dt, 0.24);
  tip.z = ease(tip.z, s.k === "found" ? PROBE_DIP : PROBE_REST, dt, 0.1);
  count.v = ease(count.v, s.n, dt, 0.16);
  let moving = head.x !== tx || head.y !== ty || tip.z !== (s.k === "found" ? PROBE_DIP : PROBE_REST) || count.v !== s.n;
  beamEl.setAttribute("transform", translateAlong(P, [0, head.y, 0]));
  truckEl.setAttribute("transform", translateAlong(P, [0, head.y, 0]));
  headEl.setAttribute("transform", translateAlong(P, [head.x, head.y, 0]));
  probeEl.setAttribute("transform", translateAlong(P, [head.x, head.y, tip.z - PROBE_REST]));
  needle.setAttribute("d", needleAt(count.v));
  for (const cell of cells) {
    const sunk = s.o[cell.r * COLS + cell.c] >= 0;
    const f = FOUND.get(cell.r + "-" + cell.c);
    cell.peg = f !== undefined && step >= f;
    cell.h = ease(cell.h, sunk ? DOWN : UP, dt, 0.22);
    if (cell.h !== (sunk ? DOWN : UP)) moving = true;
    const key = cell.h.toFixed(2) + ":" + (cell.peg ? 1 : 0);
    if (key !== cell.drawn) { cell.el.innerHTML = block(cell.r, cell.c, cell.h, cell.peg); cell.drawn = key; }
  }
  tokens.forEach((el, i) => {
    tokenA[i] = ease(tokenA[i], i < s.q ? 1 : 0, dt, 0.12);
    if (tokenA[i] !== (i < s.q ? 1 : 0)) moving = true;
    el.style.opacity = tokenA[i].toFixed(3);
  });
  const text = "(" + s.at[0] + "," + s.at[1] + ") " + s.k + " · queue " + s.q + " · islands " + s.n;
  if (readout.textContent !== text) readout.textContent = text;
  return moving;
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  if (touring) { clock += dt; const next = stepAt(clock); if (next !== step) { step = next; describe(); } }
  const moving = draw(dt);
  frame = visible && (touring || moving) ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const go = (next) => {
  touring = false;
  next = Math.max(0, Math.min(LAST, next));
  if (next !== step) { step = next; describe(); }
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (still.matches) return; touring = true; clock = step * BEAT; run(); }, 3600);
  run();
};
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
still.addEventListener?.("change", () => { if (still.matches) touring = false; run(); });
stage.addEventListener("pointermove", (event) => {
  const box = svg.getBoundingClientRect();
  const share = Math.min(1, Math.max(0, ((event.clientX - box.left) / box.width - 0.12) / 0.76));
  go(Math.round(share * LAST));
});
stage.addEventListener("pointerdown", (event) => { if (event.pointerType !== "mouse") go(step + 1 > LAST ? 0 : step + 1); });
stage.addEventListener("keydown", (event) => {
  let to = null;
  if (event.key === "ArrowRight" || event.key === "ArrowUp" || event.key === " ") to = step + 1;
  if (event.key === "ArrowLeft" || event.key === "ArrowDown") to = step - 1;
  if (event.key === "Home") to = 0;
  if (event.key === "End") to = LAST;
  if (to === null) return;
  event.preventDefault();
  go(to);
});
describe();
draw(1);
`;

const body = k.plateHtml({
  fig: "Fig 7",
  title: "Island scanner",
  hint: "Hover to scrub the scan · arrows step",
  readout: "(0,0) found · queue 1 · islands 1",
  keys: [
    { mark: "lit", label: "Probe: the cell being scanned or popped from the queue" },
    { mark: "raised", label: "Raised block: unvisited land; it sinks the moment it is queued" },
    { mark: "flat", label: "Queue bar tokens: cells waiting in the BFS queue" },
  ],
  caption:
    'Test grid ["11000","11000","00100","00011"]: the scan finds 3 islands in 27 steps, every land cell is queued and popped exactly once, and the queue never holds more than 2.',
  body: `<style>.iso-stage{touch-action:pan-y}.iso-stage:focus{outline:none}.iso-stage:focus-visible{outline:1px solid var(--anatomy-muted);outline-offset:6px}</style><div class="iso-stage" tabindex="0" role="slider" aria-label="Island scanner: arrow keys step through the breadth-first scan" aria-valuemin="1" aria-valuemax="${STEPS.length}" aria-valuenow="1">${svg}</div>`,
});

writeFileSync(OUT, k.pageHtml({ title: "Number of islands", theme: "dark", body, script: kitScript() + live }));
console.log("wrote", OUT);
