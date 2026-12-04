// Pure model of the Bitly write and read paths. Shared by build.mjs and the page (inlined with `export` stripped).
export const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const BATCH = 1000;   // ids a write server takes per Redis INCR
export const CODE_LEN = 7;   // 62^7 ≈ 3.5 trillion codes
export const RACK = 5;       // cache slots (LRU)
export const WINDOW = 16;    // newest rows the drawer shows; GETs hit these, newest hottest

export function base62(n, len = CODE_LEN) {
  let s = "";
  do { s = ALPHABET[n % 62] + s; n = Math.floor(n / 62); } while (n > 0);
  return s.padStart(len, "0");
}

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Zipf over recency rank: P(rank r) ∝ 1 / r^1.1, rank 1 = newest link.
const WEIGHTS = Array.from({ length: WINDOW }, (_, i) => 1 / Math.pow(i + 1, 1.1));
const TOTAL = WEIGHTS.reduce((a, b) => a + b, 0);

export function createSystem({ batch = 1000412, local = 796, seed = 7 } = {}) {
  const s = {
    redis: batch,          // last value Redis INCR returned
    local,                 // next offset inside the held batch
    rows: [],              // ids in the URL table, oldest first (PK order = id order)
    rack: [],              // cached ids, MRU first
    hits: 0, gets: 0,
    rand: rng(seed),
  };
  return s;
}

export function currentId(s) { return s.redis * BATCH + s.local - 1; }

// POST /urls: take the next id from the held batch, INCR Redis when it runs out.
export function post(s) {
  let incr = false;
  if (s.local >= BATCH) { s.redis += 1; s.local = 0; incr = true; }
  const id = s.redis * BATCH + s.local;
  s.local += 1;
  s.rows.push(id);
  return { kind: "post", id, code: base62(id), incr, batch: s.redis };
}

export function pick(s) {
  let u = s.rand() * TOTAL, r = 0;
  while (r < WINDOW - 1 && (u -= WEIGHTS[r]) > 0) r++;
  return s.rows[Math.max(0, s.rows.length - 1 - r)];
}

// GET /{code}: cache-aside. Hit: move to MRU. Miss: PK lookup in the table, then fill the cache, evicting LRU.
export function get(s, id = pick(s)) {
  const slot = s.rack.indexOf(id);
  s.gets += 1;
  let evicted = null;
  if (slot >= 0) { s.hits += 1; s.rack.splice(slot, 1); }
  else if (s.rack.length >= RACK) evicted = s.rack.pop();
  s.rack.unshift(id);
  return { kind: "get", id, code: base62(id), hit: slot >= 0, slot, row: s.rows.indexOf(id), evicted };
}

export function hitRate(s) { return s.gets ? s.hits / s.gets : 0; }

// One tour cycle: a write then five reads. Warm the system up before showing it.
export const CYCLE = ["post", "get", "get", "get", "get", "get"];

export function warm(s, cycles = 200) {
  const start = s.redis * BATCH + s.local - WINDOW - 2;
  for (let id = start; id < s.redis * BATCH + s.local; id++) s.rows.push(id);
  for (let i = 0; i < cycles; i++) for (const k of CYCLE) k === "post" ? post(s) : get(s);
  s.rows = s.rows.slice(-WINDOW - 2);
  return s;
}
