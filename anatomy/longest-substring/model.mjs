// The grind-data.js solution, recorded step by step. Pure; inlined into the page via toString().
export function trace(s) {
  const last = {};
  let left = 0, best = 0;
  const steps = [{ right: -1, left: 0, best: 0, ch: "", seen: -1, jump: false, last: {} }];
  for (let right = 0; right < s.length; right++) {
    const ch = s[right];
    const seen = ch in last ? last[ch] : -1;
    const jump = seen >= left;            // the "last[ch] >= left" trap: a stale index left of the window is ignored
    if (jump) left = seen + 1;
    last[ch] = right;
    best = Math.max(best, right - left + 1);
    steps.push({ right, left, best, ch, seen, jump, last: { ...last } });
  }
  return steps;
}
