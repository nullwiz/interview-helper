// Pure model: Counter(nums) then heapq.nlargest(k, counts, key=counts.get), step by step.
// The bench has 3 tally pucks and 2 heap bays, enough for every test in grind-data.js.
// ponytail: k <= 2 and <= 3 distinct values; a bigger bench needs more bays and general sift moves.
export const TESTS = [
  { nums: [1, 1, 1, 2, 2, 3], k: 2, want: [1, 2] },
  { nums: [7, 7, 8, 8, 8, 9, 9, 9, 9], k: 1, want: [9] },
  { nums: [4, 4, 5, 5, 6], k: 2, want: [4, 5] },
  { nums: [1], k: 1, want: [1] },
];

// Places: { at: "home", p } | { at: "bay", i } | { at: "stage" }
// Steps: { kind: "count", chip, puck, level } | { kind: "move", puck, to, say } | { kind: "done" }
export function simulate(nums, k) {
  const values = [], counts = [];
  const steps = [];
  nums.forEach((v, chip) => {
    let p = values.indexOf(v);
    if (p < 0) { p = values.length; values.push(v); counts.push(0); }
    steps.push({ kind: "count", chip, puck: p, level: counts[p], counts: counts.map((c, i) => (i === p ? c + 1 : c)) });
    counts[p]++;
  });
  const n = values.length;
  // heapq.nlargest: heap entries are (key, order, elem) with order 0, -1, -2 ... so earlier wins ties.
  const less = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const heap = [];
  const move = (puck, to, say) => steps.push({ kind: "move", puck, to, say, heap: heap.map((e) => e[2]) });
  for (let p = 0; p < Math.min(k, n); p++) {
    heap.push([counts[p], -p, p]);
    move(p, { at: "bay", i: p }, `push ${values[p]}×${counts[p]}`);
  }
  if (heap.length === 2 && less(heap[1], heap[0])) { // heapify
    const [a, b] = heap;
    heap.length = 0;
    move(a[2], { at: "stage" }, "heapify swap");
    heap.push(b);
    move(b[2], { at: "bay", i: 0 }, "heapify swap");
    heap.push(a);
    move(a[2], { at: "bay", i: 1 }, "heapify swap");
  }
  for (let p = k; p < n; p++) {
    const entry = [counts[p], -p, p];
    const root = heap[0];
    move(p, { at: "stage" }, `${values[p]}×${counts[p]} vs root ${values[root[2]]}×${root[0]}`);
    if (root[0] < counts[p]) { // nlargest's `if top < k`: strictly bigger evicts
      heap.shift();
      move(root[2], { at: "home", p: root[2] }, `${counts[p]} > ${root[0]}: ${values[root[2]]} out`);
      if (heap.length === 1 && less(heap[0], entry)) {
        move(heap[0][2], { at: "bay", i: 0 }, `sift ${values[p]} down`);
        heap.push(entry);
        move(p, { at: "bay", i: 1 }, `sift ${values[p]} down`);
      } else {
        heap.unshift(entry);
        move(p, { at: "bay", i: 0 }, `${values[p]} to root`);
      }
    } else {
      move(p, { at: "home", p }, `${counts[p]} ≤ ${root[0]}: ${values[p]} back`);
    }
  }
  const answer = [...heap].sort((a, b) => (less(a, b) ? 1 : -1)).map((e) => values[e[2]]);
  steps.push({ kind: "done", heap: heap.map((e) => e[2]) });
  return { values, counts, steps, answer };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const t of TESTS) {
    const r = simulate(t.nums, t.k);
    const ok = [...r.answer].sort().join() === [...t.want].sort().join();
    console.log(ok ? "ok" : "FAIL", JSON.stringify(t.nums), t.k, "->", JSON.stringify(r.answer), r.steps.filter((s) => s.kind === "move").map((s) => s.say).join(" | "));
    if (!ok) process.exitCode = 1;
  }
}
