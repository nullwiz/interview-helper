// Ticketmaster seat holds as a pegboard: each seat is a hole, a hold is a spring-loaded lock pin with a
// TTL dial (Redis SET NX EX 600), payment swaps it for a permanent peg (conditional UPDATE -> booked).
// Two pick arms race for the same seat; only the first pin seats, the second lands on it and is refused.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";
import * as M from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

// ── the model's one check: contention, expiry, confirm
{
  const b = M.boardOf(1);
  assert.equal(M.reserve(b, 0, "u1", 0), true);
  assert.equal(M.reserve(b, 0, "u2", 1), false, "second SET NX must fail");
  assert.equal(M.ttlOf(b[0], 100), 500);
  assert.equal(M.reserve(b, 0, "u2", 600), true, "expired hold frees the seat");
  assert.equal(M.confirm(b, 0, "u1", 601), false, "stale holder cannot pay");
  assert.equal(M.confirm(b, 0, "u2", 601), true);
  assert.equal(M.reserve(b, 0, "u1", 5000), false, "booked stays booked");
}

const WIDTH = 600;
const HEIGHT = 400;

// ── world plan (units ~ px), viewer toward +x +y
const COLS = 6, ROWS = 4, PITCH = 24;
const SEATS = [];
for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
  SEATS.push({ x: -60 + PITCH * c, y: -36 + PITCH * r, name: "ABCDEF"[COLS - 1 - c] + (r + 1) });
}
const PLATE = { x: -112, y: -84, w: 232, d: 156, r: 8 };
const PLATE_H = 10, FOOT_H = 5;
const DECK_PLAN = { x: -76, y: -52, w: 152, d: 104, r: 5 };
const DECK = 6;
const COLLAR_R = 5.4, COLLAR_H = 0.6, BASE = DECK + COLLAR_H;
const PIN = { shank: 2.6, cap: 3.6, puck: 5, z1: 6.5, z2: 7.7, top: 10.5 };
const PEG = { body: 3.3, cap: 4.3, z1: 12, top: 14.2 };
const STAGE = { x: 84, y: -52, w: 26, d: 104, r: 3 };
const STAGE_H = 9;
const TOWERS = [[-96, -68, 50], [96, -68, 50], [-96, 56, 56]];
const BEAM_A = { x: -104, y: -72, w: 208, d: 8, r: 1.5 }, BEAM_A_Z = 50;
const BEAM_B = { x: -100, y: -76, w: 8, d: 136, r: 1.5 }, BEAM_B_Z = 56;
const BEAM_H = 6;
// arm u1 rides beam A (moves in x, boom reaches +y); arm u2 rides beam B (moves in y, boom reaches +x)
const ARMS = [
  { name: "u1", home: [76, -53], boomFrom: -61, boomZ: 44 },
  { name: "u2", home: [-81, 40], boomFrom: -89, boomZ: 50 },
];
const TRAVEL_Z = 24;
const GRIP = { jaw0: 8, jaw1: 12, body0: 12, body1: 17 };

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [-104, -76, 66], [104, -76, 56], [-100, 60, 62], [-96, 56, 62]],
  WIDTH, HEIGHT, { pad: 22, azimuth: 45 },
);

const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const depth2 = ([x, y]) => k.depthOf([x, y, 0], P);
const byDepth = (points) => [...points].sort((a, b) => depth2(a) - depth2(b));

function base() {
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
  // ruler strip along the near edge, one tick per seat pitch/6
  const strip = { x: -72, y: 60, w: 144, d: 6, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 4, 6, strip.y + 0.8, 0.6, [1.8, 3.4], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + 3, 0.6]), at([strip.x + strip.w - 2, strip.y + 3, 0.6])], { size: 0.45 }));
  // label plate in the near-right corner
  const label = { x: 84, y: 56, w: 26, d: 10, r: 1.2 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { tone: "mid", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 4), { tone: "faint" }));
  out.push([[88, 59.4, 16], [88, 61.6, 11], [88, 63.8, 14]].map(([x, y, w]) => L(k.lineOnTop([x, y], [x + w, y], 0.8, P), { tone: "lo", free: true })).join(""));
  out.push(D([at([label.x + 2.2, label.y + 5, 0.8]), at([label.x + label.w - 2.2, label.y + 5, 0.8])], { size: 0.4 }));
  return out.join("");
}

function tower([x, y, top]) {
  const foot = { x: x - 7, y: y - 7, w: 14, d: 14, r: 2 };
  const out = [S(k.slabOf(foot, 0, 3, P, 3, 0.5), { tone: "mid" })];
  out.push(D(k.corners(foot, 2.4).map(([px, py]) => at([px, py, 3])), { size: 0.45 }));
  out.push(S(k.cylinder(x, y, 4.4, 3, 3, P, 24), { tone: "mid" }));
  out.push(S(k.cylinder(x, y, 3.2, 6, top - 9, P, 24), { tone: "mid", crease: "none", inner: L([18, 34].map((z) => k.sideArc(x, y, 3.2, z, P, 14)).join(""), { tone: "faint" }) }));
  out.push(S(k.cylinder(x, y, 4.4, top - 3, 3, P, 24), { tone: "mid" }));
  return out.join("");
}

function deck() {
  const out = [`<path class="iso-halo" d="${k.haloOf(k.insetPlan(DECK_PLAN, 4), 0, 0.1, P)}" style="filter:blur(4px)"/>`];
  out.push(S(k.slabOf(DECK_PLAN, 0, DECK, P, 6, 1.2), { tone: "mid", inner: L(k.sideSeam(DECK_PLAN, 2, P, 6), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(DECK_PLAN, 4), DECK, P, 6), { tone: "faint" }));
  // aisle between rows 2 and 3 (y = 0), groove edge to edge of the inset outline
  out.push(L(k.lineOnTop([DECK_PLAN.x + 4, 0], [DECK_PLAN.x + DECK_PLAN.w - 4, 0], DECK, P), { tone: "faint" }));
  for (const s of byDepth(SEATS.map((s) => [s.x, s.y]))) {
    const [x, y] = s;
    out.push(S(k.cylinder(x, y, COLLAR_R, DECK, COLLAR_H, P, 24), { tone: "lo", crease: "none" }));
    out.push(`<path class="tm-void" d="${k.onTop(k.circleRing(x, y, 3, 24), BASE, P, true)}"/>`);
    out.push(L(k.ring(x, y, 3, BASE, P, 24), { tone: "lo" }));
  }
  return out.join("");
}

function beams() {
  const out = [];
  out.push(S(k.slabOf(BEAM_A, BEAM_A_Z, BEAM_H, P, 3, 0.5), { tone: "mid", inner: L(k.sideSeam(BEAM_A, BEAM_A_Z + 3, P, 3), { tone: "faint" }) }));
  out.push(D([-98, 98].map((x) => at([x, -68, BEAM_A_Z + BEAM_H])), { size: 0.45 }));
  out.push(S(k.slabOf(BEAM_B, BEAM_B_Z, BEAM_H, P, 3, 0.5), { tone: "mid", inner: L(k.sideSeam(BEAM_B, BEAM_B_Z + 3, P, 3), { tone: "faint" }) }));
  out.push(D([-68, 56].map((y) => at([-96, y, BEAM_B_Z + BEAM_H])), { size: 0.45 }));
  return out.join("");
}

function stage() {
  const out = [`<path class="iso-halo" d="${k.haloOf(STAGE, 0, STAGE_H, P)}" style="filter:blur(4px)"/>`];
  const step = { x: STAGE.x - 5, y: STAGE.y + 8, w: 6, d: STAGE.d - 16, r: 1.2 };
  out.push(S(k.slabOf(step, 0, 4.5, P, 3, 0.5), { tone: "mid" }));
  out.push(S(k.slabOf(STAGE, 0, STAGE_H, P, 4, 1), { tone: "mid", inner: L(k.sideSeam(STAGE, 3, P, 4), { tone: "faint" }) }));
  // apron board along the audience edge, footlights as dots
  out.push(L(k.lineOnTop([STAGE.x + 5, STAGE.y], [STAGE.x + 5, STAGE.y + STAGE.d], STAGE_H, P), { tone: "faint" }));
  out.push(L([104, 108].map((x) => k.lineOnTop([x, STAGE.y], [x, STAGE.y + STAGE.d], STAGE_H, P)).join(""), { tone: "faint" }));
  out.push(D(Array.from({ length: 9 }, (_, i) => at([STAGE.x + 2.6, STAGE.y + 12 + i * 10, STAGE_H])), { size: 0.5, tone: "hi" }));
  out.push(k.faceTextSvg(k.topMatrix([STAGE.x + 15, 0], STAGE_H, P, "y"), "STAGE", { size: 4.2, tone: "lo", anchor: "middle" }));
  return out.join("");
}

// a lock pin standing with its base at z = 0 on the seat axis (x, y)
function pinSvg(x, y, id) {
  const out = [];
  out.push(S(k.cylinder(x, y, PIN.shank, 0, PIN.z1, P, 20), { tone: "mid", inner: L([2, 4.2].map((z) => k.sideArc(x, y, PIN.shank, z, P, 12)).join(""), { tone: "lo" }) }));
  out.push(S(k.cylinder(x, y, PIN.cap, PIN.z1, PIN.z2 - PIN.z1, P, 20), { tone: "mid" }));
  out.push(S(k.cylinder(x, y, PIN.puck, PIN.z2, PIN.top - PIN.z2, P, 28, 0.4), { tone: "hi", crease: "lo" }));
  out.push(L(k.ring(x, y, 4, PIN.top, P, 28), { tone: "lo" }));
  const t = k.radialTicks(x, y, PIN.puck, 10, 5, PIN.top, [1, 1], P);
  out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
  out.push(`<path class="iso-line" data-tone="hi" data-free="end" ${id !== undefined ? `data-needle="${id}"` : ""} d="${needleAt(x, y, 1)}" style="stroke-width:.9"/>`);
  out.push(D([at([x, y, PIN.top])], { size: 0.6, tone: "hi" }));
  return out.join("");
}
function needleAt(x, y, share) {
  const a = share * Math.PI * 2;
  return k.lineOnTop([x, y], [x + Math.sin(a) * 3.8, y - Math.cos(a) * 3.8], PIN.top, P);
}

function pegSvg(x, y) {
  const out = [];
  out.push(S(k.cylinder(x, y, PEG.body, 0, PEG.z1, P, 24), { tone: "hi", crease: "lo", inner: L([3, 9].map((z) => k.sideArc(x, y, PEG.body, z, P, 14)).join(""), { tone: "lo" }) }));
  out.push(S(k.cylinder(x, y, PEG.cap, PEG.z1, PEG.top - PEG.z1, P, 28, 0.5), { tone: "hi", crease: "lo" }));
  out.push(L(k.ring(x, y, 2.2, PEG.top, P, 20), { tone: "lo" }));
  out.push(D([at([x, y, PEG.top])], { size: 0.5, tone: "mid" }));
  return out.join("");
}

// a head built at the origin, translated to (x, y, z) where z is the carried pin's base
function headSvg(index) {
  const along = index === 0 ? "y" : "x"; // jaws sit across the boom
  const jaw = (side) => along === "y"
    ? { x: side < 0 ? -6.8 : 5.2, y: -2.4, w: 1.6, d: 4.8, r: 0.5 }
    : { x: -2.4, y: side < 0 ? -6.8 : 5.2, w: 4.8, d: 1.6, r: 0.5 };
  const body = { x: -6.2, y: -6.2, w: 12.4, d: 12.4, r: 1.6 };
  return [
    S(k.slabOf(jaw(-1), GRIP.jaw0, GRIP.jaw1 - GRIP.jaw0, P, 2), { tone: "mid" }),
    `<g data-carry>${pinSvg(0, 0)}</g>`,
    S(k.slabOf(jaw(1), GRIP.jaw0, GRIP.jaw1 - GRIP.jaw0, P, 2), { tone: "mid" }),
    S(k.slabOf(body, GRIP.body0, GRIP.body1 - GRIP.body0, P, 3, 0.4), { tone: "mid", inner: L(k.sideSeam(body, GRIP.body0 + 2, P, 3), { tone: "faint" }) }),
    D(k.corners(body, 2).map(([x, y]) => at([x, y, GRIP.body1])), { size: 0.4 }),
    `<g data-stem></g>`,
  ].join("");
}

const seatItems = SEATS.map((s, i) =>
  `<g data-seat="${i}"><g data-pin style="display:none">${pinSvg(s.x, s.y, i)}</g><g data-peg style="display:none">${pegSvg(s.x, s.y)}</g></g>`,
).join("");
const heads = ARMS.map((_, i) => `<g data-head="${i}">${headSvg(i)}</g>`).join("");

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "A seat pegboard in front of a stage. Each of 24 seats is a hole. Two pick arms on overhead beams carry lock pins with a small timer dial. When both reach for the same seat, the first pin seats and the second lands on top of it and is carried back. A pin pops out when its timer runs down; a paid seat gets a permanent peg.",
  body: [
    base(),
    TOWERS.map(tower).join(""),
    deck(),
    beams(),
    `<path data-part="cursor" class="iso-line" data-tone="hi" d=""/>`,
    `<g data-layer="dyn">${seatItems}${heads}</g>`,
    stage(),
    `<g data-layer="arms"></g>`,
  ],
});

const model = readFileSync(join(HERE, "model.mjs"), "utf8").replace(/^export /gm, "");

const live = `
${model}
const P = ${JSON.stringify(P)};
const SEATS = ${JSON.stringify(SEATS)};
const ARMS = ${JSON.stringify(ARMS)};
const PIN = ${JSON.stringify(PIN)}, PEG = ${JSON.stringify(PEG)}, GRIP = ${JSON.stringify(GRIP)};
const BASE = ${BASE}, DECK = ${DECK}, TRAVEL_Z = ${TRAVEL_Z};
const BEAM_A = ${JSON.stringify(BEAM_A)}, BEAM_B = ${JSON.stringify(BEAM_B)}, BEAM_A_Z = ${BEAM_A_Z}, BEAM_B_Z = ${BEAM_B_Z}, BEAM_H = ${BEAM_H};
const SIM = 60;            // sim seconds per real second: a 10 min hold lasts 10 s on screen
const SPEED = 90;          // arm travel, units per second, both axes driven at once
const DOWN = 0.45, UP = 0.45, PAY_AFTER = 3.4, RACE_EVERY = 7;
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const dyn = svg.querySelector('[data-layer="dyn"]');
const armsLayer = svg.querySelector('[data-layer="arms"]');
const cursorEl = svg.querySelector('[data-part="cursor"]');
const readout = document.querySelector("[data-readout]");
const live = document.querySelector("[data-live]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const seatEls = SEATS.map((_, i) => dyn.querySelector('[data-seat="' + i + '"]'));
const pinEls = seatEls.map((g) => g.querySelector("[data-pin]"));
const pegEls = seatEls.map((g) => g.querySelector("[data-peg]"));
const needles = seatEls.map((g, i) => g.querySelector('[data-needle="' + i + '"]'));
const headEls = ARMS.map((_, i) => dyn.querySelector('[data-head="' + i + '"]'));
const carryEls = headEls.map((g) => g.querySelector("[data-carry]"));
const stemEls = headEls.map((g) => g.querySelector("[data-stem]"));
const seatDepth = SEATS.map((s) => depthOf([s.x, s.y, 0], P));
const ease = (u) => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const fmt = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

// seed: some seats already sold, a few held by other users with time left
const SEED_BOOKED = [0, 5, 9, 14, 19, 22];
const SEED_HELD = [[3, 150], [12, 330], [17, 520]];
let clock = 0, board, races = 0, lastSeat = -1, lastNote = "", noteUntil = 0;
const now = () => clock * SIM;
function seed() {
  board = boardOf(SEATS.length);
  for (const i of SEED_BOOKED) board[i] = { state: "booked", user: "x", until: Infinity };
  for (const [i, left] of SEED_HELD) board[i] = { state: "held", user: "x", until: now() + left };
}
seed();
const vis = SEATS.map((_, i) => ({ state: stateAt(board[i], 0), popAt: -9, dropAt: -9 }));

// arms: a list of timed moves on the head position, plus timed events
const arms = ARMS.map((a) => ({ ...a, pos: [a.home[0], a.home[1], TRAVEL_Z], moves: [], busyUntil: 0, carry: true }));
let events = [];
const later = (t, fn) => { events.push({ t, fn }); events.sort((a, b) => a.t - b.t); };
const move = (arm, t0, t1, to) => arm.moves.push({ t0, t1, to });
function travelTime(arm, x, y) { return Math.max(Math.abs(arm.home[0] - x), Math.abs(arm.home[1] - y)) / SPEED + 0.35; }
const topAt = (i, t) => { const st = stateAt(board[i], t * SIM); return st === "booked" ? PEG.top : st === "held" ? PIN.top : 0; };

function race(i) {
  const t = clock, s = SEATS[i];
  lastSeat = i; races++;
  const times = arms.map((a) => travelTime(a, s.x, s.y));
  const first = times[0] <= times[1] ? 0 : 1;
  const order = [first, 1 - first];
  let ready = t;
  order.forEach((ai, rank) => {
    const arm = arms[ai];
    const arrive = rank === 0 ? t + times[ai] : Math.max(t + times[ai], ready);
    const bottom = arrive + DOWN;
    move(arm, t, arrive, [s.x, s.y, TRAVEL_Z]);
    // where the pin will come to rest: in the hole, or on whatever already stands there
    const predicted = rank === 0 ? topAt(i, bottom) : (topAt(i, bottom) || PIN.top);
    move(arm, arrive, bottom, [s.x, s.y, BASE + predicted]);
    later(bottom, () => {
      const ok = reserve(board, i, arm.name, now());
      if (ok) {
        arm.carry = false; vis[i].state = "held"; setLit(i);
        say(SEATS[i].name + " · " + arm.name + " SET NX ok, TTL 10:00");
        if (races % 2 === 1) later(clock + PAY_AFTER, () => { if (confirm(board, i, arm.name, now())) say(SEATS[i].name + " · " + arm.name + " paid, booked"); });
      } else {
        lastNote = arm.name + " refused"; noteUntil = clock + 2.2;
        say(SEATS[i].name + " · " + arm.name + " SET NX failed, seat taken");
      }
    });
    const up = bottom + UP;
    move(arm, bottom, up, [s.x, s.y, TRAVEL_Z]);
    const home = up + times[ai];
    move(arm, up, home, [arm.home[0], arm.home[1], TRAVEL_Z]);
    later(home, () => { arm.carry = true; });
    arm.busyUntil = home;
    ready = up + 0.25;
  });
}
const idle = () => arms.every((a) => clock >= a.busyUntil);

function posOf(arm) {
  const list = arm.moves;
  while (list.length && list[0].t1 <= clock) { arm.pos = list[0].to; list.shift(); }
  if (!list.length || list[0].t0 > clock) return arm.pos;
  const m = list[0], from = arm.pos, u = ease((clock - m.t0) / (m.t1 - m.t0));
  return [0, 1, 2].map((j) => from[j] + (m.to[j] - from[j]) * u);
}

let litSeat = -1;
function setLit(i) {
  if (litSeat >= 0) pinEls[litSeat].querySelectorAll(".iso-solid").forEach((e) => e.removeAttribute("data-lit"));
  litSeat = i;
  pinEls[i].querySelectorAll(".iso-solid").forEach((e) => e.setAttribute("data-lit", ""));
}

function drawArms(pos) {
  const out = [];
  arms.forEach((arm, i) => {
    const [x, y] = pos[i];
    if (i === 0) {
      const car = { x: x - 9, y: BEAM_A.y - 4, w: 18, d: 16, r: 2 };
      out.push(solidSvg(slabOf(car, BEAM_A_Z - 4, BEAM_H + 8, P, 3, 0.5), { tone: "mid", inner: lineSvg(sideSeam(car, BEAM_A_Z + 3, P, 3), { tone: "faint" }) }));
      out.push(dotsSvg([[x - 6, car.y + car.d, BEAM_A_Z + 7], [x + 6, car.y + car.d, BEAM_A_Z + 7], [x - 6, car.y + car.d, BEAM_A_Z - 1], [x + 6, car.y + car.d, BEAM_A_Z - 1]].map((p) => iso(p, P)), { size: 0.45 }));
      const boom = { x: x - 3, y: car.y + car.d, w: 6, d: y + 5 - car.y - car.d, r: 1 };
      out.push(solidSvg(slabOf(boom, arm.boomZ, 4, P, 2, 0.3), { tone: "mid" }));
    } else {
      const car = { x: BEAM_B.x - 5, y: y - 9, w: 18, d: 18, r: 2 };
      out.push(solidSvg(slabOf(car, BEAM_B_Z - 4, BEAM_H + 8, P, 3, 0.5), { tone: "mid", inner: lineSvg(sideSeam(car, BEAM_B_Z + 3, P, 3), { tone: "faint" }) }));
      out.push(dotsSvg([[car.x + car.w, y - 6, BEAM_B_Z + 7], [car.x + car.w, y + 6, BEAM_B_Z + 7], [car.x + car.w, y - 6, BEAM_B_Z - 1], [car.x + car.w, y + 6, BEAM_B_Z - 1]].map((p) => iso(p, P)), { size: 0.45 }));
      const boom = { x: car.x + car.w, y: y - 3, w: x + 5 - car.x - car.w, d: 6, r: 1 };
      out.push(solidSvg(slabOf(boom, arm.boomZ, 4, P, 2, 0.3), { tone: "mid" }));
    }
  });
  armsLayer.innerHTML = out.join("");
}

let order = [];
function draw() {
  const t = now();
  const pos = arms.map(posOf);
  arms.forEach((arm, i) => {
    const [x, y, z] = pos[i];
    headEls[i].setAttribute("transform", translateAlong(P, [x, y, z]));
    carryEls[i].style.display = arm.carry ? "" : "none";
    const len = arm.boomZ - z - GRIP.body1;
    stemEls[i].innerHTML = solidSvg(cylinder(0, 0, 1.8, GRIP.body1, len, P, 16), { tone: "mid", crease: "none" });
  });
  drawArms(pos);
  // painter's order: seats by depth, each head just after the seat under it
  const items = SEATS.map((_, i) => [seatDepth[i], seatEls[i]]).concat(pos.map((p, i) => [depthOf([p[0], p[1], 0], P) + 0.05, headEls[i]]));
  items.sort((a, b) => a[0] - b[0]);
  const next = items.map((e) => e[1]);
  if (next.some((e, i) => e !== order[i])) { next.forEach((e) => dyn.appendChild(e)); order = next; }
  const calm = still.matches;
  SEATS.forEach((s, i) => {
    const st = stateAt(board[i], t), v = vis[i];
    if (st !== v.state) {
      if (v.state === "held") v.popAt = clock;
      if (st === "booked") v.dropAt = clock;
      v.state = st;
    }
    const pin = pinEls[i], peg = pegEls[i];
    if (st === "held") {
      pin.style.display = ""; pin.removeAttribute("transform"); pin.style.opacity = "";
      needles[i].setAttribute("d", lineOnTop([s.x, s.y], [s.x + Math.sin(ttlOf(board[i], t) / TTL * 6.2832) * 3.8, s.y - Math.cos(ttlOf(board[i], t) / TTL * 6.2832) * 3.8], PIN.top, P));
    } else {
      const u = calm ? 1 : (clock - v.popAt) / 0.7;
      if (u < 1) {
        pin.style.display = ""; pin.style.opacity = String(1 - u);
        pin.setAttribute("transform", translateAlong(P, [0, 0, BASE + 18 * (1 - (1 - u) ** 3)]));
      } else pin.style.display = "none";
    }
    if (pin.style.display !== "none" && st === "held") pin.setAttribute("transform", translateAlong(P, [0, 0, BASE]));
    if (st === "booked") {
      const u = calm ? 1 : Math.min(1, (clock - v.dropAt) / 0.5);
      peg.style.display = ""; peg.style.opacity = String(u);
      peg.setAttribute("transform", translateAlong(P, [0, 0, BASE + 10 * (1 - u) ** 2]));
    } else peg.style.display = "none";
  });
  const c = countsOf(board, t);
  let text = c.free + " free · " + c.held + " held · " + c.booked + " booked";
  if (lastSeat >= 0) {
    const st = stateAt(board[lastSeat], t);
    text += " · " + SEATS[lastSeat].name + " " + (clock < noteUntil ? lastNote : st === "held" ? fmt(ttlOf(board[lastSeat], t)) : st === "free" && !idle() ? "racing" : st);
  }
  if (readout.textContent !== text) readout.textContent = text;
}
const say = (msg) => { if (live) live.textContent = msg; };

// cursor ring around the chosen seat
let cursor = 10, pending = -1;
const placeCursor = () => cursorEl.setAttribute("d", ring(SEATS[cursor].x, SEATS[cursor].y, 6.6, DECK, P, 32));
placeCursor();

const TOUR = [10, 2, 21, 7, 16, 4, 13, 23, 8, 18, 1, 11, 20, 6, 15];
let touring = !still.matches, tourStep = 0, nextRace = 1.2, idleTimer = 0;
function tourNext() {
  const c = countsOf(board, now());
  if (c.free < 5) { seed(); return -1; }
  for (let n = 0; n < TOUR.length; n++) {
    const i = TOUR[(tourStep + n) % TOUR.length];
    if (stateAt(board[i], now()) === "free") { tourStep = (tourStep + n + 1) % TOUR.length; return i; }
  }
  return -1;
}

let frame = 0, last = 0, visible = false;
function tick(ms) {
  const dt = last ? Math.min((ms - last) / 1000, 1 / 30) : 1 / 60;
  last = ms;
  clock += dt;
  while (events.length && events[0].t <= clock) events.shift().fn();
  if (idle()) {
    if (pending >= 0) { const i = pending; pending = -1; race(i); }
    else if (touring && clock >= nextRace) {
      const i = tourNext();
      if (i >= 0) { cursor = i; placeCursor(); race(i); }
      nextRace = clock + RACE_EVERY;
    }
  }
  if (still.matches) { // reduced motion: moves land at once
    arms.forEach((a) => a.moves.forEach((m) => { m.t0 = Math.min(m.t0, clock); m.t1 = Math.min(m.t1, clock); }));
    events.forEach((e) => { e.t = Math.min(e.t, clock); });
    arms.forEach((a) => { a.busyUntil = Math.min(a.busyUntil, clock); });
  }
  draw();
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);

const pause = () => { touring = false; clearTimeout(idleTimer); idleTimer = setTimeout(() => { touring = !still.matches; nextRace = clock + 0.5; }, 3600); };
function seatAt(event) {
  const m = svg.getScreenCTM(); if (!m) return -1;
  const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(m.inverse());
  let best = -1, bestD = 16;
  SEATS.forEach((s, i) => { const [sx, sy] = iso([s.x, s.y, BASE + 4], P); const d = Math.hypot(sx - p.x, sy - p.y); if (d < bestD) { bestD = d; best = i; } });
  return best;
}
const choose = (i) => { cursor = i; placeCursor(); describe(); };
const describe = () => { const st = stateAt(board[cursor], now()); stage.setAttribute("aria-valuetext", "Seat " + SEATS[cursor].name + ", " + st); };
stage.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse") return; const i = seatAt(e); if (i >= 0 && i !== cursor) { pause(); choose(i); } });
stage.addEventListener("click", (e) => { const i = seatAt(e); if (i < 0) return; pause(); choose(i); pending = i; run(); });
stage.addEventListener("keydown", (e) => {
  const c = Math.floor(cursor / ${ROWS}), r = cursor % ${ROWS};
  let nc = c, nr = r;
  if (e.key === "ArrowLeft") nc = Math.max(0, c - 1);
  else if (e.key === "ArrowRight") nc = Math.min(${COLS - 1}, c + 1);
  else if (e.key === "ArrowUp") nr = Math.max(0, r - 1);
  else if (e.key === "ArrowDown") nr = Math.min(${ROWS - 1}, r + 1);
  else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pause(); pending = cursor; run(); return; }
  else return;
  e.preventDefault(); pause(); choose(nc * ${ROWS} + nr);
});
describe();
draw();
`;

const body = `<style>
.tm-void{fill:var(--anatomy-halo);stroke:none}
.iso-page{margin:20px auto 28px}
.iso-stage{touch-action:pan-y;cursor:pointer;outline:none}
.iso-stage:focus-visible{outline:1px solid var(--anatomy-muted);outline-offset:6px}
@media (max-width:560px){.iso-plate{overflow:hidden}.iso-stage svg{width:110%;margin-left:-6%}}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
</style>` + k.plateHtml({
  fig: "Fig 1",
  title: "Seat holds",
  hint: "Tap a seat · both arms race",
  readout: "",
  keys: [
    { mark: "lit", label: "Lock pin: a hold, its dial is the TTL left" },
    { mark: "raised", label: "Peg: a paid, booked seat" },
    { mark: "dim", label: "Empty hole: free" },
  ],
  caption:
    "Both arms send SET seat NX EX 600 for the same seat; Redis applies them one at a time, so the first pin seats and the second lands on it and goes home. The pin pops out on its own when the 10 minute TTL runs out (shown 60x fast), and payment swaps it for a peg via a conditional UPDATE.",
  body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Seat pegboard: arrow keys pick a seat, Enter sends both arms to it" aria-valuemin="0" aria-valuemax="${SEATS.length - 1}">${svg}</div><span class="sr" aria-live="polite" data-live></span>`,
});

writeFileSync(join(HERE, "..", "ticketmaster.html"), k.pageHtml({ title: "Seat holds", theme: "dark", body, script: kitScript() + live }));
console.log("wrote anatomy/ticketmaster.html");
