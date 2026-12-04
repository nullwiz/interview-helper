// The two-pointer trap from grind-data.js, recorded one loop iteration at a time.
export function trapSteps(height) {
  let l = 0, r = height.length - 1, lm = 0, rm = 0, water = 0;
  const level = height.map(() => null);
  const states = [{ l, r, lm, rm, water, level: [...level], side: null, col: null }];
  while (l < r) {
    let side, col;
    if (height[l] < height[r]) {
      lm = Math.max(lm, height[l]); water += lm - height[l]; level[l] = lm; side = "L"; col = l; l += 1;
    } else {
      rm = Math.max(rm, height[r]); water += rm - height[r]; level[r] = rm; side = "R"; col = r; r -= 1;
    }
    states.push({ l, r, lm, rm, water, level: [...level], side, col });
  }
  return states;
}
