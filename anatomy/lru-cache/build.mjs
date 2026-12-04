// LRU cache as a card rail: a patch bay of keys (the hash map) wired to cards on a two-slot rail (the linked list).
// node anatomy/lru-cache/build.mjs  ->  anatomy/lru-cache.html
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";
import { RUNS } from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const WIDTH = 600, HEIGHT = 350;

const PLATE = { x: -118, y: -62, w: 244, d: 100, r: 8 };
const PLATE_H = 10, FOOT_H = 5;

// rail (the linked list): bed, two lips, head stop; cards stand in it facing +y
const BED = { x: -80, y: -12, w: 132, d: 24, r: 2 };
const RAIL_Z = 26, LIP_H = 6;
const SLOTS = [-40, 4];                       // slot 0 = most recent (front end), slot 1 = least recent (tail end)
const SHOE = { x: -16, y: -4, w: 32, d: 8, r: 1.2 }, SHOE_H = 5;
const CARD = { x: -15, y: -2, w: 30, d: 4, r: 0.8 }, CARD_H = 32;
const EYE_Z = SHOE_H + CARD_H + 2;            // top of the eyelet, relative to the card's base
const LIFT = 28;

// bin (evicted cards)
const BIN = { x: 60, y: -18, w: 56, d: 36, r: 3 }, BIN_H = 20, BIN_T = 3, BIN_FLOOR = 3;
const BIN_AT = [[80, -8], [96, 6]];           // where the 1st and 2nd evicted cards land

// patch bay (the hash map): a bar on two posts, one jack per key
const BAR = { x: -108, y: -50, w: 162, d: 12, r: 2 }, BAR_Z = 92, BAR_H = 12;
const POSTS = [[-100, -44], [46, -44]];
const KEYS = [1, 2, 3, 4];
const JACK_X = [-72, -42, -12, 18];
const JACK_Y = -44, JACK_TIP = 82;

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [BAR.x, BAR.y, BAR_Z + BAR_H], [BAR.x + BAR.w, BAR.y + BAR.d, BAR_Z + BAR_H], [SLOTS[0] - 14, 2, RAIL_Z + LIFT + EYE_Z]],
  WIDTH, HEIGHT, { pad: 18, azimuth: 58 },
);

const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const byDepth = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const shift = (plan, dx, dy = 0) => ({ ...plan, x: plan.x + dx, y: plan.y + dy });

function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 18))) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // ruler strip along the rail, a major tick under each slot centre
  const strip = { x: -82, y: 20, w: 136, d: 7, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const t = k.topTicks(strip.x + 3, strip.x + strip.w - 3, 3.8, 10, strip.y + 0.8, 0.6, [2, 3.6], P);
  out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
  for (const x of SLOTS) out.push(L(k.lineOnTop([x, strip.y + 0.8], [x, strip.y + strip.d - 0.8], 0.6, P), { tone: "hi" }));
  out.push(D([at([strip.x + 1.6, strip.y + 3.5, 0.6]), at([strip.x + strip.w - 1.6, strip.y + 3.5, 0.6])], { size: 0.45 }));
  // label plate
  const label = { x: -110, y: 10, w: 22, d: 16, r: 1.2 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { tone: "lo" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P), { tone: "faint" }));
  [14, 10, 12].forEach((len, i) => out.push(L(k.lineOnTop([label.x + 4, label.y + 5 + i * 3], [label.x + 4 + len, label.y + 5 + i * 3], 0.8, P), { tone: "lo", free: true })));
  out.push(D([at([label.x + 2.2, label.y + 2.2, 0.8]), at([label.x + label.w - 2.2, label.y + label.d - 2.2, 0.8])], { size: 0.4 }));
  return out.join("");
}

function post([x, y]) {
  const out = [];
  out.push(S(k.cylinder(x, y, 7, 0, 3, P, 28), { tone: "mid" }));
  out.push(D(byDepth([[x - 5, y], [x + 5, y], [x, y - 5], [x, y + 5]]).map(([px, py]) => at([px, py, 3])), { size: 0.4 }));
  out.push(S(k.cylinder(x, y, 4.4, 3, 5, P, 24), { tone: "mid" }));
  out.push(S(k.cylinder(x, y, 3, 8, BAR_Z - 12, P, 24), { tone: "mid", crease: "none" }));
  out.push(L([30, 60].map((z) => k.sideArc(x, y, 3, z, P, 16)).join(""), { tone: "faint" }));
  out.push(S(k.slabOf({ x: x - 6, y: y - 6, w: 12, d: 12, r: 2 }, BAR_Z - 8, 8, P, 4, 0.5), { tone: "mid" }));
  out.push(S(k.slabOf({ x: x - 1.3, y: y + 6, w: 2.6, d: 2.4, r: 0.6 }, BAR_Z - 6, 3.6, P, 2), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(x, y + 9.4, 2.2, BAR_Z - 7.4, 5, P, 18), { tone: "mid" }));
  out.push(L(k.knurl(x, y + 9.4, 2.2, BAR_Z - 7.4, BAR_Z - 2.4, 14, P), { tone: "lo" }));
  return out.join("");
}

function patchBay() {
  const out = [];
  for (const p of byDepth(POSTS)) out.push(post(p));
  const seam = k.sideSeam(BAR, BAR_Z + 4, P, 4);
  out.push(S(k.slabOf(BAR, BAR_Z, BAR_H, P, 4, 0.8), { tone: "mid", inner: L(seam, { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(BAR, 2.4), BAR_Z + BAR_H, P, 4), { tone: "faint" }));
  out.push(D(POSTS.map(([x, y]) => at([x, y, BAR_Z + BAR_H])), { size: 0.5 }));
  KEYS.forEach((key, i) => {
    const x = JACK_X[i];
    out.push(k.faceTextSvg(k.sideMatrix([x - 3, BAR.y + BAR.d], BAR_Z + BAR_H - 2.6, P, "left"), String(key), { size: 6, tone: "hi", anchor: "middle" }));
    out.push(L(k.ring(x, JACK_Y, 3.4, BAR_Z + BAR_H, P, 20), { tone: "lo" }));
    out.push(D([at([x, JACK_Y, BAR_Z + BAR_H])], { size: 0.45 }));
  });
  for (let i = 0; i < KEYS.length; i++) {
    const x = JACK_X[i];
    out.push(S(k.cylinder(x, JACK_Y, 3.6, BAR_Z - 4, 4, P, 20), { tone: "mid" }));
    out.push(`<g data-part="jack" data-key="${KEYS[i]}">${S(k.cylinder(x, JACK_Y, 2.2, JACK_TIP, BAR_Z - 4 - JACK_TIP, P, 18), { tone: "hi", crease: "lo" })}</g>`);
    out.push(`<g class="iso-dots lru-led" data-tone="faint" data-key="${KEYS[i]}"><circle cx="${at([x + 5, BAR.y + BAR.d, BAR_Z + 4])[0].toFixed(1)}" cy="${at([x + 5, BAR.y + BAR.d, BAR_Z + 4])[1].toFixed(1)}" r="1.1"/></g>`);
  }
  return out.join("");
}

function railBack() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BED, 0, RAIL_Z, P)}" style="filter:blur(5px)"/>`];
  const seam = k.sideSeam(BED, RAIL_Z - 6, P, 3);
  out.push(S(k.slabOf(BED, 0, RAIL_Z, P, 3, 0.8), { tone: "mid", inner: L(seam, { tone: "faint" }) }));
  out.push(S(k.slabOf({ x: BED.x, y: BED.y, w: BED.w, d: 7, r: 1 }, RAIL_Z, LIP_H, P, 3, 0.4), { tone: "mid" }));
  out.push(D([BED.x + 10, BED.x + BED.w - 6].map((x) => at([x, BED.y + 3.5, RAIL_Z + LIP_H])), { size: 0.45 }));
  // slot detents on the back lip
  for (const x of SLOTS) out.push(L(k.ring(x, BED.y + 3.5, 1.4, RAIL_Z + LIP_H, P, 12), { tone: "lo" }));
  // head stop (the head sentinel): a post the newest card sits against
  out.push(S(k.slabOf({ x: BED.x, y: -5, w: 6, d: 10, r: 1 }, RAIL_Z, 20, P, 3, 0.5), { tone: "mid" }));
  out.push(D([at([BED.x + 3, -2.5, RAIL_Z + 20]), at([BED.x + 3, 2.5, RAIL_Z + 20])], { size: 0.45 }));
  // floor groove the shoes run in
  out.push(L(k.onTop([[BED.x + 6, 0], [BED.x + BED.w, 0]], RAIL_Z, P), { tone: "faint" }));
  return out.join("");
}

function railFront() {
  const lip = { x: BED.x, y: BED.y + BED.d - 7, w: BED.w, d: 7, r: 1 };
  return [
    S(k.slabOf(lip, RAIL_Z, LIP_H, P, 3, 0.4), { tone: "mid" }),
    D([BED.x + 10, BED.x + BED.w - 6].map((x) => at([x, lip.y + 3.5, RAIL_Z + LIP_H])), { size: 0.45 }),
  ].join("");
}

const binWall = (plan) => S(k.slabOf(plan, BIN_FLOOR, BIN_H - BIN_FLOOR, P, 2, 0.3), { tone: "mid" });
function binBack() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BIN, 0, BIN_H, P)}"/>`];
  out.push(S(k.slabOf(BIN, 0, BIN_FLOOR, P, 4, 0.5), { tone: "lo" }));
  out.push(L(k.planOutline(k.insetPlan(BIN, BIN_T + 3), BIN_FLOOR, P, 3), { tone: "faint" }));
  out.push(binWall({ x: BIN.x, y: BIN.y, w: BIN.w, d: BIN_T, r: 0.8 }));
  out.push(binWall({ x: BIN.x, y: BIN.y, w: BIN_T, d: BIN.d, r: 0.8 }));
  return out.join("");
}
function binFront() {
  const out = [];
  out.push(binWall({ x: BIN.x + BIN.w - BIN_T, y: BIN.y, w: BIN_T, d: BIN.d, r: 0.8 }));
  const front = { x: BIN.x, y: BIN.y + BIN.d - BIN_T, w: BIN.w, d: BIN_T, r: 0.8 };
  out.push(binWall(front));
  out.push(L(k.segment([BIN.x + BIN.w - 6, BIN.y + BIN.d, BIN_FLOOR], [BIN.x + BIN.w - 6, BIN.y + BIN.d, BIN_H], P), { tone: "faint" }));
  out.push(L(k.segment([BIN.x + 6, BIN.y + BIN.d, BIN_FLOOR], [BIN.x + 6, BIN.y + BIN.d, BIN_H], P), { tone: "faint" }));
  out.push(D([[BIN.x + 10, 6], [BIN.x + 10, 14], [BIN.x + BIN.w - 10, 6], [BIN.x + BIN.w - 10, 14]].map(([x, z]) => at([x, BIN.y + BIN.d, z])), { size: 0.45 }));
  out.push(D([[BIN.y + 8, 10], [BIN.y + BIN.d - 8, 10]].map(([y, z]) => at([BIN.x + BIN.w, y, z])), { size: 0.45 }));
  return out.join("");
}

// One card, built at its slot origin (x = 0, y = 0, base z = RAIL_Z) and moved with translateAlong.
function card(i) {
  const out = [];
  out.push(S(k.slabOf(SHOE, RAIL_Z, SHOE_H, P, 2, 0.3), { tone: "mid" }));
  const seam = L(k.sideSeam(CARD, RAIL_Z + SHOE_H + 9, P, 2), { tone: "faint" });
  out.push(`<g data-face>${S(k.slabOf(CARD, RAIL_Z + SHOE_H, CARD_H, P, 2, 0.4), { tone: "hi", crease: "lo", inner: seam })}</g>`);
  out.push(k.faceTextSvg(k.sideMatrix([0, CARD.y + CARD.d], RAIL_Z + SHOE_H + 13, P, "left"), "0", { size: 13, tone: "hi", anchor: "middle" }).replace("<text", "<text data-k"));
  out.push(k.faceTextSvg(k.sideMatrix([0, CARD.y + CARD.d], RAIL_Z + SHOE_H + 3, P, "left"), "0", { size: 5, tone: "mid", anchor: "middle" }).replace("<text", "<text data-v"));
  out.push(S(k.cylinder(0, 0, 1.6, RAIL_Z + SHOE_H + CARD_H, 2, P, 14), { tone: "mid" }));
  return `<g data-card="${i}" style="opacity:0">${out.join("")}</g>`;
}

const POOL = Math.max(...RUNS.map((r) => r.snaps.at(-1).rail.concat(r.snaps.at(-1).bin).reduce((m, c) => Math.max(m, c.serial + 1), 0)));
const svg = k.figureSvg({
  width: WIDTH, height: HEIGHT,
  label: "An LRU cache as a machine: a patch bay of numbered jacks (the hash map) on a bar above a two-slot card rail (the doubly linked list). Each jack is wired to the card for its key. A get or put lifts the card and sets it at the front end; a put into a full rail pushes the card at the far end off into a bin.",
  body: [
    plate(),
    patchBay(),
    binBack(),
    railBack(),
    `<g data-layer="wires"></g>`,
    `<g data-layer="bin"></g>`,
    `<g data-layer="rail">${Array.from({ length: POOL }, (_, i) => card(i)).join("")}</g>`,
    railFront(),
    binFront(),
    `<g data-layer="air"></g>`,
  ],
});

const live = `
const P = ${JSON.stringify(P)};
const RUNS = ${JSON.stringify(RUNS)};
const SLOTS = ${JSON.stringify(SLOTS)}, BIN_AT = ${JSON.stringify(BIN_AT)}, KEYS = ${JSON.stringify(KEYS)}, JACK_X = ${JSON.stringify(JACK_X)};
const RAIL_Z = ${RAIL_Z}, EYE_Z = ${EYE_Z}, LIFT = ${LIFT}, BIN_DZ = ${BIN_FLOOR - RAIL_Z}, JACK_Y = ${JACK_Y}, JACK_TIP = ${JACK_TIP}, BIN_TOP = ${BIN_H};
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const layer = (n) => svg.querySelector('[data-layer="' + n + '"]');
const rail = layer("rail"), bin = layer("bin"), air = layer("air"), wires = layer("wires");
const cards = [...svg.querySelectorAll("[data-card]")];
const leds = Object.fromEntries([...svg.querySelectorAll(".lru-led")].map((e) => [e.dataset.key, e]));
const jacks = Object.fromEntries([...svg.querySelectorAll('[data-part="jack"] .iso-solid')].map((e) => [e.parentNode.dataset.key, e]));
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const DUR = 1.5, DWELL = 1.3;

let test = 0, index = 0;          // the snapshot shown
let from = null, u = 1;           // transition from snapshot 'from' to the current one, progress u
let mode = "step";
let frame = 0, last = 0, visible = false, touring = !still.matches, wait = 0.6, idleTimer = 0;
const snapOf = (t, i) => RUNS[t].snaps[i];

const ease = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const phase = (u, a, b) => ease((u - a) / (b - a));
const where = (snap, serial) => {
  const s = snap.rail.findIndex((c) => c.serial === serial);
  if (s >= 0) return { place: "rail", pos: [SLOTS[s], 0, 0], card: snap.rail[s] };
  const b = snap.bin.findIndex((c) => c.serial === serial);
  if (b >= 0) return { place: "bin", pos: [BIN_AT[b][0], BIN_AT[b][1], BIN_DZ], card: snap.bin[b] };
  return null;
};
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Position, opacity and layer of card 'serial' at progress u of the transition A -> B.
function pose(serial, A, B, u) {
  const a = A && where(A, serial), b = where(B, serial);
  if (!a && !b) return null;
  if (mode === "direct" || !A) {
    if (!a) return { pos: b.pos, alpha: phase(u, 0, 0.6), card: b.card, place: b.place };
    if (!b) return { pos: a.pos, alpha: 1 - phase(u, 0, 0.6), card: a.card, place: a.place };
    return { pos: lerp(a.pos, b.pos, ease(u)), alpha: 1, card: b.card, place: b.place };
  }
  if (!a) {   // a new card: fades in above the front slot, then lowers once the rail has made room
    const z = LIFT * (1 - phase(u, 0.66, 1));
    return { pos: [b.pos[0], 0, z], alpha: phase(u, 0, 0.3), card: b.card, place: "rail" };
  }
  if (a.place === "bin") return { pos: a.pos, alpha: 1, card: a.card, place: "bin" };
  if (b.place === "bin") {   // evicted: pushed off the far end, then falls into the bin
    const slide = phase(u, 0.3, 0.66), t = Math.max(0, Math.min(1, (u - 0.66) / 0.34));
    const x = a.pos[0] + (b.pos[0] - a.pos[0]) * slide;
    const fall = t * t;
    return { pos: [x, b.pos[1] * ease(t), b.pos[2] * fall], alpha: 1, card: u < 0.66 ? a.card : b.card, place: t > 0 ? "bin" : slide > 0.6 ? "air" : "rail" };
  }
  if (serial === B.touched && a.pos[0] !== b.pos[0]) {   // a used card: lift, carry to the front, lower
    const z = LIFT * (phase(u, 0, 0.3) - phase(u, 0.66, 1));
    return { pos: [a.pos[0] + (b.pos[0] - a.pos[0]) * phase(u, 0.3, 0.66), 0, z], alpha: 1, card: u < 0.5 ? a.card : b.card, place: "rail" };
  }
  if (serial === B.touched) {   // used where it already is: a short lift and set back
    const z = 10 * (phase(u, 0, 0.4) - phase(u, 0.6, 1));
    return { pos: [b.pos[0], 0, z], alpha: 1, card: u < 0.5 ? a.card : b.card, place: "rail" };
  }
  return { pos: lerp(a.pos, b.pos, phase(u, 0.3, 0.66)), alpha: 1, card: b.card, place: "rail" };
}

function cordOf(x0, p, lit) {   // a slack patch cord from the jack tip to the card's eyelet
  const a = [x0, JACK_Y, JACK_TIP], b = [p[0], p[1], RAIL_Z + p[2] + EYE_Z];
  const pts = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16; const q = lerp(a, b, t); q[2] -= 9 * 4 * t * (1 - t); pts.push(iso(q, P)); }
  const d = pts.map(([x, y], i) => (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1)).join("");
  const s = pts[0];
  return '<g class="iso-wire" data-tone="' + (lit ? "lit" : "mid") + '"><path class="iso-line" data-tone="' + (lit ? "lit" : "mid") + '" d="' + d + '"/><circle class="iso-wire-end" cx="' + s[0].toFixed(1) + '" cy="' + s[1].toFixed(1) + '" r="1"/></g>';
}

let lastOrder = "";
function draw() {
  const A = from, B = snapOf(test, index);
  const placed = [];
  let wireSvg = "";
  cards.forEach((el, serial) => {
    const p = pose(serial, A, B, u);
    if (!p || p.alpha <= 0.001) { el.style.opacity = "0"; el.style.visibility = "hidden"; return; }
    el.style.visibility = ""; el.style.opacity = p.alpha.toFixed(3);
    el.setAttribute("transform", translateAlong(P, p.pos));
    const k = String(p.card.key), v = "val " + p.card.value;
    const kt = el.querySelector("[data-k]"), vt = el.querySelector("[data-v]");
    if (kt.textContent !== k) kt.textContent = k;
    if (vt.textContent !== v) vt.textContent = v;
    const lit = B.touched === serial;
    const face = el.querySelector("[data-face] .iso-solid");
    if (lit) face.setAttribute("data-lit", ""); else face.removeAttribute("data-lit");
    placed.push({ el, place: p.place, depth: depthOf([p.pos[0], p.pos[1], 0], P) });
    if (p.place !== "bin" && p.alpha > 0.5) wireSvg += cordOf(JACK_X[KEYS.indexOf(p.card.key)], p.pos, lit);
  });
  if (wires.innerHTML !== wireSvg) wires.innerHTML = wireSvg;
  placed.sort((a, b) => a.depth - b.depth);
  const order = placed.map((p) => p.place + cards.indexOf(p.el)).join();
  if (order !== lastOrder) { lastOrder = order; for (const p of placed) ({ rail, bin, air })[p.place].appendChild(p.el); }
  const live = new Set(B.rail.map((c) => String(c.key)));
  for (const key in leds) { const on = live.has(key); if ((leds[key].dataset.tone === "hi") !== on) leds[key].dataset.tone = on ? "hi" : "faint"; }
  for (const key in jacks) { const m = B.missed === Number(key) && u < 1 ? "" : null; if ((jacks[key].getAttribute("data-lit") === "") !== (m === "")) m === "" ? jacks[key].setAttribute("data-lit", "") : jacks[key].removeAttribute("data-lit"); }
  say(B, u >= 1);
}

const cap = () => RUNS[test].capacity;
function say(B, done) {
  const n = RUNS[test].snaps.length - 1;
  const res = B.result === null ? "None" : String(B.result);
  const order = B.rail.map((c) => c.key).join(" › ") || "empty";
  const text = index === 0 ? "test " + (test + 1) + " · LRUCache(" + cap() + ") · 0/" + cap()
    : B.op.replace(/, /g, ",") + " → " + (done ? res : "…") + " · " + order + " · " + B.rail.length + "/" + cap();
  if (readout.textContent !== text) readout.textContent = text;
}
function describe() {
  const B = snapOf(test, index);
  stage.setAttribute("aria-valuenow", String(index));
  stage.setAttribute("aria-valuetext", "Test " + (test + 1) + ", op " + index + " of " + (RUNS[test].snaps.length - 1) + ": " + B.op + " returns " + (B.result === null ? "None" : B.result) + "; rail, most recent first: " + (B.rail.map((c) => c.key).join(", ") || "empty") + "; evicted: " + (B.bin.map((c) => c.key).join(", ") || "none"));
}

function go(t, i, how) {
  from = snapOf(test, index); mode = how;
  test = t; index = i; u = still.matches ? 1 : 0;
  describe(); run();
}
function next() {
  const n = RUNS[test].snaps.length - 1;
  if (index < n) go(test, index + 1, "step");
  else go((test + 1) % RUNS.length, 0, "direct");
}

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  if (u < 1) u = Math.min(1, u + dt / DUR);
  else if (touring) { wait -= dt; if (wait <= 0) { wait = DWELL; next(); } }
  draw();
  frame = visible && (u < 1 || touring) ? requestAnimationFrame(tick) : 0;
}
function run() { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } else if (!visible) draw(); }
function hold() { touring = false; clearTimeout(idleTimer); idleTimer = setTimeout(() => { touring = !still.matches; wait = 0.4; run(); }, 3600); }
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
stage.addEventListener("pointerdown", (e) => { e.preventDefault(); stage.focus({ preventScroll: true }); hold(); next(); });
stage.addEventListener("pointerenter", () => hold());
stage.addEventListener("focus", () => hold());
stage.addEventListener("keydown", (e) => {
  const n = RUNS[test].snaps.length - 1;
  let to = null;
  if (e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === " " || e.key === "Enter") { e.preventDefault(); hold(); next(); return; }
  if (e.key === "ArrowLeft" || e.key === "ArrowDown") to = [test, Math.max(0, index - 1)];
  if (e.key === "Home") to = [test, 0];
  if (e.key === "End") to = [test, n];
  if (e.key === "1" || e.key === "2") to = [Number(e.key) - 1, 0];
  if (e.key === "Escape") { touring = !still.matches; wait = 0.4; run(); return; }
  if (!to) return;
  e.preventDefault(); hold();
  go(to[0], to[1], "direct");
});
describe(); draw();
`;

const css = `<style>
.iso-page{margin:8px auto 12px}
.iso-stage{cursor:pointer;touch-action:pan-y;outline:none}
.iso-stage:focus-visible{outline:1px solid var(--anatomy-muted);outline-offset:6px}
.lru-led[data-tone="hi"] circle{fill:var(--anatomy-lit);opacity:1}
.iso-wire[data-tone="lit"] .iso-line{stroke-width:.9}
</style>`;

const body = css + k.plateHtml({
  fig: "Fig 11",
  title: "LRU cache",
  hint: "Click or → for the next op",
  readout: "test 1 · LRUCache(2) · 0/2",
  keys: [
    { mark: "lit", label: "The card just used: lifted and set at the front end" },
    { mark: "raised", label: "Jacks 1–4: the key → card map; a lit lamp means the key is cached" },
  ],
  caption: "The rail is the linked list, newest at the head stop; each patch cord is a dict entry pointing at a node. Shown: the first two tests, capacity 2 (keys 1 and 2 pick one, ← steps back).",
  body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="LRU cache: Enter or the right arrow runs the next operation, the left arrow steps back, 1 and 2 choose the test" aria-valuemin="0" aria-valuemax="9" aria-valuenow="0">${svg}</div>`,
});

writeFileSync(join(HERE, "..", "lru-cache.html"), k.pageHtml({ title: "LRU cache", theme: "dark", body, script: kitScript() + live }));
console.log("wrote anatomy/lru-cache.html");
