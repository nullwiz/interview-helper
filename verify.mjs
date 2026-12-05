// Runs every reference solution in grind-data.js against its own tests with the local python3,
// using the same harness the browser runs in Pyodide. Also runs every guided chapter's example and
// checks its highlight anchors and recordings. Usage: node verify.mjs
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const src = ['grind-data.js', 'guided-data.js', 'guided-audio.js'].map(f => readFileSync(new URL('./' + f, import.meta.url), 'utf8')).join(';\n');
const { HARNESS, PROBLEMS, CARDS, TARGETS, GUIDED, GUIDED_AUDIO, guidedHash } =
  new Function(src + '; return { HARNESS, PROBLEMS, CARDS, TARGETS, GUIDED, GUIDED_AUDIO, guidedHash };')();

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
const stale = Object.keys(TARGETS).filter(id => !ids.includes(id));
if (untargeted.length || stale.length) { console.log('FAIL targets', { untargeted, stale }); process.exit(1); }
console.assert(CARDS.every(c => c.length === 3), 'malformed card');

const known = { p: new Set(ids), c: new Set(CARDS.map(c => c[0])) };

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

const input = JSON.stringify(PROBLEMS);
const run = spawnSync(process.env.PYTHON || 'python3', ['-c', HARNESS + driver], { input, encoding: 'utf8' });
process.stdout.write(run.stdout + run.stderr);
if (run.status) process.exit(run.status);

// ── Other languages. specs.js must cover every problem (regenerate it with tools/specs.py), its expected answers
// must be what the Python reference returns, every JavaScript starter must run, and every solution under
// solutions/<language>/ must pass, for each language whose toolchain is installed here.
const { LANGS, programFiles, readRun } = createRequire(import.meta.url)('./langs.js');
const { SPECS, PYTHON_ONLY } = new Function(readFileSync(new URL('./specs.js', import.meta.url), 'utf8') + '; return { SPECS, PYTHON_ONLY };')();
const RUNNERS = JSON.parse(readFileSync(new URL('./runners.json', import.meta.url), 'utf8'));
const lbad = [];
const missing = ids.filter(id => !SPECS[id] && !PYTHON_ONLY[id]), extra = Object.keys({ ...SPECS, ...PYTHON_ONLY }).filter(id => !ids.includes(id));
if (missing.length || extra.length) lbad.push(`specs.js is out of date (run tools/specs.py): new ${missing.join(', ') || '-'}; gone ${extra.join(', ') || '-'}`);
const has = cmd => spawnSync('sh', ['-c', `command -v ${cmd}`]).status === 0;
const wayFor = lang => (RUNNERS[lang] || []).find(w => has(w.needs));
function runSpec(lang, id, code) {
  const way = wayFor(lang), dir = mkdtempSync(join(tmpdir(), `verify-${lang}-`));
  try {
    for (const [f, src] of Object.entries(programFiles(LANGS[lang], SPECS[id], code))) writeFileSync(join(dir, f), src);
    let r;
    for (const [k, step] of way.steps.entries()) {
      r = spawnSync(step[0], step.slice(1), { cwd: dir, encoding: 'utf8', timeout: 120000 });
      if (r.status !== 0 && k < way.steps.length - 1) return { error: 'did not compile: ' + (r.stderr || '').slice(0, 800) };
    }
    return readRun(SPECS[id], LANGS[lang], r.stdout || '', r.stderr || '');
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const byId = Object.fromEntries(PROBLEMS.map(p => [p.id, p]));
for (const id of Object.keys(SPECS)) {
  const py = runSpec('python', id, byId[id].solution);
  const wrong = py.error || py.results.find(r => !r.ok);
  if (wrong) lbad.push(`${id}: the Python reference fails its own spec: ${JSON.stringify(wrong).slice(0, 300)}`);
  const js = runSpec('javascript', id, LANGS.javascript.starter(SPECS[id]));
  if (js.error || js.results.some(r => r.err?.startsWith('Did not run'))) lbad.push(`${id}: the JavaScript starter does not run`);
}
const solved = {}, skipped = new Set();
for (const lang of existsSync(new URL('./solutions', import.meta.url)) ? readdirSync(new URL('./solutions', import.meta.url)) : []) {
  if (!LANGS[lang]) { lbad.push(`solutions/${lang}: no such language in langs.js`); continue; }
  if (!wayFor(lang)) { skipped.add(lang); continue; }
  for (const file of readdirSync(new URL(`./solutions/${lang}`, import.meta.url))) {
    const id = file.replace(/\.[^.]+$/, '');
    if (!SPECS[id]) { lbad.push(`solutions/${lang}/${file}: no language-neutral tests for ${id}`); continue; }
    const r = runSpec(lang, id, readFileSync(new URL(`./solutions/${lang}/${file}`, import.meta.url), 'utf8'));
    const wrong = r.error || r.results.find(x => !x.ok);
    if (wrong) lbad.push(`solutions/${lang}/${file}: ${JSON.stringify(wrong).slice(0, 300)}`);
    else solved[lang] = (solved[lang] || 0) + 1;
  }
}
if (lbad.length) { console.log('FAIL languages\n' + lbad.join('\n')); process.exit(1); }
console.log(`${Object.keys(SPECS).length} problems in every language (${Object.keys(PYTHON_ONLY).length} Python-only); solutions pass: ` +
  Object.entries(solved).map(([l, n]) => `${LANGS[l].name} ${n}`).join(', ') + (skipped.size ? `; not checked, no toolchain here: ${[...skipped].join(', ')}` : ''));
