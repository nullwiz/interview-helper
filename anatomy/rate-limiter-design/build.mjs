import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";
import { CAP, RATES, refill, take, check } from "./model.mjs";

check();
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "rate-limiter-design.html");

const WIDTH = 600;
const HEIGHT = 430;
const AZ = 58;

const PLATE = { x: -124, y: -42, w: 248, d: 92, r: 8 };
const PLATE_H = 12;
const FOOT_H = 5;
const TY = 10; // track centre line (y)
const GX = -44; // gate station (x)
const BX = 4; // barrier boom (x)
const START = -98;
const END = 98;
const SPACING = 32;

const BR = 5; // token ball radius
const PIN_Z = 42; // jaws top / gate pin top
const SLOT0 = PIN_Z + BR; // bottom ball centre
const COL_TOP = 104;
const SPOUT_Z = COL_TOP - BR;
const SEAT_Z = 17; // ball centre when seated in a cup
const DIAL = [GX - 5, 7];
const DIAL_R = 8;
const HOUSE_TOP = 132;
const KNOB = [GX + 9, 15];
const PIVOT = [GX + 16.8, TY + 1, 38];
const LEVER_LEN = 15;
const HUB = [BX, TY - 14, 16];
const BOOM_LEN = 38;

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [GX - 26, -12, HOUSE_TOP + 3], [GX + 26, -6, HOUSE_TOP + 3]],
  WIDTH,
  HEIGHT,
  { pad: 26, azimuth: AZ },
);
const KPX = k.cameraOf(P).k;

const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (pts, style) => k.dotsSvg(pts, style);
const byDepth = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const slab = (x, y, w, d, z, h, r = 1, bevel = 0.5, steps = 3) => k.slabOf({ x, y, w, d, r }, z, h, P, steps, bevel);

// An oriented box (o corner, u v w edges), painted like a kit solid. Used for the lever and the boom, which rotate.
function boxSvg(K, P, o, u, v, w, tone, lit) {
  const add = (...vs) => vs.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const { sinA, cosA, sinE, cosE } = K.cameraOf(P);
  const V = [cosA * cosE, sinA * cosE, sinE];
  const Lt = [-sinA, cosA, 0];
  const pt = (a, b, c) => K.iso(add(o, mul(u, a), mul(v, b), mul(w, c)), P);
  const f = (p) => p.map((q) => q[0].toFixed(2) + " " + q[1].toFixed(2));
  const faces = [];
  const axes = [[u, v, w], [v, w, u], [w, u, v]];
  axes.forEach(([n0, a, b], i) => {
    for (const side of [0, 1]) {
      let n = cross(a, b);
      const len = Math.hypot(...n);
      n = mul(n, (dot(n, n0) > 0 ? 1 : -1) * (side ? 1 : -1) / len);
      if (dot(n, V) <= 1e-6) continue;
      const c = (s, t) => (i === 0 ? pt(side, s, t) : i === 1 ? pt(t, side, s) : pt(s, t, side));
      const quad = [c(0, 0), c(1, 0), c(1, 1), c(0, 1)];
      const shade = Math.min(3, Math.max(0, Math.floor(((dot(n, Lt) + 1) / 2) * 4)));
      const cls = n[2] > 0.6 ? 'class="iso-top"' : `class="iso-shade" data-shade="${shade}"`;
      faces.push(`<path ${cls} d="M${f(quad).join("L")}Z"/>`);
    }
  });
  const all = [];
  for (const a of [0, 1]) for (const b of [0, 1]) for (const c of [0, 1]) all.push(pt(a, b, c));
  all.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const half = (list) => {
    const h = [];
    for (const p of list) {
      while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  const hull = [...half(all), ...half([...all].reverse())];
  const d = "M" + f(hull).join("L") + "Z";
  return `<g class="iso-solid"${lit ? " data-lit" : ""}><path class="iso-fill" d="${d}"/>${faces.join("")}<path class="iso-line iso-edge" data-tone="${tone}" d="${d}"/></g>`;
}

function leverSvg(K, P, pull) {
  const th = (20 + pull * 62) * Math.PI / 180;
  const dir = [0, Math.sin(th), Math.cos(th)];
  const side = [0, Math.cos(th), -Math.sin(th)];
  const o = [PIVOT[0] - 1, PIVOT[1] - side[1] * 0.9, PIVOT[2] - side[2] * 0.9];
  const tip = K.iso([PIVOT[0], PIVOT[1] + dir[1] * LEVER_LEN, PIVOT[2] + dir[2] * LEVER_LEN], P);
  const hub = K.iso(PIVOT, P);
  const r = 2.3 * K.cameraOf(P).k;
  return boxSvg(K, P, o, [2, 0, 0], [0, dir[1] * LEVER_LEN, dir[2] * LEVER_LEN], [0, side[1] * 1.8, side[2] * 1.8], "lit", true) +
    `<circle cx="${hub[0].toFixed(2)}" cy="${hub[1].toFixed(2)}" r="${(0.6 * K.cameraOf(P).k).toFixed(2)}" style="fill:var(--anatomy-hi)"/>` +
    `<circle cx="${tip[0].toFixed(2)}" cy="${tip[1].toFixed(2)}" r="${r.toFixed(2)}" style="fill:var(--anatomy-lit-top);stroke:var(--anatomy-lit);stroke-width:.6"/>`;
}

function boomSvg(K, P, lift) {
  const ph = lift * 84 * Math.PI / 180;
  const dir = [0, Math.cos(ph), Math.sin(ph)];
  const up = [0, -Math.sin(ph), Math.cos(ph)];
  const o = [HUB[0] - 1.2, HUB[1] - up[1] * 1.2, HUB[2] - up[2] * 1.2];
  return boxSvg(K, P, o, [2.4, 0, 0], [0, dir[1] * BOOM_LEN, dir[2] * BOOM_LEN], [0, up[1] * 2.4, up[2] * 2.4], "hi", false);
}

function ballSvg(r) {
  const n = (v) => v.toFixed(2);
  return `<circle r="${n(r)}" style="fill:var(--anatomy-shade-0)"/>` +
    `<circle cx="${n(-r * 0.16)}" cy="${n(-r * 0.18)}" r="${n(r * 0.8)}" style="fill:var(--anatomy-shade-3)"/>` +
    `<circle cx="${n(-r * 0.26)}" cy="${n(-r * 0.3)}" r="${n(r * 0.52)}" style="fill:var(--anatomy-lit-top)"/>` +
    `<circle cx="${n(-r * 0.36)}" cy="${n(-r * 0.42)}" r="${n(r * 0.16)}" style="fill:var(--anatomy-hi);opacity:.55"/>` +
    `<circle r="${n(r)}" style="fill:none;stroke:var(--anatomy-hi);stroke-width:.6"/>`;
}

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
  // ruler strip along the front edge
  const strip = { x: -100, y: 38, w: 150, d: 6, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 4, 5, strip.y + 0.8, 0.6, [1.8, 3.4], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + 3, 0.6]), at([strip.x + strip.w - 2, strip.y + 3, 0.6])], { size: 0.45 }));
  // label plate
  const lab = { x: 66, y: 30, w: 38, d: 13, r: 1.5 };
  out.push(S(k.slabOf(lab, 0, 0.8, P, 4), { tone: "lo" }));
  out.push(L(k.planOutline(k.insetPlan(lab, 1.6), 0.8, P), { tone: "faint" }));
  [[26, 33.6], [20, 36.6], [14, 39.6]].forEach(([len, y]) => out.push(L(k.lineOnTop([lab.x + 4, y], [lab.x + 4 + len, y], 0.8, P), { tone: "lo", free: true })));
  out.push(D([at([lab.x + lab.w - 3, lab.y + 3, 0.8]), at([lab.x + lab.w - 3, lab.y + lab.d - 3, 0.8])], { size: 0.45 }));
  return out.join("");
}

function gantry() {
  const out = [];
  for (const x of [GX - 26, GX + 20]) {
    out.push(S(slab(x - 2, -14, 10, 10, 0, 3, 1.5, 0.5), { tone: "lo" }));
    out.push(D([[x - 0.4, -12.4], [x + 6.4, -12.4], [x - 0.4, -5.6], [x + 6.4, -5.6]].map(([a, b]) => at([a, b, 3])), { size: 0.42 }));
    out.push(S(slab(x, -12, 6, 6, 3, 121, 1, 0.5), { tone: "mid", inner: L(k.sideSeam({ x, y: -12, w: 6, d: 6, r: 1 }, 70, P, 3), { tone: "faint" }) }));
  }
  out.push(S(slab(GX - 20, -12, 40, 6, 34, 8, 1, 0.5), { tone: "mid" }));
  out.push(S(slab(GX - 26, -12, 52, 6, 124, 8, 1, 0.6), { tone: "mid" }));
  out.push(D([GX - 23, GX + 23].map((x) => at([x, -9, 132])), { size: 0.45 }));
  return out.join("");
}

function rails() {
  const out = [];
  for (const y of [TY - 9, TY + 5]) {
    out.push(S(slab(-120, y, 240, 4, 0, 3, 1, 0.4), { tone: "mid" }));
    out.push(D([-114, -60, 0, 60, 114].map((x) => at([x, y + 2, 3])), { size: 0.4 }));
  }
  for (const x of [-124 + 4, 115]) {
    out.push(S(slab(x, TY - 13, 5, 26, 0, 7, 1.2, 0.5), { tone: "mid" }));
    out.push(D([at([x + 2.5, TY - 9, 7]), at([x + 2.5, TY + 9, 7])], { size: 0.45 }));
  }
  return out.join("");
}

function boomPost() {
  const out = [];
  out.push(S(k.cylinder(HUB[0], HUB[1] - 2, 5, 0, 2, P, 28), { tone: "lo" }));
  out.push(S(k.cylinder(HUB[0], HUB[1] - 2, 3, 2, HUB[2] + 1.5 - 2, P, 24), { tone: "mid", crease: "none" }));
  out.push(L(k.sideArc(HUB[0], HUB[1] - 2, 3, 8, P, 16), { tone: "faint" }));
  out.push(S(k.cylinder(HUB[0], HUB[1] - 2, 3.6, HUB[2] + 1.5, 1.4, P, 24), { tone: "mid" }));
  return out.join("");
}

function restPost() {
  const y = HUB[1] + BOOM_LEN - 2;
  return S(k.cylinder(BX, y, 3.6, 0, 1.6, P, 24), { tone: "lo" }) +
    S(k.cylinder(BX, y, 1.6, 1.6, HUB[2] - 1.2 - 1.6 - 1, P, 16), { tone: "mid", crease: "none" }) +
    S(slab(BX - 2.6, y - 1.6, 5.2, 3.2, HUB[2] - 2.2, 1, 0.6, 0.3), { tone: "mid" });
}

function carriage() {
  const out = [`<path class="iso-halo" d="${k.haloOf({ x: -11, y: TY - 10, w: 22, d: 20, r: 3 }, 3, 0.1, P)}" style="filter:blur(4px)"/>`];
  for (const [x, y] of [[-11, TY - 10], [5, TY - 10], [-11, TY + 4], [5, TY + 4]]) out.push(S(slab(x, y, 6, 6, 3, 2, 1, 0.3), { tone: "lo" }));
  const body = { x: -13, y: TY - 12, w: 26, d: 24, r: 3 };
  out.push(S(k.slabOf(body, 5, 5, P, 5, 0.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(body, 2.4), 10, P, 5), { tone: "faint" }));
  out.push(D([[-10, TY - 9], [10, TY - 9], [-10, TY + 9], [10, TY + 9]].map(([x, y]) => at([x, y, 10])), { size: 0.42 }));
  for (const x of [-15, 13]) out.push(S(slab(x, TY - 6, 2, 12, 6, 3, 0.8, 0.3), { tone: "mid" }));
  out.push(S(k.cylinder(0, TY, 6, 10, 5, P, 32, 0.5), { tone: "hi", crease: "lo" }));
  out.push(`<path class="iso-shade" data-shade="0" d="${k.ring(0, TY, 4.2, 15, P, 32)}"/>`);
  out.push(L(k.ring(0, TY, 4.2, 15, P, 32), { tone: "lo" }));
  return out.join("");
}

function jaw(x0) {
  const plan = { x: x0, y: -6, w: 8.5, d: 24, r: 1 };
  return S(k.slabOf(plan, 34, 8, P, 3, 0.5), { tone: "mid", inner: L(k.sideSeam(plan, 38, P, 3), { tone: "faint" }) }) +
    D([[x0 + 4.25, -3], [x0 + 4.25, 15]].map(([x, y]) => at([x, y, 42])), { size: 0.45 });
}

function spine() {
  const out = [S(slab(GX - 7, 2, 19, 3, 42, COL_TOP - 42, 0.8, 0.4), { tone: "mid" })];
  // capacity scale: a rule down the front edge, one major tick per token slot, minor between
  out.push(L(k.rise([GX + 12, 5], 42, COL_TOP, P), { tone: "lo" }));
  for (let i = 0; i <= CAP * 2; i++) {
    const z = SLOT0 - BR + i * BR;
    const major = i % 2 === 1;
    out.push(L(k.segment([GX + 12, 5, z], [GX + (major ? 8.4 : 9.8), 5, z], P), { tone: major ? "mid" : "lo" }));
  }
  return out.join("");
}

function rods() {
  return byDepth([[GX - 5.2, TY + 3.8], [GX + 5.2, TY + 3.8]])
    .map(([x, y]) => S(k.cylinder(x, y, 1, PIN_Z, COL_TOP - PIN_Z, P, 16), { tone: "mid", crease: "none" }))
    .join("");
}

function housing() {
  const out = [];
  const plan = { x: GX - 16, y: -6, w: 32, d: 28, r: 2 };
  out.push(S(k.cylinder(GX, TY, 4.6, COL_TOP, 108 - COL_TOP, P, 28), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(GX, TY, 6.4, 108, 2, P, 28), { tone: "mid" }));
  out.push(S(k.cylinder(GX, TY, 5.4, 110, 2, P, 28), { tone: "mid", crease: "none" }));
  out.push(S(k.slabOf(plan, 112, HOUSE_TOP - 112, P, 4, 0.8), { tone: "mid", inner: L(k.sideSeam(plan, 118, P, 4), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(plan, 2.4), HOUSE_TOP, P, 4), { tone: "faint" }));
  out.push(D(k.corners(plan, 3.6).map(([x, y]) => at([x, y, HOUSE_TOP])), { size: 0.45 }));
  // refill dial: the needle is the fractional token
  const [x, y] = DIAL;
  out.push(S(k.cylinder(x, y, DIAL_R, HOUSE_TOP, 2.6, P, 48, 0.5), { tone: "hi", crease: "lo" }));
  out.push(L(k.ring(x, y, DIAL_R - 1.6, HOUSE_TOP + 2.6, P, 48), { tone: "lo" }));
  const t = k.radialTicks(x, y, DIAL_R - 1.6, 20, 5, HOUSE_TOP + 2.6, [0.9, 1.7], P);
  out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
  out.push(L(k.ring(x, y, 0.9, HOUSE_TOP + 2.6, P, 12), { tone: "mid" }));
  // rate knob
  const [kx, ky] = KNOB;
  out.push(S(k.cylinder(kx, ky, 3.6, HOUSE_TOP, 3.4, P, 28), { tone: "mid" }));
  out.push(L(k.knurl(kx, ky, 3.6, HOUSE_TOP, HOUSE_TOP + 3.4, 24, P), { tone: "lo" }));
  const marks = RATES.map((_, i) => {
    const a = (-60 + i * 40) * Math.PI / 180;
    return [kx + Math.sin(a) * 5.2, ky - Math.cos(a) * 5.2];
  });
  out.push(D(marks.map(([a, b]) => at([a, b, HOUSE_TOP])), { size: 0.45, tone: "mid" }));
  return out.join("");
}

const dialNeedle = (K, P, frac) => {
  const a = frac * Math.PI * 2;
  return K.lineOnTop([DIAL[0], DIAL[1]], [DIAL[0] + Math.sin(a) * (DIAL_R - 2.4), DIAL[1] - Math.cos(a) * (DIAL_R - 2.4)], HOUSE_TOP + 2.8, P);
};
const knobPointer = (K, P, i) => {
  const a = (-60 + i * 40) * Math.PI / 180;
  return K.lineOnTop([KNOB[0], KNOB[1]], [KNOB[0] + Math.sin(a) * 3.2, KNOB[1] - Math.cos(a) * 3.2], HOUSE_TOP + 3.4, P);
};

function leverBracket() {
  return S(slab(GX + 14, TY - 3, 2, 8, 35, 6, 0.5, 0.3), { tone: "mid" });
}

const RATE0 = 1;
const body0 = [
  plate(),
  gantry(),
  boomPost(),
  rails(),
  `<g data-part="cars-back"></g>`,
  `<g data-part="boom">${boomSvg(k, P, 0)}</g>`,
  restPost(),
  `<g data-part="cars-front"></g>`,
  spine(),
  jaw(GX - 14),
  `<g data-part="drop"></g>`,
  `<g data-part="pin" transform="translate(0 0)">${S(slab(GX - 5.5, TY - 1.5, 11, 3, PIN_Z - 2, 2, 0.6, 0.3), { tone: "hi", crease: "lo" })}</g>`,
  jaw(GX + 5.5),
  k.faceTextSvg(k.topMatrix([GX + 9.75, 3], PIN_Z, P, "y"), "EVAL", { size: 2.6, tone: "lo", anchor: "middle" }),
  leverBracket(),
  `<g data-part="lever">${leverSvg(k, P, 0)}</g>`,
  `<g data-part="stack"></g>`,
  rods(),
  housing(),
  `<path data-part="needle" class="iso-line" data-tone="hi" data-free="start" d="${dialNeedle(k, P, 0)}" style="stroke-width:1"/>`,
  `<path data-part="knob" class="iso-line" data-tone="hi" data-free="start" d="${knobPointer(k, P, RATE0)}"/>`,
];

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label: "A token-bucket hopper on a bench. A dispenser on a gantry drips steel balls (tokens) into a vertical magazine at the refill rate, up to six. Carriages (requests) roll along rails to a gate under the magazine; one lever stroke both checks for a ball and drops it into the carriage, and the barrier lifts. With the magazine empty the stroke releases nothing, the barrier stays down and the carriage is turned away with a 429.",
  body: body0,
});

const live = `
const P = ${JSON.stringify(P)};
const K = { iso, cameraOf, lineOnTop };
const CAP = ${CAP}, RATES = ${JSON.stringify(RATES)};
const TY = ${TY}, GX = ${GX}, BX = ${BX}, START = ${START}, END = ${END}, SPACING = ${SPACING};
const BR = ${BR}, SLOT0 = ${SLOT0}, SPOUT_Z = ${SPOUT_Z}, SEAT_Z = ${SEAT_Z}, KPX = ${KPX};
const DIAL = ${JSON.stringify(DIAL)}, DIAL_R = ${DIAL_R}, HOUSE_TOP = ${HOUSE_TOP}, KNOB = ${JSON.stringify(KNOB)};
const PIVOT = ${JSON.stringify(PIVOT)}, LEVER_LEN = ${LEVER_LEN}, HUB = ${JSON.stringify(HUB)}, BOOM_LEN = ${BOOM_LEN};
const CAR = ${JSON.stringify(carriage())};
const BALL = ${JSON.stringify(ballSvg(BR * KPX))};
${refill.toString()}
${take.toString()}
${boxSvg.toString()}
${leverSvg.toString()}
${boomSvg.toString()}
const dialNeedle = ${dialNeedle.toString()};
const knobPointer = ${knobPointer.toString()};

const NS = "http://www.w3.org/2000/svg";
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const part = (n) => svg.querySelector('[data-part="' + n + '"]');
const carsBack = part("cars-back"), carsFront = part("cars-front"), stackG = part("stack"), dropG = part("drop");
const boomG = part("boom"), leverG = part("lever"), pinG = part("pin"), needle = part("needle"), knob = part("knob");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const pinPx = axisVector(P, [11, 0, 0]);

const mk = (html) => { const g = document.createElementNS(NS, "g"); g.innerHTML = html; return g; };
const place = (el, p) => { const [x, y] = iso(p, P); el.setAttribute("transform", "translate(" + x.toFixed(2) + " " + y.toFixed(2) + ")"); };

let now = 0;
let rateIdx = ${RATE0};
let bucket = { tokens: CAP, last: 0, rate: RATES[rateIdx], cap: CAP };
let ok = 0, no = 0, pending = 0, lastNote = "";
const col = []; // balls in the magazine: { el, z, v }
const cars = []; // { el, x, y, op, phase, t, allowed, ball }
const drops = []; // balls falling from the gate to a cup
let lever = 0, boom = 0, gateT = -1, gateAllowed = false;

function addBall(z) { const el = mk(BALL); stackG.appendChild(el); col.push({ el, z, v: 0 }); }
for (let i = 0; i < CAP; i++) addBall(SLOT0 + i * 2 * BR);

function request() {
  pending = Math.min(pending + 1, 24);
  if (still.matches) {
    // reduced motion: settle the whole stroke now, without advancing the bucket clock
    for (let i = cars.length - 1; i >= 0; i--) if (cars[i].phase === "go" || cars[i].phase === "away") { cars[i].el.remove(); cars.splice(i, 1); }
    let quiet = 0;
    for (let i = 0; i < 2000 && quiet < 60; i++) {
      step(1 / 60, false);
      quiet = pending === 0 && drops.length === 0 && gateT < 0 && !cars.some((c) => c.phase === "come" || c.phase === "gate") ? quiet + 1 : 0;
    }
    draw(refill(bucket, now));
  }
  run();
}

function decide(car) {
  const r = take(bucket, now);
  bucket = r.bucket;
  car.allowed = r.allowed;
  gateT = 0; gateAllowed = r.allowed;
  if (r.allowed) {
    ok++;
    const b = col.shift();
    dropG.appendChild(b.el);
    drops.push({ el: b.el, z: b.z, v: 0, car });
    lastNote = "";
  } else {
    no++;
    lastNote = " · retry " + r.retryAfter.toFixed(1) + "s";
  }
}

function step(dt, clock = true) {
  if (clock) now += dt;
  const shown = refill(bucket, now);
  // magazine: one ball per whole token, new ones drop from the spout
  const whole = Math.floor(shown.tokens + 1e-9);
  while (col.length < whole) addBall(SPOUT_Z);
  col.forEach((b, i) => {
    const target = SLOT0 + i * 2 * BR;
    if (b.z > target) { b.v += 900 * dt; b.z = Math.max(target, b.z - b.v * dt); } else b.v = 0;
    if (b.z === target) b.v = 0;
  });
  // carriages
  const line = cars.filter((c) => c.phase === "come" || c.phase === "gate");
  if (pending > 0 && (line.length === 0 || line[line.length - 1].x > START + SPACING)) {
    pending--;
    const el = mk(CAR);
    const c = { el, x: START, y: 0, op: 0, phase: "come", t: 0, allowed: false, ball: null };
    cars.push(c); line.push(c);
  }
  const gateBusy = cars.some((c) => c.phase === "gate");
  line.forEach((c, i) => {
    if (c.phase !== "come") return;
    const ahead = line[i - 1];
    const target = ahead ? Math.min(GX, ahead.x - SPACING) : GX;
    c.x = Math.min(target, c.x + 150 * dt);
    c.op = Math.min(1, c.op + dt * 4);
    if (c.x >= GX - 0.01 && !gateBusy && !ahead) { c.x = GX; c.phase = "gate"; c.t = 0; decide(c); }
  });
  for (const c of cars) {
    if (still.matches && (c.phase === "go" || c.phase === "away")) continue;
    c.t += dt;
    if (c.phase === "gate") {
      if (c.allowed ? c.ball && c.t > 0.12 : c.t > 0.5) { c.phase = c.allowed ? "go" : "away"; c.t = 0; }
    } else if (c.phase === "go") {
      c.x += 150 * dt;
      if (c.x > END - 20) c.op = Math.max(0, c.op - dt * 4);
    } else if (c.phase === "away") {
      c.y += 50 * dt;
      c.op = Math.max(0, c.op - dt * 2.6);
    }
  }
  // the ball the lever released falls into the waiting cup
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    if (gateT < 0.08) continue;
    d.v += 900 * dt; d.z = Math.max(SEAT_Z, d.z - d.v * dt);
    if (d.z === SEAT_Z) { d.car.ball = d.el; d.car.el.appendChild(d.el); place(d.el, [0, TY, SEAT_Z]); drops.splice(i, 1); }
  }
  for (let i = cars.length - 1; i >= 0; i--) if (cars[i].op <= 0 && cars[i].phase !== "come" && cars[i].t > 0.2) { cars[i].el.remove(); cars.splice(i, 1); }
  // lever stroke: down 0.12 s, hold, back 0.25 s
  if (gateT >= 0) { gateT += dt; lever = gateT < 0.12 ? gateT / 0.12 : gateT < 0.26 ? 1 : Math.max(0, 1 - (gateT - 0.26) / 0.25); if (gateT > 0.6) gateT = -1; }
  const open = cars.some((c) => (c.phase === "gate" && c.allowed) || (c.phase === "go" && c.x < BX + 20));
  boom += ((open ? 1 : 0) - boom) * (1 - Math.exp(-dt / 0.07));
  return shown;
}

function draw(shown) {
  for (const b of col) place(b.el, [GX, TY, b.z]);
  for (const d of drops) place(d.el, [GX, TY, d.z]);
  for (const c of cars) {
    const host = c.x > BX ? carsFront : carsBack;
    if (c.el.parentNode !== host) host.appendChild(c.el);
    c.el.setAttribute("transform", translateAlong(P, [c.x, c.y, 0]));
    c.el.style.opacity = c.op.toFixed(3);
  }
  const lv = lever;
  leverG.innerHTML = leverSvg(K, P, lv);
  const px = pinPx;
  pinG.setAttribute("transform", "translate(" + (px[0] * lv).toFixed(2) + " " + (px[1] * lv).toFixed(2) + ")");
  boomG.innerHTML = boomSvg(K, P, boom);
  const frac = shown.tokens >= CAP ? 0 : shown.tokens - Math.floor(shown.tokens);
  needle.setAttribute("d", dialNeedle(K, P, frac));
  knob.setAttribute("d", knobPointer(K, P, rateIdx));
  const text = "tokens " + shown.tokens.toFixed(1) + "/" + CAP + " · +" + bucket.rate + "/s · " + ok + " ok · " + no + " × 429" + lastNote;
  if (readout.textContent !== text) readout.textContent = text;
  stage.setAttribute("aria-valuenow", shown.tokens.toFixed(1));
  stage.setAttribute("aria-valuetext", text);
}

// idle tour: a burst that drains the bucket, a pause to refill, then a few spaced requests
const TOUR = [[0.6, 9], [13, 1], [15.5, 1], [18, 1], [20.5, 1]];
const PERIOD = 26;
let touring = !still.matches, tourClock = 0, tourIdx = 0, idleTimer = 0;
function tour(dt) {
  const before = tourClock;
  tourClock += dt;
  for (const [t, n] of TOUR) if (before < t && tourClock >= t) pending += n;
  if (tourClock >= PERIOD) tourClock = 0;
}

let frame = 0, last = 0, visible = false;
function tick(ts) {
  const dt = last ? Math.min((ts - last) / 1000, 1 / 20) : 1 / 60;
  last = ts;
  if (touring) tour(dt);
  draw(step(dt));
  frame = visible ? requestAnimationFrame(tick) : 0;
}
function run() { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } }
function touch() {
  touring = false;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { touring = !still.matches; tourClock = 0; run(); }, 8000);
  run();
}
new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
stage.addEventListener("click", () => { touch(); request(); });
stage.addEventListener("keydown", (e) => {
  if (e.key === " " || e.key === "Enter") { request(); }
  else if (e.key === "ArrowUp" || e.key === "ArrowRight") { bucket = refill(bucket, now); rateIdx = Math.min(RATES.length - 1, rateIdx + 1); bucket.rate = RATES[rateIdx]; }
  else if (e.key === "ArrowDown" || e.key === "ArrowLeft") { bucket = refill(bucket, now); rateIdx = Math.max(0, rateIdx - 1); bucket.rate = RATES[rateIdx]; }
  else return;
  e.preventDefault();
  touch();
});
draw(refill(bucket, now));
`;

const body = k.plateHtml({
  fig: "Fig 1",
  title: "Token bucket",
  hint: "Click: send a request · ↑↓ refill rate",
  readout: `tokens ${CAP.toFixed(1)}/${CAP} · +${RATES[RATE0]}/s · 0 ok · 0 × 429`,
  keys: [
    { mark: "lit", label: "The lever: one atomic Lua call that refills, checks and takes" },
    { mark: "raised", label: "Balls are tokens; carriages are requests" },
  ],
  caption:
    "A token bucket with capacity 6 refilling at 0.5 tokens/s (keys change it to 0.25, 1 or 2): the dial on the dispenser is the fractional token, tokens = min(6, tokens + elapsed × rate). Each request pulls the lever once, the Redis Lua script: refill, and if a whole token is there take it and pass, else 429 with Retry-After = (1 − tokens) / rate. A burst spends the stored six, then runs at the refill rate.",
  body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Token bucket rate limiter: space or enter sends a request, arrow keys change the refill rate" aria-valuemin="0" aria-valuemax="${CAP}" aria-valuenow="${CAP}">${svg}</div>`,
});

const html = k
  .pageHtml({ title: "Token bucket rate limiter", theme: "dark", body, script: kitScript() + live, width: 760 })
  .replace("margin:64px auto 96px", "margin:16px auto 24px");
writeFileSync(OUT, html);
console.log("wrote", OUT);
