// The hybrid fan-out rule from design-data.js (news-feed): fan out on write for normal
// authors, keep a celebrity's posts in one shared cache and merge them in at read time.
export const BOXES = 8;                 // follower pigeonholes drawn (one is the reader's)
export const READER = 5;                // the follower whose feed we open
export const THRESHOLD = 1_000_000;     // ponytail: illustrative cut-off; real systems tune it
export const AUTHORS = {
  normal: { followers: BOXES },
  celebrity: { followers: 100_000_000 }, // "celebrities have 100M+"
};

export function planOf(kind) {
  const { followers } = AUTHORS[kind];
  const fanout = followers < THRESHOLD;
  return {
    kind,
    followers,
    fanout,
    writes: fanout ? followers : 1,        // one feed-list prepend per follower, or one cache write
    avoided: fanout ? 0 : followers,       // writes a pure fan-out-on-write would have cost
    reads: fanout ? 1 : 2,                 // feed lookup, plus the celebrity cache merged at read
  };
}

export const fmt = (n) => (n >= 1e6 ? `${n / 1e6}M` : n >= 1e3 ? `${n / 1e3}k` : String(n));

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = planOf("normal"), c = planOf("celebrity");
  console.assert(n.fanout && n.writes === BOXES && n.reads === 1, "normal fans out");
  console.assert(!c.fanout && c.writes === 1 && c.avoided === 1e8 && c.reads === 2, "celebrity is pulled");
  console.assert(fmt(1e8) === "100M", "fmt");
  console.log("model ok", n, c);
}
