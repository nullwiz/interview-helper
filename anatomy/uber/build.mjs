// node anatomy/uber/build.mjs -> anatomy/uber.html
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";
import * as M from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const WIDTH = 600, HEIGHT = 360;

// World layout: the 5 x 5 geohash grid is centred on the origin, x east, y south, z up.
const TW = M.COLS * M.CW, TD = M.ROWS * M.CD;
const X0 = -TW / 2, Y0 = -TD / 2;
const TRAY = { x: X0 - 6, y: Y0 - 6, w: TW + 12, d: TD + 12, r: 4 };
const TRAY_H = 5, TILE_H = 1.2, TILE_Z = TRAY_H + TILE_H;
const PUCK_R = 4.6, PUCK_H = 4, PUCK_TOP = TILE_Z + PUCK_H, CAP_R = 5.4, CAP_H = 2.6;
const RY = TD / 2 + 18;                       // rails at y = ±RY
const RX0 = X0 - 54, RX1 = -X0 + 12;
const PLATE = { x: RX0 - 10, y: -RY - 13, w: RX1 - RX0 + 20, d: 2 * RY + 26, r: 8 };
const PLATE_H = 10, FOOT_H = 5;
const MAG = [X0 - 30, 0];                     // collar magazine, where the gantry parks
const ARM_DX = 8;                             // arm axis sits this far +x of the bridge
const PARK = [MAG[0] - ARM_DX, MAG[1]];
const BEAM_Z = 64, BEAM_H = 8;
const JAW_Z = 21, HELD_Z = 22;                // collar rides in the jaws at this height

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [RX0, -RY - 5, BEAM_Z + BEAM_H + 2], [RX1, RY + 5, BEAM_Z + BEAM_H + 2], [RX0, RY + 5, BEAM_Z + BEAM_H + 2]],
  WIDTH, HEIGHT, { pad: 12, azimuth: 40 },
);
const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (pts, style) => k.dotsSvg(pts, style);
const byDepth = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const world = (d) => [X0 + d.u, Y0 + d.v];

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
  // label plate: three rule lines stand for printed text
  const label = { x: PLATE.x + 14, y: RY - 36, w: 30, d: 18, r: 1.2 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P), { tone: "faint" }));
  [[label.y + 5, 18], [label.y + 9, 22], [label.y + 13, 12]].forEach(([y, w]) =>
    out.push(L(k.lineOnTop([label.x + 4, y], [label.x + 4 + w, y], 0.8, P), { tone: "lo", free: true })));
  out.push(D([at([label.x + 2.2, label.y + 2.2, 0.8]), at([label.x + label.w - 2.2, label.y + label.d - 2.2, 0.8])], { size: 0.4 }));
  return out.join("");
}

// A ruler strip whose majors fall on the geohash cell edges, ticks hanging from its inner edge.
function ruler(axis) {
  const out = [];
  const strip = axis === "x" ? { x: X0, y: RY + 3.5, w: TW, d: 5, r: 0.8 } : { x: X0 - 15, y: Y0, w: 5, d: TD, r: 0.8 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const cell = axis === "x" ? M.CW : M.CD, n = axis === "x" ? M.COLS : M.ROWS;
  const minor = [], major = [];
  for (let i = 0; i <= n * 4; i++) {
    const s = (axis === "x" ? X0 : Y0) + (i * cell) / 4, big = i % 4 === 0, len = big ? 3.6 : 2;
    const a = axis === "x" ? [s, strip.y] : [strip.x + strip.w, s];
    const b = axis === "x" ? [s, strip.y + len] : [strip.x + strip.w - len, s];
    (big ? major : minor).push(k.lineOnTop(a, b, 0.6, P));
  }
  out.push(L(minor.join(""), { tone: "lo" }), L(major.join(""), { tone: "mid" }));
  return out.join("");
}

function tray() {
  const out = [`<path class="iso-halo" d="${k.haloOf(TRAY, 0, TRAY_H, P)}" style="filter:blur(3px)"/>`];
  out.push(S(k.slabOf(TRAY, 0, TRAY_H, P, 5, 0.8), { tone: "mid" }));
  const screws = k.corners(TRAY, 3);
  out.push(D(screws.map(([x, y]) => at([x, y, TRAY_H])), { size: 0.45 }));
  const cells = [];
  for (let r = 0; r < M.ROWS; r++) for (let c = 0; c < M.COLS; c++) cells.push([c, r]);
  for (const [c, r] of cells.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]))) {
    const tile = { x: X0 + c * M.CW + 0.7, y: Y0 + r * M.CD + 0.7, w: M.CW - 1.4, d: M.CD - 1.4, r: 1 };
    out.push(S(k.slabOf(tile, TRAY_H, TILE_H, P, 3), { tone: "lo", crease: "none" }));
    // a street block engraved on every tile: a closed inset outline
    out.push(L(k.planOutline(k.insetPlan(tile, 3.2), TILE_Z, P, 3), { tone: "faint" }));
  }
  return out.join("");
}

function rails() {
  const out = [];
  for (const y of [-RY, RY]) {
    out.push(S(k.slabOf({ x: RX0, y: y - 2.5, w: RX1 - RX0, d: 5, r: 1 }, 0, 3, P, 3, 0.4), { tone: "mid" }));
    const bolts = [];
    for (let x = RX0 + 8; x < RX1 - 4; x += 24) bolts.push(at([x, y, 3]));
    out.push(D(bolts, { size: 0.4 }));
    for (const x of [RX0 - 5, RX1]) {
      out.push(S(k.slabOf({ x, y: y - 5, w: 5, d: 10, r: 1.2 }, 0, 7, P, 3, 0.5), { tone: "mid" }));
      out.push(D([at([x + 2.5, y - 2.5, 7]), at([x + 2.5, y + 2.5, 7])], { size: 0.45 }));
    }
  }
  return out.join("");
}

function magazine() {
  const [x, y] = MAG, out = [];
  out.push(S(k.slabOf({ x: x - 9, y: y - 9, w: 18, d: 18, r: 2 }, 0, 3, P, 4, 0.5), { tone: "mid" }));
  out.push(D(k.corners({ x: x - 9, y: y - 9, w: 18, d: 18 }, 2.4).map(([a, b]) => at([a, b, 3])), { size: 0.4 }));
  for (let i = 0; i < 4; i++) out.push(S(k.cylinder(x, y, CAP_R, 3 + i * CAP_H, CAP_H, P, 28), { tone: "hi", crease: "lo" }));
  out.push(S(k.cylinder(x, y, 1.4, 3 + 4 * CAP_H, 9, P, 16), { tone: "mid" }));
  out.push(S(k.cylinder(x, y, 2.2, 3 + 4 * CAP_H + 9, 1.2, P, 16), { tone: "mid" }));
  return out.join("");
}

// Bridge, built at x = 0 and moved along x. Back half (behind the tray), front half and beam.
function truck(y) {
  const out = [S(k.slabOf({ x: -10, y: y - 5.5, w: 20, d: 11, r: 1.5 }, 3, 6, P, 3, 0.5), { tone: "mid" })];
  out.push(D(k.corners({ x: -10, y: y - 5.5, w: 20, d: 11 }, 2.2).map(([a, b]) => at([a, b, 9])), { size: 0.4 }));
  out.push(S(k.slabOf({ x: -4, y: y - 3, w: 8, d: 6, r: 1 }, 9, BEAM_Z - 9, P, 3, 0.4), { tone: "mid" }));
  out.push(L(k.sideSeam({ x: -4, y: y - 3, w: 8, d: 6, r: 1 }, 30, P, 3), { tone: "faint" }));
  return out.join("");
}
function beam() {
  const plan = { x: -5, y: -RY - 4, w: 10, d: 2 * RY + 8, r: 1.5 };
  const out = [S(k.slabOf(plan, BEAM_Z, BEAM_H, P, 3, 0.6), { tone: "mid" })];
  const minor = [], major = [];
  for (let i = 0; i <= M.ROWS * 4; i++) {
    const y = Y0 + (i * M.CD) / 4, big = i % 4 === 0;
    (big ? major : minor).push(k.lineOnTop([5, y], [5 - (big ? 3.6 : 2), y], BEAM_Z + BEAM_H, P));
  }
  out.push(L(minor.join(""), { tone: "lo" }), L(major.join(""), { tone: "mid" }));
  out.push(D([at([0, -RY, BEAM_Z + BEAM_H]), at([0, RY, BEAM_Z + BEAM_H])], { size: 0.5 }));
  return out.join("");
}
// Carriage on the beam's +x face, arm and gripper, built at (0, 0) and moved in x and y.
function carriage() {
  const out = [];
  const ax = ARM_DX;
  out.push(S(k.slabOf({ x: ax - 3, y: -2, w: 6, d: 4, r: 1.6 }, JAW_Z + 5, BEAM_Z - 6 - JAW_Z - 5, P, 4), { tone: "mid" }));
  out.push(L([34, 44].map((z) => k.sideSeam({ x: ax - 3, y: -2, w: 6, d: 4, r: 1.6 }, z, P, 4)).join(""), { tone: "faint" }));
  const plate = { x: 5, y: -8, w: 8, d: 16, r: 1.5 };
  out.push(S(k.slabOf(plate, BEAM_Z - 6, 18, P, 3, 0.5), { tone: "mid" }));
  out.push(D(k.corners(plate, 2).map(([a, b]) => at([a, b, BEAM_Z + 12])), { size: 0.45 }));
  const head = { x: ax - 4, y: -8, w: 8, d: 16, r: 1.5 };
  out.push(S(k.slabOf(head, JAW_Z + 2, 3, P, 3, 0.5), { tone: "mid" }));
  return out.join("");
}
// Two jaws either side of the held cap: the back one is drawn before it, the front one after.
const jaw = (y) => S(k.slabOf({ x: ARM_DX - 1.8, y, w: 3.6, d: 1.4, r: 0.4 }, JAW_Z - 3, JAW_Z + 2 - (JAW_Z - 3), P, 2), { tone: "mid", crease: "none" });
const capSvg = (x, y, z, lit) => S(k.cylinder(x, y, CAP_R, z, CAP_H, P, 28), lit ? { tone: "hi", lit: true } : { tone: "hi", crease: "lo" });

function puck(d) {
  const [x, y] = world(d);
  const out = [`<g data-driver="${d.id}" data-depth="${k.depthOf([x, y, 0], P).toFixed(2)}"><g data-body>`];
  out.push(S(k.cylinder(x, y, PUCK_R + 0.9, TILE_Z, 0.8, P, 24), { tone: "lo" }));
  out.push(S(k.cylinder(x, y, PUCK_R, TILE_Z + 0.8, PUCK_H - 0.8, P, 24, 0.4), { tone: "mid" }));
  out.push(L(k.ring(x, y, 2.2, PUCK_TOP, P, 16), { tone: "lo" }));
  out.push(D([at([x, y, PUCK_TOP])], { size: 0.7, tone: "hi", pulse: true }));
  out.push(`</g><g data-cap style="opacity:0">${capSvg(x, y, PUCK_TOP, true)}</g></g>`);
  return out.join("");
}

const svg = k.figureSvg({
  width: WIDTH, height: HEIGHT,
  label: "A map table with a 5 by 5 tray of geohash cells over central San Francisco. Driver pucks sit in the cells. A rider request drops a pin; the cell and its eight neighbours light up, and a gantry carries a lock cap from a magazine to the nearest unlocked driver before the ride is offered.",
  body: [
    plate(), ruler("x"), ruler("y"), rails(), magazine(),
    `<g data-part="bridge-back" transform="${k.translateAlong(P, [PARK[0], 0, 0])}">${truck(-RY)}</g>`,
    tray(),
    `<g data-part="hover"></g><g data-part="search"></g>`,
    `<g data-part="pucks">${M.DRIVERS.map((d) => [k.depthOf([...world(d), 0], P), puck(d)]).sort((a, b) => a[0] - b[0]).map((e) => e[1]).join("")}</g>`,
    `<g data-part="bridge-front" transform="${k.translateAlong(P, [PARK[0], 0, 0])}">${truck(RY)}${beam()}</g>`,
    `<g data-part="carriage" transform="${k.translateAlong(P, [PARK[0], PARK[1], 0])}">${carriage()}${jaw(-CAP_R - 1.6)}<g data-part="held">${capSvg(ARM_DX, 0, HELD_Z - CAP_H, false)}</g>${jaw(CAP_R + 0.2)}</g>`,
  ],
});

const MODEL = readFileSync(join(HERE, "model.mjs"), "utf8").replace(/^export /gm, "");
const live = `
${MODEL}
const P = ${JSON.stringify(P)};
const X0 = ${X0}, Y0 = ${Y0}, TILE_Z = ${TILE_Z}, PUCK_TOP = ${PUCK_TOP}, HELD_Z = ${HELD_Z}, CAP_H = ${CAP_H}, ARM_DX = ${ARM_DX};
const PARK = ${JSON.stringify(PARK)}, MAG = ${JSON.stringify(MAG)};
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const $ = (name) => svg.querySelector('[data-part="' + name + '"]');
const bridge = [$("bridge-back"), $("bridge-front")], carriageEl = $("carriage"), held = $("held");
const pucksEl = $("pucks"), searchEl = $("search"), hoverEl = $("hover");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const W = (u, v) => [X0 + u, Y0 + v];
const capOf = (id) => pucksEl.querySelector('[data-driver="' + id + '"] [data-cap]');
const bodyOf = (id) => pucksEl.querySelector('[data-driver="' + id + '"] [data-body]');

let sim, touring, tourT, pins, caps, gantry, cursor = [2, 2], idleFor = 0, running = !still.matches;
function reset(tour) {
  sim = createSim(tour ? Infinity : TRIP);
  touring = tour; tourT = 0;
  for (const p of pins || []) p.el.remove();
  pins = []; caps = {};
  gantry = gantry || { x: PARK[0], y: PARK[1], holding: true, wait: 0 };
  for (const d of sim.drivers) { capOf(d.id).style.opacity = 0; bodyOf(d.id).style.opacity = 1; }
}

// A rider pin: a post with a ball head, dropped in at the rider's spot, slotted among the pucks by depth.
function pinSvg(x, y) {
  return solidSvg(cylinder(x, y, 2.6, TILE_Z, 0.6, P, 18), { tone: "lo" })
    + solidSvg(cylinder(x, y, 0.8, TILE_Z + 0.6, 13, P, 12), { tone: "hi", crease: "none" })
    + solidSvg(cylinder(x, y, 2.6, TILE_Z + 13.6, 3, P, 20, 0.3), { tone: "hi", crease: "lo" });
}
function addPin(req) {
  const [x, y] = W(req.u, req.v), depth = depthOf([x, y, 0], P);
  const el = document.createElementNS("http://www.w3.org/2000/svg", "g");
  el.innerHTML = pinSvg(x, y);
  el.dataset.depth = depth;
  const after = [...pucksEl.children].find((c) => +c.dataset.depth > depth);
  pucksEl.insertBefore(el, after || null);
  pins.push({ req, el, z: still.matches ? 0 : 26, gone: 0 });
}
function ask(u, v) {
  const req = request(sim, u, v);
  addPin(req);
  return req;
}

function searchMarks(req) {
  const [c, r] = req.cell;
  const c0 = Math.max(0, c - 1), r0 = Math.max(0, r - 1), c1 = Math.min(COLS - 1, c + 1), r1 = Math.min(ROWS - 1, r + 1);
  const block = { x: X0 + c0 * CW + 0.3, y: Y0 + r0 * CD + 0.3, w: (c1 - c0 + 1) * CW - 0.6, d: (r1 - r0 + 1) * CD - 0.6, r: 1.2 };
  const cell = { x: X0 + c * CW + 1.4, y: Y0 + r * CD + 1.4, w: CW - 2.8, d: CD - 2.8, r: 1 };
  return lineSvg(planOutline(block, TILE_Z, P, 3), { tone: "hi" }) + lineSvg(planOutline(cell, TILE_Z, P, 3), { tone: "mid" });
}
let shownSearch = null;
function latest() { return sim.reqs.filter((r) => r.state !== "matched" || sim.t - r.matchedAt < 2.5).at(-1) || sim.reqs.at(-1); }

function say() {
  const req = latest();
  let text = "drivers ping every 5 s · tap a cell";
  if (req) {
    const head = req.cellId + " · " + req.candidates.length + " near";
    if (req.state === "matched") text = req.id + " matched " + req.driver + " · " + req.km.toFixed(2) + " km";
    else if (req.state === "none") text = head + " · no free driver";
    else {
      const lock = sim.locks[req.driver];
      const why = req.skipped.length ? req.skipped.join(",") + " locked · " : req.expired ? req.expired + " expired · " : "";
      text = head + " · " + why + req.driver + " " + req.km.toFixed(2) + " km · lock " + Math.max(0, lock.until - sim.t).toFixed(0) + " s";
    }
  }
  if (readout.textContent !== text) readout.textContent = text;
  stage.setAttribute("aria-valuetext", text);
}

const follow = (a, b, dt, tau) => (!still.matches ? a + (b - a) * (1 - Math.exp(-dt / tau)) : b);
function moveGantry(dt) {
  const job = sim.jobs[0];
  if (job && !sim.locks[job.driver]) { sim.jobs.shift(); return; }       // lock gone before the cap arrived
  let tx = PARK[0], ty = PARK[1];
  if (job && gantry.holding) { const d = sim.drivers.find((x) => x.id === job.driver); [tx, ty] = W(d.u, d.v); tx -= ARM_DX; }
  gantry.x = follow(gantry.x, tx, dt, 0.32); gantry.y = follow(gantry.y, ty, dt, 0.32);
  const there = Math.hypot(tx - gantry.x, ty - gantry.y) < 0.4;
  if (there) gantry.wait += dt; else gantry.wait = 0;
  if (there && gantry.wait > (still.matches ? 0 : 0.25)) {
    if (!gantry.holding) gantry.holding = true;                     // reloaded from the magazine
    else if (job) {                                                 // open the jaws: the cap drops onto the puck
      gantry.holding = false; sim.jobs.shift();
      caps[job.driver] = { at: sim.locks[job.driver].at, z: still.matches ? 0 : HELD_Z - CAP_H - PUCK_TOP, v: 0 };
    }
    gantry.wait = 0;
  }
  for (const el of bridge) el.setAttribute("transform", translateAlong(P, [gantry.x, 0, 0]));
  carriageEl.setAttribute("transform", translateAlong(P, [gantry.x, gantry.y, 0]));
  held.style.opacity = gantry.holding ? 1 : 0;
}

function draw(dt) {
  for (const d of sim.drivers) {
    const cap = caps[d.id], lock = sim.locks[d.id], el = capOf(d.id);
    const on = cap && lock && lock.at === cap.at;
    if (on && cap.z > 0) { cap.v += 600 * dt; cap.z = Math.max(0, cap.z - cap.v * dt); }
    if (!on && cap) delete caps[d.id];
    el.style.opacity = on ? 1 : 0;
    if (on) el.setAttribute("transform", translateAlong(P, [0, 0, cap.z]));
    bodyOf(d.id).style.opacity = d.busy ? 0.35 : 1;
  }
  for (const p of pins) {
    p.z = follow(p.z, 0, dt, 0.18);
    const done = p.req.state === "matched" ? sim.t - p.req.matchedAt : p.req.state === "none" ? sim.t - p.req.at - 2 : -1;
    p.el.setAttribute("transform", translateAlong(P, [0, 0, p.z]));
    p.el.style.opacity = done < 0 ? 1 : Math.max(0, 1 - done / 0.6);
  }
  const req = latest(), show = req && req.state !== "matched" ? req : null;
  if (show !== shownSearch) { searchEl.innerHTML = show ? searchMarks(show) : ""; shownSearch = show; }
  say();
}

let frame = 0, last = 0, visible = false;
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  if (running) {
    if (touring) {
      const before = tourT; tourT += dt;
      for (const [t, u, v] of TOUR) if (before < t && tourT >= t) ask(u, v);
      if (tourT >= TOUR_LOOP) reset(true);
    } else {
      idleFor += dt;
      const quiet = !sim.reqs.some((r) => r.state === "offered") && !sim.jobs.length;
      if (idleFor > 6 && quiet && !still.matches) reset(true);
    }
    advance(sim, sim.t + dt);
  }
  moveGantry(dt);
  draw(dt);
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);

function takeOver() {
  if (touring) {                                  // keep the scene, but trips now end and the tour stops
    touring = false; sim.trip = TRIP;
    for (const d of sim.drivers) if (d.busy) d.until = sim.t + TRIP;
  }
  idleFor = 0; running = true; run();
}
function toTable(event) {
  const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const o = iso([0, 0, TILE_Z], P), ex = axisVector(P, [1, 0, 0]), ey = axisVector(P, [0, 1, 0]);
  const sx = pt.x - o[0], sy = pt.y - o[1], det = ex[0] * ey[1] - ex[1] * ey[0];
  const u = (sx * ey[1] - sy * ey[0]) / det - X0, v = (ex[0] * sy - ex[1] * sx) / det - Y0;
  return u >= 0 && v >= 0 && u <= COLS * CW && v <= ROWS * CD ? [u, v] : null;
}
function hover(c, r) {
  hoverEl.innerHTML = c == null ? "" : lineSvg(planOutline({ x: X0 + c * CW + 2.4, y: Y0 + r * CD + 2.4, w: CW - 4.8, d: CD - 4.8, r: 1 }, TILE_Z, P, 3), { tone: "lo" });
}
stage.addEventListener("pointermove", (e) => { const p = toTable(e); if (p) { cursor = cellOf(...p); hover(...cursor); } else hover(); });
stage.addEventListener("pointerleave", () => hover());
stage.addEventListener("click", (e) => { const p = toTable(e); if (!p) return; takeOver(); ask(...p); });
stage.addEventListener("keydown", (e) => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (step) { cursor = [Math.min(COLS - 1, Math.max(0, cursor[0] + step[0])), Math.min(ROWS - 1, Math.max(0, cursor[1] + step[1]))]; hover(...cursor); }
  else if (e.key === "Enter" || e.key === " ") { takeOver(); ask((cursor[0] + 0.5) * CW, (cursor[1] + 0.5) * CD); }
  else return;
  e.preventDefault();
});
stage.addEventListener("blur", () => hover());

reset(!still.matches);
if (still.matches) {                              // one still moment: R2 has skipped locked D1 and holds D2
  for (const [t, u, v] of TOUR) { advance(sim, t); ask(u, v); }
  advance(sim, 5.2);
  for (const id in sim.locks) caps[id] = { at: sim.locks[id].at, z: 0, v: 0 };
  sim.jobs.length = 0; gantry.holding = true;
}
draw(0);
`;

const body = k.plateHtml({
  fig: "Fig 1",
  title: "Driver matching",
  hint: "Tap a cell to request a ride",
  readout: "drivers ping every 5 s · tap a cell",
  keys: [
    { mark: "lit", label: "Lock cap: SET driver NX EX 10 — one offer per driver at a time" },
    { mark: "raised", label: "Driver pucks in geohash-6 cells (≈ 0.97 × 0.61 km)" },
  ],
  caption: "The rider's geohash cell and its eight neighbours are searched; candidates are tried nearest first, a driver already holding a lock is skipped, and a lock nobody answers expires after 10 s so the request moves to the next driver.",
  body: `<div class="iso-stage" tabindex="0" role="application" aria-label="Driver matching: arrow keys pick a geohash cell, Enter requests a ride there">${svg}</div>`,
});
const css = `<style>.iso-page{margin:12px auto 20px}.iso-stage{cursor:crosshair;touch-action:manipulation}[data-cap],[data-body]{transition:opacity .35s}</style>`;
writeFileSync(join(HERE, "..", "uber.html"), k.pageHtml({ title: "Driver matching", theme: "dark", body: css + body, script: kitScript() + live }));
console.log("wrote anatomy/uber.html");
