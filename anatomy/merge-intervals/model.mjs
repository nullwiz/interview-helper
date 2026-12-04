// The real algorithm, traced. Inputs are the non-empty tests of 'merge-intervals' in grind-data.js.
export const TESTS = [
  { input: [[1, 3], [2, 6], [8, 10], [15, 18]], expect: [[1, 6], [8, 10], [15, 18]] },
  { input: [[1, 4], [4, 5]], expect: [[1, 5]] },
  { input: [[1, 4], [2, 3]], expect: [[1, 4]] },
  { input: [[8, 10], [1, 3], [2, 6]], expect: [[1, 6], [8, 10]] },
];

// Same as the solution: sorted() (start, then end), then one sweep. Each step records what the sweep saw.
export function trace(intervals) {
  const order = intervals.map((_, i) => i).sort((a, b) => intervals[a][0] - intervals[b][0] || intervals[a][1] - intervals[b][1]);
  const merged = [];
  const steps = [];
  for (const rod of order) {
    const [start, end] = intervals[rod];
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) {
      const before = [...last];
      last[1] = Math.max(last[1], end);
      steps.push({ rod, merge: true, into: merged.length - 1, before, after: [...last] });
    } else {
      steps.push({ rod, merge: false, into: merged.length, before: last ? [...last] : null, after: [start, end] });
      merged.push([start, end]);
    }
  }
  return { order, steps, merged };
}

export function check() {
  for (const { input, expect } of TESTS) {
    const got = JSON.stringify(trace(input).merged);
    if (got !== JSON.stringify(expect)) throw new Error(`merge(${JSON.stringify(input)}) = ${got}, want ${JSON.stringify(expect)}`);
  }
  if (trace([]).merged.length !== 0) throw new Error("merge([]) should be []");
}
