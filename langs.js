// Languages. Every problem in specs.js can be solved in any language listed here; Python can also do the rest.
//
// A language is one entry in LANGS:
//   name, ext, mode (CodeMirror), where: 'browser' (runs in the page) or 'local' (needs ./run and a toolchain;
//   the commands are in runners.json), naming: how two_sum and sum_range are spelled ('snake' or 'camel'),
//   starter(spec): the code you start from, program(spec, code): your code plus a driver that runs every case.
//
// Every driver prints, for case i:   @@begin i   (then whatever your code prints)   @@case i <ms> <json or !error>
// and judge() below compares the JSON with the expected answer. To add a language: write the three functions,
// add its commands to runners.json, and a solution or two under solutions/<id>/ to prove it (node verify.mjs).

const MARK_BEGIN = '@@begin ', MARK_CASE = '@@case ';
const camelName = s => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
const pascalName = s => camelName(s).replace(/^./, c => c.toUpperCase());
// A parameter named after a keyword (Ruby's begin and end) gets an underscore.
const KEYWORDS = {
  ruby: 'alias and begin break case class def defined do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield',
  go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var',
  rust: 'as break const continue crate else enum extern false fn for if impl in let loop match mod move mut pub ref return self static struct super trait true type unsafe use where while',
  java: 'abstract boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static super switch synchronized this throw throws try void volatile while',
  cpp: 'auto bool break case catch char class const continue default delete do double else enum explicit extern false float for friend goto if inline int long namespace new operator private protected public register return short signed sizeof static struct switch template this throw true try typedef union unsigned using virtual void volatile while',
};
const safe = (lang, n) => (KEYWORDS[lang] || '').split(' ').includes(n) ? n + '_' : n;
const elemType = t => t.slice(0, -2);
const isList = t => t.endsWith('[]');
const depth = t => (t.match(/\[\]/g) || []).length;
const baseType = t => t.replace(/(\[\])+$/, '');
// What each case's arguments and each method's parameters are, whatever the spec's shape.
const caseArgs = (spec, c) => spec.cls ? c[0] : c.slice(0, -1);
const caseExpect = (spec, c) => c[c.length - 1];

// ── Judging: shared by every language
function normal(v, t) {
  if (t === 'void') return null;
  if (isList(t)) return v == null ? [] : Array.isArray(v) ? v.map(x => normal(x, elemType(t))) : v;
  if (t === 'ListNode' || t === 'TreeNode') return v == null ? [] : v;
  if (t === 'char' && typeof v === 'number') return String.fromCharCode(v);   // Go prints a byte as a number
  return v;
}
function same(a, b, approx) {
  if (approx && typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i], approx));
  return JSON.stringify(a) === JSON.stringify(b);
}
const sortJson = xs => [...xs].sort((a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); return x < y ? -1 : x > y ? 1 : 0; });
function judge(spec, c, got) {
  if (spec.cls) {
    const rets = c[1].map(([m]) => spec.methods.find(x => x[0] === m)[2]);
    const g = Array.isArray(got) ? got.map((v, i) => normal(v, rets[i] || 'void')) : got;
    return same(g, c[2].map((v, i) => normal(v, rets[i])), false);
  }
  let g = normal(got, spec.returns), e = caseExpect(spec, c);
  if (spec.compare === 'any-order' && Array.isArray(g)) { g = sortJson(g); e = sortJson(e); }
  if (spec.compare === 'any-order-nested' && Array.isArray(g)) { g = sortJson(g.map(x => Array.isArray(x) ? sortJson(x) : x)); e = sortJson(e.map(sortJson)); }
  return same(g, e, spec.compare === 'approx' || baseType(spec.returns) === 'float');
}
// How a case reads in the results, in the language's own spelling.
function caseLabel(spec, c, lang) {
  const name = n => lang.naming === 'camel' ? camelName(n) : n;
  const show = v => { const s = JSON.stringify(v); return s.length > 80 ? s.slice(0, 77) + '…' : s; };
  if (spec.cls) {
    const calls = c[1].map(([m, ...a]) => `${name(m)}(${a.map(show).join(', ')})`).join(', ');
    return `${spec.cls}(${c[0].map(show).join(', ')}): ${calls.length > 140 ? calls.slice(0, 137) + '…' : calls}`;
  }
  return `${name(spec.fn)}(${caseArgs(spec, c).map(show).join(', ')})`;
}
// Read a driver's output: results per case, and what was printed (overall and per case).
function readRun(spec, lang, stdout, extra = '') {
  const results = spec.cases.map(c => ({ call: caseLabel(spec, c, lang), ok: false, err: 'Did not run: the program stopped before this case.', out: '' }));
  const general = [];
  let cur = null;
  for (const line of stdout.split('\n')) {
    if (line.startsWith(MARK_BEGIN)) { cur = results[+line.slice(MARK_BEGIN.length)]; if (cur) cur.out = ''; continue; }
    if (line.startsWith(MARK_CASE)) {
      const rest = line.slice(MARK_CASE.length), i = +rest.split(' ')[0], ms = +rest.split(' ')[1];
      const payload = rest.split(' ').slice(2).join(' '), r = results[i], c = spec.cases[i];
      if (!r) continue;
      r.ms = Math.round(ms * 100) / 100;
      delete r.err;
      if (payload.startsWith('!')) { r.err = payload.slice(1).replaceAll(' | ', '\n'); r.ok = false; }
      else {
        let got;
        try { got = JSON.parse(payload); } catch { r.err = 'Unreadable result: ' + payload.slice(0, 200); cur = null; continue; }
        r.ok = judge(spec, c, got);
        r.got = JSON.stringify(got);
        r.exp = JSON.stringify(spec.cls ? c[2] : caseExpect(spec, c));
      }
      cur = null;
      continue;
    }
    if (cur) cur.out += line + '\n'; else general.push(line);
  }
  if (extra) results.filter(r => r.err?.startsWith('Did not run')).forEach(r => r.err += '\n' + extra.slice(0, 1500));
  return { results, out: general.join('\n').trim() };
}

// ── Literals: a value written in each language's own syntax, so the driver needs no JSON parser.
const jstr = s => JSON.stringify(s);
const cchar = ch => "'" + (ch === "'" ? "\\'" : ch === '\\' ? '\\\\' : ch) + "'";
const num = (v, t) => t === 'float' ? (Number.isInteger(v) ? v.toFixed(1) : String(v)) : String(v);
function litGo(v, t) {
  if (t === 'ListNode') return `__list([]int{${v.join(', ')}})`;
  if (t === 'TreeNode') return `__tree([]any{${v.map(x => x === null ? 'nil' : x).join(', ')}})`;
  if (isList(t)) return `${goType(t)}{${v.map(x => litGo(x, elemType(t))).join(', ')}}`;
  if (t === 'string') return jstr(v);
  if (t === 'char') return cchar(v);
  return t === 'bool' ? String(v) : num(v, t);
}
function litJava(v, t, top = true) {
  if (t === 'ListNode') return `Main.__list(new int[]{${v.join(', ')}})`;
  if (t === 'TreeNode') return `Main.__tree(new Integer[]{${v.map(x => x === null ? 'null' : x).join(', ')}})`;
  if (isList(t)) return `${top ? 'new ' + javaArray(t) : ''}{${v.map(x => litJava(x, elemType(t), false)).join(', ')}}`;
  if (t === 'string') return jstr(v);
  if (t === 'char') return cchar(v);
  if (t === 'long') return v + 'L';
  return t === 'bool' ? String(v) : num(v, t);
}
function litCpp(v, t, top = true) {
  if (t === 'ListNode') return `__list(vector<int>{${v.join(', ')}})`;
  if (t === 'TreeNode') return `__tree(vector<int>{${v.map(x => x === null ? '__NUL' : x).join(', ')}})`;
  if (isList(t)) return `${top ? cppType(t) : ''}{${v.map(x => litCpp(x, elemType(t), false)).join(', ')}}`;
  if (t === 'string') return `string(${jstr(v)})`;
  if (t === 'char') return cchar(v);
  if (t === 'long') return v + 'LL';
  return t === 'bool' ? String(v) : num(v, t);
}
const rustStr = s => jstr(s).replace(/\\u([0-9a-f]{4})/gi, '\\u{$1}').replace(/\\b/g, '\\u{8}').replace(/\\f/g, '\\u{c}');
function litRust(v, t) {
  if (t === 'ListNode') return `__list(vec![${v.join(', ')}])`;
  if (t === 'TreeNode') return `__tree(vec![${v.map(x => x === null ? 'None' : `Some(${x})`).join(', ')}])`;
  if (isList(t)) return `vec![${v.map(x => litRust(x, elemType(t))).join(', ')}]`;
  if (t === 'string') return `String::from(${rustStr(v)})`;
  if (t === 'char') return cchar(v);
  return t === 'bool' ? String(v) : num(v, t);
}

// ── Types in each language
const GO = { int: 'int', long: 'int', float: 'float64', bool: 'bool', string: 'string', char: 'byte', ListNode: '*ListNode', TreeNode: '*TreeNode', void: '' };
const goType = t => isList(t) ? '[]'.repeat(depth(t)) + GO[baseType(t)] : GO[t];
const JAVA = { int: 'int', long: 'long', float: 'double', bool: 'boolean', string: 'String', char: 'char', ListNode: 'ListNode', TreeNode: 'TreeNode', void: 'void' };
const JAVA_BOX = { int: 'Integer', long: 'Long', float: 'Double', bool: 'Boolean', string: 'String', char: 'Character' };
const javaArray = t => JAVA[baseType(t)] + '[]'.repeat(depth(t));
const javaList = t => isList(t) ? `List<${javaList(elemType(t))}>` : JAVA_BOX[t] || JAVA[t];
const javaParam = t => isList(t) ? javaArray(t) : JAVA[t];          // arrays in
const javaReturn = t => isList(t) ? javaList(t) : JAVA[t];           // Lists out
const CPP = { int: 'int', long: 'long long', float: 'double', bool: 'bool', string: 'string', char: 'char', ListNode: 'ListNode*', TreeNode: 'TreeNode*', void: 'void' };
const cppType = t => isList(t) ? `vector<${cppType(elemType(t))}>` : CPP[t];
const RUST = { int: 'i32', long: 'i64', float: 'f64', bool: 'bool', string: 'String', char: 'char', ListNode: 'Option<Box<ListNode>>', TreeNode: 'Option<Rc<RefCell<TreeNode>>>', void: '()' };
const rustType = t => isList(t) ? `Vec<${rustType(elemType(t))}>` : RUST[t];
const TS = { int: 'number', long: 'number', float: 'number', bool: 'boolean', string: 'string', char: 'string', ListNode: 'ListNode | null', TreeNode: 'TreeNode | null', void: 'void' };
const tsType = t => isList(t) ? (baseType(t) === 'ListNode' || baseType(t) === 'TreeNode' ? `(${TS[baseType(t)]})` : TS[baseType(t)]) + '[]'.repeat(depth(t)) : TS[t];
const PY = { int: 'int', long: 'int', float: 'float', bool: 'bool', string: 'str', char: 'str', ListNode: 'Optional[ListNode]', TreeNode: 'Optional[TreeNode]', void: 'None' };
const pyType = t => isList(t) ? 'list['.repeat(depth(t)) + PY[baseType(t)] + ']'.repeat(depth(t)) : PY[t];
const usesNode = (spec, n) => JSON.stringify([spec.params, spec.returns, spec.init, spec.methods]).includes(n);

// ── JavaScript and TypeScript: one driver, the cases as a JSON literal
const JS_NODES = `class ListNode { constructor(val = 0, next = null) { this.val = val; this.next = next; } }
class TreeNode { constructor(val = 0, left = null, right = null) { this.val = val; this.left = left; this.right = right; } }`;
const TS_NODES = `class ListNode { val: number; next: ListNode | null; constructor(val: number = 0, next: ListNode | null = null) { this.val = val; this.next = next; } }
class TreeNode { val: number; left: TreeNode | null; right: TreeNode | null;
  constructor(val: number = 0, left: TreeNode | null = null, right: TreeNode | null = null) { this.val = val; this.left = left; this.right = right; } }`;
const JS_DRIVER = (spec, code, typed) => {
  const any = typed ? ': any' : '';
  const call = spec.cls
    ? `const obj${any} = new ${spec.cls}(...c[0].map((v${any}, k${any}) => __in(v, SPEC.init[k][1]))); return c[1].map(([m, ...a]${any}) => { const t = SPEC.methods.find((x${any}) => x[0] === m); const r = obj[__name(m)](...a.map((v${any}, k${any}) => __in(v, t[1][k][1]))); return t[2] === 'void' ? null : __out(r, t[2]); });`
    : `return __out(${camelName(spec.fn)}(...c.slice(0, -1).map((v${any}, k${any}) => __in(v, SPEC.params[k][1]))), SPEC.returns);`;
  return `${typed ? TS_NODES : JS_NODES}
const __name = (m${any}) => m.replace(/_([a-z0-9])/g, (_${any}, c${any}) => c.toUpperCase());
function __in(v${any}, t${any})${any} {
  if (t === 'ListNode') { let h = null; for (let i = v.length - 1; i >= 0; i--) h = new ListNode(v[i], h); return h; }
  if (t === 'TreeNode') {
    if (!v.length || v[0] === null) return null;
    const root = new TreeNode(v[0]), q = [root]; let i = 1;
    for (let k = 0; k < q.length && i < v.length; k++) for (const side of ['left', 'right']) { const x = v[i++]; if (x !== null && x !== undefined) { const n = new TreeNode(x); (q[k] as any)[side] = n; q.push(n); } }
    return root;
  }
  return v;
}
function __out(v${any}, t${any})${any} {
  if (v === undefined) return null;
  if (t === 'ListNode') { const o = []; while (v && o.length < 100000) { o.push(v.val); v = v.next; } return o; }
  if (t === 'TreeNode') { const o = [], q = [v]; for (let k = 0; k < q.length && k < 200000; k++) { const n = q[k]; o.push(n ? n.val : null); if (n) q.push(n.left, n.right); } while (o.length && o[o.length - 1] === null) o.pop(); return o; }
  return v;
}
// ── your code
${code}
// ── the cases
const SPEC${any} = ${JSON.stringify({ ...spec, cases: undefined })};
const CASES${any} = ${JSON.stringify(spec.cases)};
for (let i = 0; i < CASES.length; i++) {
  const c = CASES[i];
  console.log('${MARK_BEGIN}' + i);
  const t0 = performance.now();
  try {
    const got = (() => { ${call} })();
    console.log('${MARK_CASE}' + i + ' ' + (performance.now() - t0).toFixed(3) + ' ' + JSON.stringify(got));
  } catch (e${any}) {
    console.log('${MARK_CASE}' + i + ' ' + (performance.now() - t0).toFixed(3) + ' !' + String(e && e.stack || e).split('\\n').slice(0, 5).join(' | '));
  }
}`.replace(/ as any/g, typed ? ' as any' : '');
};
function jsStarter(spec, typed) {
  const p = ps => ps.map(([n, t]) => typed ? `${camelName(n)}: ${tsType(t)}` : camelName(n)).join(', ');
  const r = t => typed ? `: ${tsType(t)}` : '';
  const nodes = ['ListNode', 'TreeNode'].filter(n => usesNode(spec, n)).map(n => n === 'ListNode'
    ? `// class ListNode { val${typed ? ': number' : ''}; next${typed ? ': ListNode | null' : ''} }   (already defined)`
    : `// class TreeNode { val${typed ? ': number' : ''}; left${typed ? ': TreeNode | null' : ''}; right${typed ? ': TreeNode | null' : ''} }   (already defined)`);
  const body = spec.cls
    ? `class ${spec.cls} {\n  constructor(${p(spec.init)}) {\n  }\n${spec.methods.map(([m, ps, t]) => `\n  ${camelName(m)}(${p(ps)})${r(t)} {\n  }\n`).join('')}}`
    : `function ${camelName(spec.fn)}(${p(spec.params)})${r(spec.returns)} {\n}`;
  return [...nodes, body].join('\n\n') + '\n';
}

// ── Go: your file and a driver file in package main
const GO_DRIVER = (spec) => {
  const out = (expr, t) => t === 'ListNode' ? `__unlist(${expr})` : t === 'TreeNode' ? `__untree(${expr})` : expr;
  const body = c => spec.cls
    ? `obj := Constructor(${c[0].map((v, k) => litGo(v, spec.init[k][1])).join(', ')})\n\t\tres := []any{}\n` + c[1].map(([m, ...a]) => {
      const [, ps, t] = spec.methods.find(x => x[0] === m), callExpr = `obj.${pascalName(m)}(${a.map((v, k) => litGo(v, ps[k][1])).join(', ')})`;
      return t === 'void' ? `\t\t${callExpr}\n\t\tres = append(res, nil)\n` : `\t\tres = append(res, ${out(callExpr, t)})\n`;
    }).join('') + `\t\t__done(${spec.cases.indexOf(c)}, t0, res)`
    : `__done(${spec.cases.indexOf(c)}, t0, ${out(`${camelName(spec.fn)}(${caseArgs(spec, c).map((v, k) => litGo(v, spec.params[k][1])).join(', ')})`, spec.returns)})`;
  return `package main

import (
\t"encoding/json"
\t"fmt"
\t"time"
)

type ListNode struct {
\tVal  int
\tNext *ListNode
}

type TreeNode struct {
\tVal   int
\tLeft  *TreeNode
\tRight *TreeNode
}

func __list(v []int) *ListNode {
\tvar h *ListNode
\tfor i := len(v) - 1; i >= 0; i-- {
\t\th = &ListNode{v[i], h}
\t}
\treturn h
}

func __unlist(n *ListNode) []int {
\tout := []int{}
\tfor n != nil && len(out) < 100000 {
\t\tout = append(out, n.Val)
\t\tn = n.Next
\t}
\treturn out
}

func __tree(v []any) *TreeNode {
\tif len(v) == 0 || v[0] == nil {
\t\treturn nil
\t}
\troot := &TreeNode{Val: v[0].(int)}
\tq, i := []*TreeNode{root}, 1
\tfor k := 0; k < len(q) && i < len(v); k++ {
\t\tfor side := 0; side < 2 && i < len(v); side++ {
\t\t\tif v[i] != nil {
\t\t\t\tn := &TreeNode{Val: v[i].(int)}
\t\t\t\tif side == 0 {
\t\t\t\t\tq[k].Left = n
\t\t\t\t} else {
\t\t\t\t\tq[k].Right = n
\t\t\t\t}
\t\t\t\tq = append(q, n)
\t\t\t}
\t\t\ti++
\t\t}
\t}
\treturn root
}

func __untree(r *TreeNode) []any {
\tout, q := []any{}, []*TreeNode{r}
\tfor k := 0; k < len(q) && k < 200000; k++ {
\t\tif q[k] == nil {
\t\t\tout = append(out, nil)
\t\t} else {
\t\t\tout = append(out, q[k].Val)
\t\t\tq = append(q, q[k].Left, q[k].Right)
\t\t}
\t}
\tfor len(out) > 0 && out[len(out)-1] == nil {
\t\tout = out[:len(out)-1]
\t}
\treturn out
}

func __ms(t0 time.Time) float64 { return float64(time.Since(t0).Microseconds()) / 1000 }

func __done(i int, t0 time.Time, v any) {
\tb, err := json.Marshal(v)
\tif err != nil {
\t\tfmt.Printf("${MARK_CASE}%d %.3f !%v\\n", i, __ms(t0), err)
\t\treturn
\t}
\tfmt.Printf("${MARK_CASE}%d %.3f %s\\n", i, __ms(t0), b)
}

func main() {
${spec.cases.map((c, i) => `\tfmt.Println("${MARK_BEGIN}${i}")
\tfunc() {
\t\tt0 := time.Now()
\t\tdefer func() {
\t\t\tif r := recover(); r != nil {
\t\t\t\tfmt.Printf("${MARK_CASE}%d %.3f !panic: %v\\n", ${i}, __ms(t0), r)
\t\t\t}
\t\t}()
\t\t${body(c)}
\t}()`).join('\n')}
}
`;
};
function goStarter(spec) {
  const p = ps => ps.map(([n, t]) => `${safe('go', camelName(n))} ${goType(t)}`).join(', ');
  const r = t => t === 'void' ? '' : ' ' + goType(t);
  const nodes = ['ListNode', 'TreeNode'].filter(n => usesNode(spec, n)).map(n => n === 'ListNode'
    ? '// type ListNode struct { Val int; Next *ListNode }   (already defined)'
    : '// type TreeNode struct { Val int; Left, Right *TreeNode }   (already defined)');
  const body = spec.cls
    ? `type ${spec.cls} struct {\n}\n\nfunc Constructor(${p(spec.init)}) ${spec.cls} {\n\treturn ${spec.cls}{}\n}\n` +
      spec.methods.map(([m, ps, t]) => `\nfunc (this *${spec.cls}) ${pascalName(m)}(${p(ps)})${r(t)} {\n${t === 'void' ? '' : `\treturn ${goZero(t)}\n`}}\n`).join('')
    : `func ${camelName(spec.fn)}(${p(spec.params)})${r(spec.returns)} {\n\treturn ${goZero(spec.returns)}\n}\n`;
  return `package main\n\n${nodes.length ? nodes.join('\n') + '\n\n' : ''}${body}`;
}
const goZero = t => isList(t) || t === 'ListNode' || t === 'TreeNode' ? 'nil' : t === 'bool' ? 'false' : t === 'string' ? '""' : '0';

// ── Java: one file; Main first (the source launcher runs the first class), your classes after it
const JAVA_DRIVER = (spec, code) => {
  const imports = code.match(/^\s*import\s+[\w.*]+\s*;\s*$/gm) || [];
  const rest = code.replace(/^\s*import\s+[\w.*]+\s*;\s*$/gm, '');
  const body = c => spec.cls
    ? `${spec.cls} obj = new ${spec.cls}(${c[0].map((v, k) => litJava(v, spec.init[k][1])).join(', ')});\n        List<Object> res = new ArrayList<>();\n` + c[1].map(([m, ...a]) => {
      const [, ps, t] = spec.methods.find(x => x[0] === m), callExpr = `obj.${camelName(m)}(${a.map((v, k) => litJava(v, ps[k][1])).join(', ')})`;
      return t === 'void' ? `        ${callExpr}; res.add(null);\n` : `        res.add(${callExpr});\n`;
    }).join('') + '        got = res;'
    : `got = new Solution().${camelName(spec.fn)}(${caseArgs(spec, c).map((v, k) => litJava(v, spec.params[k][1])).join(', ')});`;
  return `import java.util.*;
${[...new Set(imports.map(s => s.trim()))].join('\n')}

public class Main {
    static ListNode __list(int[] v) { ListNode h = null; for (int i = v.length - 1; i >= 0; i--) h = new ListNode(v[i], h); return h; }
    static TreeNode __tree(Integer[] v) {
        if (v.length == 0 || v[0] == null) return null;
        TreeNode root = new TreeNode(v[0]);
        List<TreeNode> q = new ArrayList<>(); q.add(root);
        int i = 1;
        for (int k = 0; k < q.size() && i < v.length; k++)
            for (int side = 0; side < 2 && i < v.length; side++, i++)
                if (v[i] != null) { TreeNode n = new TreeNode(v[i]); if (side == 0) q.get(k).left = n; else q.get(k).right = n; q.add(n); }
        return root;
    }
    static String __str(String s) {
        StringBuilder b = new StringBuilder("\\"");
        for (char ch : s.toCharArray()) {
            if (ch == '"' || ch == '\\\\') b.append('\\\\').append(ch);
            else if (ch < 32) b.append(String.format("\\\\u%04x", (int) ch));
            else b.append(ch);
        }
        return b.append('"').toString();
    }
    static String __json(Object o) {
        if (o == null) return "null";
        if (o instanceof String) return __str((String) o);
        if (o instanceof Character) return __str(String.valueOf(o));
        if (o instanceof Double || o instanceof Float) { double d = ((Number) o).doubleValue(); return Double.isFinite(d) ? String.valueOf(d) : "null"; }
        if (o instanceof Number || o instanceof Boolean) return String.valueOf(o);
        if (o instanceof ListNode) { List<Object> out = new ArrayList<>(); for (ListNode n = (ListNode) o; n != null && out.size() < 100000; n = n.next) out.add(n.val); return __json(out); }
        if (o instanceof TreeNode) {
            List<Object> out = new ArrayList<>(); List<TreeNode> q = new ArrayList<>(); q.add((TreeNode) o);
            for (int k = 0; k < q.size() && k < 200000; k++) { TreeNode n = q.get(k); out.add(n == null ? null : n.val); if (n != null) { q.add(n.left); q.add(n.right); } }
            while (!out.isEmpty() && out.get(out.size() - 1) == null) out.remove(out.size() - 1);
            return __json(out);
        }
        StringJoiner j = new StringJoiner(",", "[", "]");
        if (o instanceof Iterable) { for (Object x : (Iterable<?>) o) j.add(__json(x)); return j.toString(); }
        if (o.getClass().isArray()) { int n = java.lang.reflect.Array.getLength(o); for (int i = 0; i < n; i++) j.add(__json(java.lang.reflect.Array.get(o, i))); return j.toString(); }
        return __str(String.valueOf(o));
    }
    static String __ms(long t0) { return String.format(Locale.ROOT, "%.3f", (System.nanoTime() - t0) / 1e6); }

    public static void main(String[] args) {
${spec.cases.map((c, i) => `        System.out.println("${MARK_BEGIN}${i}");
        { long t0 = System.nanoTime(); Object got;
          try {
        ${body(c)}
            System.out.println("${MARK_CASE}${i} " + __ms(t0) + " " + __json(got));
          } catch (Throwable e) {
            StackTraceElement[] st = e.getStackTrace();
            System.out.println("${MARK_CASE}${i} " + __ms(t0) + " !" + e + (st.length > 0 ? " | at " + st[0] : ""));
          }
        }`).join('\n')}
        System.out.flush();
    }
}

class ListNode {
    int val; ListNode next;
    ListNode() {}
    ListNode(int val) { this.val = val; }
    ListNode(int val, ListNode next) { this.val = val; this.next = next; }
}

class TreeNode {
    int val; TreeNode left, right;
    TreeNode() {}
    TreeNode(int val) { this.val = val; }
    TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
}

// ── your code
${rest}
`;
};
function javaStarter(spec) {
  const p = ps => ps.map(([n, t]) => `${javaParam(t)} ${safe('java', camelName(n))}`).join(', ');
  const ret = t => t === 'void' ? '' : `        return ${javaZero(t)};\n`;
  const nodes = ['ListNode', 'TreeNode'].filter(n => usesNode(spec, n)).map(n => n === 'ListNode'
    ? '// class ListNode { int val; ListNode next; }   (already defined)'
    : '// class TreeNode { int val; TreeNode left, right; }   (already defined)');
  const body = spec.cls
    ? `class ${spec.cls} {\n    public ${spec.cls}(${p(spec.init)}) {\n    }\n` + spec.methods.map(([m, ps, t]) => `\n    public ${javaReturn(t)} ${camelName(m)}(${p(ps)}) {\n${ret(t)}    }\n`).join('') + '}\n'
    : `class Solution {\n    public ${javaReturn(spec.returns)} ${camelName(spec.fn)}(${p(spec.params)}) {\n${ret(spec.returns)}    }\n}\n`;
  return `import java.util.*;\n\n${nodes.length ? '// Arrays come in; lists go out as List.\n' + nodes.join('\n') + '\n\n' : '// Arrays come in; lists go out as List.\n\n'}${body}`;
}
const javaZero = t => isList(t) ? 'new ArrayList<>()' : t === 'ListNode' || t === 'TreeNode' || t === 'string' ? 'null' : t === 'bool' ? 'false' : t === 'char' ? "' '" : '0';

// ── C++: one file; the header, your code, then main
const CPP_DRIVER = (spec, code) => {
  const vars = (vals, ps) => vals.map((v, k) => `auto a${k} = ${litCpp(v, ps[k][1])};`).join(' ');
  const args = n => Array.from({ length: n }, (_, k) => `a${k}`).join(', ');
  const body = c => spec.cls
    ? `${vars(c[0], spec.init)} ${spec.cls} obj${c[0].length ? `(${args(c[0].length)})` : ''}; vector<string> res;\n` + c[1].map(([m, ...a]) => {
      const [, ps, t] = spec.methods.find(x => x[0] === m);
      const call = `{ ${vars(a, ps)} ${t === 'void' ? `obj.${camelName(m)}(${args(a.length)}); res.push_back("null");` : `res.push_back(__j(obj.${camelName(m)}(${args(a.length)})));`} }`;
      return `            ${call}\n`;
    }).join('') + `            string out = "["; for (size_t k = 0; k < res.size(); k++) out += (k ? "," : "") + res[k]; out += "]";`
    : `${vars(caseArgs(spec, c), spec.params)} string out = __j(Solution().${camelName(spec.fn)}(${args(spec.params.length)}));`;
  return `#include <bits/stdc++.h>
using namespace std;

struct ListNode {
    int val; ListNode* next;
    ListNode() : val(0), next(nullptr) {}
    ListNode(int x) : val(x), next(nullptr) {}
    ListNode(int x, ListNode* next) : val(x), next(next) {}
};
struct TreeNode {
    int val; TreeNode* left; TreeNode* right;
    TreeNode() : val(0), left(nullptr), right(nullptr) {}
    TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
    TreeNode(int x, TreeNode* left, TreeNode* right) : val(x), left(left), right(right) {}
};

// ── your code
${code}

// ── the driver
static const int __NUL = INT_MIN;
static ListNode* __list(const vector<int>& v) { ListNode* h = nullptr; for (int i = (int)v.size() - 1; i >= 0; i--) h = new ListNode(v[i], h); return h; }
static TreeNode* __tree(const vector<int>& v) {
    if (v.empty() || v[0] == __NUL) return nullptr;
    TreeNode* root = new TreeNode(v[0]); vector<TreeNode*> q{root}; size_t i = 1;
    for (size_t k = 0; k < q.size() && i < v.size(); k++)
        for (int side = 0; side < 2 && i < v.size(); side++, i++)
            if (v[i] != __NUL) { TreeNode* n = new TreeNode(v[i]); (side == 0 ? q[k]->left : q[k]->right) = n; q.push_back(n); }
    return root;
}
static string __j(int v) { return to_string(v); }
static string __j(long long v) { return to_string(v); }
static string __j(long v) { return to_string(v); }
static string __j(unsigned v) { return to_string(v); }
static string __j(unsigned long v) { return to_string(v); }
static string __j(unsigned long long v) { return to_string(v); }
static string __j(double v) { if (!isfinite(v)) return "null"; ostringstream o; o << setprecision(17) << v; return o.str(); }
static string __j(bool v) { return v ? "true" : "false"; }
static string __j(const string& s) {
    string o = "\\""; for (unsigned char ch : s) { if (ch == '"' || ch == '\\\\') { o += '\\\\'; o += ch; } else if (ch < 32) { char b[8]; snprintf(b, 8, "\\\\u%04x", ch); o += b; } else o += ch; }
    return o + "\\"";
}
static string __j(char c) { return __j(string(1, c)); }
static string __j(const char* s) { return __j(string(s)); }
static string __j(ListNode* n) { string o = "["; int k = 0; for (; n && k < 100000; n = n->next, k++) o += (k ? "," : "") + to_string(n->val); return o + "]"; }
static string __j(TreeNode* r) {
    vector<string> out; vector<TreeNode*> q{r};
    for (size_t k = 0; k < q.size() && k < 200000; k++) { if (q[k]) { out.push_back(to_string(q[k]->val)); q.push_back(q[k]->left); q.push_back(q[k]->right); } else out.push_back("null"); }
    while (!out.empty() && out.back() == "null") out.pop_back();
    string o = "["; for (size_t k = 0; k < out.size(); k++) o += (k ? "," : "") + out[k]; return o + "]";
}
template <class T> static string __j(const vector<T>& v) { string o = "["; for (size_t k = 0; k < v.size(); k++) { if (k) o += ","; o += __j(static_cast<T>(v[k])); } return o + "]"; }
static double __ms(chrono::steady_clock::time_point t0) { return chrono::duration<double, milli>(chrono::steady_clock::now() - t0).count(); }

int main() {
${spec.cases.map((c, i) => `    cout << "${MARK_BEGIN}${i}" << endl;
    { auto t0 = chrono::steady_clock::now();
        try {
            ${body(c)}
            cout << "${MARK_CASE}${i} " << fixed << setprecision(3) << __ms(t0) << " " << out << endl;
        } catch (const exception& e) { cout << "${MARK_CASE}${i} " << fixed << setprecision(3) << __ms(t0) << " !exception: " << e.what() << endl; }
          catch (...) { cout << "${MARK_CASE}${i} " << fixed << setprecision(3) << __ms(t0) << " !exception" << endl; }
    }`).join('\n')}
}
`;
};
function cppStarter(spec) {
  const p = ps => ps.map(([n, t]) => `${cppType(t)}${isList(t) || t === 'string' ? '&' : ''} ${safe('cpp', camelName(n))}`).join(', ');
  const ret = t => t === 'void' ? '' : `        return ${cppZero(t)};\n`;
  const nodes = ['ListNode', 'TreeNode'].filter(n => usesNode(spec, n)).map(n => n === 'ListNode'
    ? '// struct ListNode { int val; ListNode* next; };   (already defined)'
    : '// struct TreeNode { int val; TreeNode* left; TreeNode* right; };   (already defined)');
  const body = spec.cls
    ? `class ${spec.cls} {\npublic:\n    ${spec.cls}(${p(spec.init)}) {\n    }\n` + spec.methods.map(([m, ps, t]) => `\n    ${cppType(t)} ${camelName(m)}(${p(ps)}) {\n${ret(t)}    }\n`).join('') + '};\n'
    : `class Solution {\npublic:\n    ${cppType(spec.returns)} ${camelName(spec.fn)}(${p(spec.params)}) {\n${ret(spec.returns)}    }\n};\n`;
  return `// The standard library is included and \`using namespace std\` is on.\n${nodes.length ? nodes.join('\n') + '\n' : ''}\n${body}`;
}
const cppZero = t => isList(t) ? '{}' : t === 'ListNode' || t === 'TreeNode' ? 'nullptr' : t === 'string' ? '""' : t === 'bool' ? 'false' : t === 'char' ? "' '" : '0';

// ── Rust: one file; the header, your code, then main
const RUST_DRIVER = (spec, code) => {
  const body = c => spec.cls
    ? `let mut obj = ${spec.cls}::new(${c[0].map((v, k) => litRust(v, spec.init[k][1])).join(', ')});\n            let mut res: Vec<String> = Vec::new();\n` + c[1].map(([m, ...a]) => {
      const [, ps, t] = spec.methods.find(x => x[0] === m), call = `obj.${m}(${a.map((v, k) => litRust(v, ps[k][1])).join(', ')})`;
      return t === 'void' ? `            ${call}; res.push("null".to_string());\n` : `            res.push(__J::j(&${call}));\n`;
    }).join('') + '            format!("[{}]", res.join(","))'
    : `__J::j(&Solution::${spec.fn}(${caseArgs(spec, c).map((v, k) => litRust(v, spec.params[k][1])).join(', ')}))`;
  return `#![allow(dead_code, unused_imports, unused_mut, unused_variables, non_snake_case)]

#[derive(PartialEq, Eq, Clone, Debug)]
pub struct ListNode { pub val: i32, pub next: Option<Box<ListNode>> }
impl ListNode { #[inline] pub fn new(val: i32) -> Self { ListNode { next: None, val } } }

#[derive(Debug, PartialEq, Eq)]
pub struct TreeNode { pub val: i32, pub left: Option<std::rc::Rc<std::cell::RefCell<TreeNode>>>, pub right: Option<std::rc::Rc<std::cell::RefCell<TreeNode>>> }
impl TreeNode { #[inline] pub fn new(val: i32) -> Self { TreeNode { val, left: None, right: None } } }

pub struct Solution;

// ── your code
${code}

// ── the driver
fn __list(v: Vec<i32>) -> Option<Box<ListNode>> { let mut h = None; for x in v.into_iter().rev() { h = Some(Box::new(ListNode { val: x, next: h })); } h }
fn __tree(v: Vec<Option<i32>>) -> Option<std::rc::Rc<std::cell::RefCell<TreeNode>>> {
    use std::{rc::Rc, cell::RefCell};
    if v.is_empty() || v[0].is_none() { return None; }
    let root = Rc::new(RefCell::new(TreeNode::new(v[0].unwrap())));
    let mut q = vec![root.clone()]; let mut i = 1; let mut k = 0;
    while k < q.len() && i < v.len() {
        for side in 0..2 { if i >= v.len() { break; } if let Some(x) = v[i] { let n = Rc::new(RefCell::new(TreeNode::new(x))); if side == 0 { q[k].borrow_mut().left = Some(n.clone()); } else { q[k].borrow_mut().right = Some(n.clone()); } q.push(n); } i += 1; }
        k += 1;
    }
    Some(root)
}
trait __J { fn j(&self) -> String; }
impl __J for i32 { fn j(&self) -> String { self.to_string() } }
impl __J for i64 { fn j(&self) -> String { self.to_string() } }
impl __J for u32 { fn j(&self) -> String { self.to_string() } }
impl __J for usize { fn j(&self) -> String { self.to_string() } }
impl __J for f64 { fn j(&self) -> String { if self.is_finite() { format!("{:?}", self) } else { "null".into() } } }
impl __J for bool { fn j(&self) -> String { self.to_string() } }
impl __J for () { fn j(&self) -> String { "null".into() } }
impl __J for String { fn j(&self) -> String { let mut o = String::from("\\""); for ch in self.chars() { match ch { '"' => o.push_str("\\\\\\""), '\\\\' => o.push_str("\\\\\\\\"), c if (c as u32) < 32 => o.push_str(&format!("\\\\u{:04x}", c as u32)), c => o.push(c) } } o.push('"'); o } }
impl __J for &str { fn j(&self) -> String { self.to_string().j() } }
impl __J for char { fn j(&self) -> String { self.to_string().j() } }
impl<T: __J> __J for Vec<T> { fn j(&self) -> String { format!("[{}]", self.iter().map(|x| x.j()).collect::<Vec<_>>().join(",")) } }
impl __J for Option<Box<ListNode>> { fn j(&self) -> String { let mut o = vec![]; let mut n = self.as_ref(); while let Some(x) = n { if o.len() >= 100000 { break; } o.push(x.val.to_string()); n = x.next.as_ref(); } format!("[{}]", o.join(",")) } }
impl __J for Option<std::rc::Rc<std::cell::RefCell<TreeNode>>> {
    fn j(&self) -> String {
        let mut out: Vec<String> = vec![]; let mut q = vec![self.clone()]; let mut k = 0;
        while k < q.len() && k < 200000 { match q[k].clone() { Some(n) => { let b = n.borrow(); out.push(b.val.to_string()); q.push(b.left.clone()); q.push(b.right.clone()); } None => out.push("null".into()) } k += 1; }
        while out.last().map_or(false, |x| x == "null") { out.pop(); }
        format!("[{}]", out.join(","))
    }
}

fn main() {
    std::panic::set_hook(Box::new(|_| {}));
${spec.cases.map((c, i) => `    println!("${MARK_BEGIN}${i}");
    {
        let t0 = std::time::Instant::now();
        let r = std::panic::catch_unwind(|| {
            ${body(c)}
        });
        let ms = t0.elapsed().as_secs_f64() * 1000.0;
        match r {
            Ok(s) => println!("${MARK_CASE}${i} {:.3} {}", ms, s),
            Err(e) => { let m = e.downcast_ref::<&str>().map(|s| s.to_string()).or_else(|| e.downcast_ref::<String>().cloned()).unwrap_or_else(|| "panic".into()); println!("${MARK_CASE}${i} {:.3} !panicked: {}", ms, m); }
        }
    }`).join('\n')}
}
`;
};
function rustStarter(spec) {
  const p = ps => ps.map(([n, t]) => `${safe('rust', n)}: ${rustType(t)}`).join(', ');
  const r = t => t === 'void' ? '' : ` -> ${rustType(t)}`;
  const nodes = ['ListNode', 'TreeNode'].filter(n => usesNode(spec, n)).map(n => n === 'ListNode'
    ? '// pub struct ListNode { pub val: i32, pub next: Option<Box<ListNode>> }   (already defined)'
    : '// pub struct TreeNode { pub val: i32, pub left / right: Option<Rc<RefCell<TreeNode>>> }   (already defined)');
  const uses = usesNode(spec, 'TreeNode') ? 'use std::rc::Rc;\nuse std::cell::RefCell;\n\n' : '';
  const body = spec.cls
    ? `struct ${spec.cls} {\n}\n\nimpl ${spec.cls} {\n    fn new(${p(spec.init)}) -> Self {\n        ${spec.cls} {}\n    }\n` +
      spec.methods.map(([m, ps, t]) => `\n    fn ${m}(&mut self${ps.length ? ', ' + p(ps) : ''})${r(t)} {\n        ${t === 'void' ? '' : 'todo!()'}\n    }\n`).join('') + '}\n'
    : `impl Solution {\n    pub fn ${spec.fn}(${p(spec.params)})${r(spec.returns)} {\n        todo!()\n    }\n}\n`;
  return `${nodes.length ? nodes.join('\n') + '\n\n' : ''}${uses}${body}`;
}

// ── Ruby: cases as JSON, read with the standard library
const RUBY_DRIVER = (spec, code) => `require 'json'

class ListNode
  attr_accessor :val, :next
  def initialize(val = 0, _next = nil)
    @val = val
    @next = _next
  end
end

class TreeNode
  attr_accessor :val, :left, :right
  def initialize(val = 0, left = nil, right = nil)
    @val = val
    @left = left
    @right = right
  end
end

# ── your code
${code}

# ── the driver
def __in(v, t)
  return v.reverse.reduce(nil) { |h, x| ListNode.new(x, h) } if t == 'ListNode'
  if t == 'TreeNode'
    return nil if v.empty? || v[0].nil?
    root = TreeNode.new(v[0])
    q = [root]
    i = 1
    k = 0
    while k < q.length && i < v.length
      [:left=, :right=].each do |side|
        break if i >= v.length
        unless v[i].nil?
          n = TreeNode.new(v[i])
          q[k].send(side, n)
          q << n
        end
        i += 1
      end
      k += 1
    end
    return root
  end
  v
end

def __out(v, t)
  if t == 'ListNode'
    out = []
    while v && out.length < 100_000
      out << v.val
      v = v.next
    end
    return out
  end
  if t == 'TreeNode'
    out = []
    q = [v]
    k = 0
    while k < q.length && k < 200_000
      n = q[k]
      out << (n ? n.val : nil)
      q.push(n.left, n.right) if n
      k += 1
    end
    out.pop while !out.empty? && out[-1].nil?
    return out
  end
  v
end

SPEC = JSON.parse(<<'__SPEC__')
${JSON.stringify({ ...spec, cases: undefined })}
__SPEC__
CASES = JSON.parse(<<'__CASES__')
${JSON.stringify(spec.cases)}
__CASES__
CASES.each_with_index do |c, i|
  puts "${MARK_BEGIN}#{i}"
  $stdout.flush
  t0 = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  begin
    got = if SPEC['cls']
      obj = Object.const_get(SPEC['cls']).new(*c[0].each_with_index.map { |v, k| __in(v, SPEC['init'][k][1]) })
      c[1].map do |m, *a|
        _, ps, t = SPEC['methods'].find { |x| x[0] == m }
        r = obj.send(m, *a.each_with_index.map { |v, k| __in(v, ps[k][1]) })
        t == 'void' ? nil : __out(r, t)
      end
    else
      __out(send(SPEC['fn'], *c[0...-1].each_with_index.map { |v, k| __in(v, SPEC['params'][k][1]) }), SPEC['returns'])
    end
    ms = (Process.clock_gettime(Process::CLOCK_MONOTONIC) - t0) * 1000
    puts "${MARK_CASE}#{i} #{format('%.3f', ms)} #{JSON.generate(got)}"
  rescue Exception => e
    ms = (Process.clock_gettime(Process::CLOCK_MONOTONIC) - t0) * 1000
    puts "${MARK_CASE}#{i} #{format('%.3f', ms)} !#{e.class}: #{e.message} | #{(e.backtrace || [])[0]}"
  end
  $stdout.flush
end
`;
function rubyStarter(spec) {
  const p = ps => ps.map(([n]) => safe('ruby', n)).join(', ');
  const nodes = ['ListNode', 'TreeNode'].filter(n => usesNode(spec, n)).map(n => n === 'ListNode'
    ? '# class ListNode: attr_accessor :val, :next   (already defined)'
    : '# class TreeNode: attr_accessor :val, :left, :right   (already defined)');
  const body = spec.cls
    ? `class ${spec.cls}\n  def initialize(${p(spec.init)})\n  end\n` + spec.methods.map(([m, ps]) => `\n  def ${m}(${p(ps)})\n  end\n`).join('') + 'end\n'
    : `def ${spec.fn}(${p(spec.params)})\nend\n`;
  return `${nodes.length ? nodes.join('\n') + '\n\n' : ''}${body}`;
}

// ── Python, in spec form: only verify.mjs uses this (the page runs Python on the original, richer tests).
const PY_DRIVER = (spec, code) => `import json, time, traceback
from typing import Optional, List

class ListNode:
    def __init__(self, val=0, next=None):
        self.val, self.next = val, next

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

# ── your code
${code}

# ── the driver
def __in(v, t):
    if t == "ListNode":
        h = None
        for x in reversed(v):
            h = ListNode(x, h)
        return h
    if t == "TreeNode":
        if not v or v[0] is None:
            return None
        root = TreeNode(v[0]); q = [root]; i = 1
        for node in q:
            for side in ("left", "right"):
                if i < len(v):
                    if v[i] is not None:
                        n = TreeNode(v[i]); setattr(node, side, n); q.append(n)
                    i += 1
        return root
    return v

def __out(v, t):
    if t == "ListNode":
        out = []
        while v is not None and len(out) < 100000:
            out.append(v.val); v = v.next
        return out
    if t == "TreeNode":
        out, q = [], [v]
        for n in q:
            out.append(n.val if n else None)
            if n: q += [n.left, n.right]
        while out and out[-1] is None:
            out.pop()
        return out
    return v

SPEC = json.loads(${jstr(JSON.stringify({ ...spec, cases: undefined }))})
for i, c in enumerate(json.loads(${jstr(JSON.stringify(spec.cases))})):
    print("${MARK_BEGIN}%d" % i, flush=True)
    t0 = time.perf_counter()
    try:
        if SPEC.get("cls"):
            obj = globals()[SPEC["cls"]](*[__in(v, SPEC["init"][k][1]) for k, v in enumerate(c[0])])
            got = []
            for m, *a in c[1]:
                _, ps, t = next(x for x in SPEC["methods"] if x[0] == m)
                r = getattr(obj, m)(*[__in(v, ps[k][1]) for k, v in enumerate(a)])
                got.append(None if t == "void" else __out(r, t))
        else:
            got = __out(globals()[SPEC["fn"]](*[__in(v, SPEC["params"][k][1]) for k, v in enumerate(c[:-1])]), SPEC["returns"])
        print("${MARK_CASE}%d %.3f %s" % (i, (time.perf_counter() - t0) * 1000, json.dumps(got)), flush=True)
    except BaseException as e:
        print("${MARK_CASE}%d %.3f !%s" % (i, (time.perf_counter() - t0) * 1000, " | ".join(traceback.format_exc().strip().splitlines()[-3:])), flush=True)
`;

const LANGS = {
  python: { name: 'Python', ext: 'py', mode: 'python', where: 'browser', naming: 'snake', program: PY_DRIVER, file: 'main.py' },
  javascript: { name: 'JavaScript', ext: 'js', mode: 'javascript', where: 'browser', naming: 'camel', starter: s => jsStarter(s, false), program: (s, c) => JS_DRIVER(s, c, false), file: 'main.js' },
  typescript: { name: 'TypeScript', ext: 'ts', mode: 'text/typescript', where: 'local', naming: 'camel', starter: s => jsStarter(s, true), program: (s, c) => JS_DRIVER(s, c, true), file: 'main.ts' },
  go: { name: 'Go', ext: 'go', mode: 'go', where: 'local', naming: 'camel', starter: goStarter, program: (s, c) => ({ 'main.go': c, 'driver.go': GO_DRIVER(s) }) },
  java: { name: 'Java', ext: 'java', mode: 'text/x-java', where: 'local', naming: 'camel', starter: javaStarter, program: JAVA_DRIVER, file: 'Main.java' },
  cpp: { name: 'C++', ext: 'cpp', mode: 'text/x-c++src', where: 'local', naming: 'camel', starter: cppStarter, program: CPP_DRIVER, file: 'main.cpp' },
  rust: { name: 'Rust', ext: 'rs', mode: 'rust', where: 'local', naming: 'snake', starter: rustStarter, program: RUST_DRIVER, file: 'main.rs' },
  ruby: { name: 'Ruby', ext: 'rb', mode: 'ruby', where: 'local', naming: 'snake', starter: rubyStarter, program: RUBY_DRIVER, file: 'main.rb' },
};
for (const [id, l] of Object.entries(LANGS)) l.id = id;
// The files a run needs, by name.
const programFiles = (lang, spec, code) => { const p = lang.program(spec, code); return typeof p === 'string' ? { [lang.file]: p } : p; };

if (typeof module !== 'undefined') module.exports = { LANGS, programFiles, readRun, judge, caseLabel, camelName };
