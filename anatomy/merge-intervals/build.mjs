import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../.agents/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../.agents/skills/anatomy/scripts/inline-kit.mjs";
import { check, TESTS } from "./model.mjs";

check(); // the traced sweep must reproduce every expected output before anything is drawn

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "merge-intervals.html");

const WIDTH = 600;
const HEIGHT = 330;
const U = 12; // world units per interval unit: the ruler reads 0..18

const PLATE = { x: -40, y: -66, w: 296, d: 112, r: 8 };
const PLATE_H = 10;
const FOOT_H = 5;
const TRAY = { x: -14, y: -55, w: 244, d: 46, r: 3 };
const TRAY_TOP = 3;
const LANE_Y = [-15, -25, -35, -45]; // lane 0 sits nearest the channel
const BACK_LIP = { x: -12, y: -6, w: 240, d: 2.4, r: 0.8 };
const FLOOR = { x: -12, y: -3.6, w: 240, d: 13.2, r: 0.6 };
const FRONT_LIP = { x: -12, y: 9.6, w: 240, d: 2.4, r: 0.8 };
const LIP_H = 4;
const FLOOR_TOP = 1;
const OUT_Y = 3;
const ROD_D = 7;
const ROD_H = 6;
const STRIP = { x: -8, y: 14, w: 232, d: 6, r: 1 };
const RAIL = { x: -28, y: 27, w: 272, d: 5, r: 1 };
const RAIL_H = 3;

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [0, -48, 34], [18 * U, -48, 34]],
  WIDTH,
  HEIGHT,
  { pad: 16, azimuth: 76, elevation: 48 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));

function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 22))) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid", inner: L(k.sideSeam(PLATE, -4, P, 8), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // label plate, back right corner
  const label = { x: 196, y: -62, w: 30, d: 5.4, r: 0.8 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 3), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 0.9), 0.8, P, 3), { tone: "faint" }));
  out.push(L(k.lineOnTop([label.x + 4, label.y + 2], [label.x + 20, label.y + 2], 0.8, P), { tone: "lo", free: true }));
  out.push(L(k.lineOnTop([label.x + 4, label.y + 3.4], [label.x + 15, label.y + 3.4], 0.8, P), { tone: "lo", free: true }));
  out.push(D([at([label.x + 2, label.y + 2.7, 0.8]), at([label.x + label.w - 2, label.y + 2.7, 0.8])], { size: 0.4 }));
  return out.join("");
}

function tray() {
  const out = [];
  out.push(S(k.slabOf(TRAY, 0, TRAY_TOP, P, 4, 0.6), { tone: "mid" }));
  for (const y of LANE_Y) {
    out.push(L(k.planOutline({ x: -8, y: y - 3.6, w: 232, d: 7.2, r: 2 }, TRAY_TOP, P, 3), { tone: "faint" }));
  }
  // lane index tabs at the left end, one per lane
  LANE_Y.forEach((y, lane) => {
    const tab = { x: -13, y: y - 2.4, w: 3.6, d: 4.8, r: 0.8 };
    out.push(S(k.slabOf(tab, TRAY_TOP, 1.4 + lane * 0.01, P, 2), { tone: "mid", crease: "none" }));
    out.push(D([at([tab.x + 1.8, y, TRAY_TOP + 1.4])], { size: 0.4, tone: "lo" }));
  });
  // a scale along the back of the tray, so the back lanes read too
  const back = { x: -8, y: TRAY.y + 1.6, w: 232, d: 4, r: 0.8 };
  out.push(S(k.slabOf(back, TRAY_TOP, 0.5, P, 2), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(0, 18 * U, U, 5, back.y + back.d, TRAY_TOP + 0.5, [-1.6, -3], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  return out.join("");
}

function channelBack() {
  const out = [];
  out.push(S(k.slabOf({ x: -16, y: -7, w: 4, d: 20, r: 1 }, 0, 6, P, 3, 0.4), { tone: "mid" }));
  out.push(D([at([-14, -4, 6]), at([-14, 10, 6])], { size: 0.45 }));
  out.push(S(k.slabOf(BACK_LIP, 0, LIP_H, P, 2, 0.3), { tone: "mid" }));
  out.push(S(k.slabOf(FLOOR, 0, FLOOR_TOP, P, 2), { tone: "lo", crease: "none" }));
  out.push(L(k.lineOnTop([FLOOR.x, OUT_Y], [FLOOR.x + FLOOR.w, OUT_Y], FLOOR_TOP, P), { tone: "faint" }));
  return out.join("");
}

function channelFront() {
  const out = [];
  out.push(S(k.slabOf(FRONT_LIP, 0, LIP_H, P, 2, 0.3), { tone: "mid" }));
  out.push(D([24, 108, 192].map((x) => at([x, FRONT_LIP.y + 1.2, LIP_H])), { size: 0.4, tone: "lo" }));
  out.push(S(k.slabOf({ x: 228, y: -7, w: 4, d: 20, r: 1 }, 0, 6, P, 3, 0.4), { tone: "mid" }));
  out.push(D([at([230, -4, 6]), at([230, 10, 6])], { size: 0.45 }));
  // ruler: one major tick per 5, one minor per unit, plus half units
  out.push(S(k.slabOf(STRIP, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const half = k.topTicks(0, 18 * U, U / 2, 2, STRIP.y + 0.1, 0.6, [1.4, 2.4], P);
  const fives = k.topTicks(0, 18 * U, U, 5, STRIP.y + 0.1, 0.6, [2.4, 4.2], P);
  out.push(L(half.minor, { tone: "lo" }), L(fives.minor, { tone: "lo" }), L(fives.major, { tone: "mid" }));
  out.push(L(k.lineOnTop([0, STRIP.y], [0, STRIP.y + 4.2], 0.6, P), { tone: "hi" }));
  out.push(D([at([STRIP.x + 2, STRIP.y + 3, 0.6]), at([STRIP.x + STRIP.w - 2, STRIP.y + 3, 0.6])], { size: 0.45 }));
  // rail with end stops
  out.push(S(k.slabOf(RAIL, 0, RAIL_H, P, 3, 0.4), { tone: "mid" }));
  out.push(D([RAIL.x + 6, 108, RAIL.x + RAIL.w - 6].map((x) => at([x, RAIL.y + 2.5, RAIL_H])), { size: 0.4 }));
  for (const x of [RAIL.x - 5, RAIL.x + RAIL.w]) {
    out.push(S(k.slabOf({ x, y: RAIL.y - 3, w: 5, d: 11, r: 1.2 }, 0, 7, P, 3, 0.5), { tone: "mid" }));
    out.push(D([at([x + 2.5, RAIL.y - 0.6, 7]), at([x + 2.5, RAIL.y + 5.6, 7])], { size: 0.45 }));
  }
  return out.join("");
}

// Built with its pointer tip at x = 0; the page slides it to the current end.
function carriage() {
  const body = { x: -11, y: 23, w: 22, d: 14, r: 2.5 };
  const out = [`<path class="iso-halo" d="${k.haloOf(k.insetPlan(body, 2), RAIL_H, 0.1, P)}" style="filter:blur(3px)"/>`];
  for (const x of [-9, 5]) out.push(S(k.slabOf({ x, y: 24.5, w: 4, d: 11, r: 1 }, RAIL_H - 1.5, 1.5, P, 2), { tone: "lo", crease: "none" }));
  out.push(S(k.slabOf(body, RAIL_H, 6, P, 4, 0.6), { tone: "mid", inner: L(k.sideSeam(body, RAIL_H + 2, P, 4), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(body, 2.4), RAIL_H + 6, P, 3), { tone: "faint" }));
  out.push(D([[-7.5, 25.5], [7.5, 25.5], [-7.5, 34.5], [7.5, 34.5]].map(([x, y]) => at([x, y, RAIL_H + 6])), { size: 0.45 }));
  // pointer blade reaching back over the ruler; its tip marks the current end
  const blade = [[-4.5, 23.4], [4.5, 23.4], [0.5, 14.3], [-0.5, 14.3]];
  out.push(S(k.extrude(blade, RAIL_H + 2.6, 1, P, { bevel: 0.3 }), { tone: "hi", crease: "lo" }));
  out.push(L(k.lineOnTop([0, 14.6], [0, 22.6], RAIL_H + 3.6, P), { tone: "lo", free: "start" }));
  // locking knob on the front face
  out.push(S(k.slabOf({ x: -1.4, y: 37, w: 2.8, d: 2.6, r: 0.6 }, RAIL_H + 2, 2.6, P, 2), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(0, 41.2, 3, RAIL_H + 0.8, 5, P, 20), { tone: "mid" }));
  out.push(L(k.knurl(0, 41.2, 3, RAIL_H + 0.8, RAIL_H + 5.8, 18, P), { tone: "lo" }));
  return out.join("");
}

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "A merging bench. Interval rods lie in a tray at their positions on an 0 to 18 scale. A sorter lifts them into lanes ordered by start, then each rod in turn drops into a channel: if its start is at or before the end of the rod being built it clamps onto it and the end extends, otherwise it starts a new rod. A pointer on a carriage marks the current end.",
  body: [
    plate(),
    tray(),
    channelBack(),
    `<g data-part="moving"></g>`,
    channelFront(),
    `<g data-part="carriage">${carriage()}</g>`,
  ],
});

const model = readFileSync(join(HERE, "model.mjs"), "utf8").replace(/^export /gm, "");

const live = `
${model}
const P = ${JSON.stringify(P)};
const U = ${U}, TRAY_TOP = ${TRAY_TOP}, FLOOR_TOP = ${FLOOR_TOP}, OUT_Y = ${OUT_Y}, ROD_D = ${ROD_D}, ROD_H = ${ROD_H};
const LANE_Y = ${JSON.stringify(LANE_Y)};
const PARK = -1.6;
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const layer = svg.querySelector('[data-part="moving"]');
const carriage = svg.querySelector('[data-part="carriage"]');
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const lerp = (a, b, u) => a + (b - a) * u;
const fmt = (iv) => "[" + iv[0] + ", " + iv[1] + "]";

function planOf(test) {
  const tr = trace(test.input);
  const rank = [];
  tr.order.forEach((rod, j) => (rank[rod] = j));
  const movers = test.input.map((_, i) => i).filter((i) => rank[i] !== i);
  const phases = [{ kind: "load", dur: 1.6 }, { kind: "sort", dur: 2 }, { kind: "rest", dur: 0.5 }];
  tr.steps.forEach((_, s) => phases.push({ kind: "carry", dur: 1.2, s }, { kind: "clamp", dur: 1, s }, { kind: "rest", dur: 0.6, s }));
  phases.push({ kind: "done", dur: 2.6 }, { kind: "fade", dur: 0.6 });
  let t = 0;
  for (const p of phases) { p.at = t; t += p.dur; }
  return { test, tr, rank, movers, phases, total: t };
}

// Pure: the whole bench at time t of one test.
function stateAt(plan, t) {
  const { test, tr, rank, movers, phases } = plan;
  const rods = test.input.map((_, i) => ({ y: LANE_Y[i], z: TRAY_TOP, a: 1 }));
  const outs = [];
  let alpha = 1, car = PARK, text = "test " + (TESTS.indexOf(test) + 1) + ": " + test.input.length + " rods, unsorted";
  for (const p of phases) {
    if (t < p.at) break;
    const u = p.dur ? clamp01((t - p.at) / p.dur) : 1;
    if (p.kind === "load") alpha = ease(clamp01(u / 0.35));
    if (p.kind === "sort") {
      text = "sorted by start: " + tr.order.map((i) => fmt(test.input[i])).join(" ");
      if (u < 1) text = "sorting by start";
      movers.forEach((i, j) => {
        const v = ease(clamp01((u - 0.1 * j) / (1 - 0.1 * (movers.length - 1))));
        rods[i].y = lerp(LANE_Y[i], LANE_Y[rank[i]], v);
        rods[i].z = TRAY_TOP + (8 + 7 * j) * Math.sin(Math.PI * v);
      });
    }
    if (p.kind === "carry" || p.kind === "clamp") {
      const step = tr.steps[p.s];
      const rod = rods[step.rod];
      const [start] = test.input[step.rod];
      const land = step.merge ? FLOOR_TOP + ROD_H : FLOOR_TOP;
      if (p.kind === "carry") {
        const v = ease(u);
        rod.y = lerp(LANE_Y[rank[step.rod]], OUT_Y, v);
        rod.z = lerp(TRAY_TOP, land, v) + 16 * Math.sin(Math.PI * v);
      } else {
        const v = ease(u);
        rod.a = 1 - v;
        if (step.merge) {
          outs[step.into].iv = [step.before[0], lerp(step.before[1], step.after[1], v)];
          car = lerp(step.before[1], step.after[1], v);
        } else {
          outs.push({ iv: [...step.after], a: v });
          car = lerp(step.before ? step.before[1] : PARK, step.after[1], v);
        }
      }
      const why = !step.before ? "first" : step.merge ? start + " ≤ " + step.before[1] : start + " > " + step.before[1];
      text = why + " → current " + fmt(step.after) + " · output " + (step.into + 1);
    }
    if (p.kind === "done") text = "output " + tr.merged.length + ": " + tr.merged.map(fmt).join(" ");
    if (p.kind === "fade") alpha = 1 - ease(u);
  }
  return { rods, outs, alpha, car, text };
}

// Rods are boxes; z-disjoint pairs order by height, otherwise y, then x.
const boxOf = (x0, x1, y, z) => ({ x0, x1, y0: y - ROD_D / 2, y1: y + ROD_D / 2, z0: z, z1: z + ROD_H });
function before(a, b) {
  if (a.z1 <= b.z0 + 0.01) return -1;
  if (b.z1 <= a.z0 + 0.01) return 1;
  if (a.y1 <= b.y0 + 0.01) return -1;
  if (b.y1 <= a.y0 + 0.01) return 1;
  return a.x0 - b.x0;
}

// A rod: a body between two ferrule caps, so each end reads as a crisp start and end mark.
const CAP = 2.6;
const rodSvg = (iv, lit) => {
  const x0 = iv[0] * U, x1 = iv[1] * U, style = { tone: "hi", crease: "lo", lit };
  const cap = (x) => solidSvg(slabOf({ x, y: -ROD_D / 2, w: CAP, d: ROD_D, r: 1 }, 0, ROD_H, P, 2, 0.3), style);
  const body = solidSvg(slabOf({ x: x0 + CAP - 0.4, y: -ROD_D / 2 + 0.8, w: x1 - x0 - 2 * CAP + 0.8, d: ROD_D - 1.6, r: 1.2 }, 0.6, ROD_H - 1.6, P, 3, 0.3), style);
  return cap(x0) + body + cap(x1 - CAP) + dotsSvg([iso([x0 + CAP / 2, 0, ROD_H], P), iso([x1 - CAP / 2, 0, ROD_H], P)], { size: 0.45, tone: lit ? "hi" : "mid" });
};

let plan = null, rodEls = [], outEls = [];
function load(index) {
  plan = planOf(TESTS[index]);
  layer.textContent = "";
  rodEls = plan.test.input.map((iv) => {
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.innerHTML = rodSvg(iv, false);
    return g;
  });
  outEls = [];
}
function draw(t) {
  const s = stateAt(plan, t);
  const items = [];
  s.rods.forEach((r, i) => {
    const el = rodEls[i];
    el.setAttribute("transform", translateAlong(P, [0, r.y, r.z]));
    el.setAttribute("opacity", (r.a * s.alpha).toFixed(3));
    const iv = plan.test.input[i];
    if (r.a > 0.001) items.push({ el, box: boxOf(iv[0] * U, iv[1] * U, r.y, r.z) });
  });
  s.outs.forEach((o, j) => {
    let el = outEls[j];
    if (!el) { el = outEls[j] = document.createElementNS("http://www.w3.org/2000/svg", "g"); el.dataset.iv = ""; }
    const key = o.iv[0] + "," + o.iv[1].toFixed(2);
    if (el.dataset.iv !== key) { el.innerHTML = rodSvg(o.iv, true); el.dataset.iv = key; el.setAttribute("transform", translateAlong(P, [0, OUT_Y, FLOOR_TOP])); }
    el.setAttribute("opacity", (o.a * s.alpha).toFixed(3));
    items.push({ el, box: boxOf(o.iv[0] * U, o.iv[1] * U, OUT_Y, FLOOR_TOP) });
  });
  outEls.slice(s.outs.length).forEach((el) => el.remove());
  outEls.length = s.outs.length;
  items.sort((a, b) => before(a.box, b.box));
  items.forEach((item, i) => { if (layer.children[i] !== item.el) layer.insertBefore(item.el, layer.children[i] || null); });
  while (layer.children.length > items.length) layer.lastChild.remove();
  carriage.setAttribute("transform", translateAlong(P, [s.car * U, 0, 0]));
  if (readout.textContent !== s.text) readout.textContent = s.text;
  stage.setAttribute("aria-valuetext", s.text);
}

let index = 0, t = 0, target = null, frame = 0, last = 0, touring = true, visible = false, idleTimer = 0;
const phaseEnds = () => plan.phases.filter((p) => ["sort", "clamp", "done"].includes(p.kind)).map((p) => p.at + p.dur);
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  if (touring) {
    t += dt;
    if (t >= plan.total) { index = (index + 1) % TESTS.length; load(index); t = 0; }
  } else if (target !== null) {
    t = still.matches ? target : t + (target - t) * (1 - Math.exp(-dt / 0.25));
    if (Math.abs(target - t) < 0.002) t = target;
  }
  draw(t);
  const settled = !touring && (target === null || t === target);
  frame = visible && !settled ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const resumeLater = () => { clearTimeout(idleTimer); if (still.matches) return; idleTimer = setTimeout(() => { touring = true; target = null; run(); }, 3600); };
const steer = (to) => { touring = false; target = Math.min(plan.total - plan.phases[plan.phases.length - 1].dur - 0.001, Math.max(0, to)); resumeLater(); run(); };
const pick = (next) => { index = (next + TESTS.length) % TESTS.length; load(index); t = 0; steer(phaseEnds()[phaseEnds().length - 1]); t = still.matches ? target : 0; };
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
stage.addEventListener("pointermove", (event) => {
  const box = svg.getBoundingClientRect();
  const share = clamp01(((event.clientX - box.left) / box.width - 0.1) / 0.8);
  steer(share * (plan.total - plan.phases[plan.phases.length - 1].dur));
});
stage.addEventListener("pointerleave", resumeLater);
stage.addEventListener("click", () => pick(index + 1));
stage.addEventListener("keydown", (event) => {
  const ends = [0, ...phaseEnds()];
  const here = target ?? t;
  let to = null;
  if (event.key === "ArrowRight") to = ends.find((e) => e > here + 0.01) ?? ends[ends.length - 1];
  if (event.key === "ArrowLeft") to = [...ends].reverse().find((e) => e < here - 0.01) ?? 0;
  if (event.key === "Home") to = 0;
  if (event.key === "End") to = ends[ends.length - 1];
  if (/^[1-4]$/.test(event.key)) { event.preventDefault(); pick(Number(event.key) - 1); return; }
  if (event.key === " " || event.key === "Enter") { event.preventDefault(); pick(index + 1); return; }
  if (to === null) return;
  event.preventDefault();
  steer(to);
});
load(3); index = 3;
if (still.matches) { touring = false; t = target = phaseEnds()[phaseEnds().length - 1]; }
draw(t);
`;

const body = k.plateHtml({
  fig: "Fig 4",
  title: "Merge intervals",
  hint: "Hover to scrub · tap for next test",
  readout: "test 1: 4 rods, unsorted",
  keys: [
    { mark: "lit", label: "Merged output rods, in the channel" },
    { mark: "raised", label: "Input intervals, in the tray at their place on the scale" },
  ],
  caption:
    "merge([[1, 3], [2, 6], [8, 10], [15, 18]]) and the other test inputs, run for real: sort by start, then one sweep. A rod whose start is ≤ the pointer (the current end) clamps on and the end becomes max(end, its end); otherwise it starts a new output rod. O(n log n) for the sort, O(n) for the sweep.",
  body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Merge intervals bench: arrow keys step through the sweep, 1 to 4 pick a test" aria-valuemin="0" aria-valuemax="1">${svg}</div>`,
});

const html = k
  .pageHtml({ title: "Merge intervals", theme: "dark", body, script: kitScript() + live, width: 760 })
  .replace("margin:64px auto 96px", "margin:16px auto 24px");
writeFileSync(OUT, html);
console.log("wrote", OUT);
