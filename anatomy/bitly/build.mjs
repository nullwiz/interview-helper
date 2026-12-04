import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";
import * as M from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const WIDTH = 600;
const HEIGHT = 340;

// World plan (units ≈ px). Lane y −47..−15 carries tags from the press into the drawer; the rack sits in front.
const PLATE = { x: -204, y: -66, w: 284, d: 102, r: 8 };
const PLATE_H = 10;
const FOOT_H = 5;

const RB = { x: -194, y: -56, w: 36, d: 40, r: 2 };   // Redis counter box
const RB_H = 34;
const BTN = [-176, -40];                             // INCR button on its lid

const LANE = [-47, -15];
const HEAD_REST = -114;                              // press head stamping face, at rest
const TAG_X = -101;                                  // tag standing in the holder
const STROKE = TAG_X - 0.6 - HEAD_REST;              // head travel to touch the tag
const HOLDER_TOP = 6;

const TRAY = { x: -78, y: -50, w: 124, d: 38, r: 1 };
const FLOOR = 2;
const WALL = 16;
const PITCH = 6;
const SLOT0 = -70;
const CARD_H = 22;
const CARDS = 18;                                    // 16 in view, 2 already inside the case
const LIFT_CARD = 10;
const LIFT_FLY = 24;
const CASE = { x: 24, y: -58, w: 40, d: 54, r: 1.5 };
const CASE_H = 42;

const RACK = { x: -64, y: 4, w: 70, d: 22, r: 2 };
const RACK_H = 6;
const RACK0 = -56;
const RACK_PITCH = 13;
const TAG_H = 16;
const RACK_Y = [6, 24];
const LIFT_RACK = 20;

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), ...k.boxCorners(CASE, 0, CASE_H + 3), [BTN[0], BTN[1], RB_H + 6], [TAG_X, -15, HOLDER_TOP + CARD_H + LIFT_FLY]],
  WIDTH,
  HEIGHT,
  { pad: 26, azimuth: 60 },
);

const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const T = (m, text, style) => k.faceTextSvg(m, text, style);
const byDepth = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const slab = (x, y, w, d, r, z, h, steps = 3, bevel = 0) => k.slabOf({ x, y, w, d, r }, z, h, P, steps, bevel);
const onY = (pts, y, closed = true) => k.pathOf(pts.map(([x, z]) => at([x, y, z])), closed);
const onX = (pts, x, closed = true) => k.pathOf(pts.map(([y, z]) => at([x, y, z])), closed);
const rectY = (x0, z0, x1, z1, y) => onY([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y);
const rectX = (y0, z0, y1, z1, x) => onX([[y0, z0], [y1, z0], [y1, z1], [y0, z1]], x);
const textY = (x, y, z, s, size, tone = "hi", anchor = "middle") => T(k.sideMatrix([x, y], z, P, "left"), s, { size, tone, anchor });
const textX = (x, y, z, s, size, tone = "lo", anchor = "start") => T(k.sideMatrix([x, y], z, P, "right"), s, { size, tone, anchor });

// Digit cells on a +y face: a bezel slab, one closed cell outline per digit, the text inside.
function cells(x0, y, z0, count, w, h, part, values, size) {
  const gap = 0.5;
  const out = [];
  out.push(S(slab(x0 - 1.2, y - 0.2, count * w + (count - 1) * gap + 2.4, 1.2, 0.4, z0 - 1.2, h + 2.4, 2), { tone: "mid", crease: "none" }));
  const face = y + 1;
  for (let i = 0; i < count; i++) {
    const cx = x0 + i * (w + gap);
    out.push(`<path class="bl-cell" d="${rectY(cx, z0, cx + w, z0 + h, face)}"/>`);
    out.push(L(rectY(cx, z0, cx + w, z0 + h, face), { tone: "lo" }));
    out.push(textY(cx + w / 2, face, z0 + h / 2 - size * 0.36, values[i], size, "hi").replace("<text ", `<text data-${part}="${i}" `));
  }
  return out.join("");
}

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
  const strip = { x: -186, y: 27, w: 196, d: 6, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 4, 5, strip.y + 0.6, 0.6, [1.8, 3.4], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + 3, 0.6]), at([strip.x + strip.w - 2, strip.y + 3, 0.6])], { size: 0.45 }));
  const label = { x: 26, y: 12, w: 40, d: 14, r: 1.2 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 3), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 3), { tone: "faint" }));
  out.push(L([[30, 16, 26], [30, 19.5, 20], [30, 23, 23]].map(([x, y, w]) => k.lineOnTop([x, y], [x + w, y], 0.8, P)).join(""), { tone: "lo", free: true }));
  out.push(D([at([label.x + 2.2, label.y + 2.2, 0.8]), at([label.x + label.w - 2.2, label.y + label.d - 2.2, 0.8])], { size: 0.4 }));
  return out.join("");
}

// Redis: a counter box whose odometer shows the last batch number INCR handed out.
function redis(batch) {
  const out = [`<path class="iso-halo" d="${k.haloOf(RB, 0, 1, P)}" style="filter:blur(3px)"/>`];
  out.push(S(k.slabOf(k.insetPlan(RB, -1), 0, 3, P, 3, 0.4), { tone: "lo" }));
  out.push(S(k.slabOf(RB, 3, RB_H - 3, P, 3, 0.8), { tone: "mid", inner: L(k.sideSeam(RB, RB_H - 5, P, 3), { tone: "faint" }) }));
  out.push(D(k.corners(RB, 3).map(([x, y]) => at([x, y, RB_H])), { size: 0.45 }));
  [-50, -46.5, -43].forEach((y) => out.push(L(k.planOutline({ x: -190, y, w: 8, d: 1.6, r: 0.8 }, RB_H, P, 3), { tone: "lo" })));
  out.push(cells(-191.4 + 2.2, RB.y + RB.d, 15, 7, 3.6, 9, "batch", String(batch).padStart(7, "0").split(""), 5.6));
  out.push(textY(-176, RB.y + RB.d, 9, "INCR ×1000", 2.6, "lo"));
  out.push(S(k.cylinder(BTN[0], BTN[1], 6, RB_H, 2, P, 32), { tone: "mid" }));
  out.push(L(k.ring(BTN[0], BTN[1], 4.8, RB_H + 2, P, 32), { tone: "faint" }));
  return out.join("");
}

function button() {
  return [
    S(k.cylinder(BTN[0], BTN[1], 4, RB_H + 2, 3.6, P, 28), { tone: "hi", crease: "lo" }),
    L(k.knurl(BTN[0], BTN[1], 4, RB_H + 2.4, RB_H + 5.6, 24, P), { tone: "lo" }),
  ].join("");
}

function rails() {
  const out = [];
  for (const y of [-44, -22]) {
    out.push(S(slab(-152, y, 48, 4, 1, 0, 3, 3, 0.4), { tone: "mid" }));
    out.push(D([-148, -108].map((x) => at([x, y + 2, 3])), { size: 0.4 }));
  }
  out.push(S(slab(-156, -47, 4, 30, 1, 0, 7, 3, 0.5), { tone: "mid" }));
  out.push(D([at([-154, -43, 7]), at([-154, -21, 7])], { size: 0.45 }));
  return out.join("");
}

// The press head carries the seven type wheels; its window shows the code they are set to.
function head(code) {
  const out = [];
  const x0 = HEAD_REST - 32;
  out.push(`<path class="iso-halo" d="${k.haloOf({ x: x0, y: -47, w: 32, d: 30, r: 2 }, 3, 0.1, P)}" style="filter:blur(3px)"/>`);
  out.push(S(slab(x0, -47, 32, 30, 1.5, 3, 4, 3, 0.5), { tone: "mid" }));
  out.push(D([x0 + 3, x0 + 29].flatMap((x) => [at([x, -44, 7]), at([x, -20, 7])]), { size: 0.4 }));
  const body = { x: x0 + 1, y: -45, w: 30, d: 27, r: 1.5 };
  out.push(S(k.slabOf(body, 7, 23, P, 3, 0.8), { tone: "mid", inner: L(k.sideSeam(body, 26, P, 3), { tone: "faint" }) }));
  out.push(S(slab(HEAD_REST - 0.6, -40, 0.8, 18, 0.3, 10, 14, 2), { tone: "hi", crease: "lo" }));
  out.push(S(k.cylinder(x0 + 9, -31.5, 4.5, 30, 3.5, P, 28), { tone: "mid" }));
  out.push(L(k.knurl(x0 + 9, -31.5, 4.5, 30, 33.5, 28, P), { tone: "lo" }));
  out.push(L(k.lineOnTop([x0 + 9, -31.5], [x0 + 13, -31.5], 33.5, P), { tone: "hi", free: "end" }));
  out.push(D([at([x0 + 22, -41, 30]), at([x0 + 27, -41, 30]), at([x0 + 22, -22, 30]), at([x0 + 27, -22, 30])], { size: 0.45 }));
  out.push(cells(x0 + 2.4, body.y + body.d, 12, 7, 3.4, 9, "wheel", code.split(""), 5.2));
  return out.join("");
}

function counterBox(local) {
  const box = { x: -150, y: -11, w: 22, d: 8, r: 1 };
  return [
    S(k.slabOf(box, 0, 11, P, 3, 0.5), { tone: "mid" }),
    D([at([box.x + 2, box.y + 4, 11]), at([box.x + box.w - 2, box.y + 4, 11])], { size: 0.4 }),
    cells(box.x + 3.2, box.y + box.d, 2.4, 3, 4.4, 6.4, "local", String(local).padStart(3, "0").split(""), 4.6),
  ].join("");
}

function holder() {
  return [
    S(slab(TAG_X - 3, -49, 6, 36, 1, 0, HOLDER_TOP, 3, 0.4), { tone: "mid" }),
    L(k.planOutline({ x: TAG_X - 0.9, y: -48, w: 1.8, d: 34, r: 0.6 }, HOLDER_TOP, P, 3), { tone: "lo" }),
    D([at([TAG_X, -48.2, HOLDER_TOP]), at([TAG_X, -13.8, HOLDER_TOP])], { size: 0.4 }),
  ].join("");
}

// One card (tag) standing in plane x, its code printed on the +x face. Built at slot 0 of the drawer.
function card(x, z, h, y0, y1, code, { lit = false, part, size = 3.2 } = {}) {
  return S(slab(x - 0.6, y0, 1.2, y1 - y0, 0.3, z, h, 2), { tone: "mid", crease: "lo", lit }) +
    textX(x + 0.6, y1 - 2.4, z + h - 4.6, code, size, "mid");
}

function trayBack() {
  const out = [];
  out.push(S(k.slabOf(TRAY, 0, FLOOR, P, 3, 0.4), { tone: "lo" }));
  out.push(S(slab(TRAY.x, TRAY.y, 2, TRAY.d, 0.5, FLOOR, WALL - FLOOR, 2, 0.3), { tone: "mid" }));
  out.push(S(slab(TRAY.x, TRAY.y, TRAY.w, 2, 0.5, FLOOR, WALL - FLOOR, 2, 0.3), { tone: "mid" }));
  out.push(D([at([TRAY.x + 1, TRAY.y + 4, WALL]), at([TRAY.x + 1, TRAY.y + TRAY.d - 4, WALL])], { size: 0.4 }));
  return out.join("");
}

function trayFront() {
  const wall = { x: TRAY.x, y: TRAY.y + TRAY.d - 2, w: TRAY.w, d: 2, r: 0.5 };
  const out = [S(k.slabOf(wall, FLOOR, WALL - FLOOR, P, 2, 0.3), { tone: "mid", inner: L(k.sideSeam(wall, 6, P, 2), { tone: "faint" }) })];
  const strip = { x: TRAY.x + 4, y: wall.y + 2, w: 96, d: 0.01, r: 0 };
  const tz = WALL - 1.2;
  out.push(L(Array.from({ length: 16 }, (_, i) => k.segment([SLOT0 + PITCH * i, strip.y, tz], [SLOT0 + PITCH * i, strip.y, tz - (i % 5 === 0 ? 3 : 1.8)], P)).join(""), { tone: "lo" }));
  out.push(L(k.segment([SLOT0, strip.y, tz], [SLOT0 + PITCH * 15, strip.y, tz], P), { tone: "lo" }));
  out.push(D([at([TRAY.x + 2, wall.y + 2, 4]), at([TRAY.x + 30, wall.y + 2, 4]), at([TRAY.x + 60, wall.y + 2, 4])], { size: 0.4 }));
  return out.join("");
}

function picker() {
  const x = SLOT0;
  return [
    S(slab(x - 3.5, -15, 7, 5, 1, WALL, 4, 3, 0.4), { tone: "mid" }),
    S(slab(x - 0.8, -20, 1.6, 6, 0.4, WALL + 2.6, 1.4, 2), { tone: "hi", lit: true }),
    D([at([x - 2, -11, WALL + 4]), at([x + 2, -11, WALL + 4])], { size: 0.4 }),
  ].join("");
}

// The card cabinet the drawer runs into: four small drawer fronts on its +x face.
function cabinet() {
  const out = [`<path class="iso-halo" d="${k.haloOf(CASE, 0, 1, P)}" style="filter:blur(3px)"/>`];
  out.push(S(k.slabOf(k.insetPlan(CASE, -1.2), 0, 3, P, 3, 0.4), { tone: "lo" }));
  out.push(S(k.slabOf(CASE, 3, CASE_H - 3, P, 3, 0.8), { tone: "mid", inner: L(k.sideSeam(CASE, 22, P, 3), { tone: "faint" }) }));
  out.push(S(k.slabOf(k.insetPlan(CASE, -1), CASE_H, 2.4, P, 3, 0.8), { tone: "mid" }));
  const fy = CASE.y + CASE.d;
  for (const [x0, x1] of [[26, 43.5], [44.5, 62]]) {
    for (const [z0, z1] of [[5, 22], [23.4, 40.4]]) {
      out.push(S(slab(x0, fy, x1 - x0, 1, 0.4, z0, z1 - z0, 2, 0.3), { tone: "mid" }));
      const c = (x0 + x1) / 2;
      out.push(L(rectY(c - 4.5, z1 - 6.5, c + 4.5, z1 - 2.5, fy + 1), { tone: "lo" }));
      out.push(S(slab(c - 4, fy + 1, 1.4, 1.2, 0.3, z0 + 5, 2, 2), { tone: "mid", crease: "none" }));
      out.push(S(slab(c + 2.6, fy + 1, 1.4, 1.2, 0.3, z0 + 5, 2, 2), { tone: "mid", crease: "none" }));
      out.push(S(slab(c - 4, fy + 2.2, 8, 1.2, 0.4, z0 + 4.8, 2.4, 2), { tone: "hi", crease: "lo" }));
    }
  }
  const fx = CASE.x + CASE.w;
  out.push(L(k.segment([fx, -31, 3], [fx, -31, CASE_H], P), { tone: "faint" }));
  [30, 26, 22].forEach((z) => out.push(L(rectX(-52, z, -38, z + 1.6, fx), { tone: "lo" })));
  out.push(D([[CASE.x + 3, CASE.y + 3], [CASE.x + 3, CASE.y + CASE.d - 3], [fx - 3, CASE.y + 3], [fx - 3, CASE.y + CASE.d - 3]].map(([x, y]) => at([x, y, CASE_H + 2.4])), { size: 0.45 }));
  return out.join("");
}

function rackBase() {
  const out = [`<path class="iso-halo" d="${k.haloOf(RACK, 0, 1, P)}" style="filter:blur(3px)"/>`];
  out.push(S(k.slabOf(RACK, 0, RACK_H, P, 4, 0.6), { tone: "mid", inner: L(k.sideSeam(RACK, 2, P, 4), { tone: "faint" }) }));
  for (let i = 0; i < M.RACK; i++) out.push(L(k.planOutline({ x: RACK0 + RACK_PITCH * i - 1, y: 5.4, w: 2, d: 19.2, r: 0.6 }, RACK_H, P, 3), { tone: "lo" }));
  out.push(D(k.corners(RACK, 2.6).map(([x, y]) => at([x, y, RACK_H])), { size: 0.45 }));
  return out.join("");
}

// ---- assemble at the model's warm state ----
const sys = M.warm(M.createSystem());
const rowsNewestFirst = [...sys.rows].reverse();
const code = M.base62(M.currentId(sys));
const pct = Math.round(M.hitRate(sys) * 100);
const fmt = (n) => n.toLocaleString("en-US");
const readout = `${fmt(M.currentId(sys))} → ${code} · ${pct}% hits`;

const cardsSvg = Array.from({ length: CARDS }, (_, i) =>
  `<g data-card="${i}">${card(SLOT0 + PITCH * i, FLOOR, CARD_H, LANE[0], LANE[1], M.base62(rowsNewestFirst[i] ?? 0))}</g>`,
).join("");
const rackTag = (i, id) =>
  `<g data-rack="${i}" style="opacity:${id == null ? 0 : 1}">${card(RACK0, RACK_H, TAG_H, RACK_Y[0], RACK_Y[1], id == null ? "" : M.base62(id), { size: 2.8 })}</g>`;
const flyFrom = [TAG_X - SLOT0, 0, HOLDER_TOP - FLOOR];

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "A ticket-stamping machine for a URL shortener. A Redis counter box hands out batches of a thousand ids; a press with seven type wheels stamps each id as a seven-character base62 code on a tag; tags file in id order into a long card drawer that runs into a cabinet, the URL table; a small rack in front holds the five most recently used tags, the cache. A read lifts the tag from the rack on a hit, or from the drawer on a miss and copies it into the rack.",
  body: [
    plate(),
    redis(sys.redis),
    `<g data-part="button">${button()}</g>`,
    rails(),
    `<g data-part="head">${head(code)}</g>`,
    counterBox(sys.local - 1),
    holder(),
    `<g data-part="tag">${card(TAG_X, HOLDER_TOP, CARD_H, LANE[0], LANE[1], "")}</g>`,
    trayBack(),
    `<g data-part="fly" style="opacity:0">${card(SLOT0, FLOOR, CARD_H, LANE[0], LANE[1], "", { lit: true })}</g>`,
    `<g data-part="stack">${cardsSvg}</g>`,
    trayFront(),
    `<g data-part="picker">${picker()}</g>`,
    cabinet(),
    rackBase(),
    `<g data-part="rack">${Array.from({ length: M.RACK + 1 }, (_, i) => rackTag(i, sys.rack[i])).join("")}</g>`,
  ],
});

// Screen x of the tray's back wall, as a fraction of the drawing: clicks left of it stamp a new URL.
const pressEdge = (at([TRAY.x, LANE[1], WALL])[0] - 0) / WIDTH;

const modelSrc = readFileSync(join(HERE, "model.mjs"), "utf8").replace(/^export /gm, "");
const live = `
${modelSrc}
const P = ${JSON.stringify(P)};
const C = ${JSON.stringify({ STROKE, PITCH, SLOT0, LIFT_CARD, LIFT_FLY, LIFT_RACK, RACK0, RACK_PITCH, flyFrom, pressEdge, CARDS })};
const sys = warm(createSystem());
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const $ = (s) => svg.querySelector(s);
const $$ = (s) => [...svg.querySelectorAll(s)];
const readout = document.querySelector("[data-readout]");
const live = document.querySelector("[data-live]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const el = { button: $('[data-part="button"]'), head: $('[data-part="head"]'), tag: $('[data-part="tag"]'), fly: $('[data-part="fly"]'), stack: $('[data-part="stack"]'), picker: $('[data-part="picker"]'), rack: $('[data-part="rack"]') };
const batchCells = $$("[data-batch]"), localCells = $$("[data-local]"), wheelCells = $$("[data-wheel]");
const cards = $$("[data-card]");
const solid = (g) => g.querySelector(".iso-solid");
const label = (g) => g.querySelector("text");
const setLit = (g, on) => on ? solid(g).setAttribute("data-lit", "") : solid(g).removeAttribute("data-lit");
const move = (g, x, y, z) => g.setAttribute("transform", translateAlong(P, [x, y, z]));
const fmt = (n) => n.toLocaleString("en-US");
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const lerp = (a, b, t) => a + (b - a) * t;

// Rack tags: slot i holds sys.rack[i]; one spare element for the tag that is evicted or arriving.
const tags = $$("[data-rack]").map((g, i) => ({ g, id: sys.rack[i] ?? null, x: i, z: 0, op: sys.rack[i] == null ? 0 : 1 }));
let state = { id: currentId(sys), code: base62(currentId(sys)), picker: 4, head: 0, button: 0, shift: 0 };

function setDigits(cellsList, str) { cellsList.forEach((t, i) => { if (t.textContent !== str[i]) t.textContent = str[i]; }); }
function say() {
  const text = fmt(state.id) + " → " + state.code + " · " + Math.round(hitRate(sys) * 100) + "% hits";
  if (readout.textContent !== text) readout.textContent = text;
}
function draw() {
  move(el.head, state.head * C.STROKE, 0, 0);
  move(el.button, 0, 0, -1.6 * state.button);
  move(el.stack, state.shift * C.PITCH, 0, 0);
  move(el.picker, state.picker * C.PITCH, 0, 0);
  const order = [...tags].sort((a, b) => a.x - b.x);
  for (const t of tags) { move(t.g, t.x * C.RACK_PITCH, 0, t.z); t.g.style.opacity = t.op.toFixed(3); }
  if (order.some((t, i) => el.rack.children[i] !== t.g)) order.forEach((t) => el.rack.appendChild(t.g));
  say();
}

// ---- actions as timelines of eased steps ----
const queue = [];
let steps = [], stepAt = 0;
const step = (dur, fn, done) => ({ dur, fn: fn || (() => {}), done: done || (() => {}) });
const announce = (text) => { live.textContent = text; };

function postSteps() {
  const ev = post(sys);
  const out = [];
  if (ev.incr) {
    out.push(step(0.25, (t) => { state.button = t; }, () => { setLit(el.button, true); setDigits(batchCells, String(ev.batch).padStart(7, "0")); }));
    out.push(step(0.35, (t) => { state.button = 1 - t; }, () => setLit(el.button, false)));
  }
  out.push(step(0.2, null, () => {
    announce("POST: id " + fmt(ev.id) + " stamped " + ev.code + (ev.incr ? ", new batch from Redis" : ""));
    state.id = ev.id; state.code = ev.code;
    setDigits(localCells, String(ev.id % BATCH).padStart(3, "0"));
    setDigits(wheelCells, ev.code);
  }));
  out.push(step(0.4, (t) => { state.head = t; }, () => { label(el.tag).textContent = ev.code; setLit(el.tag, true); }));
  out.push(step(0.35, (t) => { state.head = 1 - t; }));
  out.push(step(0.6, (t) => { state.shift = t; }, () => {
    state.shift = 0;
    for (let i = C.CARDS - 1; i > 0; i--) label(cards[i]).textContent = label(cards[i - 1]).textContent;
    label(cards[0]).textContent = ev.code; cards[0].style.opacity = 0;
    el.fly.style.opacity = 1; label(el.fly).textContent = ev.code; el.tag.style.opacity = 0;
  }));
  const [fx, , fz] = C.flyFrom;
  out.push(step(0.45, (t) => move(el.fly, fx, 0, fz + C.LIFT_FLY * t)));
  out.push(step(0.6, (t) => move(el.fly, fx * (1 - t), 0, fz * (1 - t) + C.LIFT_FLY)));
  out.push(step(0.5, (t) => move(el.fly, 0, 0, C.LIFT_FLY * (1 - t)), () => {
    cards[0].style.opacity = 1; el.fly.style.opacity = 0;
    label(el.tag).textContent = ""; setLit(el.tag, false);
  }));
  out.push(step(0.35, (t) => { el.tag.style.opacity = t; }));
  out.push(step(0.5));
  return out;
}

function getSteps(forced) {
  const ev = get(sys, forced);
  const out = [];
  state.id = ev.id; state.code = ev.code;
  if (ev.hit) {
    const t = tags.find((t) => t.id === ev.id && t.op > 0.5);
    const others = tags.filter((o) => o !== t && o.op > 0.5 && o.x < t.x);
    out.push(step(0.45, (u) => { t.z = C.LIFT_RACK * u; }, () => { setLit(t.g, true); announce("GET " + ev.code + ": cache hit"); }));
    const from = t.x, base = others.map((o) => o.x);
    out.push(step(from ? 0.6 : 0.25, (u) => { t.x = from * (1 - u); others.forEach((o, i) => { o.x = base[i] + u; }); }));
    out.push(step(0.4, (u) => { t.z = C.LIFT_RACK * (1 - u); }, () => setLit(t.g, false)));
  } else {
    const row = ev.row >= 0 ? sys.rows.length - 1 - ev.row : 0;
    const g = cards[row];
    const p0 = state.picker;
    out.push(step(0.6, (u) => { state.picker = lerp(p0, row, u); }, () => announce("GET " + ev.code + ": cache miss, read from the table")));
    out.push(step(0.4, (u) => move(g, 0, 0, C.LIFT_CARD * u), () => setLit(g, true)));
    const gone = tags.find((t) => t.id === ev.evicted && t.op > 0.5);
    const spare = tags.find((t) => t.op < 0.5);
    const stay = tags.filter((t) => t !== gone && t !== spare && t.op > 0.5);
    const base = stay.map((t) => t.x);
    out.push(step(0.3, null, () => { spare.id = ev.id; spare.x = 0; spare.z = C.LIFT_RACK; label(spare.g).textContent = ev.code; setLit(spare.g, true); }));
    out.push(step(0.6, (u) => {
      spare.op = u;
      if (gone) { gone.z = C.LIFT_RACK * u; gone.op = 1 - u; }
      stay.forEach((t, i) => { t.x = base[i] + u; });
    }, () => { if (gone) { gone.id = null; gone.x = 0; gone.z = 0; } }));
    out.push(step(0.45, (u) => { spare.z = C.LIFT_RACK * (1 - u); move(g, 0, 0, C.LIFT_CARD * (1 - u)); }, () => { setLit(spare.g, false); setLit(g, false); }));
  }
  out.push(step(0.6));
  return out;
}

// ---- loop, tour, input ----
let frame = 0, last = 0, visible = false, touring = !still.matches, tourAt = 0, tourWait = 1.4, idleTimer = 0;
function next() {
  if (!queue.length && touring) queue.push(CYCLE[tourAt++ % CYCLE.length]);
  const kind = queue.shift();
  if (!kind) return false;
  steps = kind === "post" ? postSteps() : getSteps(); stepAt = 0;
  return true;
}
function advance(dt) {
  while (true) {
    if (!steps.length) { if (tourWait > 0 && !queue.length) { tourWait -= dt; return; } if (!next()) return; }
    const s = steps[0];
    stepAt += still.matches ? s.dur + 1 : dt;
    s.fn(ease(Math.min(1, s.dur ? stepAt / s.dur : 1)));
    if (stepAt < s.dur) return;
    s.done(); dt = stepAt - s.dur; stepAt = 0; steps.shift();
    if (!steps.length) tourWait = still.matches ? 0 : 0.3;
    if (still.matches) dt = 0;
  }
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  advance(dt);
  draw();
  const busy = steps.length || queue.length || touring;
  frame = visible && busy ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
function act(kind) {
  touring = false;
  if (queue.length < 2) queue.push(kind);
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { touring = !still.matches; tourWait = 0; run(); }, 3600);
  run();
}
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
stage.addEventListener("pointerenter", () => { if (touring) { touring = false; clearTimeout(idleTimer); idleTimer = setTimeout(() => { touring = !still.matches; run(); }, 3600); } });
stage.addEventListener("click", (event) => {
  const box = svg.getBoundingClientRect();
  act((event.clientX - box.left) / box.width < C.pressEdge ? "post" : "get");
});
stage.addEventListener("keydown", (event) => {
  let kind = null;
  if (event.key === "Enter" || event.key === " " || event.key === "ArrowRight") kind = "get";
  if (event.key === "p" || event.key === "P" || event.key === "ArrowLeft") kind = "post";
  if (!kind) return;
  event.preventDefault();
  act(kind);
});
stage.addEventListener("focus", () => announce("Rack holds " + sys.rack.length + " tags; " + Math.round(hitRate(sys) * 100) + "% of reads hit it."));
draw();
`;

const body =
  `<style>.iso-page{margin:12px auto 20px}.iso-figure{margin:0}.iso-stage{cursor:pointer;touch-action:pan-y}.iso-stage:focus-visible{outline:1px solid var(--anatomy-muted);outline-offset:6px}.bl-cell{fill:var(--anatomy-shade-0)}.bl-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}</style>` +
  k.plateHtml({
    fig: "Fig 1",
    title: "URL shortener",
    hint: "Tap: GET · tap the press: POST",
    readout,
    keys: [
      { mark: "lit", label: "The tag being stamped or read" },
      { mark: "raised", label: "Tags: one row each, code → long URL" },
    ],
    caption:
      "The write server takes ids from Redis a thousand at a time (INCR), stamps each one as a 7-character base62 code, and files it at the end of the table, since ids only grow. Reads try a 5-slot LRU rack first and fall through to the table on a miss, then copy the tag in; the hit rate is from this tour, five reads per write, with popularity falling off as 1/rank.",
    body: `<div class="iso-stage" tabindex="0" role="group" aria-label="URL shortener machine. Enter, Space or Right arrow sends a GET for a popular link; P or Left arrow shortens a new URL.">${svg}</div><span class="bl-sr" aria-live="polite" data-live></span>`,
  });

writeFileSync(join(HERE, "..", "bitly.html"), k.pageHtml({ title: "URL shortener", theme: "dark", body, script: kitScript() + live }));
console.log("wrote anatomy/bitly.html");
