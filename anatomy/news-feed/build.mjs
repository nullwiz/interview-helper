import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";
import { BOXES, READER, planOf, fmt } from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "news-feed.html");

const WIDTH = 600;
const HEIGHT = 330;

// World layout: x along the frame, y front-to-back (+y toward the reader), z up.
const PLATE = { x: -150, y: -28, w: 276, d: 60, r: 7 };
const PLATE_H = 10;
const FOOT_H = 5;

const PITCH = 20;
const BOX_X = (i) => -70 + i * PITCH;          // pigeonhole centres
const BOX = { w: 18, d: 24, wall: 1.2, back: 14, side: 10, front: 6 };
const CARD = { w: 12, d: 16, h: 1, gap: 1.3, base: 1.2 };
const SLOTS = 6;                              // cards drawn per pigeonhole (the capped feed list)
const START = [2, 1, 3, 2, 1, 2, 3, 1];

const HOPPER_X = -108;
const SPIKE_X = 92;
const SPIKE_BASE = 4;
const SPIKE_SLOTS = 5;
const NAIL_TOP = 32;

const BEAM = { x: -138, y: -3, w: 250, d: 6, r: 0.8 };
const BEAM_Z = 52;
const BEAM_H = 5;
const POSTS = [-138, 106];
const HELD_Z = 38.6;                          // underside of the card held by the sorter head

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), ...k.boxCorners(BEAM, BEAM_Z, BEAM_Z + BEAM_H + 2)],
  WIDTH,
  HEIGHT,
  { pad: 22, azimuth: 62, elevation: 34 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const cardPlan = (x, y) => ({ x: x - CARD.w / 2, y: y - CARD.d / 2, w: CARD.w, d: CARD.d, r: 0.8 });
const card = (x, y, z, style = { tone: "hi", crease: "lo" }) => {
  const plan = cardPlan(x, y);
  return S(k.slabOf(plan, z, CARD.h, P, 2, 0.3), style)
    + L(k.lineOnTop([plan.x + 2, y - 3], [plan.x + 8, y - 3], z + CARD.h, P), { tone: "lo", free: true })
    + L(k.lineOnTop([plan.x + 2, y], [plan.x + 10, y], z + CARD.h, P), { tone: "faint", free: true });
};
const cardZ = (n) => CARD.base + n * CARD.gap;

function base() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 16))) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.4), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 4.5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 9);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // Ruler under the pigeonholes: a major tick under each box.
  const strip = { x: BOX_X(0) - 14, y: 16, w: BOX_X(BOXES - 1) - BOX_X(0) + 28, d: 6, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(BOX_X(0) - 10, BOX_X(BOXES - 1) + 10, 5, 4, strip.y + 0.6, 0.6, [1.8, 3.4], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + 3, 0.6]), at([strip.x + strip.w - 2, strip.y + 3, 0.6])], { size: 0.45 }));
  // Label plate, front right.
  const label = { x: 84, y: 14, w: 30, d: 11, r: 1.2 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 3), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 3), { tone: "faint" }));
  [[20, 3.4], [14, 5.6], [17, 7.8]].forEach(([len, dy]) => out.push(L(k.lineOnTop([label.x + 5, label.y + dy], [label.x + 5 + len, label.y + dy], 0.8, P), { tone: "lo", free: true })));
  out.push(D([at([label.x + 2.6, label.y + 5.5, 0.8]), at([label.x + label.w - 2.6, label.y + 5.5, 0.8])], { size: 0.45 }));
  return out.join("");
}

function post(x0) {
  const out = [];
  const foot = { x: x0 - 3, y: -9, w: 12, d: 18, r: 1.2 };
  out.push(S(k.slabOf(foot, 0, 3, P, 3, 0.5), { tone: "mid" }));
  out.push(D([at([foot.x + 2.2, foot.y + 2.2, 3]), at([foot.x + 2.2, foot.y + foot.d - 2.2, 3]), at([foot.x + foot.w - 2.2, foot.y + 2.2, 3]), at([foot.x + foot.w - 2.2, foot.y + foot.d - 2.2, 3])], { size: 0.45 }));
  const col = { x: x0, y: -3.5, w: 6, d: 7, r: 0.8 };
  out.push(S(k.slabOf(col, 3, BEAM_Z - 3, P, 3, 0.4), { tone: "mid", inner: L(k.sideSeam(col, 20, P, 3) + k.sideSeam(col, 40, P, 3), { tone: "faint" }) }));
  return out.join("");
}

// One pigeonhole: floor, back wall, far side, [stack], near side, front lip.
function box(i) {
  const xc = BOX_X(i);
  const plan = { x: xc - BOX.w / 2, y: -BOX.d / 2, w: BOX.w, d: BOX.d, r: 0.8 };
  const t = BOX.wall;
  const back = [], front = [];
  if (i === READER) {
    const flag = { x: xc + 1, y: plan.y - 1.4, w: 6.5, d: 1, r: 0.3 };
    back.push(`<g data-part="flag">${S(k.slabOf(flag, BOX.back - 7, 7, P, 2), { tone: "hi", crease: "lo" })}${L(k.lineOnTop([flag.x, flag.y + 0.5], [flag.x + flag.w, flag.y + 0.5], BOX.back, P), { tone: "lo" })}</g>`);
  }
  back.push(S(k.slabOf({ x: plan.x, y: plan.y, w: plan.w, d: plan.d, r: 0.8 }, 0, 1.2, P, 2, 0.3), { tone: "mid" }));
  back.push(S(k.slabOf({ x: plan.x, y: plan.y, w: plan.w, d: t, r: 0.4 }, 1.2, BOX.back - 1.2, P, 2, 0.3), { tone: "mid" }));
  back.push(S(k.slabOf({ x: plan.x, y: plan.y + t, w: t, d: plan.d - 2 * t, r: 0.3 }, 1.2, BOX.side - 1.2, P, 2), { tone: "mid" }));
  back.push(L(k.planOutline(k.insetPlan(plan, 2.2), 1.2, P, 2), { tone: "faint" }));
  front.push(S(k.slabOf({ x: plan.x + plan.w - t, y: plan.y + t, w: t, d: plan.d - 2 * t, r: 0.3 }, 1.2, BOX.side - 1.2, P, 2), { tone: "mid" }));
  const lip = { x: plan.x, y: plan.y + plan.d - t, w: plan.w, d: t, r: 0.4 };
  front.push(S(k.slabOf(lip, 1.2, BOX.front - 1.2, P, 2, 0.3), { tone: "mid" }));
  front.push(D([at([plan.x + 2.4, lip.y + t / 2, BOX.front]), at([plan.x + plan.w - 2.4, lip.y + t / 2, BOX.front])], { size: 0.4 }));
  const tag = { x: xc - 4.5, y: plan.y + plan.d, w: 9, d: 0.6, r: 0.2 };
  front.push(S(k.slabOf(tag, 1.8, 2.8, P, 2), { tone: i === READER ? "hi" : "mid", crease: i === READER ? "lo" : "faint" }));
  const stack = Array.from({ length: SLOTS }, (_, n) => `<g data-card="${i}-${n}">${card(xc, 0, cardZ(n))}</g>`).join("");
  return back.join("") + stack + front.join("");
}

function hopper() {
  const x = HOPPER_X, plan = { x: x - 12, y: -12, w: 24, d: 24, r: 1 }, t = 1.4;
  const out = [];
  out.push(S(k.slabOf(plan, 0, 2, P, 3, 0.4), { tone: "mid" }));
  out.push(S(k.slabOf({ x: plan.x, y: plan.y, w: plan.w, d: t, r: 0.4 }, 2, 18, P, 2, 0.3), { tone: "mid" }));
  out.push(S(k.slabOf({ x: plan.x, y: plan.y + t, w: t, d: plan.d - 2 * t, r: 0.3 }, 2, 14, P, 2), { tone: "mid" }));
  for (let n = 0; n < 6; n++) out.push(card(x, 0, 2 + n * CARD.gap));
  out.push(S(k.slabOf({ x: plan.x + plan.w - t, y: plan.y + t, w: t, d: plan.d - 2 * t, r: 0.3 }, 2, 14, P, 2), { tone: "mid" }));
  out.push(S(k.slabOf({ x: plan.x, y: plan.y + plan.d - t, w: plan.w, d: t, r: 0.4 }, 2, 6, P, 2, 0.3), { tone: "mid" }));
  // Mode console: a slot with a sliding knob (normal at left, celebrity at right).
  const con = { x: x - 13, y: 14, w: 26, d: 9, r: 1.2 };
  out.push(S(k.slabOf(con, 0, 6, P, 3, 0.5), { tone: "mid", inner: L(k.sideSeam(con, 3, P, 3), { tone: "faint" }) }));
  out.push(S(k.slabOf({ x: x - 8, y: con.y + 3.4, w: 16, d: 2.2, r: 1.1 }, 5.6, 0.4, P, 4), { tone: "lo", flat: true, crease: "none" }));
  out.push(D([at([x - 10.5, con.y + 4.5, 6])], { size: 0.5, tone: "mid" }));
  out.push(D([at([x + 10.5, con.y + 4.5, 6])], { size: 0.9, tone: "hi" }));
  return out.join("");
}

const KNOB = { y: 18.5, z: 6, from: HOPPER_X - 5, to: HOPPER_X + 5 };
function knob() {
  return S(k.cylinder(0, KNOB.y, 2.2, KNOB.z, 1.4, P, 20), { tone: "mid" })
    + S(k.cylinder(0, KNOB.y, 1.6, KNOB.z + 1.4, 3, P, 20), { tone: "hi", crease: "lo" })
    + L(k.knurl(0, KNOB.y, 1.6, KNOB.z + 1.4, KNOB.z + 4.4, 12, P, 0.2), { tone: "lo" });
}

function spikeBase() {
  const out = [];
  out.push(S(k.cylinder(SPIKE_X, 0, 8, 0, 2.6, P, 48, 0.6), { tone: "mid" }));
  out.push(L(k.ring(SPIKE_X, 0, 6.2, 2.6, P, 40), { tone: "faint" }));
  out.push(S(k.cylinder(SPIKE_X, 0, 3.2, 2.6, SPIKE_BASE - 2.6, P, 24), { tone: "mid" }));
  return out.join("");
}
const spikeZ = (n) => SPIKE_BASE + n * CARD.gap;
const nail = (n) => S(k.cylinder(SPIKE_X, 0, 0.7, spikeZ(n), NAIL_TOP - spikeZ(n), P, 12), { tone: "hi", crease: "none" })
  + S(k.cylinder(SPIKE_X, 0, 0.35, NAIL_TOP, 1.4, P, 10), { tone: "hi", crease: "none" });

function carriage() {
  const out = [];
  out.push(`<g data-part="held">${card(0, 0, HELD_Z, { tone: "hi", lit: true })}</g>`);
  out.push(S(k.cylinder(0, 0, 2.2, HELD_Z + CARD.h, 1.2, P, 16), { tone: "lo" }));
  out.push(S(k.slabOf({ x: -2, y: -2, w: 4, d: 4, r: 0.6 }, HELD_Z + CARD.h + 1.2, 3.6, P, 2), { tone: "mid" }));
  const block = { x: -7, y: -5, w: 14, d: 10, r: 1.2 };
  const blockZ = HELD_Z + CARD.h + 4.8;
  out.push(S(k.slabOf(block, blockZ, BEAM_Z - blockZ, P, 3, 0.4), { tone: "mid", inner: L(k.sideSeam(block, blockZ + 2.2, P, 3), { tone: "faint" }) }));
  out.push(D([at([-4.5, 5, blockZ + 4.4]), at([4.5, 5, blockZ + 4.4])], { size: 0.45 }));
  out.push(cheek(-BEAM.d / 2 - 1.4));
  return out.join("");
}
// Trolley side plates hang the head from wheels that roll on the beam's top flange.
const cheek = (y) => {
  const plate = { x: -6, y, w: 12, d: 1.4, r: 0.4 };
  return S(k.slabOf(plate, BEAM_Z - 2, BEAM_H + 6, P, 2, 0.3), { tone: "mid" })
    + D([at([-3.4, y + 1.4, BEAM_Z + BEAM_H + 2]), at([3.4, y + 1.4, BEAM_Z + BEAM_H + 2])], { size: 0.5, tone: "hi" });
};

function beam() {
  const out = [];
  out.push(S(k.slabOf(BEAM, BEAM_Z, BEAM_H, P, 3, 0.5), { tone: "mid" }));
  out.push(S(k.slabOf({ x: BEAM.x + 6, y: -1, w: BEAM.w - 12, d: 2, r: 0.6 }, BEAM_Z + BEAM_H, 0.5, P, 2), { tone: "lo", crease: "none" }));
  out.push(D(POSTS.flatMap((x) => [at([x + 1.5, -1.8, BEAM_Z + BEAM_H]), at([x + 4.5, 1.8, BEAM_Z + BEAM_H])]), { size: 0.45 }));
  return out.join("");
}

const PLANS = { normal: planOf("normal"), celebrity: planOf("celebrity") };

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "A mail-sorting frame. A sorter head runs along an overhead beam from the author's outbox over eight follower pigeonholes to a bill spike. A normal author's post is copied into every follower's pigeonhole; a celebrity's post goes on the single spike instead, and a follower opening their box also pulls the newest card off the spike.",
  body: [
    base(),
    post(POSTS[0]),
    hopper(),
    `<g data-part="knob" transform="${k.translateAlong(P, [KNOB.from, 0, 0])}">${knob()}</g>`,
    ...[...Array(BOXES).keys()].map(box),
    spikeBase(),
    ...Array.from({ length: SPIKE_SLOTS }, (_, n) => `<g data-spike="${n}">${card(SPIKE_X, 0, spikeZ(n))}</g>`),
    ...Array.from({ length: SPIKE_SLOTS + 1 }, (_, n) => `<g data-nail="${n}">${nail(n)}</g>`),
    `<g data-part="fly" style="display:none">${card(0, 0, 0, { tone: "hi", lit: true })}</g>`,
    `<g data-part="carriage" transform="${k.translateAlong(P, [HOPPER_X, 0, 0])}">${carriage()}</g>`,
    post(POSTS[1]),
    beam(),
    `<g data-part="cheek" transform="${k.translateAlong(P, [HOPPER_X, 0, 0])}">${cheek(BEAM.d / 2)}</g>`,
  ],
});

const live = `
const P = ${JSON.stringify(P)};
const PLANS = ${JSON.stringify(PLANS)};
const BOX_X = ${JSON.stringify([...Array(BOXES).keys()].map(BOX_X))};
const START = ${JSON.stringify(START)};
const SLOTS = ${SLOTS}, SPIKE_SLOTS = ${SPIKE_SLOTS}, READER = ${READER};
const HOPPER_X = ${HOPPER_X}, SPIKE_X = ${SPIKE_X}, HELD_Z = ${HELD_Z}, KNOB = ${JSON.stringify(KNOB)};
const cardZ = (n) => ${CARD.base} + n * ${CARD.gap};
const spikeZ = (n) => ${SPIKE_BASE} + n * ${CARD.gap};
const fmt = ${fmt.toString()};
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const $ = (sel) => svg.querySelector(sel);
const carriageEl = $('[data-part="carriage"]'), held = $('[data-part="held"]'), fly = $('[data-part="fly"]');
const knobEl = $('[data-part="knob"]'), flag = $('[data-part="flag"]');
const boxCards = BOX_X.map((_, i) => Array.from({ length: SLOTS }, (_, n) => svg.querySelector('[data-card="' + i + '-' + n + '"]')));
const spikeCards = Array.from({ length: SPIKE_SLOTS }, (_, n) => svg.querySelector('[data-spike="' + n + '"]'));
const nails = Array.from({ length: SPIKE_SLOTS + 1 }, (_, n) => svg.querySelector('[data-nail="' + n + '"]'));
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const show = (el, on) => el.style.display = on ? "" : "none";
const ease = (u) => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
const lerp = (a, b, u) => a + (b - a) * u;

const s = { mode: "normal", stacks: START.slice(), spike: 0, carX: HOPPER_X, knob: 0, loaded: false, writes: 0, phase: "idle", reads: 0 };

function say() {
  const p = PLANS[s.mode];
  const writes = s.phase === "post" && p.writes > 1 ? s.writes + " of " + p.writes : p.writes;
  const text = s.mode + " · " + fmt(p.followers) + " followers · " + writes + " write" + (p.writes === 1 ? "" : "s") + " · " + p.reads + " read" + (p.reads === 1 ? "" : "s");
  if (readout.textContent !== text) readout.textContent = text;
}
function describe() {
  const p = PLANS[s.mode];
  stage.setAttribute("aria-valuetext", s.mode === "normal"
    ? "Normal author, " + p.followers + " followers: each post is copied into all " + p.writes + " pigeonholes; reading costs one lookup."
    : "Celebrity, " + fmt(p.followers) + " followers: each post is one write onto the spike instead of " + fmt(p.avoided) + "; reading costs the box plus the spike.");
}
function paintStacks() {
  boxCards.forEach((cards, i) => cards.forEach((el, n) => { show(el, n < s.stacks[i]); el.removeAttribute("transform"); }));
  spikeCards.forEach((el, n) => { show(el, n < s.spike); el.removeAttribute("transform"); });
  nails.forEach((el, n) => show(el, n === s.spike));
}
const cheekEl = $('[data-part="cheek"]');
const placeCarriage = () => { const t = translateAlong(P, [s.carX, 0, 0]); carriageEl.setAttribute("transform", t); cheekEl.setAttribute("transform", t); };
const placeKnob = () => knobEl.setAttribute("transform", translateAlong(P, [lerp(KNOB.from, KNOB.to, s.knob), 0, 0]));
const placeFly = (x, z) => { fly.setAttribute("transform", translateAlong(P, [x, 0, z])); };

// A queue of timed steps; each gets eased progress u in [0, 1].
const queue = [];
let cur = null, curT = 0;
const step = (dur, run, end) => queue.push({ dur, run, end });
function move(to) {
  step(() => 0.2 + Math.abs(to - s.carX) / 240, null, null);
  const last = queue[queue.length - 1];
  last.run = (u) => { if (last.from === undefined) last.from = s.carX; s.carX = lerp(last.from, to, ease(u)); placeCarriage(); };
  last.end = () => { s.carX = to; placeCarriage(); };
}
function post(mode) {
  let from = 0;
  const to = mode === "celebrity" ? 1 : 0;
  step(0.45, (u) => { if (u === 0) { from = s.knob; s.mode = mode; s.phase = "post"; s.writes = 0; describe(); } s.knob = lerp(from, to, ease(u)); placeKnob(); });
  move(HOPPER_X);
  // pick the top card out of the outbox up to the head
  step(0.4, (u) => { show(fly, true); placeFly(HOPPER_X, lerp(${2 + 5 * CARD.gap}, HELD_Z, ease(u))); }, () => { show(fly, false); s.loaded = true; show(held, true); });
  if (PLANS[mode].fanout) {
    if (s.stacks.some((n) => n >= SLOTS)) step(0.01, null, () => { s.stacks = START.slice(); paintStacks(); });
    BOX_X.forEach((x, i) => {
      move(x);
      // a copy drops into the box, in the box's own painter slot
      step(0.34, (u) => { const n = s.stacks[i], el = boxCards[i][n]; show(el, true); el.setAttribute("transform", translateAlong(P, [0, 0, (HELD_Z - cardZ(n)) * (1 - u * u)])); },
        () => { s.stacks[i]++; s.writes++; paintStacks(); });
    });
  } else {
    if (s.spike >= SPIKE_SLOTS) step(0.01, null, () => { s.spike = 0; paintStacks(); });
    move(SPIKE_X);
    step(0.4, (u) => { if (u === 0) { s.loaded = false; show(held, false); } const n = s.spike, el = spikeCards[n]; show(el, true); el.setAttribute("transform", translateAlong(P, [0, 0, (HELD_Z - spikeZ(n)) * (1 - u * u)])); },
      () => { s.spike++; s.writes++; paintStacks(); });
  }
  step(0.01, null, () => { s.loaded = false; show(held, false); });
  move(HOPPER_X);
  step(0.01, null, () => { s.phase = "idle"; });
  read(mode);
}
function read(mode) {
  // the reader opens their pigeonhole: the flag rises, and a celebrity post is pulled from the spike and merged in
  step(0.35, (u) => flag.setAttribute("transform", translateAlong(P, [0, 0, 7 * ease(u)])));
  if (!PLANS[mode].fanout) {
    step(0.9, (u) => { show(fly, true); fly.style.opacity = 1; const e = ease(u); placeFly(lerp(SPIKE_X, BOX_X[READER], e), lerp(spikeZ(Math.max(s.spike - 1, 0)), 15, e) + Math.sin(Math.PI * e) * 22); });
    step(0.4, (u) => { fly.style.opacity = 1 - u; }, () => { show(fly, false); fly.style.opacity = 1; });
  } else step(0.7, null);
  step(0.35, (u) => flag.setAttribute("transform", translateAlong(P, [0, 0, 7 * (1 - ease(u))])));
}

let frame = 0, last = 0, visible = false, touring = !still.matches, tourIndex = 0, idleTimer = 0, pending = null;
const TOUR = ["normal", "celebrity"];
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  let budget = dt;
  for (;;) {
    if (!cur) {
      if (!queue.length) {
        if (pending) { post(pending); pending = null; }
        else if (touring) { step(1.2, null, () => { post(TOUR[tourIndex++ % TOUR.length]); }); queue[0].idle = true; }
        else break;
      }
      cur = queue.shift(); curT = 0;
      if (typeof cur.dur === "function") cur.dur = cur.dur();
      cur.run && cur.run(0);
    }
    const calm = still.matches;
    const need = calm ? 0 : cur.dur - curT;
    if (budget < need) { curT += budget; cur.run && cur.run(Math.min(1, curT / cur.dur)); break; }
    budget -= Math.max(need, 0);
    cur.run && cur.run(1); cur.end && cur.end(); cur = null;
  }
  say();
  frame = visible && (cur || queue.length || touring || pending) ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
function ask(mode) {
  touring = false;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { touring = !still.matches; run(); }, 6000);
  // drop a queued idle pause from the tour so the request starts now
  if (cur && cur.idle) cur = null;
  pending = mode;
  run();
}
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
stage.addEventListener("click", () => ask(s.mode === "normal" ? "celebrity" : "normal"));
stage.addEventListener("keydown", (event) => {
  let mode = null;
  if (event.key === "ArrowLeft" || event.key === "Home") mode = "normal";
  if (event.key === "ArrowRight" || event.key === "End") mode = "celebrity";
  if (event.key === "Enter" || event.key === " ") mode = s.mode === "normal" ? "celebrity" : "normal";
  if (!mode) return;
  event.preventDefault();
  ask(mode);
});
paintStacks(); show(held, false); placeKnob(); describe(); say();
`;

const body = k.plateHtml({
  fig: "Fig 1",
  title: "Fan-out sorter",
  hint: "Click to switch author",
  readout: "normal · 8 followers · 8 writes · 1 read",
  keys: [
    { mark: "lit", label: "The post: the author's card on the sorter head" },
    { mark: "raised", label: "Pigeonholes: each follower's precomputed feed" },
  ],
  caption:
    "A normal author's post is copied into every follower's pigeonhole when it is written (fan-out on write), so reading is one lookup. A celebrity with 100M followers would cost 100M writes, so the post goes once onto a shared spike and each reader pulls it into their feed when they open their box (fan-out on read).",
  body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Fan-out sorter: left arrow posts as a normal author, right arrow as a celebrity; Enter or click switches" aria-valuemin="0" aria-valuemax="1" aria-valuenow="0">${svg}</div>`,
});

const html = k.pageHtml({ title: "Fan-out sorter", theme: "dark", body, script: kitScript() + live });
writeFileSync(OUT, html.replace(".iso-page{width:min(650px,100% - 32px);margin:64px auto 96px}", ".iso-page{width:min(650px,100% - 32px);margin:16px auto 24px}"));
console.log("wrote", OUT);
