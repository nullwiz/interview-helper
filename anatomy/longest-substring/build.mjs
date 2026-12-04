import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";
import { trace } from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

// The one runnable check: the model must reproduce every grind-data.js test.
for (const [s, want] of [["abcabcbb", 3], ["bbbbb", 1], ["pwwkew", 3], ["", 0], ["abba", 2]]) {
  const got = trace(s).at(-1).best;
  if (got !== want) throw new Error(`model: ${s} gave ${got}, want ${want}`);
}
const INPUTS = ["abcabcbb", "pwwkew", "abba"];

const WIDTH = 600;
const HEIGHT = 300;
const CELL = 16;
const N = 8;
const PARK = -1; // marker rest cell, left of index 0

const PLATE = { x: -46, y: -62, w: 252, d: 104, r: 8 };
const PLATE_H = 10;
const FOOT_H = 5;

const TAPE = { x: -6, y: 10, w: N * CELL + 12, d: 18, r: 1.5 };
const TILE_Z = 1;
const TILE_H = 4;
const TILE_TOP = TILE_Z + TILE_H;
const RULER = { x: -6, y: 31, w: N * CELL + 12, d: 6, r: 1 };

const BEAM = { x: -16, y: -8, w: N * CELL + 32, d: 6, r: 1 };
const BEAM_Z = 11;
const BEAM_H = 5;
const CAR_Z = 8;
const CAR_H = 12;
const CAR_TOP = CAR_Z + CAR_H;
const CAR_W = 14;
const ARM_Z = CAR_TOP - 4;

const TRACK_YS = [-54, -45, -36, -27];
const TRACK_D = 5;
const TRACK_H = 2;
const MARK_H = 5;

const DIAL = [178, -30];
const DIAL_R = 21;
const DIAL_Z = 8;
const DIAL_H = 9;
const DIAL_TOP = DIAL_Z + DIAL_H;
const SCALE_FROM = -0.75 * Math.PI;
const SCALE_SPAN = 1.5 * Math.PI;

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [BEAM.x, BEAM.y, CAR_TOP + 5], [BEAM.x + BEAM.w, BEAM.y, CAR_TOP + 5], [DIAL[0], DIAL[1], DIAL_TOP]],
  WIDTH,
  HEIGHT,
  { pad: 18, azimuth: 72 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const cellX = (i) => i * CELL + CELL / 2;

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
  // label plate, front right
  const label = { x: 158, y: 14, w: 36, d: 18, r: 1.5 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 4), { tone: "faint" }));
  out.push(L([[20, 8], [24, 22], [28, 15]].map(([y, w]) => k.lineOnTop([label.x + 6, y], [label.x + 6 + w, y], 0.8, P)).join(""), { tone: "lo", free: true }));
  out.push(D([at([label.x + 3, label.y + 3, 0.8]), at([label.x + label.w - 3, label.y + label.d - 3, 0.8])], { size: 0.45 }));
  return out.join("");
}

function rack() {
  const out = [];
  // the rack bed the tracks sit in
  const bed = { x: -38, y: TRACK_YS[0] - 4, w: N * CELL + 56, d: TRACK_YS.at(-1) + TRACK_D + 4 - (TRACK_YS[0] - 4), r: 2 };
  out.push(S(k.slabOf(bed, 0, 1.2, P, 4, 0.5), { tone: "lo" }));
  for (const y of TRACK_YS) {
    const track = { x: -18, y, w: N * CELL + 22, d: TRACK_D, r: 1 };
    out.push(S(k.slabOf(track, 1.2, TRACK_H, P, 3, 0.4), { tone: "mid" }));
    // a stop at each end and a cell divider at every index boundary
    out.push(L(Array.from({ length: N + 1 }, (_, i) => k.lineOnTop([i * CELL, y], [i * CELL, y + TRACK_D], 1.2 + TRACK_H, P)).join(""), { tone: "faint" }));
    for (const x of [-30, N * CELL + 4]) {
      out.push(S(k.slabOf({ x, y: y - 0.6, w: 6, d: TRACK_D + 1.2, r: 1 }, 1.2, 4, P, 3, 0.4), { tone: "mid" }));
      out.push(D([at([x + 3, y + TRACK_D / 2, 5.2])], { size: 0.4 }));
    }
  }
  return out.join("");
}

function marker(index) {
  const y = TRACK_YS[index];
  const plan = { x: -5, y: y - 1.2, w: 10, d: TRACK_D + 2.4, r: 1.2 };
  const z = 1.2 + TRACK_H;
  const body = (lit) => S(k.slabOf(plan, z, MARK_H, P, 3, 0.4), { tone: "hi", crease: "lo", lit });
  const top = z + MARK_H;
  return [
    `<g data-mark-plain>${body(false)}</g>`,
    `<g data-mark-lit style="opacity:0">${body(true)}</g>`,
    L(k.lineOnTop([0, plan.y + plan.d - 2.2], [0, plan.y + plan.d], top, P), { tone: "mid" }),
    k.faceTextSvg(k.topMatrix([0, y + TRACK_D / 2 + 1.6], top, P, "x"), "", { size: 4.4, tone: "hi", anchor: "middle" }).replace("<text", "<text data-mark-letter"),
  ].join("");
}

function tape() {
  const out = [];
  out.push(S(k.slabOf(TAPE, 0, TILE_Z, P, 4), { tone: "lo", crease: "none" }));
  for (const x of [TAPE.x - 5, TAPE.x + TAPE.w - 1]) {
    out.push(S(k.slabOf({ x, y: TAPE.y - 1, w: 6, d: TAPE.d + 2, r: 1 }, 0, 3.4, P, 3, 0.4), { tone: "mid" }));
    out.push(D([at([x + 3, TAPE.y + 3, 3.4]), at([x + 3, TAPE.y + TAPE.d - 3, 3.4])], { size: 0.45 }));
  }
  const tiles = [];
  for (let i = 0; i < N; i++) {
    const plan = { x: i * CELL + 1, y: TAPE.y + 2, w: CELL - 2, d: TAPE.d - 4, r: 1.2 };
    tiles.push(
      `<g data-tile="${i}">`,
      `<g data-tile-plain>${S(k.slabOf(plan, TILE_Z, TILE_H, P, 3, 0.5), { tone: "mid", crease: "lo" })}</g>`,
      `<g data-tile-lit style="opacity:0">${S(k.slabOf(plan, TILE_Z, TILE_H, P, 3, 0.5), { tone: "hi", crease: "lo", lit: true })}</g>`,
      k.faceTextSvg(k.topMatrix([cellX(i), TAPE.y + TAPE.d / 2 + 2.9], TILE_TOP, P, "x"), "", { size: 8, tone: "hi", anchor: "middle" }).replace("<text", "<text data-letter"),
      `</g>`,
    );
  }
  out.push(tiles.join(""));
  out.push(S(k.slabOf(RULER, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(0, N * CELL, 4, 4, RULER.y + 0.8, 0.6, [1.8, 3.4], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([RULER.x + 2.5, RULER.y + 3, 0.6]), at([RULER.x + RULER.w - 2.5, RULER.y + 3, 0.6])], { size: 0.45 }));
  return out.join("");
}

function beam() {
  const out = [];
  for (const x of [BEAM.x, BEAM.x + BEAM.w - 6]) {
    out.push(S(k.slabOf({ x, y: BEAM.y - 2, w: 6, d: BEAM.d + 4, r: 1 }, 0, BEAM_Z, P, 3, 0.5), { tone: "mid" }));
  }
  out.push(S(k.slabOf(BEAM, BEAM_Z, BEAM_H, P, 3, 0.5), { tone: "mid" }));
  out.push(D([BEAM.x + 3, BEAM.x + BEAM.w - 3].map((x) => at([x, BEAM.y + BEAM.d / 2, BEAM_Z + BEAM_H])), { size: 0.45 }));
  // index scale engraved along the beam top: one major per cell boundary
  const t = k.topTicks(0, N * CELL, 4, 4, BEAM.y + 0.6, BEAM_Z + BEAM_H, [1.4, 2.6], P);
  out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
  return out.join("");
}

// A caliper jaw built at boundary x = 0. side = -1: left jaw (body to the left), +1: right jaw.
function jaw(side) {
  const out = [];
  const car = { x: side < 0 ? -CAR_W : 0, y: BEAM.y - 3, w: CAR_W, d: BEAM.d + 6, r: 1.5 };
  out.push(S(k.slabOf(car, CAR_Z, CAR_H, P, 3, 0.6), { tone: "mid" }));
  out.push(L(k.sideSeam(car, CAR_Z + 3, P, 3), { tone: "faint" }));
  out.push(D([at([car.x + 2.2, car.y + 2.2, CAR_TOP]), at([car.x + car.w - 2.2, car.y + 2.2, CAR_TOP])], { size: 0.45 }));
  const knob = [car.x + car.w / 2, car.y + car.d / 2 - 1];
  out.push(S(k.cylinder(knob[0], knob[1], 3.2, CAR_TOP, 1.2, P, 20), { tone: "mid" }));
  out.push(S(k.cylinder(knob[0], knob[1], 2.6, CAR_TOP + 1.2, 4, P, 20), { tone: "mid" }));
  out.push(L(k.knurl(knob[0], knob[1], 2.6, CAR_TOP + 1.2, CAR_TOP + 5.2, 18, P), { tone: "lo" }));
  const bx = side < 0 ? -2 : 0;
  const blade = { x: bx, y: TAPE.y - 1, w: 2, d: TAPE.d + 2, r: 0.4 };
  out.push(S(k.slabOf(blade, TILE_TOP + 1, ARM_Z - TILE_TOP - 1, P, 2), { tone: "hi", crease: "lo" }));
  const arm = { x: side < 0 ? -4 : 0, y: car.y + car.d, w: 4, d: TAPE.y + TAPE.d + 1 - (car.y + car.d), r: 0.8 };
  out.push(S(k.slabOf(arm, ARM_Z, 3, P, 3, 0.4), { tone: "mid" }));
  out.push(D([at([arm.x + 2, arm.y + arm.d - 2.5, ARM_Z + 3]), at([arm.x + 2, arm.y + 2.5, ARM_Z + 3])], { size: 0.4 }));
  return out.join("");
}

function dial() {
  const out = [];
  const [x, y] = DIAL;
  const foot = { x: x - DIAL_R - 4, y: y - DIAL_R - 4, w: DIAL_R * 2 + 8, d: DIAL_R * 2 + 8, r: 4 };
  out.push(S(k.slabOf(foot, 0, 3, P, 6, 0.6), { tone: "mid" }));
  out.push(D(k.corners(foot, 3.5).map(([a, b]) => at([a, b, 3])), { size: 0.45 }));
  out.push(S(k.cylinder(x, y, DIAL_R - 4, 3, DIAL_Z - 3, P, 48), { tone: "mid" }));
  out.push(S(k.cylinder(x, y, DIAL_R, DIAL_Z, DIAL_H, P, 64, 0.8), { tone: "hi", crease: "lo" }));
  out.push(L(k.knurl(x, y, DIAL_R, DIAL_TOP - 3.4, DIAL_TOP, 84, P, 0.3), { tone: "lo" }));
  out.push(L(k.sideArc(x, y, DIAL_R, DIAL_TOP - 3.4, P, 40), { tone: "faint" }));
  out.push(L(k.ring(x, y, DIAL_R - 2.2, DIAL_TOP, P, 64), { tone: "lo" }));
  const ticks = k.radialTicks(x, y, DIAL_R - 2.2, 40, 5, DIAL_TOP, [1.3, 2.8], P, SCALE_FROM, SCALE_SPAN);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(k.faceTextSvg(k.topMatrix([x, y + 12], DIAL_TOP, P, "x"), "MAX", { size: 2.6, tone: "lo", anchor: "middle" }));
  // reset crown on the +x side
  out.push(S(k.slabOf({ x: x + DIAL_R - 1, y: y - 2.4, w: 5, d: 4.8, r: 1.2 }, DIAL_Z + 2, 4.4, P, 3), { tone: "mid" }));
  out.push(S(k.slabOf({ x: x + DIAL_R + 3.6, y: y - 3.2, w: 2.6, d: 6.4, r: 1.2 }, DIAL_Z + 1.4, 6, P, 3), { tone: "mid" }));
  return out.join("");
}

const pointerAt = (value, length, tail) => {
  const angle = SCALE_FROM + (Math.min(Math.max(value, 0), 8) / 8) * SCALE_SPAN;
  const [x, y] = DIAL;
  return k.lineOnTop([x - Math.sin(angle) * tail, y + Math.cos(angle) * tail], [x + Math.sin(angle) * length, y - Math.cos(angle) * length], DIAL_TOP + 0.2, P);
};

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "A caliper on a letter tape. Two jaws ride a beam over eight letter tiles; the right jaw advances one tile per step, and a rack behind holds one marker per letter at the index where it was last seen. When the new letter's marker sits inside the jaws, the left jaw jumps to just past it. A dial with a peak-hold pointer keeps the longest window seen.",
  body: [
    plate(),
    rack(),
    ...TRACK_YS.map((_, i) => `<g data-mark="${i}" transform="${k.translateAlong(P, [cellX(PARK), 0, 0])}">${marker(i)}</g>`),
    dial(),
    `<path data-part="window" class="iso-line" data-tone="mid" data-free="start" d="${pointerAt(0, DIAL_R - 6, 3)}" style="stroke-width:1"/>`,
    `<path data-part="best" class="iso-line" data-tone="lit" data-free="start" d="${pointerAt(0, DIAL_R - 3, 4)}" style="stroke-width:1.3"/>`,
    D([at([DIAL[0], DIAL[1], DIAL_TOP + 0.2])], { size: 1.1, tone: "hi" }),
    beam(),
    tape(),
    `<g data-part="left" transform="${k.translateAlong(P, [0, 0, 0])}">${jaw(-1)}</g>`,
    `<g data-part="right" transform="${k.translateAlong(P, [0, 0, 0])}">${jaw(1)}</g>`,
  ],
});

const live = `
const P = ${JSON.stringify(P)};
const INPUTS = ${JSON.stringify(INPUTS)};
const CELL = ${CELL}, N = ${N}, PARK = ${PARK};
const DIAL = ${JSON.stringify(DIAL)}, DIAL_R = ${DIAL_R}, DIAL_TOP = ${DIAL_TOP}, SCALE_FROM = ${SCALE_FROM}, SCALE_SPAN = ${SCALE_SPAN};
const trace = ${trace.toString()};
const pointerAt = ${pointerAt.toString().replace("k.lineOnTop", "lineOnTop")};
const cellX = (i) => i * CELL + CELL / 2;
const STEP = 1.7, HOLD = 2.6;          // seconds per step, pause on the last step
const T_LEFT = 0.5, T_COMMIT = 0.95;    // within a step: right jaw at 0, left jaw at T_LEFT, marker + dial at T_COMMIT
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const $ = (s) => svg.querySelector(s);
const left = $('[data-part="left"]'), right = $('[data-part="right"]'), winNeedle = $('[data-part="window"]'), bestNeedle = $('[data-part="best"]');
const tiles = [...svg.querySelectorAll("[data-tile]")].map((g) => ({ lit: g.querySelector("[data-tile-lit]"), text: g.querySelector("[data-letter]"), glow: 0 }));
const marks = [...svg.querySelectorAll("[data-mark]")].map((g) => ({ g, lit: g.querySelector("[data-mark-lit]"), text: g.querySelector("[data-mark-letter]"), x: cellX(PARK), glow: 0, ch: "" }));
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");

let input = 0, steps = [], letters = [], step = 0, phase = 99;
let lx = 0, rx = 0, win = 0, best = 0, frame = 0, last = 0, clock = 0, touring = !still.matches, visible = false, idle = 0;
function load(index) {
  input = (index + INPUTS.length) % INPUTS.length;
  const s = INPUTS[input];
  steps = trace(s);
  letters = [...new Set(s)];
  tiles.forEach((t, i) => (t.text.textContent = s[i] || ""));
  marks.forEach((m, i) => { m.ch = letters[i] || ""; m.text.textContent = m.ch; m.g.style.opacity = m.ch ? "" : "0.35"; });
  step = 0; phase = 99; clock = 0;
}
// Where every part should be at this step and this many seconds into it.
function targets() {
  const cur = steps[step], prev = steps[Math.max(step - 1, 0)];
  const committed = phase >= T_COMMIT;
  const st = committed ? cur : prev;
  return {
    rx: (cur.right + 1) * CELL,
    lx: (phase >= T_LEFT ? cur.left : prev.left) * CELL,
    last: st.last,
    win: committed ? cur.right - cur.left + 1 : Math.max(prev.right - prev.left + 1, 0),
    best: st.best,
    probe: step > 0 && cur.seen >= 0 && phase > 0.15 && phase < T_COMMIT + 0.3 ? cur.ch : "",
  };
}
function say() {
  const cur = steps[step];
  const text = "left " + cur.left + " · right " + (cur.right < 0 ? "–" : cur.right) + " · window " + (cur.right - cur.left + 1) + " · best " + cur.best;
  if (readout.textContent !== text) readout.textContent = text;
  const value = '"' + INPUTS[input] + '", step ' + step + " of " + (steps.length - 1) + ": " + text + (cur.jump ? ", " + cur.ch + " repeated, left jumps past index " + cur.seen : cur.seen >= 0 ? ", " + cur.ch + " last seen at " + cur.seen + ", left of the window, ignored" : "");
  if (stage.getAttribute("aria-valuetext") !== value) { stage.setAttribute("aria-valuetext", value); stage.setAttribute("aria-valuenow", String(step)); stage.setAttribute("aria-valuemax", String(steps.length - 1)); }
}
const ease = (from, to, dt, tau, calm) => { const next = calm ? to : from + (to - from) * (1 - Math.exp(-dt / tau)); return Math.abs(to - next) < 0.01 ? to : next; };
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  const calm = still.matches;
  if (touring) {
    clock += dt;
    const total = (steps.length - 1) * STEP + HOLD;
    if (clock > STEP * 0.4 + total) { load(input + 1); }
    const k = Math.min(Math.floor(clock / STEP), steps.length - 1);
    step = k; phase = clock - k * STEP;
  } else phase += dt;
  const t = targets();
  let moving = false;
  const go = (a, b, tau) => { const v = ease(a, b, dt, tau, calm); if (v !== b) moving = true; return v; };
  rx = go(rx, t.rx, 0.22);
  lx = go(lx, t.lx, 0.12);
  win = go(win, t.win, 0.25);
  best = go(best, t.best, 0.3);
  left.setAttribute("transform", translateAlong(P, [lx, 0, 0]));
  right.setAttribute("transform", translateAlong(P, [rx, 0, 0]));
  winNeedle.setAttribute("d", pointerAt(win, DIAL_R - 6, 3));
  bestNeedle.setAttribute("d", pointerAt(best, DIAL_R - 3, 4));
  tiles.forEach((tile, i) => {
    const inside = tile.text.textContent && cellX(i) > lx && cellX(i) < rx ? 1 : 0;
    tile.glow = go(tile.glow, inside, 0.12);
    tile.lit.style.opacity = tile.glow.toFixed(3);
  });
  marks.forEach((m) => {
    const to = m.ch && m.ch in t.last ? cellX(t.last[m.ch]) : cellX(PARK);
    m.x = go(m.x, to, 0.2);
    m.g.setAttribute("transform", translateAlong(P, [m.x, 0, 0]));
    m.glow = go(m.glow, m.ch && m.ch === t.probe ? 1 : 0, 0.1);
    m.lit.style.opacity = m.glow.toFixed(3);
  });
  say();
  const settled = !touring && !moving && phase > T_COMMIT + 0.4;
  frame = visible && !settled ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
function steer(nextStep, animate) {
  touring = false;
  const k = Math.max(0, Math.min(steps.length - 1, nextStep));
  if (k !== step) { phase = animate && k === step + 1 ? 0 : 99; step = k; }
  clearTimeout(idle);
  idle = setTimeout(() => { if (still.matches) return; touring = true; clock = step * STEP + Math.min(phase, STEP - 0.01); run(); }, 3600);
  run();
}
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
stage.addEventListener("pointermove", (event) => {
  const box = svg.getBoundingClientRect();
  const share = Math.min(Math.max(((event.clientX - box.left) / box.width - 0.15) / 0.7, 0), 1);
  steer(Math.round(share * (steps.length - 1)), true);
});
stage.addEventListener("keydown", (event) => {
  const map = { ArrowRight: () => steer(step + 1, true), ArrowLeft: () => steer(step - 1), Home: () => steer(0), End: () => steer(steps.length - 1),
    ArrowUp: () => { load(input + 1); steer(0); }, ArrowDown: () => { load(input - 1); steer(0); } };
  if (!map[event.key]) return;
  event.preventDefault();
  map[event.key]();
});
load(0);
if (still.matches) { step = steps.length - 1; phase = 99; }
say();
`;

const body = k.plateHtml({
  fig: "Fig 5",
  title: "Sliding window caliper",
  hint: "Hover or ←→ to step · ↑↓ input",
  readout: "left 0 · right – · window 0 · best 0",
  keys: [
    { mark: "lit", label: "Tiles between the jaws: the current window, no letter twice" },
    { mark: "raised", label: "Rack markers: last index each letter was seen" },
  ],
  caption:
    "Runs the solution on abcabcbb, pwwkew and abba. The right jaw takes one letter per step; if that letter's marker sits inside the jaws, the left jaw jumps one past it, and in abba the stale a at index 0 is ignored. The peak pointer holds the best: 3, 3, 2.",
  body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Sliding window caliper: left and right arrows step through the string, up and down switch the test input" aria-valuemin="0" aria-valuemax="8" aria-valuenow="0" style="touch-action:pan-y">${svg}</div>`,
});

const out = join(HERE, "..", "longest-substring.html");
writeFileSync(out, k.pageHtml({ title: "Sliding window caliper", theme: "dark", body, script: kitScript() + live }));
console.log("wrote", out);
