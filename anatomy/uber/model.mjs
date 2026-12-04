// Pure model of the matcher: a geohash-6 grid over central San Francisco, drivers in it,
// a rider request that searches its cell + 8 neighbours, and SET NX EX 10 driver locks.
// No imports: build.mjs inlines this source into the page (export stripped).

export const PREC = 6;
export const COLS = 5, ROWS = 5;
export const TTL = 10;          // s, SET driver:{id} ride NX EX 10
export const THINK = 3;         // s, a driver who answers taps accept after this long
export const TRIP = 8;          // s a matched driver stays busy (click mode)
export const UNITS_PER_KM = 40; // world units per km on the table

const B32 = "0123456789bcdefghjkmnpqrstuvwxyz";
export const DLNG = 360 / 2 ** Math.ceil(PREC * 5 / 2);   // 15 lng bits at precision 6
export const DLAT = 180 / 2 ** Math.floor(PREC * 5 / 2);  // 15 lat bits

export function geohash(lat, lng, prec = PREC) {
  let lo = [-90, -180], hi = [90, 180], bits = 0, n = 0, out = "", even = true;
  while (out.length < prec) {
    const i = even ? 1 : 0, v = even ? lng : lat, mid = (lo[i] + hi[i]) / 2;
    if (v >= mid) { n = n * 2 + 1; lo[i] = mid; } else { n *= 2; hi[i] = mid; }
    even = !even;
    if (++bits === 5) { out += B32[n]; bits = 0; n = 0; }
  }
  return out;
}

// The table is the 5 x 5 block of geohash-6 cells centred on the cell holding (37.7749, -122.4194).
const CENTRE = [37.7749, -122.4194];
export const LNG0 = (Math.floor((CENTRE[1] + 180) / DLNG) - 2) * DLNG - 180;   // west edge of column 0
export const LAT0 = (Math.floor((CENTRE[0] + 90) / DLAT) + 3) * DLAT - 90;     // north edge of row 0
const KM_LAT = 110.574, KM_LNG = 111.32 * Math.cos(CENTRE[0] * Math.PI / 180);
export const CW = DLNG * KM_LNG * UNITS_PER_KM;   // cell width in world units (east)
export const CD = DLAT * KM_LAT * UNITS_PER_KM;   // cell depth in world units (south)

// Table coordinates: u east from column 0, v south from row 0, in world units.
export const latLngOf = (u, v) => [LAT0 - (v / CD) * DLAT, LNG0 + (u / CW) * DLNG];
export const cellOf = (u, v) => [Math.min(COLS - 1, Math.max(0, Math.floor(u / CW))), Math.min(ROWS - 1, Math.max(0, Math.floor(v / CD)))];
export const cellId = (c, r) => geohash(LAT0 - (r + 0.5) * DLAT, LNG0 + (c + 0.5) * DLNG);

export function km(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const [la1, lo1] = latLngOf(a.u, a.v), [la2, lo2] = latLngOf(b.u, b.v);
  const h = Math.sin((la2 - la1) * rad / 2) ** 2 + Math.cos(la1 * rad) * Math.cos(la2 * rad) * Math.sin((lo2 - lo1) * rad / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Drivers parked on the table (u, v in world units). D1 never answers an offer.
export const DRIVERS = [
  ["D1", 104, 64, false], ["D2", 150, 88, true], ["D3", 70, 42, true], ["D4", 20, 20, true],
  ["D5", 175, 15, true], ["D6", 30, 105, true], ["D7", 180, 110, true], ["D8", 55, 95, true],
  ["D9", 165, 40, true], ["D10", 120, 20, true], ["D11", 10, 66, true],
].map(([id, u, v, answers]) => ({ id, u, v, answers }));

export function createSim(trip = TRIP) {
  return { t: 0, trip, drivers: DRIVERS.map((d) => ({ ...d, busy: false, until: 0 })), locks: {}, reqs: [], jobs: [], seq: 0 };
}

// GEOSEARCH stand-in: every free driver whose cell is within one cell of the rider's, nearest first.
function search(sim, req) {
  const [c, r] = req.cell;
  return sim.drivers
    .filter((d) => { const [dc, dr] = cellOf(d.u, d.v); return Math.abs(dc - c) <= 1 && Math.abs(dr - r) <= 1; })
    .filter((d) => !d.busy && !req.declined.includes(d.id))
    .map((d) => ({ id: d.id, km: km(d, req) }))
    .sort((a, b) => a.km - b.km);
}

// Try SET NX on each candidate in distance order; the first that succeeds gets the offer.
function match(sim, req) {
  req.candidates = search(sim, req);
  req.skipped = [];
  for (const cand of req.candidates) {
    if (sim.locks[cand.id]) { req.skipped.push(cand.id); continue; }
    sim.locks[cand.id] = { req: req.id, at: sim.t, until: sim.t + TTL };
    req.driver = cand.id; req.km = cand.km; req.state = "offered"; req.offeredAt = sim.t;
    sim.jobs.push({ driver: cand.id, req: req.id });
    return req;
  }
  req.driver = null; req.km = null; req.state = "none";
  return req;
}

export function request(sim, u, v) {
  const cell = cellOf(u, v);
  const req = { id: "R" + ++sim.seq, u, v, cell, cellId: cellId(...cell), declined: [], at: sim.t, state: "searching" };
  sim.reqs.push(req);
  return match(sim, req);
}

// Advance model time to t, firing accepts, TTL expiries (with a re-search) and drop-offs in order.
export function advance(sim, t) {
  for (;;) {
    let next = null;
    for (const req of sim.reqs) {
      if (req.state !== "offered") continue;
      const lock = sim.locks[req.driver], d = sim.drivers.find((x) => x.id === req.driver);
      const when = d.answers ? req.offeredAt + THINK : lock.until;
      if (when <= t && (!next || when < next.when)) next = { when, req, accept: d.answers };
    }
    for (const d of sim.drivers) if (d.busy && d.until <= t && (!next || d.until < next.when)) next = { when: d.until, drop: d };
    if (!next) break;
    sim.t = next.when;
    if (next.drop) { next.drop.busy = false; continue; }
    const { req } = next, id = req.driver;
    delete sim.locks[id];
    if (next.accept) {
      const d = sim.drivers.find((x) => x.id === id);
      d.busy = true; d.until = sim.t + sim.trip;
      req.state = "matched"; req.matchedAt = sim.t;
    } else {
      req.declined.push(id); req.expired = id;
      match(sim, req);
    }
  }
  sim.t = t;
}

// The idle tour: two riders a few blocks apart, 3.7 s apart.
export const TOUR = [[0.8, 90, 58], [4.5, 128, 70]];
export const TOUR_LOOP = 18.5;
