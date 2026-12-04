// node anatomy/uber/check.mjs: the model's self-check.
import assert from "node:assert/strict";
import * as M from "./model.mjs";

assert.equal(M.geohash(57.64911, 10.40744, 11), "u4pruydqqvj");      // Wikipedia's example
assert.equal(M.cellId(2, 2), M.geohash(37.7749, -122.4194));          // centre cell holds SF
const sim = M.createSim(Infinity);
const r1 = M.request(sim, 90, 58);
assert.equal(r1.driver, "D1"); assert.equal(r1.candidates.length, 4);
M.advance(sim, 3.7);
const r2 = M.request(sim, 128, 70);
assert.deepEqual(r2.skipped, ["D1"]); assert.equal(r2.driver, "D2");  // D1 locked: NX fails
M.advance(sim, 6.7); assert.equal(r2.state, "matched");
M.advance(sim, 10.1); assert.equal(r1.driver, "D3"); assert.equal(r1.expired, "D1"); // TTL expired, re-searched
M.advance(sim, 13.1); assert.equal(r1.state, "matched");
assert.equal(Object.keys(sim.locks).length, 0);
console.log("model ok", M.cellId(2, 2), r1.km.toFixed(2), "km", M.CW.toFixed(2), M.CD.toFixed(2));
