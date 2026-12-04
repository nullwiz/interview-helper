import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "whatsapp.html");

const WIDTH = 640;
const HEIGHT = 360;

// World: x along the board, y toward the viewer, z up. Panel fronts face +y.
const PLATE = { x: -172, y: -70, w: 344, d: 122, r: 8 };
const PLATE_H = 10;
const FOOT_H = 5;

const PANELS = [-70, 70]; // chat servers S1, S2 (centre x)
const PANEL = (c) => ({ x: c - 30, y: -44, w: 60, d: 22, r: 2 });
const FRONT = -22; // panel front face y
const BODY_TOP = 70;
const CAP_TOP = 73;
const COLS = [-18, 0, 18];
const ROWS = [22, 42]; // jack heights
const LAMP_UP = 7.5;
const BUS_Y = -33;
const INS_TOP = 82;
const BAR_TOP = 87;
const HUB = { x: -13, y: -42, w: 26, d: 18, r: 2 };
const HUB_Z = [79, 96];

const STORE = { x: -26, y: -62, w: 52, d: 32, r: 2 };
const STORE_H = 40;
const TRAY = { x: -22, y: -58, w: 44, d: 24, r: 1.2 };
const TRAY_Z = 40;
const WALL_TOP = 48;
const CARD_Y = [-54, -49, -44, -39];
const CARD_X = [-15, 15];
const CARD_H = 13;

const DUCTS = [{ x: -40, y: -40, w: 14, d: 8, r: 1 }, { x: 26, y: -40, w: 14, d: 8, r: 1 }];
const DUCT_H = 9;

const ALICE = { x: -150, y: 10, w: 46, d: 30, r: 3 };
const BOB = { x: 104, y: 10, w: 46, d: 30, r: 3 };
const STATION_H = 9;
const PORT_A = [-122, 10, 5];
const PORT_B = [126, 10, 5];
const CRADLE = { x: 150, y: -18, w: 9, d: 7, r: 1.5 };
const CRADLE_H = 12;

// Plug local geometry: tip at y = 0 (the face it goes into), cord leaves the boot at y = PLUG_LEN.
const PLUG_LEN = 15.2;
const jackAt = (panel, col, row) => [PANELS[panel] + COLS[col], FRONT, ROWS[row]];
const ALICE_JACK = jackAt(0, 0, 0);
const BOB_JACKS = [jackAt(0, 2, 0), jackAt(1, 1, 0)];
const BOB_PARK = [CRADLE.x + CRADLE.w / 2, CRADLE.y + CRADLE.d, 7];

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [0, BUS_Y, HUB_Z[1]], [-92, BUS_Y, BAR_TOP + 2], [92, BUS_Y, BAR_TOP + 2]],
  WIDTH,
  HEIGHT,
  { pad: 26, azimuth: 58 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
// A box standing on a vertical face y = fy, sticking out toward +y.
const onFace = (x0, x1, fy, out, z0, z1, r = 0.6) => k.slabOf({ x: x0, y: fy, w: x1 - x0, d: out, r }, z0, z1 - z0, P, 2);
const faceRect = (x0, x1, fy, z0, z1) => k.pathOf([[x0, fy, z0], [x1, fy, z0], [x1, fy, z1], [x0, fy, z1]].map(at), true);
const sideRect = (fx, y0, y1, z0, z1) => k.pathOf([[fx, y0, z0], [fx, y1, z0], [fx, y1, z1], [fx, y0, z1]].map(at), true);

function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 22))) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid", inner: L(k.sideSeam(PLATE, -4, P), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // ruler strip along the front edge
  const strip = { x: -96, y: PLATE.y + PLATE.d - 13, w: 192, d: 6, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 4, 5, strip.y + 0.6, 0.6, [1.8, 3.4], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + 3, 0.6]), at([strip.x + strip.w - 2, strip.y + 3, 0.6])], { size: 0.45 }));
  // label plate between the stations
  const label = { x: -22, y: 16, w: 44, d: 14, r: 1.2 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 4), { tone: "faint" }));
  out.push(L([30, 22, 14].map((w, i) => k.lineOnTop([label.x + 5, label.y + 4.2 + i * 2.8], [label.x + 5 + w, label.y + 4.2 + i * 2.8], 0.8, P)).join(""), { tone: "lo", free: true }));
  out.push(D([at([label.x + label.w - 3.2, label.y + 3.2, 0.8]), at([label.x + label.w - 3.2, label.y + label.d - 3.2, 0.8])], { size: 0.45 }));
  return out.join("");
}

function lamp(x, fy, z, part, lit = false) {
  const body = S(onFace(x - 2.6, x + 2.6, fy, 2.4, z - 1.8, z + 1.8, 0.8), { tone: "lo", crease: "lo", lit });
  return `<g data-part="${part}">${body}</g>`;
}

function jack(x, z) {
  const bore = k.sideRing([x, FRONT, z], 1.25, "y", P, 16);
  return `<path class="iso-shade" data-shade="0" d="${bore}"/>${L(k.sideRing([x, FRONT, z], 2.6, "y", P, 20), { tone: "mid" })}${L(bore, { tone: "lo" })}`;
}

function panel(index) {
  const c = PANELS[index];
  const plan = PANEL(c);
  const out = [`<path class="iso-halo" d="${k.haloOf(plan, 0, 4, P)}" style="filter:blur(5px)"/>`];
  out.push(S(k.slabOf(k.insetPlan(plan, -2), 0, 4, P, 4, 0.6), { tone: "mid" }));
  const seams = L(k.sideSeam(plan, 10, P, 4) + k.sideSeam(plan, 60, P, 4), { tone: "faint" });
  out.push(S(k.slabOf(plan, 4, BODY_TOP - 4, P, 4), { tone: "mid", inner: seams }));
  // designation strips, jacks, lamps
  for (const z of ROWS) {
    out.push(S(onFace(plan.x + 4, plan.x + plan.w - 4, FRONT, 0.8, z - 7.2, z - 5, 0.4), { tone: "lo", crease: "none" }));
    out.push(D([at([plan.x + 6, FRONT + 0.8, z - 6.1]), at([plan.x + plan.w - 6, FRONT + 0.8, z - 6.1])], { size: 0.4 }));
    for (const dx of COLS) out.push(jack(c + dx, z));
  }
  ROWS.forEach((z, row) => COLS.forEach((dx, col) => {
    const id = `lamp-${index}-${col}-${row}`;
    out.push(lamp(c + dx, FRONT, z + LAMP_UP, id, index === 0 && col === 0 && row === 0));
  }));
  // face screws and the +x side vents
  out.push(D([[plan.x + 3, 7], [plan.x + plan.w - 3, 7], [plan.x + 3, 64], [plan.x + plan.w - 3, 64]].map(([x, z]) => at([x, FRONT, z])), { size: 0.45 }));
  const fx = plan.x + plan.w;
  out.push(L([0, 1, 2, 3].map((i) => {
    const y0 = plan.y + 4 + i * 4;
    return k.pathOf([[fx, y0, 46], [fx, y0 + 1.8, 46], [fx, y0 + 1.8, 56], [fx, y0, 56]].map(at), true);
  }).join(""), { tone: "lo" }));
  out.push(L(sideRect(fx, plan.y + 3, plan.y + plan.d - 3, 16, 34), { tone: "faint" }));
  out.push(D([at([fx, plan.y + 5, 18]), at([fx, plan.y + plan.d - 5, 18]), at([fx, plan.y + 5, 32]), at([fx, plan.y + plan.d - 5, 32])], { size: 0.4 }));
  // cap
  out.push(S(k.slabOf(k.insetPlan(plan, -1.2), BODY_TOP, CAP_TOP - BODY_TOP, P, 4, 0.5), { tone: "mid" }));
  out.push(D(k.corners(plan, 4).map(([x, y]) => at([x, y, CAP_TOP])), { size: 0.45 }));
  return out.join("");
}

function duct(plan) {
  const out = [];
  out.push(S(k.slabOf(plan, 0, DUCT_H - 1.2, P, 3), { tone: "mid" }));
  out.push(S(k.slabOf(k.insetPlan(plan, -0.5), DUCT_H - 1.2, 1.2, P, 3, 0.3), { tone: "mid" }));
  out.push(D([at([plan.x + 3, plan.y + plan.d / 2, DUCT_H]), at([plan.x + plan.w - 3, plan.y + plan.d / 2, DUCT_H])], { size: 0.4 }));
  return out.join("");
}

function storeBack() {
  const out = [`<path class="iso-halo" d="${k.haloOf(STORE, 0, 4, P)}" style="filter:blur(5px)"/>`];
  out.push(S(k.slabOf(k.insetPlan(STORE, -1.5), 0, 3, P, 4, 0.5), { tone: "mid" }));
  out.push(S(k.slabOf(STORE, 3, STORE_H - 3, P, 4, 0.6), { tone: "mid", inner: L(k.sideSeam(STORE, 37.5, P, 4), { tone: "faint" }) }));
  const fy = STORE.y + STORE.d;
  for (const [z0, z1] of [[5, 19], [21.5, 35.5]]) {
    out.push(S(onFace(-22, 22, fy, 1.4, z0, z1, 0.6), { tone: "mid", crease: "lo" }));
    const face = fy + 1.4;
    out.push(L(faceRect(-6, 6, face, z1 - 5.5, z1 - 2), { tone: "lo" }));
    out.push(S(onFace(-5, 5, face, 1.6, z0 + 3, z0 + 5, 0.5), { tone: "hi" }));
    out.push(D([at([-19, face, (z0 + z1) / 2]), at([19, face, (z0 + z1) / 2])], { size: 0.4 }));
  }
  // side handle on the +x face
  const fx = STORE.x + STORE.w;
  out.push(S(k.slabOf({ x: fx, y: -50, w: 1.6, d: 8, r: 0.5 }, 26, 2, P, 2), { tone: "mid" }));
  out.push(L(sideRect(fx, STORE.y + 3, STORE.y + STORE.d - 3, 6, 34), { tone: "faint" }));
  // tray floor, back wall, left wall
  out.push(S(k.slabOf(TRAY, TRAY_Z, 1.5, P, 3), { tone: "lo" }));
  out.push(S(k.slabOf({ x: TRAY.x, y: TRAY.y, w: TRAY.w, d: 1.5, r: 0.4 }, TRAY_Z + 1.5, WALL_TOP - TRAY_Z - 1.5, P, 2), { tone: "mid" }));
  out.push(S(k.slabOf({ x: TRAY.x, y: TRAY.y + 1.5, w: 1.5, d: TRAY.d - 3, r: 0.4 }, TRAY_Z + 1.5, WALL_TOP - TRAY_Z - 1.5, P, 2), { tone: "mid" }));
  // rod the cards ride on
  out.push(L(k.segment([TRAY.x + 1.5, -46, TRAY_Z + 4], [TRAY.x + TRAY.w - 1.5, -46, TRAY_Z + 4], P), { tone: "lo" }));
  return out.join("");
}

function storeFront() {
  const out = [];
  out.push(S(k.slabOf({ x: TRAY.x + TRAY.w - 1.5, y: TRAY.y + 1.5, w: 1.5, d: TRAY.d - 3, r: 0.4 }, TRAY_Z + 1.5, WALL_TOP - TRAY_Z - 1.5, P, 2), { tone: "mid" }));
  out.push(S(k.slabOf({ x: TRAY.x, y: TRAY.y + TRAY.d - 1.5, w: TRAY.w, d: 1.5, r: 0.4 }, TRAY_Z + 1.5, WALL_TOP - TRAY_Z - 1.5, P, 2), { tone: "mid" }));
  out.push(D([at([TRAY.x + 3, TRAY.y + TRAY.d, 45]), at([TRAY.x + TRAY.w - 3, TRAY.y + TRAY.d, 45])], { size: 0.4 }));
  return out.join("");
}

function insulator(x) {
  const out = [];
  out.push(S(k.cylinder(x, BUS_Y, 4.4, CAP_TOP, 1.4, P, 24), { tone: "mid" }));
  out.push(S(k.cylinder(x, BUS_Y, 2.2, CAP_TOP + 1.4, INS_TOP - CAP_TOP - 2.4, P, 20), { tone: "hi", crease: "none" }));
  for (const z of [76, 78.6]) out.push(S(k.cylinder(x, BUS_Y, 3.8, z, 0.9, P, 24), { tone: "hi" }));
  out.push(S(k.cylinder(x, BUS_Y, 3, INS_TOP - 1, 1, P, 20), { tone: "mid" }));
  return out.join("");
}

const BAR = (x0, x1) => S(k.slabOf({ x: x0, y: BUS_Y - 3, w: x1 - x0, d: 6, r: 1 }, INS_TOP, BAR_TOP - INS_TOP, P, 3, 0.4), { tone: "mid" });
function barEnd(x) {
  const out = [S(k.slabOf({ x: x - 2.5, y: BUS_Y - 4.5, w: 5, d: 9, r: 1.2 }, INS_TOP - 1, BAR_TOP - INS_TOP + 2, P, 3, 0.4), { tone: "mid" })];
  out.push(D([at([x, BUS_Y - 2, BAR_TOP + 1]), at([x, BUS_Y + 2, BAR_TOP + 1])], { size: 0.45 }));
  return out.join("");
}
function hub() {
  const out = [];
  out.push(S(k.slabOf(HUB, HUB_Z[0], HUB_Z[1] - HUB_Z[0] - 2, P, 4, 0.5), { tone: "mid", inner: L(k.sideSeam(HUB, 84, P, 4), { tone: "faint" }) }));
  out.push(S(k.slabOf(k.insetPlan(HUB, -0.6), HUB_Z[1] - 2, 2, P, 4, 0.5), { tone: "mid" }));
  out.push(D(k.corners(HUB, 2.6).map(([x, y]) => at([x, y, HUB_Z[1]])), { size: 0.45 }));
  // channel grid on the lid: one hole per subscribed user channel
  out.push(D(k.dotGrid(HUB.x + 6, HUB.y + 5, 5, 3, 3.5, HUB_Z[1], P), { size: 0.55, tone: "lo" }));
  out.push(L(k.planOutline({ x: HUB.x + 4, y: HUB.y + 3, w: 18, d: 11, r: 1 }, HUB_Z[1], P, 3), { tone: "faint" }));
  // +y face: cable gland where the panels' risers would be monitored
  out.push(L(faceRect(HUB.x + 4, HUB.x + HUB.w - 4, HUB.y + HUB.d, 88, 91.5), { tone: "lo" }));
  return out.join("");
}

// A plug built with its tip at the local origin, pointing -y into the face it sits in.
function plug() {
  const out = [];
  out.push(S(k.slabOf({ x: -1.3, y: 0, w: 2.6, d: 5, r: 0.8 }, -1.3, 2.6, P, 3), { tone: "hi", crease: "none" }));
  out.push(S(k.slabOf({ x: -2.5, y: 5, w: 5, d: 1.2, r: 1 }, -2.5, 5, P, 3), { tone: "mid" }));
  out.push(S(k.slabOf({ x: -2.1, y: 6.2, w: 4.2, d: 7, r: 1.4 }, -2.1, 4.2, P, 4, 0.3), { tone: "mid", inner: L(k.sideSeam({ x: -2.1, y: 6.2, w: 4.2, d: 7, r: 1.4 }, 0.8, P, 4), { tone: "faint" }) }));
  out.push(S(k.slabOf({ x: -1.4, y: 13.2, w: 2.8, d: 2, r: 1 }, -1.4, 2.8, P, 3), { tone: "mid" }));
  return out.join("");
}

function station(plan, who) {
  const out = [`<path class="iso-halo" d="${k.haloOf(plan, 0, STATION_H, P)}" style="filter:blur(5px)"/>`];
  out.push(S(k.slabOf(plan, 0, 3, P, 6, 0.5), { tone: "mid" }));
  out.push(S(k.slabOf(k.insetPlan(plan, 1.2), 3, STATION_H - 3, P, 6, 0.8), { tone: "mid", inner: L(k.sideSeam(k.insetPlan(plan, 1.2), 6, P, 6), { tone: "faint" }) }));
  const top = STATION_H;
  // rotary dial
  const [dx, dy] = [plan.x + 15, plan.y + 15];
  out.push(S(k.cylinder(dx, dy, 10, top, 1.6, P, 48, 0.4), { tone: "mid" }));
  const t = top + 1.6;
  out.push(L(Array.from({ length: 10 }, (_, i) => {
    const a = -0.4 - (i / 10) * Math.PI * 1.55;
    return k.ring(dx + Math.sin(a) * 7, dy - Math.cos(a) * 7, 1.3, t, P, 12);
  }).join(""), { tone: "lo" }));
  out.push(L(k.ring(dx, dy, 3.6, t, P, 24), { tone: "lo" }));
  out.push(D([at([dx, dy, t])], { size: 0.6, tone: "hi" }));
  out.push(L(k.lineOnTop([dx + 7.6, dy + 4.6], [dx + 9.6, dy + 5.8], t, P), { tone: "mid" }));
  // lamps on the top
  const lamps = who === "a" ? ["a-srv", "a-ack"] : ["b-ring"];
  lamps.forEach((id, i) => {
    const lx = plan.x + plan.w - 9 - i * 9;
    const ly = plan.y + 9;
    out.push(S(k.slabOf({ x: lx - 3.4, y: ly - 3.4, w: 6.8, d: 6.8, r: 1 }, top, 0.8, P, 3), { tone: "lo", crease: "none" }));
    out.push(`<g data-part="${id}">${S(k.cylinder(lx, ly, 2.4, top + 0.8, 2.2, P, 20), { tone: "lo", crease: "lo" })}</g>`);
  });
  // key switch (Bob) or a second label well (Alice)
  const kx = plan.x + plan.w - 12;
  out.push(S(k.slabOf({ x: kx - 7, y: plan.y + 19, w: 14, d: 7, r: 1 }, top, 0.8, P, 3), { tone: "lo", crease: "none" }));
  out.push(S(k.slabOf({ x: kx - 1, y: plan.y + 21.5, w: 2, d: 2, r: 0.6 }, top + 0.8, 5, P, 2), { tone: "hi" }));
  out.push(D([at([kx - 5, plan.y + 22.5, top + 0.8]), at([kx + 5, plan.y + 22.5, top + 0.8])], { size: 0.4 }));
  // front rule
  out.push(L(k.lineOnTop([plan.x + 1.2, plan.y + plan.d - 4], [plan.x + plan.w - 1.2, plan.y + plan.d - 4], top, P), { tone: "faint" }));
  return out.join("");
}

function cradle() {
  const out = [S(k.slabOf(CRADLE, 0, CRADLE_H, P, 3, 0.4), { tone: "mid" })];
  out.push(S(k.slabOf(k.insetPlan(CRADLE, -1.2), 0, 1.5, P, 3), { tone: "lo" }));
  out.push(L(k.sideRing([BOB_PARK[0], BOB_PARK[1], BOB_PARK[2]], 2.6, "y", P, 20), { tone: "mid" }));
  out.push(D([at([CRADLE.x + CRADLE.w / 2, CRADLE.y + CRADLE.d / 2, CRADLE_H])], { size: 0.45 }));
  return out.join("");
}

// Cord: sags between the plug's boot and the station port, resting on the plate when long.
const cordPoints = (from, to) => {
  const dist = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const sag = 4 + dist * 0.16;
  return Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    const z = from[2] + (to[2] - from[2]) * t - sag * 4 * t * (1 - t);
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, Math.max(1.3, z)];
  });
};
const boot = ([x, y, z]) => [x, y + PLUG_LEN - 0.6, z];
const cordD = (points) => k.pathOf(points.map(at));
const cordSvg = (d, part) => `<g data-part="${part}"><path class="iso-line" data-tone="mid" style="stroke-width:2.6" d="${d}"/><path class="wa-core" d="${d}"/></g>`;

const aliceCord = cordPoints(boot(ALICE_JACK), PORT_A);
const bobRest = BOB_JACKS[1];
const bobCord = cordPoints(boot(bobRest), PORT_B);

// Token legs that don't change (world polylines). Cords are computed live.
const LEGS = {
  harn0: [[-40, -36, DUCT_H + 0.6], [-26, -36, DUCT_H + 0.6]],
  harn1: [[40, -36, DUCT_H + 0.6], [26, -36, DUCT_H + 0.6]],
  up0: [[-70, BUS_Y, CAP_TOP], [-70, BUS_Y, BAR_TOP + 0.6], [HUB.x, BUS_Y, BAR_TOP + 0.6]],
  up1: [[70, BUS_Y, CAP_TOP], [70, BUS_Y, BAR_TOP + 0.6], [HUB.x + HUB.w, BUS_Y, BAR_TOP + 0.6]],
  fizzle: [[0, -33, HUB_Z[1] + 0.5], [0, -33, HUB_Z[1] + 0.5]],
};

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "A telephone switchboard standing for a chat backend. Two switchboard panels are the chat servers; each user's handset plugs a cord (a WebSocket) into a jack, and the lamp over the jack lights while the cord is in. Between the panels a card-file cabinet is the inbox store; a bus bar on insulators over the panels, with a junction box in the middle, is the pub/sub channel. A message travels from Alice's cord to her panel, is filed as a card in the inbox, then crosses the bus bar to whichever panel holds Bob's cord and runs down his cord; when Bob acknowledges, the card is pulled. If Bob's cord is out, the card waits until he plugs back in.",
  body: [
    plate(),
    panel(0),
    duct(DUCTS[0]),
    storeBack(),
    `<g data-part="cards"></g>`,
    storeFront(),
    duct(DUCTS[1]),
    panel(1),
    insulator(PANELS[0]),
    barEnd(-90),
    BAR(-87.5, HUB.x),
    insulator(PANELS[1]),
    hub(),
    BAR(HUB.x + HUB.w, 87.5),
    barEnd(90),
    cradle(),
    cordSvg(cordD(aliceCord), "cord-a"),
    `<g transform="${k.translateAlong(P, ALICE_JACK)}">${plug()}</g>`,
    cordSvg(cordD(bobCord), "cord-b"),
    `<g data-part="plug-b" transform="${k.translateAlong(P, bobRest)}">${plug()}</g>`,
    station(ALICE, "a"),
    station(BOB, "b"),
    `<g data-part="token" opacity="0"><circle class="wa-glow" r="5.5"/><circle class="wa-tok" r="2"/></g>`,
  ],
});

const model = readFileSync(join(HERE, "model.mjs"), "utf8").split("// Self-check")[0].replace(/^export /gm, "").replace("function tick(s, dt)", "function tick$(s, dt)");

const live = `
${model}
const P = ${JSON.stringify(P)};
const LEGS = ${JSON.stringify(LEGS)};
const BOB_JACKS = ${JSON.stringify(BOB_JACKS)}, BOB_PARK = ${JSON.stringify(BOB_PARK)}, PORT_A = ${JSON.stringify(PORT_A)}, PORT_B = ${JSON.stringify(PORT_B)};
const ALICE_CORD = ${JSON.stringify(aliceCord)};
const PLUG_LEN = ${PLUG_LEN}, CARD_Y = ${JSON.stringify(CARD_Y)}, CARD_X = ${JSON.stringify(CARD_X)}, CARD_H = ${CARD_H}, CARD_Z = ${TRAY_Z + 1.5};
const cordPoints = ${cordPoints.toString()};
const boot = ${boot.toString()};
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const $ = (name) => svg.querySelector('[data-part="' + name + '"]');
const cordB = $("cord-b"), plugB = $("plug-b"), token = $("token"), cards = $("cards");
const readout = document.querySelector("[data-readout]");
const live = document.querySelector("[data-live]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const at = (p) => iso(p, P);

const chat = createChat();
const plugAt = (s) => (s.bob.online ? BOB_JACKS[s.bob.panel] : BOB_PARK);
let plugFrom = plugAt(chat), plugTo = plugFrom, plugU = 1, plugPos = plugFrom;
let cardH = [0, 0, 0, 0];

function moveBob(online) {
  const panel = online ? 1 - chat.bob.panel : chat.bob.panel; // the load balancer may pin him to another server
  setBob(chat, online, panel);
  plugFrom = plugPos; plugTo = plugAt(chat); plugU = 0;
}
const doSend = () => send(chat);
const doToggle = () => moveBob(!chat.bob.online);

function along(points, u) {
  const len = [0];
  for (let i = 1; i < points.length; i++) len.push(len[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]));
  const want = u * len[len.length - 1];
  let i = 1;
  while (i < points.length - 1 && len[i] < want) i++;
  const t = Math.min(1, Math.max(0, (want - len[i - 1]) / (len[i] - len[i - 1] || 1)));
  return points[i - 1].map((v, j) => v + (points[i][j] - v) * t);
}
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
let bobCord = [];
function legOf(step) {
  if (step.leg === "cordA") return [...ALICE_CORD].reverse();
  if (step.leg === "cordB") return bobCord;
  return LEGS[step.leg];
}
const lit = (name, on) => { const g = $(name)?.firstElementChild; if (g && g.hasAttribute("data-lit") !== on) g.toggleAttribute("data-lit", on); };
const cardSvg = (slot, h) => {
  const y = CARD_Y[slot];
  const tab = slot % 2 ? 6 : -10;
  return solidSvg(slabOf({ x: CARD_X[0], y, w: CARD_X[1] - CARD_X[0], d: 1.2, r: 0.3 }, CARD_Z, h, P, 2), { tone: "hi" })
    + (h > 2 ? solidSvg(slabOf({ x: tab, y, w: 5, d: 1.2, r: 0.3 }, CARD_Z + h, 1.8, P, 2), { tone: "hi" }) : "");
};

let lastSaid = "";
function draw(step) {
  // Bob's plug and cord
  const lift = Math.sin(Math.PI * plugU) * 22;
  const e = smooth(plugU);
  plugPos = plugFrom.map((v, j) => v + (plugTo[j] - v) * e + (j === 2 ? lift : 0));
  plugB.setAttribute("transform", translateAlong(P, plugPos));
  bobCord = cordPoints(boot(plugPos), PORT_B);
  const d = pathOf(bobCord.map(at));
  for (const p of cordB.children) p.setAttribute("d", d);
  // lamps
  const settled = plugU >= 1;
  lit("lamp-0-2-0", chat.bob.online && chat.bob.panel === 0 && settled);
  lit("lamp-1-1-0", chat.bob.online && chat.bob.panel === 1 && settled);
  const m = chat.msgs.find((x) => x.id === chat.last);
  lit("a-srv", !!m?.serverAck);
  lit("a-ack", m?.state === "acked");
  lit("b-ring", chat.flash > 0);
  // inbox cards
  let html = "";
  for (let slot = 0; slot < CARD_Y.length; slot++) if (cardH[slot] > 0.05) html += cardSvg(slot, cardH[slot]);
  if (cards.dataset.key !== cardH.map((h) => h.toFixed(2)).join()) { cards.innerHTML = html; cards.dataset.key = cardH.map((h) => h.toFixed(2)).join(); }
  // token
  if (step && step.leg !== "wait") {
    const pts = legOf(step);
    const u = step.dir > 0 ? step.u : 1 - step.u;
    const [x, y] = at(along(pts, u));
    const fade = step.leg === "fizzle" ? 1 - step.u : smooth(step.u / 0.15) * smooth((1 - step.u) / 0.15);
    token.setAttribute("transform", "translate(" + x.toFixed(2) + " " + y.toFixed(2) + ")" + (step.leg === "fizzle" ? " scale(" + (1 + step.u * 1.6).toFixed(2) + ")" : ""));
    token.setAttribute("opacity", fade.toFixed(3));
  } else token.setAttribute("opacity", "0");
  const text = readoutOf(chat);
  if (readout.textContent !== text) readout.textContent = text;
  const said = text.replace(/ · inbox.*/, "");
  if (said !== lastSaid) { lastSaid = said; live.textContent = text; }
}

// Idle tour: one message online, two while Bob is away, reconnect (to the other server) drains them, one more.
const TOUR = [[0.6, doSend], [8.4, () => moveBob(false)], [9.6, doSend], [13.6, doSend], [18.2, () => moveBob(true)], [27, doSend]];
const PERIOD = 35;
let frame = 0, last = 0, clock = 0, touring = !still.matches, visible = false, idle = 0, step = null;
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  const calm = still.matches;
  if (touring) {
    const before = clock % PERIOD;
    clock += dt;
    const after = clock % PERIOD;
    for (const [t, act] of TOUR) if ((before < t && after >= t) || (after < before && t <= after)) act();
  }
  step = tick_(dt, calm);
  plugU = calm ? 1 : Math.min(1, plugU + dt / 0.9);
  for (let slot = 0; slot < cardH.length; slot++) {
    const want = chat.msgs.some((m) => m.slot === slot && chat.inbox.includes(m.id)) ? CARD_H : 0;
    cardH[slot] = calm ? want : cardH[slot] + (want - cardH[slot]) * (1 - Math.exp(-dt / 0.18));
    if (Math.abs(want - cardH[slot]) < 0.02) cardH[slot] = want;
  }
  draw(step);
  const rest = !touring && !busy(chat) && plugU >= 1 && chat.flash === 0 && cardH.every((h, s) => h === 0 || h === CARD_H);
  frame = visible && !rest ? requestAnimationFrame(tick) : 0;
}
const tick_ = (dt, calm) => tick$(chat, calm ? 1e3 : dt);
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const touch = () => { touring = false; clearTimeout(idle); idle = setTimeout(() => { touring = !still.matches; clock = 0; run(); }, 8000); };
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
stage.addEventListener("click", (event) => {
  const box = svg.getBoundingClientRect();
  touch();
  if ((event.clientX - box.left) / box.width < 0.5) doSend(); else doToggle();
  run();
});
stage.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "enter" || key === "s") { event.preventDefault(); touch(); doSend(); run(); }
  if (key === " " || key === "b") { event.preventDefault(); touch(); doToggle(); run(); }
});
draw(null);
`;

const body = k.plateHtml({
  fig: "Fig 1",
  title: "Chat switchboard",
  hint: "Click left: send · right: plug Bob",
  readout: "Bob online · inbox 0 rows",
  keys: [
    { mark: "lit", label: "The message, and the lamps it lights" },
    { mark: "raised", label: "Cords: one WebSocket per device" },
    { mark: "flat", label: "Cards in the tray: inbox rows" },
  ],
  caption:
    "Each chat server (panel) holds open sockets (cords). A message is filed in the inbox store before Alice gets her ack, then published on Bob's channel (the bus bar) and pushed down his cord by whichever server holds it; his ack pulls the card. Pull Bob's cord and the publish finds no subscriber: the card waits, and plugging back in drains it.",
  body: `<div class="iso-stage" tabindex="0" role="group" aria-label="Chat switchboard. Enter sends a message from Alice, Space plugs or unplugs Bob." style="cursor:pointer">${svg}</div><span data-live aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)"></span>`,
});

const extra = `<style>.iso-page{margin:12px auto 16px}.iso-figure{margin:0}.wa-core{fill:none;stroke:var(--anatomy-shade-3);stroke-width:1.1;stroke-linecap:round;stroke-linejoin:round}.wa-tok{fill:var(--anatomy-lit)}.wa-glow{fill:var(--anatomy-lit);opacity:.16}.iso-stage:focus-visible{outline:1px solid var(--anatomy-muted);outline-offset:6px}.iso-stage:focus{outline:none}</style>`;
writeFileSync(OUT, k.pageHtml({ title: "Chat switchboard", theme: "dark", body: extra + body, script: kitScript() + live }));
console.log("wrote", OUT);
