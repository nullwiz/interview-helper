// Kahn's algorithm exactly as the grind solution runs it, recorded step by step.
// A pin is one prerequisite edge [course, pre]: it sits in `course` and is pulled when `pre` is taken.
export function kahn(n, prerequisites) {
  const pins = prerequisites.map(([course, pre], id) => ({ id, course, owner: pre }));
  const graph = Array.from({ length: n }, () => []);
  const indegree = Array(n).fill(0);
  for (const pin of pins) { graph[pin.owner].push(pin); indegree[pin.course] += 1; }
  const pinned = new Set(pins.map((pin) => pin.id));
  const snap = (queue, taken, moved, phase) => ({ queue: [...queue], taken: [...taken], pinned: [...pinned], indegree: [...indegree], moved, phase });
  const states = [snap([], [], null, "loaded")];
  const queue = [];
  for (let i = 0; i < n; i++) if (indegree[i] === 0) queue.push(i);
  const taken = [];
  states.push(snap(queue, taken, queue[0] ?? null, "queue built"));
  while (queue.length) {
    const node = queue.shift();
    taken.push(node);
    for (const pin of graph[node]) {
      pinned.delete(pin.id);
      indegree[pin.course] -= 1;
      if (indegree[pin.course] === 0) queue.push(pin.course);
    }
    states.push(snap(queue, taken, node, "took " + node));
  }
  const verdict = taken.length === n;
  states[states.length - 1].verdict = verdict;
  return { n, prerequisites, pins, states, verdict };
}

// The grind tests, so a broken model fails the build.
const TESTS = [[2, [[1, 0]], true], [2, [[1, 0], [0, 1]], false], [4, [[1, 0], [2, 1], [3, 2]], true], [3, [[0, 1], [1, 2], [2, 0]], false], [1, [], true]];
for (const [n, pre, want] of TESTS) {
  const got = kahn(n, pre).verdict;
  if (got !== want) throw new Error(`can_finish(${n}, ${JSON.stringify(pre)}) gave ${got}, want ${want}`);
}
