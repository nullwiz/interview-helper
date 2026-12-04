// The real LRU cache (hash map + doubly linked list, as in grind-data.js), run on its tests, recording every op.
// A snapshot is what the machine shows after an op: cards on the rail (most recent first), cards in the bin.

class Node { constructor(key, value, serial) { Object.assign(this, { key, value, serial, prev: null, next: null }); } }

class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    this.nodes = new Map();
    this.head = new Node(); this.tail = new Node();   // head.next is oldest, tail.prev is newest
    this.head.next = this.tail; this.tail.prev = this.head;
    this.serial = 0; this.bin = []; this.touched = null; this.missed = null;
  }
  unlink(n) { n.prev.next = n.next; n.next.prev = n.prev; }
  append(n) { const last = this.tail.prev; last.next = this.tail.prev = n; n.prev = last; n.next = this.tail; }
  get(key) {
    if (!this.nodes.has(key)) { this.missed = key; return -1; }
    const n = this.nodes.get(key);
    this.unlink(n); this.append(n); this.touched = n.serial;
    return n.value;
  }
  put(key, value) {
    let serial = this.serial;
    if (this.nodes.has(key)) { serial = this.nodes.get(key).serial; this.unlink(this.nodes.get(key)); }   // same card, new value
    else this.serial++;
    const n = new Node(key, value, serial);
    this.nodes.set(key, n); this.append(n); this.touched = serial;
    if (this.nodes.size > this.capacity) {
      const oldest = this.head.next;
      this.unlink(oldest); this.nodes.delete(oldest.key);
      this.bin.push({ serial: oldest.serial, key: oldest.key, value: oldest.value });
    }
    return null;
  }
  rail() {   // newest first
    const out = [];
    for (let n = this.tail.prev; n !== this.head; n = n.prev) out.push({ serial: n.serial, key: n.key, value: n.value });
    return out;
  }
}

export function run(capacity, ops) {
  const c = new LRUCache(capacity);
  const snaps = [{ op: "LRUCache(" + capacity + ")", result: null, rail: [], bin: [], touched: null, missed: null }];
  for (const [name, ...args] of ops) {
    c.touched = c.missed = null;
    const result = c[name](...args);
    snaps.push({ op: `${name}(${args.join(", ")})`, result, rail: c.rail(), bin: c.bin.map((b) => ({ ...b })), touched: c.touched, missed: c.missed });
  }
  return { capacity, snaps };
}

// The first two tests from grind-data.js (both capacity 2), with their expected outputs.
export const TESTS = [
  { capacity: 2, ops: [["put", 1, 1], ["put", 2, 2], ["get", 1], ["put", 3, 3], ["get", 2], ["put", 4, 4], ["get", 1], ["get", 3], ["get", 4]], expect: [null, null, 1, null, -1, null, -1, 3, 4] },
  { capacity: 2, ops: [["put", 1, 1], ["put", 2, 2], ["put", 1, 10], ["put", 3, 3], ["get", 1], ["get", 2]], expect: [null, null, null, null, 10, -1] },
];

export const RUNS = TESTS.map((t) => {
  const r = run(t.capacity, t.ops);
  const got = r.snaps.slice(1).map((s) => s.result);
  if (JSON.stringify(got) !== JSON.stringify(t.expect)) throw new Error(`model disagrees with test: ${JSON.stringify(got)} vs ${JSON.stringify(t.expect)}`);
  return r;
});
