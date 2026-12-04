// Runs every reference solution in grind-data.js against its own tests with the local python3,
// using the same harness the browser runs in Pyodide. Also runs every guided chapter's example and
// checks its highlight anchors and recordings. Usage: node verify.mjs
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const src = ['grind-data.js', 'design-data.js', 'guided-data.js', 'guided-audio.js'].map(f => readFileSync(new URL('./' + f, import.meta.url), 'utf8')).join(';\n');
const { HARNESS, PROBLEMS, CARDS, TARGETS, FANCY, DESIGNS, GUIDED, GUIDED_AUDIO, guidedHash } =
  new Function(src + '; return { HARNESS, PROBLEMS, CARDS, TARGETS, FANCY, DESIGNS, GUIDED, GUIDED_AUDIO, guidedHash };')();

const driver = `
import sys
problems = json.load(sys.stdin)
bad = 0
for p in problems:
    compile(p["starter"], p["id"] + " starter", "exec")
    tests, setup = json.dumps(p["tests"]), p.get("setup", "")
    r = json.loads(run_tests(p["solution"], tests, setup))
    fails = [t for t in r.get("results", []) if not t["ok"]]
    if "error" in r or fails:
        bad += 1
        print("FAIL", p["id"], r.get("error") or fails)
    if p.get("fancy"):
        r = json.loads(run_tests(p["fancy"], tests, setup))
        fails = [t for t in r.get("results", []) if not t["ok"]]
        if "error" in r or fails:
            bad += 1
            print("FAIL", p["id"], "(fancy)", r.get("error") or fails)
    s = json.loads(run_tests(p["starter"], tests, setup))
    if "error" not in s and all(t["ok"] for t in s["results"]):
        bad += 1
        print("FAIL", p["id"], "starter already passes every test")
print(f"{len(problems) - bad}/{len(problems)} problems verified")
sys.exit(bad > 0)
`;

const ids = PROBLEMS.map(p => p.id);
console.assert(new Set(ids).size === ids.length, 'duplicate problem ids');
const untargeted = PROBLEMS.filter(p => p.group !== 'Python internals' && !TARGETS[p.id]).map(p => p.id);
const stale = [...Object.keys(TARGETS), ...Object.keys(FANCY)].filter(id => !ids.includes(id));
if (untargeted.length || stale.length) { console.log('FAIL targets', { untargeted, stale }); process.exit(1); }
console.assert(CARDS.every(c => c.length === 3), 'malformed card');

// Designs: every arrow joins boxes visible at its step, steps have captions, and no arrow runs through a third box.
const bad = [];
for (const d of DESIGNS) {
  const node = Object.fromEntries(d.nodes.map(n => [n[0], n]));
  if (Object.keys(node).length !== d.nodes.length) bad.push(`${d.id}: duplicate node id`);
  const cells = d.nodes.map(n => n[3] + ',' + n[4]);
  if (new Set(cells).size !== cells.length) bad.push(`${d.id}: two boxes in one cell`);
  const maxStep = Math.max(...d.nodes.map(n => n[5]), ...d.edges.map(e => e[3]));
  if (maxStep !== d.steps.length) bad.push(`${d.id}: ${maxStep} steps drawn, ${d.steps.length} captions`);
  for (const [a, b, , step] of d.edges) {
    if (!node[a] || !node[b]) { bad.push(`${d.id}: edge ${a}->${b} names a missing node`); continue; }
    if (step < Math.max(node[a][5], node[b][5])) bad.push(`${d.id}: edge ${a}->${b} shows before its boxes`);
    // Sample the segment in grid units; a box covers ±0.4 cols and ±0.28 rows around its cell (150x52 boxes on a 190x100 grid).
    for (const n of d.nodes) {
      if (n[0] === a || n[0] === b) continue;
      for (let t = 0.05; t < 0.95; t += 0.01) {
        const x = node[a][3] + (node[b][3] - node[a][3]) * t, y = node[a][4] + (node[b][4] - node[a][4]) * t;
        if (Math.abs(x - n[3]) < 0.4 && Math.abs(y - n[4]) < 0.28) { bad.push(`${d.id}: edge ${a}->${b} crosses box ${n[0]}`); break; }
      }
    }
  }
}
const known = { p: new Set(ids), d: new Set(['guide', ...DESIGNS.map(d => d.id)]), c: new Set(CARDS.map(c => c[0])) };
if (bad.length) { console.log('FAIL designs\n' + bad.join('\n')); process.exit(1); }
console.log(`${DESIGNS.length} designs check out`);

// Guided lessons: every highlight points at a real line (or card), every link target exists, every example runs.
const gbad = [], unrecorded = [], examples = [];
if (new Set(GUIDED.map(g => g.id)).size !== GUIDED.length) gbad.push('duplicate lesson id');
for (const g of GUIDED) {
  for (const ref of [g.for, ...(g.practice || [])].filter(Boolean)) if (!known[ref[0]]?.has(ref.slice(2))) gbad.push(`${g.id}: unknown ${ref}`);
  g.chapters.forEach((c, i) => {
    const at = `${g.id} chapter ${i + 1}`;
    if (!c.code === !c.cards) gbad.push(`${at}: needs exactly one of code or cards`);
    for (const s of c.say) {
      if (typeof s === 'string' || !s.hl) continue;
      if (c.cards) { if (!c.cards.some(k => k.k === s.hl)) gbad.push(`${at}: no card "${s.hl}"`); continue; }
      const lines = c.code.split('\n'), [from, to] = [s.hl].flat(), a = lines.findIndex(l => l.includes(from));
      if (a < 0 || !lines.some((l, n) => n >= a && l.includes(to ?? from))) gbad.push(`${at}: highlight ${JSON.stringify(s.hl)} matches no line`);
    }
    if (c.code) examples.push({ id: at, prelude: g.prelude || '', code: c.code });
    const rec = GUIDED_AUDIO[g.id]?.[i];
    if (!rec || rec.hash !== guidedHash(c) || !existsSync(new URL('./' + rec.src, import.meta.url))) unrecorded.push(at);
    else if (rec.starts.length !== c.say.length) gbad.push(`${at}: recording has ${rec.starts.length} sentences, text has ${c.say.length}`);
  });
}
const gdriver = `
import sys
bad = 0
for j in json.load(sys.stdin):
    r = json.loads(run_tests(j["prelude"], "[]", j["code"]))      # the page runs them the same way
    if "error" in r:
        bad += 1
        print("FAIL", j["id"], r["error"])
sys.exit(bad > 0)
`;
const grun = spawnSync(process.env.PYTHON || 'python3', ['-c', HARNESS + gdriver], { input: JSON.stringify(examples), encoding: 'utf8' });
process.stdout.write(grun.stdout + grun.stderr);
if (gbad.length || grun.status) { console.log('FAIL guided\n' + gbad.join('\n')); process.exit(1); }
console.log(`${GUIDED.length} guided lessons: ${examples.length} examples run, every highlight lands`);
// Not a failure: the page reads these with the browser's voice until they are re-recorded.
if (unrecorded.length) console.log(`  ${unrecorded.length} chapter(s) have no current recording (uv run tools/narrate.py): ${unrecorded.slice(0, 4).join(', ')}${unrecorded.length > 4 ? ', …' : ''}`);

// The fancy solutions use pairwise and bisect(key=), so they need Python 3.10+: PYTHON=python3.12 node verify.mjs
const input = JSON.stringify(PROBLEMS.map(p => ({ ...p, fancy: FANCY[p.id]?.[1] })));
const run = spawnSync(process.env.PYTHON || 'python3', ['-c', HARNESS + driver], { input, encoding: 'utf8' });
process.stdout.write(run.stdout + run.stderr);
process.exit(run.status);
