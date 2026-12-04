// Token bucket, the same arithmetic as the Redis Lua script: refill from elapsed time, cap, then take one if whole.
export const CAP = 6;
export const RATES = [0.25, 0.5, 1, 2];

export function refill(b, now) {
  return { ...b, tokens: Math.min(b.cap, b.tokens + Math.max(0, now - b.last) * b.rate), last: now };
}

export function take(b, now) {
  const r = refill(b, now);
  if (r.tokens >= 1) return { bucket: { ...r, tokens: r.tokens - 1 }, allowed: true };
  return { bucket: r, allowed: false, retryAfter: (1 - r.tokens) / r.rate };
}

// Self-check: a full bucket of 6 at 0.5/s hit by 10 requests 0.5 s apart.
export function check() {
  let b = { tokens: CAP, last: 0, rate: 0.5, cap: CAP };
  const out = [];
  for (let i = 0; i < 10; i++) {
    const r = take(b, i * 0.5);
    b = r.bucket;
    out.push(r.allowed ? 1 : 0);
  }
  // 6 + 0.25 per gap: 1-7 pass, 8 sees 0.75 (429), 9 sees 1.0 (pass), 10 sees 0.25 (429)
  const want = "1111111010";
  if (out.join("") !== want) throw new Error(`token bucket check: ${out.join("")} != ${want}`);
  return true;
}
