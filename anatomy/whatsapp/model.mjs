// Pure model of the chat delivery path in design-data.js 'whatsapp':
// persist first (message + inbox row, then ack the sender), publish on the recipient's
// pub/sub channel (fire-and-forget), push to whichever chat server holds the recipient's
// socket, delete the inbox row on the recipient's ack, drain the inbox on reconnect.
// One token travels at a time; each step names a leg the figure draws.

export const SLOTS = 4; // card slots in the inbox tray

export function createChat() {
  return { nextId: 1, bob: { online: true, panel: 1 }, inbox: [], msgs: [], queue: [], step: null, pending: new Set(), flash: 0, last: null };
}

const msgOf = (s, id) => s.msgs.find((m) => m.id === id);

// Sender side: Alice -> her chat server (panel 0) -> inbox store -> back to the server -> sender ack -> publish.
export function send(s) {
  const id = s.nextId++;
  s.msgs.push({ id, state: "sent", slot: -1 });
  s.last = id;
  s.queue.push(
    { leg: "cordA", dir: 1, dur: 1.1, id },
    { leg: "harn0", dir: 1, dur: 0.7, id, end: store },
    { leg: "harn0", dir: -1, dur: 0.45, id, end: ackSender },
    { leg: "up0", dir: 1, dur: 1.0, id, end: route },
  );
  return id;
}

function store(s, step) {
  const m = msgOf(s, step.id);
  const used = new Set(s.msgs.filter((x) => s.inbox.includes(x.id)).map((x) => x.slot));
  m.slot = [...Array(SLOTS).keys()].find((k) => !used.has(k)) ?? -1; // ponytail: >4 waiting rows still count, just no card drawn
  s.inbox.push(m.id);
  m.state = "stored";
}
const ackSender = (s, step) => { msgOf(s, step.id).serverAck = true; };

// At the pub/sub hub: whichever server subscribed to Bob's channel gets it; nobody subscribed means it is dropped.
function route(s, step) {
  if (s.bob.online && !s.pending.has(step.id)) {
    s.queue.unshift(...deliverSteps(s, step.id, "up" + s.bob.panel, -1, 1.0));
  } else {
    s.queue.unshift({ leg: "fizzle", dir: 1, dur: 0.7, id: step.id });
  }
}

function deliverSteps(s, id, firstLeg, dir, dur) {
  s.pending.add(id);
  const p = s.bob.panel;
  return [
    { leg: firstLeg, dir, dur, id, deliver: true },
    { leg: "cordB", dir: 1, dur: 1.1, id, deliver: true, end: delivered },
    { leg: "cordB", dir: -1, dur: 0.9, id, deliver: true },
    { leg: "harn" + p, dir: 1, dur: 0.7, id, deliver: true, end: acked },
  ];
}

function delivered(s, step) { msgOf(s, step.id).state = "delivered"; s.flash = 1.2; }
function acked(s, step) {
  const m = msgOf(s, step.id);
  m.state = "acked";
  s.inbox = s.inbox.filter((x) => x !== m.id);
  s.pending.delete(m.id);
}

// Plug Bob in (to `panel`) or pull his cord. Pulling aborts any delivery in flight: the inbox row stays, so nothing is lost.
export function setBob(s, online, panel = s.bob.panel) {
  if (online === s.bob.online) return;
  s.bob = { online, panel };
  if (!online) {
    s.queue = s.queue.filter((x) => !x.deliver);
    if (s.step?.deliver) s.step = null;
    for (const id of s.pending) { const m = msgOf(s, id); if (m.state === "delivered") m.state = "stored"; }
    s.pending.clear();
    return;
  }
  s.queue.push({ leg: "wait", dir: 1, dur: 0.9, end: drain });
}

// Reconnect: the client pulls every row left in its inbox, straight from the store through its new server.
function drain(s) {
  const steps = s.inbox.filter((id) => !s.pending.has(id)).flatMap((id) => deliverSteps(s, id, "harn" + s.bob.panel, -1, 0.7));
  s.queue.unshift(...steps);
}

// Advance by dt seconds. Returns the active step and its progress 0..1, for the token.
export function tick(s, dt) {
  s.flash = Math.max(0, s.flash - dt);
  while (dt > 0) {
    if (!s.step) {
      if (!s.queue.length) return null;
      s.step = { ...s.queue.shift(), t: 0 };
    }
    const step = s.step;
    const use = Math.min(dt, step.dur - step.t);
    step.t += use;
    dt -= use;
    if (step.t >= step.dur - 1e-9) {
      s.step = null;
      step.end?.(s, step);
    }
  }
  return s.step ? { ...s.step, u: s.step.t / s.step.dur } : null;
}

export const busy = (s) => !!s.step || s.queue.length > 0;

export function readoutOf(s) {
  const m = msgOf(s, s.step?.id ?? s.last);
  const rows = s.inbox.length;
  const box = `inbox ${rows} row${rows === 1 ? "" : "s"}`;
  if (!m) return `Bob ${s.bob.online ? "online" : "offline"} · ${box}`;
  const waiting = m.state === "stored" && !s.bob.online && !busy(s) ? " · waiting" : "";
  return `msg ${m.id} · ${m.state}${waiting} · ${box}`;
}

// Self-check: node anatomy/whatsapp/model.mjs
if (import.meta.url === `file://${process.argv[1]}`) {
  const assert = (ok, what) => { if (!ok) { console.error("FAIL", what); process.exit(1); } };
  const run = (s) => { let guard = 0; while (busy(s) && guard++ < 1000) tick(s, 0.05); };
  const s = createChat();
  const a = send(s);
  tick(s, 1.15); tick(s, 0.7);
  assert(msgOf(s, a).state === "stored" && s.inbox.includes(a), "persisted before the sender ack");
  assert(!msgOf(s, a).serverAck, "no sender ack before the store answers");
  run(s);
  assert(msgOf(s, a).state === "acked" && s.inbox.length === 0, "online: delivered, acked, row deleted");
  setBob(s, false);
  const b = send(s), c = send(s);
  run(s);
  assert(msgOf(s, b).state === "stored" && msgOf(s, c).state === "stored" && s.inbox.length === 2, "offline: rows wait");
  setBob(s, true, 0);
  run(s);
  assert(msgOf(s, b).state === "acked" && msgOf(s, c).state === "acked" && s.inbox.length === 0, "reconnect drains the inbox");
  const d = send(s);
  tick(s, 1.1 + 0.7 + 0.45 + 1.0 + 1.0 + 0.5); // mid-way down Bob's cord
  setBob(s, false);
  run(s);
  assert(msgOf(s, d).state === "stored" && s.inbox.includes(d), "pulled mid-delivery: row kept");
  setBob(s, true, 1);
  run(s);
  assert(msgOf(s, d).state === "acked" && s.inbox.length === 0, "redelivered after reconnect");
  console.log("model ok");
}
