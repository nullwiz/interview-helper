import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";
import { kahn } from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "course-schedule.html");

// The two grind tests the figure runs: an acyclic chain and a 3-cycle.
const CASES = [kahn(4, [[1, 0], [2, 1], [3, 2]]), kahn(3, [[0, 1], [1, 2], [2, 0]])];

const WIDTH = 600;
const HEIGHT = 390;

const PLATE = { x: -152, y: -82, w: 300, d: 152, r: 8 };
const PLATE_H = 12;
const FOOT_H = 5;

const BH = 12; // block height
const BAY_X = [-115, -70, -25, 20];
const BAY_Y = -51;
const PIN_Y = -58;
const RAIL = { x: -150, y: -63, w: 208, d: 10, r: 2 };
const RAIL_Z = 18;
const RAIL_H = 5;
const RAIL_TOP = RAIL_Z + RAIL_H;
const PIN_R = 1.8;
const PIN_TOP = 27;
const HEAD_TOP = 29.5;
const LIFT = 8;
const CHUTE_Y = 23;
const HEAD_X = 55;
const QUEUE_STEP = 36;
const STACK = [113, -22];
const STACK_Z = 2;
const EYE = [9, 9];

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [90, -44, 56], [136, -44, 56], [-150, -63, 50], [20, -58, 52]],
  WIDTH,
  HEIGHT,
  { pad: 26, azimuth: 45 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));

function base() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 22))) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid", inner: L(k.sideSeam(PLATE, -5, P, 8), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // ruler strip along the front edge
  const strip = { x: -132, y: 52, w: 196, d: 7, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 4, 5, strip.y + 0.8, 0.6, [2, 3.6], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + 3.5, 0.6]), at([strip.x + strip.w - 2, strip.y + 3.5, 0.6])], { size: 0.45 }));
  // label plate
  const label = { x: 80, y: 46, w: 52, d: 16, r: 1.5 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { tone: "lo" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P), { tone: "faint" }));
  out.push(L([[16, 5], [26, 8.5], [10, 12]].map(([w, y]) => k.lineOnTop([label.x + 8, label.y + y], [label.x + 8 + w, label.y + y], 0.8, P)).join(""), { tone: "lo", free: true }));
  out.push(D([at([label.x + 4, label.y + 8, 0.8]), at([label.x + label.w - 4, label.y + 8, 0.8])], { size: 0.45 }));
  return out.join("");
}

function chuteBack() {
  const out = [];
  // lane grooves run from the end stop to the gate
  out.push(L([10, 36].map((y) => k.lineOnTop([-142, y], [72, y], 0, P)).join(""), { tone: "faint" }));
  const stop = { x: -146, y: 6, w: 4, d: 34, r: 1 };
  out.push(S(k.slabOf(stop, 0, 7, P, 3, 0.4), { tone: "mid" }));
  out.push(D([at([-144, 12, 7]), at([-144, 34, 7])], { size: 0.45 }));
  return out.join("");
}

function bays() {
  const out = [];
  const fence = { x: -142, y: -74, w: 184, d: 6, r: 1.2 };
  out.push(S(k.slabOf(fence, 0, 10, P, 3, 0.5), { tone: "mid", inner: L(k.sideSeam(fence, 4, P, 3), { tone: "faint" }) }));
  out.push(D(BAY_X.map((x) => at([x, -71, 10])), { size: 0.45 }));
  for (const x of BAY_X) {
    out.push(L(k.planOutline({ x: x - 17, y: BAY_Y - 17, w: 34, d: 34, r: 3.5 }, 0, P), { tone: "faint" }));
    out.push(S(k.slabOf({ x: x - 7, y: -68, w: 14, d: 2, r: 0.6 }, 3, 4, P, 2), { tone: "lo", crease: "none" }));
  }
  return out.join("");
}

function stackFrame() {
  const out = [];
  const pad = { x: 90, y: -44, w: 46, d: 42, r: 2 };
  out.push(S(k.slabOf(pad, 0, STACK_Z, P, 4, 0.5), { tone: "lo" }));
  out.push(L(k.planOutline({ x: STACK[0] - 17, y: STACK[1] - 17, w: 34, d: 34, r: 3.5 }, STACK_Z, P), { tone: "faint" }));
  const back = { x: 92, y: -44, w: 44, d: 4, r: 1 };
  out.push(S(k.slabOf(back, STACK_Z, 52, P, 3, 0.5), { tone: "mid", inner: L(k.sideSeam(back, 28, P, 3), { tone: "faint" }) }));
  out.push(D([at([97, -42, 54]), at([125, -42, 54])], { size: 0.45 }));
  // level ruler on the back wall: one major tick per block height
  const strip = { x: 130, y: -40, w: 6, d: 1, r: 0.3 };
  out.push(S(k.slabOf(strip, STACK_Z, 52, P, 2), { tone: "lo", crease: "none" }));
  const major = [], minor = [];
  for (let z = STACK_Z; z <= STACK_Z + 4 * BH + 0.1; z += BH / 2) (Math.round((z - STACK_Z) / BH * 2) % 2 ? minor : major).push(k.segment([136, -39, z], [z === STACK_Z ? 130 : 132, -39, z], P));
  out.push(L(minor.join(""), { tone: "lo" }), L(major.join(""), { tone: "mid" }));
  return out.join("");
}

// the n-mark: a tab on the level ruler at n block heights, moved when the test changes
function marker() {
  return S(k.slabOf({ x: 129, y: -39, w: 8, d: 3, r: 0.6 }, -1.2, 2.4, P, 2, 0.3), { tone: "hi" }) + D([at([135, -37.5, 1.2])], { size: 0.45 });
}

function railPost(x) {
  const out = [];
  {
    out.push(S(k.cylinder(x, PIN_Y, 5.5, 0, 2, P, 24), { tone: "lo" }));
    out.push(S(k.cylinder(x, PIN_Y, 3.5, 2, RAIL_Z - 2, P, 24), { tone: "mid", inner: L(k.sideArc(x, PIN_Y, 3.5, 9, P, 14), { tone: "faint" }) }));
  }
  return out.join("");
}

function rail() {
  const out = [];
  out.push(S(k.slabOf(RAIL, RAIL_Z, RAIL_H, P, 3, 0.5), { tone: "mid" }));
  out.push(L(BAY_X.map((x) => k.ring(x, PIN_Y, PIN_R + 0.6, RAIL_TOP, P, 18)).join(""), { tone: "lo" }));
  out.push(D([-144, 52].map((x) => at([x, PIN_Y, RAIL_TOP])), { size: 0.5 }));
  out.push(D(BAY_X.slice(0, -1).map((x) => at([x + 22.5, PIN_Y, RAIL_TOP])), { size: 0.4, tone: "lo" }));
  return out.join("");
}

function frontRail() {
  const out = [];
  out.push(S(k.slabOf({ x: -146, y: 40, w: 224, d: 4, r: 1 }, 0, 4, P, 3, 0.4), { tone: "mid" }));
  out.push(D([-130, -60, 10, 60].map((x) => at([x, 42, 4])), { size: 0.45 }));
  const gate = { x: 72, y: 6, w: 6, d: 34, r: 1 };
  out.push(S(k.slabOf(gate, 0, 7, P, 3, 0.5), { tone: "mid" }));
  out.push(D([at([75, 10, 7]), at([75, 36, 7])], { size: 0.45 }));
  return out.join("");
}

// One course block built at the origin; live code moves it with translateAlong.
function block(course, pinSpots) {
  const plan = { x: -15, y: -15, w: 30, d: 30, r: 2.5 };
  const out = [`<path class="iso-halo" d="${k.haloOf(k.insetPlan(plan, 3), 0, 0.1, P)}" style="filter:blur(3px)"/>`];
  out.push(S(k.slabOf({ x: -6, y: 15, w: 12, d: 2.5, r: 0.8 }, 4, 4, P, 2), { tone: "mid", crease: "none" }));
  out.push(S(k.slabOf(plan, 0, BH, P, 4, 0.6), { tone: "hi", crease: "lo", className: "cs-body", inner: L(k.sideSeam(plan, 3, P, 4), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(plan, 3), BH, P, 4), { tone: "faint" }));
  out.push(L(pinSpots.map((x) => k.ring(x, PIN_Y - BAY_Y, PIN_R + 0.8, BH, P, 18)).join(""), { tone: "lo" }));
  out.push(S(k.cylinder(EYE[0], EYE[1], 2.2, BH, 2, P, 18), { tone: "mid" }));
  out.push(L(k.ring(EYE[0], EYE[1], 0.9, BH + 2, P, 12), { tone: "lo" }));
  out.push(k.faceTextSvg(k.topMatrix([-3, 7], BH, P, "x"), String(course), { size: 9, tone: "mid", anchor: "middle" }));
  return out.join("");
}

// One pin: the whole rod (block top to head), drawn twice: under the rail, and clipped above the rail hole after it.
function pinRod(x) {
  return S(k.cylinder(x, PIN_Y, PIN_R, BH, PIN_TOP - BH, P, 16), { tone: "mid", crease: "none" }) +
    S(k.cylinder(x, PIN_Y, 3, PIN_TOP, HEAD_TOP - PIN_TOP, P, 20, 0.4), { tone: "hi" }) +
    L(k.ring(x, PIN_Y, 1.1, HEAD_TOP, P, 12), { tone: "lo" });
}
function holeClip(x) {
  const [cx, cy] = at([x, PIN_Y, RAIL_TOP]);
  return `M${(cx - 12).toFixed(1)} ${(cy - 200).toFixed(1)}H${(cx + 12).toFixed(1)}V${cy.toFixed(1)}H${(cx - 12).toFixed(1)}Z` + k.ring(x, PIN_Y, PIN_R + 0.1, RAIL_TOP, P, 24);
}

const pinX = (c, pin) => BAY_X[pin.course];
const blocks = [], pinsLow = [], pinsHigh = [], clips = [];
CASES.forEach((run, c) => {
  for (let course = 0; course < run.n; course++) {
    const spots = run.pins.filter((pin) => pin.course === course).map(() => 0);
    blocks.push(`<g data-block="${c}:${course}" data-case="${c}" transform="${k.translateAlong(P, [BAY_X[course], BAY_Y, 0])}">${block(course, spots)}</g>`);
  }
  for (const pin of run.pins) {
    const x = pinX(c, pin);
    pinsLow.push(`<g data-case="${c}"><g data-pin="${c}:${pin.id}">${pinRod(x)}</g></g>`);
    clips.push(`<clipPath id="cs-hole-${c}-${pin.id}"><path d="${holeClip(x)}"/></clipPath>`);
    pinsHigh.push(`<g data-case="${c}" clip-path="url(#cs-hole-${c}-${pin.id})"><g data-pin="${c}:${pin.id}">${pinRod(x)}</g></g>`);
  }
});

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "A course rack running Kahn's algorithm. Each course is a numbered block in a bay, held down by one latch pin per prerequisite; a cord ties each pin to the block that must be taken first. A block with no pins drops forward into the ready chute (the queue); taking the block at the gate lifts it onto the taken stack and its cords pull the pins they hold. When the chute empties, a full stack means True; blocks still pinned mean a cycle.",
  body: [
    `<defs>${clips.join("")}</defs>`,
    base(),
    chuteBack(),
    bays(),
    railPost(-144),
    `<g data-layer="back">${blocks.join("")}</g>`,
    `<g data-layer="pins-low">${pinsLow.join("")}</g>`,
    railPost(52),
    rail(),
    `<g data-layer="pins-high">${pinsHigh.join("")}</g>`,
    stackFrame(),
    `<g data-part="marker">${marker()}</g>`,
    `<g data-layer="front"></g>`,
    frontRail(),
    `<g data-layer="top"></g>`,
    `<g data-layer="cords"></g>`,
  ],
});

const DATA = {
  P, BAY_X, BAY_Y, PIN_Y, CHUTE_Y, HEAD_X, QUEUE_STEP, STACK, STACK_Z, BH, EYE, HEAD_TOP, LIFT, RAIL_FRONT: RAIL.y + RAIL.d,
  cases: CASES.map((run) => ({ n: run.n, prerequisites: run.prerequisites, pins: run.pins, states: run.states })),
};

const live = `
const DATA = ${JSON.stringify(DATA)};
const { P, BAY_X, BAY_Y, PIN_Y, CHUTE_Y, HEAD_X, QUEUE_STEP, STACK, STACK_Z, BH, EYE, HEAD_TOP, LIFT, RAIL_FRONT } = DATA;
const STATES = DATA.cases.flatMap((run, c) => run.states.map((s, i) => ({ ...s, c, i, last: i === run.states.length - 1 })));
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const readout = document.querySelector("[data-readout]");
const titleEl = document.querySelector('[data-corner="title"]');
const layers = Object.fromEntries([...svg.querySelectorAll("[data-layer]")].map((g) => [g.dataset.layer, g]));
const markerEl = svg.querySelector('[data-part="marker"]');
const still = matchMedia("(prefers-reduced-motion: reduce)");
const smooth01 = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const ease = (x, to, dt, tau, calm) => calm ? to : Math.abs(to - x) < 1e-3 ? to : x + (to - x) * (1 - Math.exp(-dt / tau));

const blocks = DATA.cases.map((run, c) => Array.from({ length: run.n }, (_, course) => {
  const el = svg.querySelector('[data-block="' + c + ':' + course + '"]');
  return { c, course, el, body: el.querySelector(".cs-body"), pos: [BAY_X[course], BAY_Y, 0], path: null, layer: "back" };
}));
const pins = DATA.cases.map((run, c) => run.pins.map((pin) => ({ ...pin, c, els: [...svg.querySelectorAll('[data-pin="' + c + ':' + pin.id + '"]')], lift: 0, alpha: 1, cord: null })));
for (const list of pins) for (const pin of list) {
  pin.cord = document.createElementNS("http://www.w3.org/2000/svg", "g");
  pin.cord.dataset.case = pin.c;
  pin.cord.innerHTML = '<path class="iso-line" data-tone="mid" d=""/><g class="iso-dots" data-tone="hi"><circle r="0.9"/><circle r="0.9"/></g>';
  layers.cords.appendChild(pin.cord);
}

const locOf = (s, course) => {
  const t = s.taken.indexOf(course);
  if (t >= 0) return [STACK[0], STACK[1], STACK_Z + t * BH];
  const q = s.queue.indexOf(course);
  if (q >= 0) return [HEAD_X - q * QUEUE_STEP, CHUTE_Y, 0];
  return [BAY_X[course], BAY_Y, 0];
};
const inStack = (p) => p[0] > 85 && p[1] < 0;
function route(p, to) {
  const pts = [p.slice()];
  const push = (q) => { const l = pts[pts.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1], q[2] - l[2]) > 0.01) pts.push(q); };
  if (inStack(p) || inStack(to)) {
    const zc = Math.max(16, inStack(p) ? p[2] + BH + 4 : 0, inStack(to) ? to[2] + 6 : 0);
    push([p[0], p[1], zc]);
    if (inStack(p)) push([p[0], CHUTE_Y, zc]);
    push([to[0], inStack(p) ? CHUTE_Y : p[1], zc]);
    push([to[0], to[1], zc]);
  } else if (to[1] > p[1] + 1) push([p[0], to[1], 0]);
  else if (to[1] < p[1] - 1) push([to[0], p[1], 0]);
  push(to.slice());
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(...pts[i].map((v, j) => v - pts[i - 1][j]));
  return { pts, len };
}
function along({ pts, len }, u) {
  let left = u * len;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(...pts[i].map((v, j) => v - pts[i - 1][j]));
    if (left <= seg || i === pts.length - 1) { const f = seg ? Math.min(1, left / seg) : 1; return pts[i - 1].map((v, j) => v + (pts[i][j] - v) * f); }
    left -= seg;
  }
  return pts[pts.length - 1].slice();
}

let index = 0, shownCase = 0, fade = 1, clock = 0;
function show(i, snap) {
  const s = STATES[i];
  const prev = STATES[index];
  index = i;
  if (s.c !== shownCase && !snap) return; // the fade swaps cases, then calls show again
  for (const b of blocks[s.c]) {
    const to = locOf(s, b.course);
    if (snap || still.matches) { b.pos = to; b.path = null; continue; }
    const r = route(b.pos, to);
    if (r.len < 0.01) continue;
    const fresh = !prev || prev.c !== s.c || !prev.queue.includes(b.course);
    const dropping = s.queue.includes(b.course) && fresh && s.phase !== "queue built" && to[1] > b.pos[1] + 1;
    b.path = { ...r, t: dropping ? -0.45 : 0, dur: 0.35 + r.len / 150 };
  }
  for (const b of blocks[s.c]) b.body.toggleAttribute("data-lit", b.course === s.moved);
  for (const pin of pins[s.c]) { pin.held = s.pinned.includes(pin.id); if (snap || still.matches) { pin.lift = pin.held ? 0 : LIFT; pin.alpha = pin.held ? 1 : 0; } }
  const run = DATA.cases[s.c];
  const left = run.n - s.taken.length;
  const verdict = s.last ? (s.verdict ? " · True" : " · False, cycle") : "";
  readout.textContent = "queue [" + s.queue.join(",") + "] · taken " + s.taken.length + "/" + run.n + " · left " + left + verdict;
  titleEl.textContent = "n=" + run.n + " · " + JSON.stringify(run.prerequisites).replace(/,/g, ", ");
  markerEl.setAttribute("transform", translateAlong(P, [0, 0, STACK_Z + run.n * BH]));
  stage.setAttribute("aria-valuenow", String(i));
  stage.setAttribute("aria-valuetext", "test " + (s.c ? "two" : "one") + ", " + s.phase + ": queue " + (s.queue.join(" ") || "empty") + ", taken " + s.taken.length + " of " + run.n + (s.last ? (s.verdict ? ", True" : ", False, cycle") : ""));
}

function draw() {
  for (let c = 0; c < blocks.length; c++) {
    const on = c === shownCase;
    for (const b of blocks[c]) {
      b.el.style.display = on ? "" : "none";
      b.el.style.opacity = fade;
      if (!on) continue;
      b.el.setAttribute("transform", translateAlong(P, b.pos));
      const layer = inStack(b.pos) || b.pos[2] > 0.5 ? "top" : b.pos[1] > RAIL_FRONT + 15 ? "front" : "back";
      if (layer !== b.layer) { b.layer = layer; layers[layer].appendChild(b.el); }
    }
    for (const pin of pins[c]) {
      for (const el of pin.els) { el.parentNode.style.display = on ? "" : "none"; el.parentNode.style.opacity = fade * pin.alpha; if (on) el.setAttribute("transform", translateAlong(P, [0, 0, pin.lift])); }
      pin.cord.style.display = on && pin.alpha > 0.01 ? "" : "none";
      if (!on || pin.alpha <= 0.01) continue;
      pin.cord.style.opacity = fade * pin.alpha;
      const o = blocks[c][pin.owner].pos;
      const a = [o[0] + EYE[0], o[1] + EYE[1], o[2] + BH + 2];
      const z = [BAY_X[pin.course], PIN_Y, HEAD_TOP + pin.lift];
      const m = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2, Math.max(a[2], z[2]) + 16];
      const pts = [];
      for (let i = 0; i <= 20; i++) { const t = i / 20, u = 1 - t; pts.push(iso([0, 1, 2].map((j) => u * u * a[j] + 2 * u * t * m[j] + t * t * z[j]), P)); }
      pin.cord.firstChild.setAttribute("d", "M" + pts.map((q) => q[0].toFixed(1) + " " + q[1].toFixed(1)).join("L"));
      const dots = pin.cord.querySelectorAll("circle");
      dots[0].setAttribute("cx", pts[0][0].toFixed(1)); dots[0].setAttribute("cy", pts[0][1].toFixed(1));
      dots[1].setAttribute("cx", pts[20][0].toFixed(1)); dots[1].setAttribute("cy", pts[20][1].toFixed(1));
    }
  }
  for (const b of blocks[shownCase]) b.el.dataset.d = depthOf(b.pos, P) + b.pos[2] * 0.01;
  for (const g of [layers.front, layers.top]) {
    const sorted = [...g.children].sort((p, q) => p.dataset.d - q.dataset.d);
    if (sorted.some((el, i) => el !== g.children[i])) for (const el of sorted) g.appendChild(el);
  }
}

const DWELL = (s) => s.last ? 3.4 : s.i === 0 ? 1.6 : 2;
let touring = !still.matches, tourAt = 0, wantCase = 0, frame = 0, last = 0, visible = false, idleTimer = 0;
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  const calm = still.matches;
  if (touring) { tourAt += dt; if (tourAt > DWELL(STATES[index])) { tourAt = 0; go((index + 1) % STATES.length); } }
  const s = STATES[index];
  // case swap: fade out, snap the other test into place, fade in
  if (s.c !== shownCase) { fade = calm ? 0 : ease(fade, 0, dt, 0.08, false); if (fade < 0.03) { shownCase = s.c; fade = 0; show(index, true); } }
  else fade = ease(fade, 1, dt, 0.12, calm);
  let moving = s.c !== shownCase || fade !== 1;
  for (const b of blocks[shownCase]) {
    if (!b.path) continue;
    b.path.t += dt;
    const u = smooth01(b.path.t / b.path.dur);
    b.pos = along(b.path, u);
    if (b.path.t >= b.path.dur) { b.pos = b.path.pts[b.path.pts.length - 1].slice(); b.path = null; } else moving = true;
  }
  for (const pin of pins[shownCase]) {
    pin.lift = ease(pin.lift, pin.held ? 0 : LIFT, dt, 0.18, calm);
    pin.alpha = ease(pin.alpha, pin.held ? 1 : pin.lift > LIFT * 0.6 ? 0 : 1, dt, 0.16, calm);
    if (pin.lift !== (pin.held ? 0 : LIFT) || pin.alpha !== (pin.held ? 1 : 0)) moving = true;
  }
  draw();
  frame = visible && (moving || touring) ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
function go(i) { if (i !== index || STATES[i].c !== shownCase) show(i, false); run(); }
const steer = (i) => { touring = false; clearTimeout(idleTimer); idleTimer = setTimeout(() => { touring = !still.matches; tourAt = 0; run(); }, 3600); go(Math.max(0, Math.min(STATES.length - 1, i))); };
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);

stage.addEventListener("pointermove", (event) => {
  if (event.pointerType === "touch") return;
  const box = svg.getBoundingClientRect();
  const share = Math.min(0.999, Math.max(0, ((event.clientX - box.left) / box.width - 0.1) / 0.8));
  steer(Math.floor(share * STATES.length));
});
stage.addEventListener("click", (event) => { if (event.pointerType === "touch" || event.detail === 0) steer((index + 1) % STATES.length); });
stage.addEventListener("keydown", (event) => {
  let to = null;
  const firstOf = (c) => STATES.findIndex((s) => s.c === c);
  if (event.key === "ArrowRight" || event.key === "ArrowUp") to = index + 1;
  if (event.key === "ArrowLeft" || event.key === "ArrowDown") to = index - 1;
  if (event.key === "Home") to = 0;
  if (event.key === "End") to = STATES.length - 1;
  if (event.key === " " || event.key === "Enter") to = firstOf(1 - STATES[index].c);
  if (to === null) return;
  event.preventDefault();
  steer(to);
});

if (still.matches) { touring = false; index = STATES.findIndex((s) => s.c === 0 && s.last); }
show(index, true);
draw();
`;

const body = k.plateHtml({
  fig: "Fig 8",
  title: "Course rack",
  hint: "Hover to step · Space: other test",
  readout: "queue [] · taken 0/4 · left 4",
  keys: [
    { mark: "raised", label: "Course block: one per course, numbered" },
    { mark: "lit", label: "The block that just moved: dropped into the queue or taken" },
    { mark: "edge", label: "Cord: ties a latch pin to the prerequisite that pulls it" },
  ],
  caption:
    "Kahn's algorithm on two grind tests: a block drops into the chute when its last pin is pulled, the gate takes from the front, and the run is True only if all n blocks reach the stack; with [[0, 1], [1, 2], [2, 0]] every block stays pinned, so it returns False.",
  body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Course rack: arrow keys step through Kahn's algorithm, Space switches between the acyclic and the cyclic test" aria-valuemin="0" aria-valuemax="7" aria-valuenow="0">${svg}</div>`,
});

const PAGE_EXTRA = `<style>.iso-page{margin:12px auto 16px}.iso-stage{touch-action:pan-y;cursor:pointer}.iso-stage:focus-visible{outline:1px solid var(--anatomy-muted);outline-offset:6px}</style>`;
writeFileSync(OUT, k.pageHtml({ title: "Course rack", theme: "dark", body: PAGE_EXTRA + body, script: kitScript() + live }));
console.log("wrote", OUT);
