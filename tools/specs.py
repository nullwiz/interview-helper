"""Turn the Python tests in grind-data.js into language-neutral ones (specs.js), so a problem can be solved in
any language. Run after adding or changing a problem (it needs node to read grind-data.js):

    python3 tools/specs.py

A Python test such as `two_sum([2, 7, 11, 15], 9)` becomes arguments plus an expected answer, and the expected
answer is computed by running the Python reference solution, so nothing is typed in twice. Types are inferred
from the values. A problem whose tests use Python itself (custom checkers, setup code, generators, SQL) stays
Python-only, and the page says so.
"""
from __future__ import annotations

import ast
import copy
import json
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
READ = 'const fs=require("fs");const {PROBLEMS,HARNESS}=new Function(fs.readFileSync("grind-data.js","utf8")+";return {PROBLEMS,HARNESS}")();process.stdout.write(JSON.stringify({problems:PROBLEMS,harness:HARNESS}))'

LIMIT = 20000          # an expected answer longer than this (as JSON) is not worth shipping to every language
ARGS_LIMIT = 50000     # nor arguments this long: compiled languages would have to write them into the source
INT32 = 2**31 - 1


class Skip(Exception):
    pass


class Tree(list):
    """An argument built with tree([...]): a level-order list, None for a missing child."""


class Linked(list):
    """An argument built with linked([...])."""


def marker_ns() -> dict:
    def linked(vals, pos=-1):
        if pos >= 0:
            raise Skip("a linked list with a cycle")
        return Linked(vals)
    return {"tree": Tree, "linked": linked, "__builtins__": __builtins__}


def unwrap(e: ast.expr):
    """Strip what a test wraps around the call, and say how the result is to be read."""
    out = None
    while True:
        if isinstance(e, ast.Call) and isinstance(e.func, ast.Name) and e.func.id in ("unlinked", "level", "len", "list", "sorted") and len(e.args) == 1:
            out = {"unlinked": "ListNode", "level": "TreeNode"}.get(e.func.id, out)
            e = e.args[0]
        elif isinstance(e, ast.Subscript):
            e = e.value
        elif isinstance(e, ast.Attribute) and e.attr == "val":
            out = "ListNode"
            e = e.value
        else:
            return e, out


def kind_of(values: list, where: str):
    """Infer one type for every value seen in one position."""
    values = [v for v in values]
    if not values:
        return None
    if all(isinstance(v, Tree) for v in values):
        return "TreeNode"
    if all(isinstance(v, Linked) for v in values):
        return "ListNode"
    if any(v is None for v in values):
        raise Skip(f"{where} can be None")
    if all(isinstance(v, bool) for v in values):
        return "bool"
    if any(isinstance(v, bool) for v in values):
        raise Skip(f"{where} mixes bool and numbers")
    if all(isinstance(v, int) for v in values):
        return "long" if any(abs(v) > INT32 for v in values) else "int"
    if all(isinstance(v, (int, float)) for v in values):
        return "float"
    if all(isinstance(v, str) for v in values):
        return "string"
    if all(isinstance(v, (list, tuple)) for v in values):
        inner = kind_of([x for v in values for x in v], where + "[]")
        if inner == "ListNode" or inner == "TreeNode":
            raise Skip(f"{where} is a list of nodes")
        return (inner or "?") + "[]"
    raise Skip(f"{where} has values of type {sorted({type(v).__name__ for v in values})}")


def settle(t: str | None) -> str:
    """Unknown element types (only ever-empty lists) default to int."""
    return (t or "?").replace("?", "int")


def chars(t: str, values: list) -> str:
    """A grid of one-character strings is a grid of chars (number of islands)."""
    flat = [x for v in values for row in v for x in row] if t == "string[][]" else []
    return "char[][]" if flat and all(isinstance(x, str) and len(x) == 1 for x in flat) else t


def jsonable(v):
    if isinstance(v, (list, tuple)):
        return [jsonable(x) for x in v]
    if v is None or isinstance(v, (bool, int, float, str)):
        return v
    raise Skip(f"returns a {type(v).__name__}")


def convert(p: dict, harness_ns: dict) -> dict:
    if p.get("setup") and "def level(" not in p["setup"]:
        raise Skip("tests rely on setup code")
    calls = []
    for call, expect, *norm in p["tests"]:
        e, out = unwrap(ast.parse(call, mode="eval").body)
        if not (isinstance(e, ast.Call) and isinstance(e.func, ast.Name)) or e.keywords:
            raise Skip(f"test is not a plain call: {call[:40]}")
        raw = e.args
        if e.func.id == "ops" and raw and isinstance(raw[0], ast.Name):     # ops(LRUCache, (2,), [("put", 1, 1), ...])
            raw = [ast.copy_location(ast.Constant(raw[0].id), raw[0]), *raw[1:]]
        args = [eval(compile(ast.Expression(a), "<test>", "eval"), marker_ns()) for a in raw]
        calls.append((e.func.id, args, out, norm[0] if norm else None))
    names = {c[0] for c in calls}
    if len(names) != 1:
        raise Skip("tests call more than one function")
    name = names.pop()
    compare = {None: "exact", "sorted": "any-order", "lambda r: sorted(sorted(x) for x in r)": "any-order-nested"}
    modes = {compare.get(c[3], "?") for c in calls}
    if "?" in modes:
        raise Skip("custom comparison")

    ns = dict(harness_ns)
    exec(p["solution"], ns)
    if p.get("setup"):
        exec(p["setup"], ns)
    if any(isinstance(x, (Tree, Linked)) for c in calls for a in c[1] if isinstance(a, list) for x in a):
        raise Skip("a list of lists or trees")
    real = lambda v: ns["tree"](list(v)) if isinstance(v, Tree) else ns["linked"](list(v)) if isinstance(v, Linked) else v

    if name == "ops":
        return convert_class(p, calls, ns, real, modes)

    fn = ns.get(name)
    if not callable(fn):
        raise Skip(f"{name} is not defined by the solution")
    outs = {c[2] for c in calls}
    if len(outs) > 1:
        raise Skip("the result is read in different ways")
    out = outs.pop()
    cases, results = [], []
    for _, args, _, _ in calls:
        if len(json.dumps([list(a) if isinstance(a, (Tree, Linked)) else a for a in args])) > ARGS_LIMIT:
            continue
        got = fn(*[real(copy.deepcopy(a)) for a in args])     # a copy: some solutions change their input in place
        if out == "ListNode":
            got = ns["unlinked"](got)
        elif out == "TreeNode":
            got = ns["level"](got)
        got = jsonable(got)
        if len(json.dumps(got)) > LIMIT:
            continue
        cases.append(args)
        results.append(got)
    if not cases:
        raise Skip("every answer is too large")
    params = [a.arg for a in next(n for n in ast.walk(ast.parse(p["solution"])) if isinstance(n, ast.FunctionDef) and n.name == name).args.args]
    if len(params) < len(cases[0]):
        raise Skip("more arguments than parameters")
    params = params[:len(cases[0])]      # parameters with defaults that the tests never pass (validate-bst's lo, hi)
    types = [settle(kind_of([c[i] for c in cases], params[i])) for i in range(len(params))]
    types = [chars(t, [c[i] for c in cases]) for i, t in enumerate(types)]
    if out:
        returns = out
    elif any(r is None for r in results):
        raise Skip("returns None")
    else:
        returns = settle(kind_of(results, "result"))
    if returns == "TreeNode" and any(None in r for r in results if r):
        pass   # level order keeps None for missing children; fine
    spec = {"fn": name, "params": [[n, t] for n, t in zip(params, types)], "returns": returns}
    if modes != {"exact"}:
        spec["compare"] = modes.pop() if len(modes) == 1 else "any-order-nested"
    if "float" in returns:
        spec["compare"] = "approx"
    spec["cases"] = [[*[list(a) if isinstance(a, (Tree, Linked)) else a for a in args], r] for args, r in zip(cases, results)]
    return spec


def convert_class(p, calls, ns, real, modes):   # noqa: ARG001
    if modes != {"exact"}:
        raise Skip("class with custom comparison")
    clsnames, cases, init_vals, method_args, method_rets = set(), [], [], {}, {}
    for _, args, out, _ in calls:
        if len(args) != 3:
            raise Skip("ops with extra arguments")
        cls, init, seq = args
        clsnames.add(cls)
        obj = ns[cls](*copy.deepcopy(init))
        rets = []
        for name, *a in seq:
            r = jsonable(getattr(obj, name)(*copy.deepcopy(a)))
            method_args.setdefault(name, []).append(a)
            method_rets.setdefault(name, []).append(r)
            rets.append(r)
        init_vals.append(list(init))
        cases.append([list(init), [[n, *a] for n, *a in seq], rets])
    (cls,) = clsnames
    body = next(n for n in ast.walk(ast.parse(p["solution"])) if isinstance(n, ast.ClassDef) and n.name == cls).body
    defs = {f.name: f for f in body if isinstance(f, ast.FunctionDef)}
    sig = lambda f: [a.arg for a in defs[f].args.args[1:]] if f in defs else []
    init_names = sig("__init__")
    init_types = [settle(kind_of([v[i] for v in init_vals], f"{cls}({n})")) for i, n in enumerate(init_names)] if init_names else []
    methods = []
    for name in method_args:
        names = sig(name)
        types = [settle(kind_of([a[i] for a in method_args[name]], f"{name}.{n}")) for i, n in enumerate(names)]
        rets = method_rets[name]
        ret = "void" if all(r is None for r in rets) else settle(kind_of(rets, f"{name} result"))
        methods.append([name, [[n, t] for n, t in zip(names, types)], ret])
    return {"cls": cls, "init": [[n, t] for n, t in zip(init_names, init_types)], "methods": methods, "cases": cases}


def main():
    data = json.loads(subprocess.run(["node", "-e", READ], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    harness_ns: dict = {}
    exec(data["harness"], harness_ns)
    specs, skipped = {}, {}
    for p in data["problems"]:
        try:
            specs[p["id"]] = convert(p, harness_ns)
        except Skip as e:
            skipped[p["id"]] = str(e)
        except Exception as e:   # anything unexpected: Python-only, and say why
            skipped[p["id"]] = f"{type(e).__name__}: {e}"
    out = ["// Language-neutral tests: what lets a problem be solved in any language, not only Python.",
           "// Generated from the Python tests in grind-data.js by tools/specs.py, which computes every expected answer",
           "// with the Python reference solution. Problems missing here are Python-only (see the reason at the bottom).",
           "//",
           "// fn / params / returns: the function, its parameters as [name, type] and its return type, named as in Python.",
           "//   Each language renames it in its own style (two_sum becomes twoSum in JavaScript, Go, Java and C++).",
           "// cls / init / methods: a class to implement; a case is [constructor args, [[method, ...args], ...], [results]].",
           "// Types: int, long, float, bool, string, char, T[] (nestable), ListNode, TreeNode (a level-order list, null for",
           "//   a missing child), void. compare: exact (default), any-order, any-order-nested (each inner list sorted, then",
           "//   the outer), approx (floats within 1e-6).",
           "const SPECS = {"]
    for pid, s in specs.items():
        out.append(f"  {json.dumps(pid)}: {json.dumps(s, separators=(',', ':'))},")
    out.append("};")
    out.append("// Why the rest are Python-only, for anyone who wants to port one.")
    out.append("const PYTHON_ONLY = {")
    for pid, why in skipped.items():
        out.append(f"  {json.dumps(pid)}: {json.dumps(why)},")
    out.append("};")
    (ROOT / "specs.js").write_text("\n".join(out) + "\n")
    print(f"specs.js: {len(specs)} problems in every language, {len(skipped)} Python-only")


if __name__ == "__main__":
    main()
