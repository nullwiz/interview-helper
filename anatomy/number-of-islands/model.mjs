// Pure model: the reference BFS from grind-data.js, recorded step by step.
// Each step is what the machine shows at one beat: where the head is, which cells
// are still raised (unvisited land), the queue, and the island count.
export const GRID = ["11000", "11000", "00100", "00011"]; // test 1, expects 3

export function trace(rows = GRID) {
  const g = rows.map((r) => [...r]);
  const R = g.length, C = g[0].length;
  const owner = g.map((r) => r.map(() => -1)); // island index once marked ("0" written)
  const steps = [];
  let count = 0;
  const snap = (kind, at, queue, extra = {}) =>
    steps.push({ kind, at, queue: queue.map((q) => [...q]), islands: count, owner: owner.map((r) => [...r]), ...extra });
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) {
      if (g[r][c] !== "1") { snap(owner[r][c] >= 0 ? "visited" : "water", [r, c], []); continue; }
      count += 1;
      g[r][c] = "0"; owner[r][c] = count - 1; // mark on enqueue
      const queue = [[r, c]];
      snap("found", [r, c], queue);
      while (queue.length) {
        const [cr, cc] = queue.shift();
        const added = [];
        for (const [nr, nc] of [[cr + 1, cc], [cr - 1, cc], [cr, cc + 1], [cr, cc - 1]])
          if (nr >= 0 && nr < R && nc >= 0 && nc < C && g[nr][nc] === "1") {
            g[nr][nc] = "0"; owner[nr][nc] = count - 1; queue.push([nr, nc]); added.push([nr, nc]);
          }
        snap("pop", [cr, cc], queue, { added });
      }
    }
  return { rows, steps, islands: count };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const assert = (await import("node:assert")).strict;
  const n = (rows) => trace(rows).islands;
  assert.equal(n(["11000", "11000", "00100", "00011"]), 3);
  assert.equal(n(["11110", "11010", "11000", "00000"]), 1);
  assert.equal(n(["101", "010", "101"]), 5);
  assert.equal(n(["0"]), 0);
  const t = trace();
  assert.equal(t.steps.filter((s) => s.kind === "pop").length, 7); // every land cell popped once
  console.log("model ok:", t.steps.length, "steps,", t.islands, "islands, max queue", Math.max(...t.steps.map((s) => s.queue.length)));
}
