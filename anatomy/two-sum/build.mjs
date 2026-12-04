import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";
import { TESTS, trace } from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "two-sum.html");

const WIDTH = 600;
const HEIGHT = 300;
const MAX = 5; // most tiles in any test

const PLATE = { x: -164, y: -84, w: 342, d: 160, r: 8 };
const CX = 62; // cabinet sits right of the reader so the head never hides a pocket
const PLATE_H = 10;
const FOOT_H = 5;

// card-index cabinet with its lower drawer pulled out
const CAB = { x: -100, y: -80, w: 200, d: 36, r: 2 };
const CAB_H = 38;
const FLOOR = 14; // tray floor
const POCKET = 35;
const POCKETS = [-35, 0, 35, 70]; // filing order; the first pocket (-70) sits behind the reader and stays empty
const CARDS = 4; // most cards any test files before its hit
const CARD_Z = FLOOR;
const CARD_T = 1.2;
const LIFT = 13;

// conveyor
const BELT_TOP = 15;
const SP = 26; // tile pitch
const TILE = 20;
const TILE_H = 8;
const TILE_Y = 16;

// reader: post behind the belt, arm over it, head hanging on a plunger
const HEAD = { x: -13, y: -6, w: 26, d: 16, r: 2 };
const HEAD_Z = 24;
const HEAD_H = 20;
const NOSE_Z = 34;
const STYLUS_Y = 19;
const DIP = 4;

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [-13, -6, HEAD_Z + HEAD_H], [13, 10, HEAD_Z + HEAD_H], [CX - 100, -80, CAB_H + 2], [CX + 100, -80, CAB_H + 2]],
  WIDTH,
  HEIGHT,
  { pad: 18, azimuth: 58 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const slab = (plan, z, h, steps = 3, bevel = 0) => k.slabOf(plan, z, h, P, steps, bevel);
const T = (transform, text, style, part) =>
  k.faceTextSvg(transform, text, style).replace("<text ", part ? `<text data-part="${part}" ` : "<text ");

function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  const feet = k.corners(PLATE, 22).sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P));
  for (const [x, y] of feet) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(slab(PLATE, -PLATE_H, PLATE_H, 8, 1.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // ruler under the belt: a major tick at every tile pitch, zero under the reader
  const strip = { x: -138, y: 56, w: 276, d: 7, r: 1 };
  out.push(S(slab(strip, 0, 0.6), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(-130, 130, SP / 5, 5, strip.y + 0.8, 0.6, [1.8, 3.6], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(L(k.lineOnTop([0, strip.y + 0.8], [0, strip.y + 5.6], 0.6, P), { tone: "hi" }));
  out.push(D([at([strip.x + 2.4, strip.y + 3.5, 0.6]), at([strip.x + strip.w - 2.4, strip.y + 3.5, 0.6])], { size: 0.45 }));
  return out.join("");
}

function cabinet() {
  const out = [`<path class="iso-halo" d="${k.haloOf(CAB, 0, 0.1, P)}" style="filter:blur(4px)"/>`];
  out.push(S(slab(CAB, 0, CAB_H, 4, 0.8), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(CAB, 4), CAB_H, P, 4), { tone: "faint" }));
  out.push(D(k.corners(CAB, 7).map(([x, y]) => at([x, y, CAB_H])), { size: 0.45 }));
  // upper drawer, closed: front, handle, label holder with its card
  const front = CAB.y + CAB.d;
  out.push(S(slab({ x: -94, y: front, w: 188, d: 1.4, r: 0.6 }, 22, 13, 2), { tone: "mid", crease: "lo" }));
  out.push(S(slab({ x: -16, y: front + 1.4, w: 32, d: 1, r: 0.4 }, 29, 4.4, 2), { tone: "lo", crease: "none" }));
  out.push(L([30.6, 31.6, 32.4].map((z, i) => k.segment([-12 + i, front + 2.4, z], [8 - 3 * i, front + 2.4, z], P)).join(""), { tone: "faint", free: true }));
  out.push(D([at([-14.6, front + 2.4, 31.2]), at([14.6, front + 2.4, 31.2])], { size: 0.4, tone: "lo" }));
  for (const x of [-46, 46]) {
    out.push(S(slab({ x: x - 9, y: front + 1.4, w: 18, d: 2.6, r: 1 }, 24.6, 2.4, 2), { tone: "mid" }));
    out.push(D([at([x - 7.4, front + 2.7, 27]), at([x + 7.4, front + 2.7, 27])], { size: 0.4 }));
  }
  // the opening the tray slides out of
  out.push(S(slab({ x: -96, y: front, w: 192, d: 0.6, r: 0.3 }, 2.4, 18.4, 2), { tone: "lo", crease: "none" }));
  return out.join("");
}

const TRAY_Y = CAB.y + CAB.d; // -44
const TRAY_FRONT = -11;

// a stack of blank cards waiting to be filed
function hopper() {
  const base = { x: -128, y: -72, w: 34, d: 30, r: 1.5 };
  const out = [`<path class="iso-halo" d="${k.haloOf(base, 0, 0.1, P)}" style="filter:blur(4px)"/>`];
  out.push(S(slab(base, 0, 3, 3, 0.5), { tone: "mid" }));
  out.push(D(k.corners(base, 2.4).map(([x, y]) => at([x, y, 3])), { size: 0.4 }));
  for (let i = 0; i < 6; i++) {
    const plan = { x: base.x + 4 + (i % 2) * 0.6, y: base.y + 4 - (i % 3) * 0.4, w: 26, d: 22, r: 1.2 };
    out.push(S(slab(plan, 3 + i * CARD_T, CARD_T, 3, i === 5 ? 0.5 : 0), { tone: "hi", crease: i === 5 ? "lo" : "none" }));
  }
  const top = 3 + 6 * CARD_T;
  out.push(L(k.lineOnTop([base.x + 4.6, base.y + 7.6], [base.x + 30.6, base.y + 7.6], top, P), { tone: "faint" }));
  // spring clip holding the stack
  out.push(S(slab({ x: base.x + 30.6, y: base.y + 11, w: 2, d: 8, r: 0.6 }, 3, top + 1.6 - 3, 2), { tone: "mid" }));
  out.push(S(slab({ x: base.x + 26, y: base.y + 12.5, w: 6.6, d: 5, r: 0.8 }, top, 1.6, 2), { tone: "mid" }));
  return out.join("");
}

function trayBack() {
  const out = [];
  out.push(S(slab({ x: -92, y: TRAY_Y, w: 184, d: TRAY_FRONT - TRAY_Y, r: 0.8 }, 4, FLOOR - 4, 2), { tone: "mid", crease: "lo" }));
  out.push(L(k.lineOnTop([-89, TRAY_Y + 2.5], [89, TRAY_Y + 2.5], FLOOR, P), { tone: "faint" }));
  out.push(S(slab({ x: -92, y: TRAY_Y, w: 3, d: TRAY_FRONT - TRAY_Y, r: 0.6 }, FLOOR, 3.4, 2), { tone: "mid" }));
  return out.join("");
}

function divider(x) {
  return S(slab({ x: x - 0.6, y: TRAY_Y + 1, w: 1.2, d: TRAY_FRONT - TRAY_Y - 1, r: 0.3 }, FLOOR, 2.4, 2), { tone: "mid", crease: "none" });
}

function card(slot) {
  const cx = POCKETS[slot];
  const plan = { x: cx - 13, y: -38, w: 26, d: 22, r: 1.2 };
  const out = [`<path class="iso-halo" data-part="card-shadow-${slot}" d="${k.haloOf(k.insetPlan(plan, 2), CARD_Z, 0.1, P)}" style="filter:blur(3px);opacity:0"/>`];
  out.push(`<g data-part="card-${slot}">`);
  out.push(S(slab(plan, CARD_Z, CARD_T, 3, 0.5), { tone: "hi", crease: "lo" }));
  out.push(L(k.lineOnTop([plan.x, plan.y + 5], [plan.x + plan.w, plan.y + 5], CARD_Z + CARD_T, P), { tone: "faint" }));
  out.push(T(k.topMatrix([cx, plan.y + 15.2], CARD_Z + CARD_T, P), "0", { size: 8.5, tone: "hi", anchor: "middle" }, `card-value-${slot}`));
  out.push(T(k.topMatrix([plan.x + 2, plan.y + 3.8], CARD_Z + CARD_T, P), "→ #0", { size: 3, tone: "mid" }, `card-index-${slot}`));
  out.push(`</g>`);
  return out.join("");
}

function trayFront() {
  const out = [];
  out.push(S(slab({ x: 89, y: TRAY_Y, w: 3, d: TRAY_FRONT - TRAY_Y, r: 0.6 }, FLOOR, 3.4, 2), { tone: "mid" }));
  const panel = { x: -96, y: TRAY_FRONT, w: 192, d: 3, r: 1 };
  out.push(S(slab(panel, 3, FLOOR + 3.6 - 3, 3, 0.5), { tone: "mid", crease: "lo" }));
  const face = TRAY_FRONT + 3;
  // pull and a label holder on the drawer front
  out.push(S(slab({ x: -10, y: face, w: 20, d: 2.6, r: 1 }, 8, 2.6, 2), { tone: "mid" }));
  out.push(D([at([-8.4, face + 1.3, 10.6]), at([8.4, face + 1.3, 10.6])], { size: 0.4 }));
  for (const x of [-60, 60]) {
    out.push(S(slab({ x: x - 12, y: face, w: 24, d: 0.8, r: 0.3 }, 6.6, 6.4, 2), { tone: "lo", crease: "none" }));
    out.push(L([11.4, 10.2, 9].map((z, i) => k.segment([x - 9, face + 0.8, z], [x + 7 - 4 * i, face + 0.8, z], P)).join(""), { tone: "faint", free: true }));
  }
  return out.join("");
}

function post() {
  const out = [];
  const foot = { x: -11, y: -7, w: 22, d: 16, r: 1.5 };
  out.push(S(slab(foot, 0, 3, 3, 0.5), { tone: "mid" }));
  out.push(D(k.corners(foot, 2.6).map(([x, y]) => at([x, y, 3])), { size: 0.45 }));
  out.push(S(slab({ x: -5, y: -3, w: 10, d: 8, r: 1 }, 3, HEAD_Z - 3, 3, 0.4), { tone: "mid" }));
  out.push(L(k.sideSeam({ x: -5, y: -3, w: 10, d: 8, r: 1 }, 12, P, 3), { tone: "faint" }));
  // reader head: display of target − x on the front, target engraved on the side
  out.push(S(slab(HEAD, HEAD_Z, HEAD_H, 3, 0.6), { tone: "mid" }));
  const top = HEAD_Z + HEAD_H;
  const face = HEAD.y + HEAD.d;
  out.push(D(k.corners(HEAD, 1.6).map(([x, y]) => at([x, y, top])), { size: 0.4 }));
  out.push(S(slab({ x: -10, y: HEAD.y + 2.4, w: 20, d: 11, r: 0.8 }, top, 0.5, 2), { tone: "lo", crease: "none" }));
  out.push(T(k.topMatrix([0, HEAD.y + 10.6], top + 0.5, P), "", { size: 7, tone: "hi", anchor: "middle" }, "need"));
  out.push(L(k.sideSeam(HEAD, HEAD_Z + 4, P, 3), { tone: "faint" }));
  out.push(L(k.sideRing([9, face, HEAD_Z + 11], 1.6, "y", P, 18), { tone: "lo" }));
  const lamp = at([9, face, HEAD_Z + 11]);
  out.push(`<g data-part="lamp" class="iso-dots" data-tone="lo"><circle cx="${lamp[0].toFixed(1)}" cy="${lamp[1].toFixed(1)}" r="1"/></g>`);
  out.push(T(k.sideMatrix([HEAD.x + HEAD.w, face - 1.6], HEAD_Z + 7, P, "right"), "", { size: 2.6, tone: "mid" }, "target"));
  return out.join("");
}

function nose() {
  const out = [`<g data-part="stylus">`];
  out.push(S(k.cylinder(0, STYLUS_Y, 0.6, BELT_TOP + TILE_H + DIP + 0.4, 2, P, 12), { tone: "hi", crease: "none" }));
  out.push(S(k.cylinder(0, STYLUS_Y, 1.3, BELT_TOP + TILE_H + DIP + 2.4, NOSE_Z - BELT_TOP - TILE_H - DIP - 1.4, P, 16), { tone: "mid", crease: "none" }));
  out.push(`</g>`);
  out.push(S(k.cylinder(0, STYLUS_Y, 2.6, NOSE_Z - 1.6, 1.6, P, 18), { tone: "mid" }));
  const arm = { x: -4, y: HEAD.y + HEAD.d, w: 8, d: STYLUS_Y + 4 - HEAD.y - HEAD.d, r: 1.2 };
  out.push(S(slab(arm, NOSE_Z, 4, 3, 0.4), { tone: "mid" }));
  out.push(D([at([0, arm.y + 3, NOSE_Z + 4]), at([0, STYLUS_Y, NOSE_Z + 4])], { size: 0.4 }));
  return out.join("");
}

function rails(y) {
  const plan = { x: -140, y, w: 280, d: 3, r: 0.8 };
  const out = [S(slab(plan, 3, BELT_TOP + 2 - 3, 2, 0.4), { tone: "mid" })];
  out.push(D([-134, -70, 0, 70, 134].map((x) => at([x, y + 1.5, BELT_TOP + 2])), { size: 0.4 }));
  return out.join("");
}

function beltBed() {
  const out = [];
  for (const x of [-120, -40, 40, 120]) out.push(S(slab({ x: x - 4, y: 8, w: 8, d: 36, r: 1 }, 0, 3, 2), { tone: "lo" }));
  out.push(rails(10));
  out.push(S(slab({ x: -138, y: 13, w: 276, d: 26, r: 1 }, 6, BELT_TOP - 6, 2), { tone: "lo", crease: "faint" }));
  out.push(L(k.lineOnTop([-138, 26], [138, 26], BELT_TOP, P), { tone: "faint" }));
  // idler end with its tension screw
  const idler = { x: -156, y: 12, w: 14, d: 28, r: 1.5 };
  out.push(S(slab(idler, 0, 12, 3, 0.5), { tone: "mid" }));
  out.push(S(k.cylinder(-149, 26, 3, 12, 4, P, 20), { tone: "mid" }));
  out.push(L(k.knurl(-149, 26, 3, 12, 16, 18, P), { tone: "lo" }));
  return out.join("");
}

function tile(i) {
  const plan = { x: -TILE / 2, y: TILE_Y, w: TILE, d: TILE, r: 2 };
  const out = [`<g data-part="tile-${i}">`];
  out.push(S(slab(plan, BELT_TOP, TILE_H, 3, 0.6), { tone: "hi", crease: "lo" }));
  out.push(L(k.planOutline(k.insetPlan(plan, 2), BELT_TOP + TILE_H, P, 3), { tone: "faint" }));
  out.push(T(k.topMatrix([0, TILE_Y + 13.2], BELT_TOP + TILE_H, P), "0", { size: 8, tone: "hi", anchor: "middle" }, `tile-value-${i}`));
  out.push(T(k.topMatrix([-7.6, TILE_Y + 5.4], BELT_TOP + TILE_H, P), `#${i}`, { size: 2.8, tone: "mid" }));
  out.push(`</g>`);
  return out.join("");
}

function frontEnd() {
  const out = [rails(39)];
  for (const x of [-134, 134]) {
    out.push(L(k.sideRing([x, 42, 9], 2.4, "y", P, 20), { tone: "lo" }));
    out.push(D([at([x, 42, 9])], { size: 0.5 }));
  }
  // drive box at the far end with its knob
  const box = { x: 142, y: 10, w: 16, d: 32, r: 1.5 };
  out.push(S(slab(box, 0, 20, 3, 0.6), { tone: "mid" }));
  out.push(L(k.sideSeam(box, 6, P, 3), { tone: "faint" }));
  out.push(D(k.corners(box, 3).map(([x, y]) => at([x, y, 20])), { size: 0.45 }));
  out.push(S(k.cylinder(150, 26, 5, 20, 5, P, 28), { tone: "mid" }));
  out.push(L(k.knurl(150, 26, 5, 20, 25, 30, P), { tone: "lo" }));
  out.push(L(k.lineOnTop([150, 26], [154.4, 26], 25, P), { tone: "hi" }));
  out.push(D([at([150, 26, 25])], { size: 0.5, tone: "hi" }));
  return out.join("");
}

const runs = TESTS.map((t) => ({ nums: t.nums, target: t.target, steps: trace(t.nums, t.target) }));
if (runs.some((r) => r.steps.length - 1 > CARDS || r.nums.length > MAX)) throw new Error("a test needs more pockets or tiles");

const order = (list) => list.sort((a, b) => a[0] - b[0]).map(([, s]) => s);
const drawer = order([
  ...[-52.5, -17.5, 17.5, 52.5].map((x) => [x, divider(x)]),
  ...POCKETS.map((x, slot) => [x, card(slot)]),
]);

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "A conveyor carries numbered tiles past a reader on an arm. Behind it a card-index cabinet has a drawer pulled out with five pockets. At each tile the reader shows target minus the tile's number and checks the drawer: if a card with that number is filed, it lifts and the pair lights; otherwise the tile's own card, with its number and index, is filed in the next pocket.",
  body: [
    plate(),
    hopper(),
    `<g transform="${k.translateAlong(P, [CX, 0, 0])}">${cabinet()}${trayBack()}${drawer.join("")}${trayFront()}</g>`,
    post(),
    beltBed(),
    `<g data-part="tiles">${Array.from({ length: MAX }, (_, i) => tile(MAX - 1 - i)).join("")}</g>`,
    frontEnd(),
    nose(),
  ],
});

const live = `
const P = ${JSON.stringify(P)};
const RUNS = ${JSON.stringify(runs)};
const SP = ${SP}, LIFT = ${LIFT}, DIP = ${DIP}, MAX = ${MAX};
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const $ = (name) => svg.querySelector('[data-part="' + name + '"]');
const tiles = Array.from({ length: MAX }, (_, i) => ({ g: $("tile-" + i), solid: $("tile-" + i).querySelector(".iso-solid"), value: $("tile-value-" + i) }));
const cards = Array.from({ length: ${CARDS} }, (_, i) => ({ g: $("card-" + i), solid: $("card-" + i).querySelector(".iso-solid"), shadow: $("card-shadow-" + i), value: $("card-value-" + i), index: $("card-index-" + i) }));
const head = $("stylus"), needText = $("need"), targetText = $("target"), lamp = $("lamp");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const fmt = (n) => String(n).replace("-", "\\u2212");
const lit = (el, on) => on ? el.setAttribute("data-lit", "") : el.removeAttribute("data-lit");
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

let run = 0, t = 0, goal = 0, fade = 1, hold = 0, touring = !still.matches, clock = 0;
let frame = 0, last = 0, visible = false, idle = 0;
const endOf = (r) => RUNS[r].steps.length;

function load(r) {
  run = r;
  const { nums, target } = RUNS[r];
  tiles.forEach((tile, i) => {
    tile.g.style.display = i < nums.length ? "" : "none";
    setText(tile.value, i < nums.length ? fmt(nums[i]) : "");
  });
  cards.forEach((card, i) => {
    setText(card.value, i < nums.length ? fmt(nums[i]) : "");
    setText(card.index, "\u2192 #" + i);
  });
  setText(targetText, "target " + fmt(target));
  stage.setAttribute("aria-valuetext", "test " + (r + 1) + ": nums [" + nums.join(", ") + "], target " + target);
}

function draw() {
  const { nums, target, steps } = RUNS[run];
  const end = steps.length;
  const k = Math.min(Math.floor(t), end - 1);
  const f = clamp(t - k, 0, 1);
  const step = steps[k];
  const c = k - 1 + ease(f / 0.35);
  const hit = step.hit >= 0;
  const u = ease((f - 0.55) / 0.3);
  const reading = f >= 0.42;
  tiles.forEach((tile, i) => {
    if (i >= nums.length) return;
    tile.g.setAttribute("transform", translateAlong(P, [(c - i) * SP, 0, 0]));
    tile.g.style.opacity = fade;
    const on = i === (f > 0.2 ? k : k - 1) || (hit && u > 0.5 && i === step.hit);
    lit(tile.solid, on);
    tile.value.setAttribute("data-tone", on ? "lit" : "hi");
  });
  cards.forEach((card, s) => {
    let show = 0, lift = 0;
    if (s < k) show = 1;
    else if (s === k && !hit) show = u;
    if (hit && s === step.slot) lift = u;
    const dz = s === k && !hit ? (1 - u) * 16 : lift * LIFT;
    card.g.setAttribute("transform", translateAlong(P, [0, 0, dz]));
    card.g.style.opacity = show * fade;
    card.shadow.style.opacity = (lift * 0.45 + (s === k && !hit ? show * (1 - u) * 0.6 : 0)) * fade;
    lit(card.solid, lift > 0.5);
    card.value.setAttribute("data-tone", lift > 0.5 ? "lit" : "hi");
  });
  head.setAttribute("transform", translateAlong(P, [0, 0, -DIP * Math.sin(Math.PI * clamp((f - 0.35) / 0.25, 0, 1))]));
  setText(needText, reading ? fmt(step.need) : "");
  lamp.setAttribute("data-tone", hit && u > 0.5 ? "lit" : "lo");
  const size = k + (!hit && u >= 0.5 ? 1 : 0);
  const state = hit ? (u > 0.5 ? "hit [" + step.answer.join(", ") + "]" : reading ? "checking" : "") : u >= 0.5 ? "filed" : reading ? "checking" : "";
  const text = "i " + step.i + " · x " + fmt(step.x) + " · need " + (reading ? fmt(step.need) : "–") + " · map " + size + (state ? " · " + state : "");
  setText(readout, text);
  stage.setAttribute("aria-valuenow", String(k));
}

function next(r) { load(r % RUNS.length); t = goal = 0; hold = 0; }

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  const calm = still.matches;
  const end = endOf(run);
  if (touring) {
    if (goal < end) { goal = Math.min(end, goal + dt / 2.6); fade = Math.min(1, fade + dt / 0.4); }
    else {
      hold += dt;
      if (hold > 3) fade = Math.max(0, 1 - (hold - 3) / 0.45);
      if (hold > 3.45) { next(run + 1); fade = 0; }
    }
    t = goal;
  } else {
    fade = 1;
    t = calm ? goal : t + (goal - t) * (1 - Math.exp(-dt / 0.3));
    if (Math.abs(goal - t) < 1e-3) t = goal;
  }
  draw();
  const settled = !touring && t === goal;
  frame = visible && !settled ? requestAnimationFrame(tick) : 0;
}
const go = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const steer = (to) => {
  touring = false;
  goal = clamp(to, 0, endOf(run));
  clearTimeout(idle);
  idle = setTimeout(() => { if (still.matches) return; touring = true; hold = 0; if (goal >= endOf(run)) hold = 0; go(); }, 3600);
  go();
};
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) go(); }, { rootMargin: "120px 0px" }).observe(stage);
stage.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse") return;
  const box = svg.getBoundingClientRect();
  steer(clamp(((event.clientX - box.left) / box.width - 0.15) / 0.7, 0, 1) * endOf(run));
});
const restart = () => { clearTimeout(idle); next(run + 1); fade = 1; touring = !still.matches; if (!touring) t = goal = endOf(run); go(); };
stage.addEventListener("click", restart);
stage.addEventListener("keydown", (event) => {
  const end = endOf(run);
  let to = null;
  if (event.key === "ArrowRight" || event.key === "ArrowUp") to = Math.min(end, Math.floor(goal + 1e-6) + 1);
  if (event.key === "ArrowLeft" || event.key === "ArrowDown") to = Math.max(0, Math.ceil(goal - 1e-6) - 1);
  if (event.key === "Home") to = 0;
  if (event.key === "End") to = end;
  if (event.key === "Enter" || event.key === " ") { event.preventDefault(); restart(); return; }
  if (to === null) return;
  event.preventDefault();
  steer(to);
});
load(0);
if (still.matches) { t = goal = endOf(0); touring = false; }
draw();
`;

const body = k.plateHtml({
  fig: "Fig 1",
  title: "Two Sum",
  hint: "Hover to scrub · tap: next test",
  readout: "i 0 · x 2 · need – · map 0",
  keys: [
    { mark: "lit", label: "The tile being read, and on a hit the filed card and tile it pairs with" },
    { mark: "raised", label: "Cards in the drawer: value → index for every tile already seen" },
  ],
  caption:
    "Each tile is read once: the reader shows target − x and checks the drawer before the tile's own card is filed, so a number never pairs with itself and the scan is O(n) with O(n) cards. The tour runs the four tests from the problem.",
  body: `<style>.iso-face-text[data-tone="lit"]{fill:var(--anatomy-lit)}.iso-stage{cursor:pointer;touch-action:pan-y}</style><div class="iso-stage" tabindex="0" role="slider" aria-label="Two Sum scan: arrow keys step one tile, Enter loads the next test" aria-valuemin="0" aria-valuemax="${MAX}" aria-valuenow="0">${svg}</div>`,
});

writeFileSync(OUT, k.pageHtml({ title: "Two Sum", theme: "dark", body, script: kitScript() + live }));
console.log("wrote", OUT);
