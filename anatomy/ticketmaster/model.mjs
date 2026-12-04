// Seat holds as in design-data.js (ticketmaster): Redis `SET ticket:{id} {user} NX EX 600` for the hold,
// then a conditional UPDATE on the payment webhook flips held -> booked. Pure; inlined into the page.
export const TTL = 600; // seconds a hold lives

export const boardOf = (n) => Array.from({ length: n }, () => ({ state: "free", user: null, until: 0 }));

// A hold past its TTL is simply gone: Redis expired the key, nobody ran a cleanup.
export const stateAt = (seat, now) => (seat.state === "held" && now >= seat.until ? "free" : seat.state);

export const ttlOf = (seat, now) => (stateAt(seat, now) === "held" ? seat.until - now : 0);

// SET NX EX: succeeds only when no live key exists. Commands are applied one at a time.
export function reserve(board, i, user, now, ttl = TTL) {
  if (stateAt(board[i], now) !== "free") return false;
  board[i] = { state: "held", user, until: now + ttl };
  return true;
}

// UPDATE tickets SET status='booked' WHERE id=? AND held by this user and not expired.
export function confirm(board, i, user, now) {
  const seat = board[i];
  if (stateAt(seat, now) !== "held" || seat.user !== user) return false;
  board[i] = { state: "booked", user, until: Infinity };
  return true;
}

export function countsOf(board, now) {
  const c = { free: 0, held: 0, booked: 0 };
  for (const seat of board) c[stateAt(seat, now)]++;
  return c;
}
