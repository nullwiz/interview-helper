// Two Sum, the solution from grind-data.js, recorded step by step.
export const TESTS = [
  { nums: [2, 7, 11, 15], target: 9, want: [0, 1] },
  { nums: [3, 2, 4], target: 6, want: [1, 2] },
  { nums: [3, 3], target: 6, want: [0, 1] },
  { nums: [-1, -2, -3, -4, -5], target: -8, want: [2, 4] },
];

export function trace(nums, target) {
  const seen = new Map(); // value -> index, in filing order
  const steps = [];
  for (let i = 0; i < nums.length; i++) {
    const x = nums[i];
    const need = target - x;
    if (seen.has(need)) {
      const j = seen.get(need);
      steps.push({ i, x, need, hit: j, slot: [...seen.keys()].indexOf(need), size: seen.size, answer: [j, i] });
      return steps;
    }
    seen.set(x, i); // insert AFTER checking
    steps.push({ i, x, need, hit: -1, slot: seen.size - 1, size: seen.size });
  }
  return steps;
}

for (const t of TESTS) {
  const last = trace(t.nums, t.target).at(-1);
  if (String(last.answer) !== String(t.want)) throw new Error(`two-sum model: ${t.nums} -> ${last.answer}, want ${t.want}`);
}
