// Content for grind.html. Reference solutions are checked against their tests by `node verify.mjs`.
const py = (s, ...v) => String.raw(s, ...v).trim() + '\n';

// Runs in Pyodide in the browser and in plain python3 for verify.mjs. Test = [call, expected, normaliser?],
// each a Python expression evaluated in the namespace of the submitted code.
const HARNESS = py`
import contextlib, io, json, time, traceback

class ListNode:
    def __init__(self, val=0, next=None):
        self.val, self.next = val, next

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

def linked(vals, pos=-1):
    """Build a linked list; pos >= 0 makes the tail point back at that index (a cycle)."""
    nodes = [ListNode(v) for v in vals]
    for a, b in zip(nodes, nodes[1:]):
        a.next = b
    if nodes and pos >= 0:
        nodes[-1].next = nodes[pos]
    return nodes[0] if nodes else None

def unlinked(node):
    out = []
    while node and len(out) < 10000:
        out.append(node.val)
        node = node.next
    return out

def tree(vals):
    """Build a binary tree from a LeetCode-style level-order list with None for missing children."""
    if not vals:
        return None
    it = iter(vals)
    root = TreeNode(next(it))
    queue = [root]
    for node in queue:
        for side in ("left", "right"):
            v = next(it, None)
            if v is not None:
                child = TreeNode(v)
                setattr(node, side, child)
                queue.append(child)
    return root

def ops(cls, init, calls):
    """Construct cls(*init), then call each (method, *args) and collect the return values."""
    obj = cls(*init)
    return [getattr(obj, name)(*args) for name, *args in calls]

def _tb():
    return "\n".join(traceback.format_exc().strip().splitlines()[-6:])

def run_tests(code, tests_json, setup):
    ns = {"ListNode": ListNode, "TreeNode": TreeNode, "linked": linked, "unlinked": unlinked,
          "tree": tree, "ops": ops, "__name__": "solution"}
    out = io.StringIO()
    try:
        with contextlib.redirect_stdout(out):
            exec(compile(code, "solution.py", "exec"), ns)
            exec(setup or "", ns)
    except BaseException:
        return json.dumps({"error": _tb(), "out": out.getvalue()})
    results = []
    for call, expect, *norm in json.loads(tests_json):
        buf = io.StringIO()
        r = {"call": call}
        try:
            with contextlib.redirect_stdout(buf):
                start = time.perf_counter()
                got = eval(call, ns)
                r["ms"] = round((time.perf_counter() - start) * 1000, 2)
                exp = eval(expect, ns)
                if norm:
                    f = eval(norm[0], ns)
                    got, exp = f(got), f(exp)
            r.update(ok=got == exp, got=repr(got), exp=repr(exp))
        except BaseException:
            r.update(ok=False, err=_tb())
        r["out"] = buf.getvalue()
        results.append(r)
    return json.dumps({"results": results, "out": out.getvalue()})
`;

// Black is fetched from PyPI the first time Format is used.
// The worker installs Black's wheels from vendor/wheels first (works offline).
const FORMAT = py`
import black
black.format_str(code, mode=black.Mode())
`;

// id -> [time, space] to aim for. Shown above the editor.
const TARGETS = {
  'two-sum': ['O(n)', 'O(n)'],
  'group-anagrams': ['O(n · k log k), k = word length', 'O(n · k)'],
  'top-k-frequent': ['O(n log k)', 'O(n)'],
  'merge-intervals': ['O(n log n)', 'O(n)'],
  'longest-substring': ['O(n)', 'O(alphabet)'],
  'char-replacement': ['O(n)', 'O(26)'],
  'good-substrings': ['O(n)', 'O(k)'],
  'min-window': ['O(|s| + |t|)', 'O(alphabet)'],
  'valid-palindrome': ['O(n)', 'O(1)'],
  'container-water': ['O(n)', 'O(1)'],
  'three-sum': ['O(n²)', 'O(1) besides the sort and output'],
  'valid-parentheses': ['O(n)', 'O(n)'],
  'number-of-islands': ['O(rows · cols)', 'O(rows · cols)'],
  'course-schedule': ['O(V + E)', 'O(V + E)'],
  'product-except-self': ['O(n), no division', 'O(1) besides the output'],
  'merge-k-lists': ['O(N log k), N = total nodes', 'O(k)'],
  'lru-cache': ['O(1) per get / put', 'O(capacity)'],
  'meeting-rooms-ii': ['O(n log n)', 'O(n)'],
  'subarray-sum-k': ['O(n)', 'O(n)'],
  'min-remove-parens': ['O(n)', 'O(n)'],
  'trapping-rain-water': ['O(n)', 'O(1)'],
  'alien-dictionary': ['O(total characters)', 'O(1): at most 26 letters and 26² edges'],
  'word-break': ['O(n²) substring checks', 'O(n)'],
  'hit-counter': ['O(1) amortised per call', 'O(hits in the window)'],
  'rate-limiter': ['O(1) amortised per call', 'O(limit)'],
  'grid-shortest-path': ['O(rows · cols)', 'O(rows · cols)'],
  'rotting-oranges': ['O(rows · cols)', 'O(rows · cols)'],
  'word-ladder': ['O(N · L · 26), N words of length L', 'O(N · L)'],
  'open-the-lock': ['O(10⁴) states × 8 neighbours', 'O(10⁴)'],
  'tree-traversals': ['O(n)', 'O(height)'],
  'level-order': ['O(n)', 'O(width)'],
  'diameter': ['O(n), one pass', 'O(height)'],
  'validate-bst': ['O(n)', 'O(height)'],
  'number-of-provinces': ['O(n²), the matrix size', 'O(n)'],
  'koko-bananas': ['O(n log max(piles))', 'O(1)'],
  'subsets': ['O(n · 2ⁿ)', 'O(n) besides the output'],
  'combination-sum': ['exponential; prune by sorting', 'O(target / min) recursion depth'],
  'daily-temperatures': ['O(n)', 'O(n)'],
  'fast-slow': ['O(n)', 'O(1)'],
  'min-cost-stairs': ['O(n)', 'O(1)'],
  'jump-game': ['O(n)', 'O(1)'],
  'course-order': ['O(V + E)', 'O(V + E)'],
  'min-subarray-len': ['O(n)', 'O(1)'],
  'two-sum-sorted': ['O(n)', 'O(1)'],
  'lower-bound': ['O(log n)', 'O(1)'],
  'kth-largest': ['O(n log k)', 'O(k)'],
  'union-find': ['near O(1) per operation (inverse Ackermann)', 'O(n)'],
  'house-robber': ['O(n)', 'O(1)'],
  'reverse-list': ['O(n)', 'O(1), in place'],
  'py-generator': ['lazy: O(1) work per item', 'O(1)'],
  'py-pipeline': ['lazy: O(1) work per line', 'O(1), never build a list'],
  'py-yield-from': ['O(total items)', 'O(nesting depth)'],
  'cycle-start': ['O(n)', 'O(1)'],
  'remove-nth-end': ['O(n), one pass', 'O(1)'],
  'reorder-list': ['O(n)', 'O(1), in place'],
  'reverse-k-group': ['O(n)', 'O(1), in place'],
  'search-range': ['O(log n)', 'O(1)'],
  'rotated-min': ['O(log n)', 'O(1)'],
  'rotated-search': ['O(log n)', 'O(1)'],
  'max-depth': ['O(n)', 'O(height)'],
  'build-tree': ['O(n) with an index map', 'O(n)'],
  'max-path-sum': ['O(n), one pass', 'O(height)'],
  'word-search': ['O(rows · cols · 3^L), L = word length', 'O(L) recursion depth'],
  'pacific-atlantic': ['O(rows · cols)', 'O(rows · cols)'],
  'permutations': ['O(n · n!)', 'O(n) besides the output'],
  'sudoku-solver': ['exponential in empty cells, bounded by the 9x9 board', 'O(81)'],
  'n-queens': ['O(n!)', 'O(n) besides the output'],
  'climbing-stairs': ['O(n)', 'O(1)'],
  'coin-change': ['O(amount · coins)', 'O(amount)'],
  'lcs': ['O(m · n)', 'O(n) with rolling rows'],
  'lis': ['O(n log n)', 'O(n)'],
  'edit-distance': ['O(m · n)', 'O(n) with rolling rows'],
  'number-of-1-bits': ['O(set bits)', 'O(1)'],
  'reverse-bits': ['O(32)', 'O(1)'],
  'missing-number': ['O(n)', 'O(1)'],
  'sum-two-integers': ['O(32)', 'O(1)'],
  'counting-bits': ['O(n)', 'O(1) besides the output'],
  'insert-interval': ['O(n)', 'O(n) for the output'],
  'non-overlapping': ['O(n log n)', 'O(1) besides the sort'],
  'single-threaded-cpu': ['O(n log n)', 'O(n)'],
  'next-greater-i': ['O(n + m)', 'O(n)'],
  'next-greater-ii': ['O(n)', 'O(n)'],
  'largest-rectangle': ['O(n)', 'O(n)'],
  'range-sum-query': ['O(n) build, O(1) per query', 'O(n)'],
  'continuous-subarray-sum': ['O(n)', 'O(min(n, k))'],
  'q-fizzbuzz': ['O(n)', 'O(n)'],
  'q-reverse-words': ['O(n)', 'O(n)'],
  'q-first-unique': ['O(n)', 'O(1), alphabet-sized'],
  'q-anagram': ['O(n)', 'O(1), alphabet-sized'],
  'q-contains-duplicate': ['O(n)', 'O(n)'],
  'q-flatten': ['O(n)', 'O(n)'],
  'q-most-common-word': ['O(n)', 'O(n)'],
  'q-merge-sorted': ['O(n + m)', 'O(n + m)'],
  'q-second-largest': ['O(n)', 'O(1)'],
  'q-move-zeroes': ['O(n)', 'O(1)'],
  'q-rle': ['O(n)', 'O(n)'],
  'q-is-prime': ['O(sqrt n)', 'O(1)'],
  'q-chunk': ['O(n)', 'O(n)'],
  'q-dedupe': ['O(n)', 'O(n)'],
  'q-roman': ['O(n)', 'O(1)'],
  'q-stock': ['O(n)', 'O(1)'],
  'q-common-prefix': ['O(total chars)', 'O(prefix)'],
  'q-flatten-dict': ['O(total keys)', 'O(total keys)'],
  'q-group-by': ['O(n)', 'O(n)'],
  'q-detect-collision': ['O(n)', 'O(n)'],
  'q-hash-collision': ['O(1)', 'O(1)'],
  'q-matrix-transpose': ['O(rows · cols)', 'O(rows · cols)'],
  'hydrate-tx': ['O(n + m)', 'O(m)'],
  'sql-left-join': ['one pass, index probe per row', 'O(result)'],
  'sql-anti-join': ['one pass, index on transactions.user_id', 'O(result)'],
  'sql-totals': ['O(n + m) hash join + group', 'O(users)'],
  'sql-on-vs-where': ['O(n + m) hash join + group', 'O(users)'],
  'sql-latest-per-user': ['O(n log n) window sort', 'O(n)'],
  'tx-store': ['add O(n) insort, get O(1), page O(log n + limit)', 'O(n)'],
};

const ANY_ORDER = 'sorted';
const ANY_ORDER_NESTED = 'lambda r: sorted(sorted(x) for x in r)';

const PROBLEMS = [
  // ───────────────────────── Prescreen: 5-minute Python warm-ups (the clock reads 5:00)
  {
    id: 'q-fizzbuzz', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'FizzBuzz', tag: 'modulo, order of checks',
    prompt: `Return a list of strings for 1..n: "Fizz" for multiples of 3, "Buzz" for multiples of 5, "FizzBuzz" for both, else the number.

fizzbuzz(5) -> ["1", "2", "Fizz", "4", "Buzz"]`,
    insight: `Check 15 first (or build the string: "Fizz" * (i % 3 == 0) + "Buzz" * (i % 5 == 0) or str(i)).
The only trap is checking 3 before 15. O(n).`,
    starter: py`
def fizzbuzz(n):
    pass`,
    solution: py`
def fizzbuzz(n):
    return ["Fizz" * (i % 3 == 0) + "Buzz" * (i % 5 == 0) or str(i) for i in range(1, n + 1)]`,
    tests: [
      ['fizzbuzz(5)', '["1", "2", "Fizz", "4", "Buzz"]'],
      ['fizzbuzz(15)[-1]', '"FizzBuzz"'],
      ['fizzbuzz(0)', '[]'],
    ],
  },
  {
    id: 'q-reverse-words', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Reverse Words in a String', tag: 'split, reverse, join',
    prompt: `Reverse the order of words. Words are separated by one or more spaces; the result has single spaces and no leading or trailing ones.

reverse_words("  the sky   is blue ") -> "blue is sky the"`,
    insight: `s.split() with no argument already drops empty strings and collapses runs of whitespace.
" ".join(reversed(s.split())). Saying why split() and not split(" ") is the point. O(n).`,
    starter: py`
def reverse_words(s):
    pass`,
    solution: py`
def reverse_words(s):
    return " ".join(reversed(s.split()))`,
    tests: [
      ['reverse_words("  the sky   is blue ")', '"blue is sky the"'],
      ['reverse_words("hello")', '"hello"'],
      ['reverse_words("   ")', '""'],
    ],
  },
  {
    id: 'q-first-unique', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'First Unique Character', tag: 'Counter, then a second pass',
    prompt: `Return the index of the first character that appears exactly once in s, or -1.

first_unique("leetcode") -> 0
first_unique("loveleetcode") -> 2
first_unique("aabb") -> -1`,
    insight: `Two passes: count with Counter, then scan s in order for the first count of 1.
One pass can't know a later repeat. O(n) time, O(alphabet) space.`,
    starter: py`
def first_unique(s):
    pass`,
    solution: py`
from collections import Counter

def first_unique(s):
    counts = Counter(s)
    return next((i for i, c in enumerate(s) if counts[c] == 1), -1)`,
    tests: [
      ['first_unique("leetcode")', '0'],
      ['first_unique("loveleetcode")', '2'],
      ['first_unique("aabb")', '-1'],
      ['first_unique("")', '-1'],
    ],
  },
  {
    id: 'q-anagram', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Valid Anagram', tag: 'compare counts',
    prompt: `Return True if t is a rearrangement of s.

is_anagram("anagram", "nagaram") -> True
is_anagram("rat", "car") -> False`,
    insight: `Counter(s) == Counter(t) is O(n); sorted(s) == sorted(t) is O(n log n) and also fine to say.
Length check first is a free early exit.`,
    starter: py`
def is_anagram(s, t):
    pass`,
    solution: py`
from collections import Counter

def is_anagram(s, t):
    return len(s) == len(t) and Counter(s) == Counter(t)`,
    tests: [
      ['is_anagram("anagram", "nagaram")', 'True'],
      ['is_anagram("rat", "car")', 'False'],
      ['is_anagram("a", "ab")', 'False'],
      ['is_anagram("", "")', 'True'],
    ],
  },
  {
    id: 'q-contains-duplicate', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Contains Duplicate', tag: 'set size',
    prompt: `Return True if any value appears at least twice in nums.

has_duplicate([1, 2, 3, 1]) -> True
has_duplicate([1, 2, 3, 4]) -> False`,
    insight: `len(set(nums)) != len(nums). If they ask for early exit, loop with a seen set and return on the first repeat.
O(n) time and space; sorting gives O(1) extra space at O(n log n).`,
    starter: py`
def has_duplicate(nums):
    pass`,
    solution: py`
def has_duplicate(nums):
    seen = set()
    for x in nums:
        if x in seen:
            return True
        seen.add(x)
    return False`,
    tests: [
      ['has_duplicate([1, 2, 3, 1])', 'True'],
      ['has_duplicate([1, 2, 3, 4])', 'False'],
      ['has_duplicate([])', 'False'],
    ],
  },
  {
    id: 'q-flatten', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Flatten a Nested List', tag: 'recursion on isinstance',
    prompt: `Flatten arbitrarily nested lists into one flat list, keeping order.

flatten([1, [2, [3, 4]], [], 5]) -> [1, 2, 3, 4, 5]`,
    insight: `Recurse when the item is a list, else append. A generator with yield from reads cleanly.
Mention recursion depth: an explicit stack avoids it for very deep nesting. O(total items).`,
    starter: py`
def flatten(xs):
    pass`,
    solution: py`
def flatten(xs):
    out = []
    for x in xs:
        if isinstance(x, list):
            out.extend(flatten(x))
        else:
            out.append(x)
    return out`,
    tests: [
      ['flatten([1, [2, [3, 4]], [], 5])', '[1, 2, 3, 4, 5]'],
      ['flatten([])', '[]'],
      ['flatten([[[["a"]]], "bc"])', '["a", "bc"]'],
    ],
  },
  {
    id: 'q-most-common-word', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Most Common Word', tag: 'normalise, then Counter',
    prompt: `Return the most frequent word in text, ignoring case and punctuation. Ties go to the word that appears first.

most_common_word("Bob hit a ball, the hit BALL flew far.") -> "hit"`,
    insight: `re.findall(r"[a-z]+", text.lower()) normalises in one step. Counter.most_common(1) breaks ties by first insertion, which is first appearance.
O(n).`,
    starter: py`
def most_common_word(text):
    pass`,
    solution: py`
import re
from collections import Counter

def most_common_word(text):
    return Counter(re.findall(r"[a-z]+", text.lower())).most_common(1)[0][0]`,
    tests: [
      ['most_common_word("Bob hit a ball, the hit BALL flew far.")', '"hit"'],
      ['most_common_word("a b b a")', '"a"'],
      ['most_common_word("Hello!")', '"hello"'],
    ],
  },
  {
    id: 'q-merge-sorted', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Merge Two Sorted Lists', tag: 'two indices, append the rest',
    prompt: `Merge two sorted lists into one sorted list without calling sort.

merge_sorted([1, 3, 5], [2, 4, 6, 8]) -> [1, 2, 3, 4, 5, 6, 8]`,
    insight: `Two indices; take the smaller head each step; when one runs out, extend with the rest of the other.
O(n + m). heapq.merge does this, worth naming after you write it.`,
    starter: py`
def merge_sorted(a, b):
    pass`,
    solution: py`
def merge_sorted(a, b):
    i = j = 0
    out = []
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            out.append(a[i]); i += 1
        else:
            out.append(b[j]); j += 1
    return out + a[i:] + b[j:]`,
    tests: [
      ['merge_sorted([1, 3, 5], [2, 4, 6, 8])', '[1, 2, 3, 4, 5, 6, 8]'],
      ['merge_sorted([], [1])', '[1]'],
      ['merge_sorted([2, 2], [2])', '[2, 2, 2]'],
    ],
  },
  {
    id: 'q-second-largest', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Second Largest Distinct', tag: 'one pass, two variables',
    prompt: `Return the second largest distinct value in nums, or None if there isn't one.

second_largest([3, 1, 4, 4, 2]) -> 3
second_largest([5, 5]) -> None`,
    insight: `Track first and second in one pass; skip values equal to first so duplicates don't count.
sorted(set(nums))[-2] is the O(n log n) one-liner; say both. O(n), O(1).`,
    starter: py`
def second_largest(nums):
    pass`,
    solution: py`
def second_largest(nums):
    first = second = None
    for x in nums:
        if first is None or x > first:
            first, second = x, first
        elif x != first and (second is None or x > second):
            second = x
    return second`,
    tests: [
      ['second_largest([3, 1, 4, 4, 2])', '3'],
      ['second_largest([5, 5])', 'None'],
      ['second_largest([])', 'None'],
      ['second_largest([-1, -2])', '-2'],
      ['second_largest([1, 9, 9, 8])', '8'],
    ],
  },
  {
    id: 'q-move-zeroes', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Move Zeroes', tag: 'write pointer, in place',
    prompt: `Move every 0 in nums to the end in place, keeping the order of the other values. Return nums.

move_zeroes([0, 1, 0, 3, 12]) -> [1, 3, 12, 0, 0]`,
    insight: `A write index: copy each non-zero to nums[w] and advance w, then fill the tail with zeros (or swap as you go).
O(n), O(1).`,
    starter: py`
def move_zeroes(nums):
    pass`,
    solution: py`
def move_zeroes(nums):
    w = 0
    for i, x in enumerate(nums):
        if x != 0:
            nums[w], nums[i] = nums[i], nums[w]
            w += 1
    return nums`,
    tests: [
      ['move_zeroes([0, 1, 0, 3, 12])', '[1, 3, 12, 0, 0]'],
      ['move_zeroes([0])', '[0]'],
      ['move_zeroes([1, 2])', '[1, 2]'],
    ],
  },
  {
    id: 'q-rle', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Run-Length Encoding', tag: 'groupby, or count runs',
    prompt: `Compress runs of the same character as char + count.

rle("aaabccdddd") -> "a3b1c2d4"
rle("") -> ""`,
    insight: `itertools.groupby yields each run: "".join(f"{k}{len(list(g))}" for k, g in groupby(s)).
By hand: count while the next char matches, flush on change and at the end (the usual bug). O(n).`,
    starter: py`
def rle(s):
    pass`,
    solution: py`
from itertools import groupby

def rle(s):
    return "".join(f"{ch}{len(list(run))}" for ch, run in groupby(s))`,
    tests: [
      ['rle("aaabccdddd")', '"a3b1c2d4"'],
      ['rle("")', '""'],
      ['rle("ab")', '"a1b1"'],
      ['rle("zzzzzzzzzzzz")', '"z12"'],
    ],
  },
  {
    id: 'q-is-prime', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Is Prime', tag: 'trial division to sqrt(n)',
    prompt: `Return True if n is prime.

is_prime(2) -> True
is_prime(91) -> False   # 7 * 13`,
    insight: `Anything below 2 is not prime. Try divisors from 2 while d * d <= n; a factor above sqrt(n) pairs with one below.
O(sqrt n). Skipping even numbers halves it.`,
    starter: py`
def is_prime(n):
    pass`,
    solution: py`
def is_prime(n):
    if n < 2:
        return False
    d = 2
    while d * d <= n:
        if n % d == 0:
            return False
        d += 1
    return True`,
    tests: [
      ['is_prime(2)', 'True'],
      ['is_prime(91)', 'False'],
      ['is_prime(1)', 'False'],
      ['is_prime(97)', 'True'],
      ['is_prime(-7)', 'False'],
      ['is_prime(49)', 'False'],
    ],
  },
  {
    id: 'q-chunk', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Chunk a List', tag: 'slice with a step',
    prompt: `Split xs into consecutive chunks of size k; the last chunk may be shorter.

chunk([1, 2, 3, 4, 5], 2) -> [[1, 2], [3, 4], [5]]`,
    insight: `[xs[i:i + k] for i in range(0, len(xs), k)]. Slices clamp at the end, so no special case.
Python 3.12 has itertools.batched. O(n).`,
    starter: py`
def chunk(xs, k):
    pass`,
    solution: py`
def chunk(xs, k):
    return [xs[i:i + k] for i in range(0, len(xs), k)]`,
    tests: [
      ['chunk([1, 2, 3, 4, 5], 2)', '[[1, 2], [3, 4], [5]]'],
      ['chunk([], 3)', '[]'],
      ['chunk([1, 2, 3], 5)', '[[1, 2, 3]]'],
    ],
  },
  {
    id: 'q-dedupe', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Remove Duplicates, Keep Order', tag: 'dict.fromkeys',
    prompt: `Return xs without repeats, keeping the first occurrence of each value in order.

dedupe([3, 1, 3, 2, 1]) -> [3, 1, 2]`,
    insight: `list(dict.fromkeys(xs)): dicts keep insertion order (3.7+). list(set(xs)) loses the order, which is the trap.
Long form: a seen set plus an output list. O(n).`,
    starter: py`
def dedupe(xs):
    pass`,
    solution: py`
def dedupe(xs):
    return list(dict.fromkeys(xs))`,
    tests: [
      ['dedupe([3, 1, 3, 2, 1])', '[3, 1, 2]'],
      ['dedupe([])', '[]'],
      ['dedupe(["b", "a", "b"])', '["b", "a"]'],
    ],
  },
  {
    id: 'q-roman', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Roman to Integer', tag: 'subtract when smaller precedes larger',
    prompt: `Convert a Roman numeral to an integer.

roman_to_int("III") -> 3
roman_to_int("MCMXCIV") -> 1994`,
    insight: `Map each symbol to its value. Walk left to right: if a value is smaller than the next one, subtract it, else add it.
O(n).`,
    starter: py`
def roman_to_int(s):
    pass`,
    solution: py`
def roman_to_int(s):
    v = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}
    total = 0
    for i, ch in enumerate(s):
        if i + 1 < len(s) and v[ch] < v[s[i + 1]]:
            total -= v[ch]
        else:
            total += v[ch]
    return total`,
    tests: [
      ['roman_to_int("III")', '3'],
      ['roman_to_int("LVIII")', '58'],
      ['roman_to_int("MCMXCIV")', '1994'],
      ['roman_to_int("IV")', '4'],
    ],
  },
  {
    id: 'q-stock', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Best Time to Buy and Sell Stock', tag: 'running minimum',
    prompt: `prices[i] is the price on day i. Buy once and sell once later; return the best profit, or 0.

max_profit([7, 1, 5, 3, 6, 4]) -> 5
max_profit([7, 6, 4, 3, 1]) -> 0`,
    insight: `Keep the lowest price so far; at each day the best sale is price - lowest. Track the max of that.
O(n), O(1). The nested-loop O(n^2) is what they want you to beat.`,
    starter: py`
def max_profit(prices):
    pass`,
    solution: py`
def max_profit(prices):
    lowest, best = float("inf"), 0
    for p in prices:
        lowest = min(lowest, p)
        best = max(best, p - lowest)
    return best`,
    tests: [
      ['max_profit([7, 1, 5, 3, 6, 4])', '5'],
      ['max_profit([7, 6, 4, 3, 1])', '0'],
      ['max_profit([])', '0'],
      ['max_profit([2, 4, 1])', '2'],
    ],
  },
  {
    id: 'q-common-prefix', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Longest Common Prefix', tag: 'zip the strings column by column',
    prompt: `Return the longest prefix shared by every string in words.

common_prefix(["flower", "flow", "flight"]) -> "fl"
common_prefix(["dog", "car"]) -> ""`,
    insight: `zip(*words) yields columns and stops at the shortest word; take columns while len(set(col)) == 1.
Alternative: compare min(words) and max(words) only. O(total chars).`,
    starter: py`
def common_prefix(words):
    pass`,
    solution: py`
def common_prefix(words):
    out = []
    for col in zip(*words):
        if len(set(col)) != 1:
            break
        out.append(col[0])
    return "".join(out)`,
    tests: [
      ['common_prefix(["flower", "flow", "flight"])', '"fl"'],
      ['common_prefix(["dog", "car"])', '""'],
      ['common_prefix(["alone"])', '"alone"'],
      ['common_prefix(["ab", "a"])', '"a"'],
    ],
  },
  {
    id: 'q-flatten-dict', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Flatten a Nested Dict', tag: 'recursion with a key prefix',
    prompt: `Flatten nested dicts into one dict whose keys are joined with dots.

flatten_dict({"a": 1, "b": {"c": 2, "d": {"e": 3}}}) -> {"a": 1, "b.c": 2, "b.d.e": 3}`,
    insight: `Recurse with the prefix so far; a dict value recurses with prefix + key + ".", anything else is a leaf.
An empty nested dict produces no keys; say so. O(total keys).`,
    starter: py`
def flatten_dict(d):
    pass`,
    solution: py`
def flatten_dict(d, prefix=""):
    out = {}
    for k, v in d.items():
        key = prefix + k
        if isinstance(v, dict):
            out.update(flatten_dict(v, key + "."))
        else:
            out[key] = v
    return out`,
    tests: [
      ['flatten_dict({"a": 1, "b": {"c": 2, "d": {"e": 3}}})', '{"a": 1, "b.c": 2, "b.d.e": 3}'],
      ['flatten_dict({})', '{}'],
      ['flatten_dict({"x": {"y": [1, 2]}})', '{"x.y": [1, 2]}'],
    ],
  },
  {
    id: 'q-group-by', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Group Records by Key', tag: 'defaultdict(list)',
    prompt: `Given a list of dicts, group them by the value of key, keeping input order inside each group.

group_by([{"team": "a", "n": 1}, {"team": "b", "n": 2}, {"team": "a", "n": 3}], "team")
  -> {"a": [{"team": "a", "n": 1}, {"team": "a", "n": 3}], "b": [{"team": "b", "n": 2}]}`,
    insight: `defaultdict(list), append each record under rec[key]. Convert back to dict at the end if they care.
itertools.groupby needs sorted input, which is the trap. O(n).`,
    starter: py`
def group_by(records, key):
    pass`,
    solution: py`
from collections import defaultdict

def group_by(records, key):
    groups = defaultdict(list)
    for rec in records:
        groups[rec[key]].append(rec)
    return dict(groups)`,
    tests: [
      ['group_by([{"team": "a", "n": 1}, {"team": "b", "n": 2}, {"team": "a", "n": 3}], "team")', '{"a": [{"team": "a", "n": 1}, {"team": "a", "n": 3}], "b": [{"team": "b", "n": 2}]}'],
      ['group_by([], "x")', '{}'],
    ],
  },
  {
    id: 'q-matrix-transpose', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Transpose a Matrix', tag: 'zip(*rows)',
    prompt: `Return the transpose of a rectangular matrix (rows become columns).

transpose([[1, 2, 3], [4, 5, 6]]) -> [[1, 4], [2, 5], [3, 6]]`,
    insight: `[list(col) for col in zip(*m)]. By hand: out[j][i] = m[i][j] with the shape swapped.
Watch the empty matrix: zip(*[]) is empty, which is right. O(rows * cols).`,
    starter: py`
def transpose(m):
    pass`,
    solution: py`
def transpose(m):
    return [list(col) for col in zip(*m)]`,
    tests: [
      ['transpose([[1, 2, 3], [4, 5, 6]])', '[[1, 4], [2, 5], [3, 6]]'],
      ['transpose([[1]])', '[[1]]'],
      ['transpose([])', '[]'],
    ],
  },
  {
    id: 'q-hash-collision', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Force a Hash Collision', tag: '__hash__ vs __eq__',
    prompt: `Return two keys a and b that are not equal but have the same hash, so both still live in one dict as separate entries.

a, b = collide()
hash(a) == hash(b)       -> True
a != b                   -> True
len({a: 1, b: 2})        -> 2`,
    insight: `Define __hash__ to return a constant and __eq__ to compare a real field: every instance lands in the same bucket, and the dict tells them apart with __eq__.
A dict lookup is hash first, then ==. Collisions cost speed, not correctness: a dict of n colliding keys degrades from O(1) to O(n) per lookup (the hash-flooding DoS that PYTHONHASHSEED randomisation for str/bytes fixes).
Built-in answer they love: hash(-1) == hash(-2) == -2 in CPython, because -1 is the C error code. Note hash(1) == hash(1.0) == hash(True) is not a collision: they are also ==, so they are the same key.`,
    starter: py`
def collide():
    pass`,
    solution: py`
class Key:
    def __init__(self, v):
        self.v = v
    def __hash__(self):
        return 42                          # every Key in one bucket
    def __eq__(self, other):
        return isinstance(other, Key) and self.v == other.v

def collide():
    return Key(1), Key(2)`,
    setup: py`
def check(pair):
    a, b = pair
    d = {a: 1, b: 2}
    return hash(a) == hash(b) and a != b and len(d) == 2 and d[a] == 1 and d[b] == 2`,
    tests: [
      ['check(collide())', 'True'],
    ],
  },
  {
    id: 'q-detect-collision', group: 'Prescreen (5 min)', minutes: 5, prep: true, title: 'Detect Hash Collisions', tag: 'bucket by hash, then split by ==',
    prompt: `Given a list of hashable keys, return every group of keys that share a hash but are not equal. Each group lists its distinct keys in first-seen order, and groups come in first-seen order. Equal keys (1, 1.0, True) are one key, not a collision.

find_collisions([-1, -2, 3, 3]) -> [[-1, -2]]     # hash(-1) == hash(-2) in CPython
find_collisions([1, 1.0, True]) -> []`,
    insight: `Mirror what a dict does: group by hash(k) with a dict of lists, and inside a bucket keep a key only if it isn't == one already there. Any bucket left with 2+ keys is a collision.
O(n) for the bucketing; the == scan is O(k^2) per bucket, fine because real buckets are tiny (and if they aren't, that is exactly what you just detected).
In production: you can't see a dict's buckets from Python, so you spot flooding by its symptom: per-request lookup time growing with n, or counting keys per hash like this on a sample of incoming keys.`,
    starter: py`
def find_collisions(keys):
    pass`,
    solution: py`
def find_collisions(keys):
    buckets = {}
    for k in keys:
        b = buckets.setdefault(hash(k), [])
        if k not in b:                 # == check: equal keys are the same key
            b.append(k)
    return [b for b in buckets.values() if len(b) > 1]`,
    setup: py`
class Key:
    def __init__(self, v):
        self.v = v
    def __hash__(self):
        return 42
    def __eq__(self, other):
        return isinstance(other, Key) and self.v == other.v`,
    tests: [
      ['find_collisions([-1, -2, 3, 3])', '[[-1, -2]]'],
      ['find_collisions([1, 1.0, True])', '[]'],
      ['find_collisions([])', '[]'],
      ['[[k.v for k in g] for g in find_collisions([Key(1), Key(2), Key(1), 7])]', '[[1, 2]]'],
      ['find_collisions([5, -1, 9, -2, -1])', '[[-1, -2]]'],
    ],
  },

  // ───────────────────────── Core patterns (coding_patterns_worked_examples.pdf, part 1)
  {
    id: 'two-sum', group: 'Core patterns', title: '1. Two Sum', tag: 'hash map lookup',
    prompt: `Return the indices of the two numbers in nums that add up to target. Exactly one solution exists and you may not use the same element twice.

two_sum([2, 7, 11, 15], 9) -> [0, 1]`,
    insight: `For each x the partner is target - x. Keep a dict of value -> index for everything already seen, so the partner lookup is O(1).
Check BEFORE inserting, so an element can't pair with itself; duplicates like [3, 3] still work.
Say the O(n²) brute force first, then this: O(n) time, O(n) space. If the input is sorted, two pointers give O(1) space.`,
    starter: py`
def two_sum(nums, target):
    pass`,
    solution: py`
def two_sum(nums, target):
    seen = {}                      # value -> index
    for i, x in enumerate(nums):
        need = target - x
        if need in seen:
            return [seen[need], i]
        seen[x] = i                # insert AFTER checking
    return []`,
    tests: [
      ['two_sum([2, 7, 11, 15], 9)', '[0, 1]'],
      ['two_sum([3, 2, 4], 6)', '[1, 2]'],
      ['two_sum([3, 3], 6)', '[0, 1]'],
      ['two_sum([-1, -2, -3, -4, -5], -8)', '[2, 4]'],
    ],
  },
  {
    id: 'group-anagrams', group: 'Core patterns', title: '2. Group Anagrams', tag: 'grouping by a computed key',
    prompt: `Group the words that are anagrams of each other. Any order of groups and of words within a group is accepted.

group_anagrams(["eat", "tea", "tan", "ate", "nat", "bat"])
-> [["eat", "tea", "ate"], ["tan", "nat"], ["bat"]]`,
    insight: `Anagrams share a canonical form. Use it as a dict key: the sorted letters, or a 26-slot count tuple.
Sorted key: O(n · k log k). Count-tuple key: O(n · k), worth mentioning as the follow-up.
defaultdict(list) keeps the code to four lines.`,
    starter: py`
def group_anagrams(words):
    pass`,
    solution: py`
from collections import defaultdict

def group_anagrams(words):
    groups = defaultdict(list)
    for w in words:
        groups["".join(sorted(w))].append(w)
    return list(groups.values())`,
    tests: [
      ['group_anagrams(["eat", "tea", "tan", "ate", "nat", "bat"])', '[["eat", "tea", "ate"], ["tan", "nat"], ["bat"]]', ANY_ORDER_NESTED],
      ['group_anagrams([""])', '[[""]]', ANY_ORDER_NESTED],
      ['group_anagrams(["a"])', '[["a"]]', ANY_ORDER_NESTED],
      ['group_anagrams(["ab", "ba", "abc", "cab", "x"])', '[["ab", "ba"], ["abc", "cab"], ["x"]]', ANY_ORDER_NESTED],
    ],
  },
  {
    id: 'valid-parentheses', group: 'Core patterns', title: '6. Valid Parentheses', tag: 'stack',
    prompt: `s contains only ()[]{}. Return True if every bracket is closed by the same type in the correct order.

is_valid("()[]{}") -> True
is_valid("([)]")   -> False`,
    insight: `Push openers. On a closer, the top of the stack must be its matching opener.
Three ways to fail: closer with an empty stack, wrong type on top, leftovers at the end.
O(n) time and space.`,
    starter: py`
def is_valid(s):
    pass`,
    solution: py`
def is_valid(s):
    pairs = {")": "(", "]": "[", "}": "{"}
    stack = []
    for ch in s:
        if ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
        else:
            stack.append(ch)
    return not stack`,
    tests: [
      ['is_valid("()[]{}")', 'True'],
      ['is_valid("(]")', 'False'],
      ['is_valid("([)]")', 'False'],
      ['is_valid("((")', 'False'],
      ['is_valid("]")', 'False'],
      ['is_valid("")', 'True'],
    ],
  },
  {
    id: 'number-of-islands', group: 'Core patterns', title: '7. Number of Islands', tag: 'BFS / DFS on a grid',
    prompt: `grid is a list of lists of "1" (land) and "0" (water). Count the islands: groups of land connected up, down, left or right.

["11000",
 "11000",
 "00100",
 "00011"]  -> 3`,
    insight: `Scan every cell. Each unvisited "1" is a new island: count it, then flood-fill everything connected to it so it's never counted again.
Mark a cell when you ENQUEUE it, not when you pop it, or cells get queued many times.
O(rows · cols). Prefer iterative BFS/DFS in Python: recursion dies on a big grid.`,
    starter: py`
def num_islands(grid):
    pass`,
    solution: py`
from collections import deque

def num_islands(grid):
    if not grid:
        return 0
    rows, cols = len(grid), len(grid[0])
    count = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] != "1":
                continue
            count += 1
            grid[r][c] = "0"                      # mark on enqueue
            queue = deque([(r, c)])
            while queue:
                cr, cc = queue.popleft()
                for nr, nc in ((cr + 1, cc), (cr - 1, cc), (cr, cc + 1), (cr, cc - 1)):
                    if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == "1":
                        grid[nr][nc] = "0"
                        queue.append((nr, nc))
    return count`,
    tests: [
      ['num_islands([list(r) for r in ["11000", "11000", "00100", "00011"]])', '3'],
      ['num_islands([list(r) for r in ["11110", "11010", "11000", "00000"]])', '1'],
      ['num_islands([list(r) for r in ["101", "010", "101"]])', '5'],
      ['num_islands([list("0")])', '0'],
      ['num_islands([])', '0'],
    ],
  },
  {
    id: 'product-except-self', group: 'Core patterns', title: '9. Product of Array Except Self', tag: 'prefix / suffix products',
    prompt: `Return an array where out[i] is the product of every element except nums[i]. No division, O(n).

product_except_self([1, 2, 3, 4]) -> [24, 12, 8, 6]`,
    insight: `out[i] = (product of everything left of i) × (product of everything right of i).
Pass 1 left-to-right writes the prefix products into out. Pass 2 right-to-left multiplies in a running suffix product.
O(n) time, O(1) extra space. Division is banned because of zeros.`,
    starter: py`
def product_except_self(nums):
    pass`,
    solution: py`
def product_except_self(nums):
    out = [1] * len(nums)
    for i in range(1, len(nums)):
        out[i] = out[i - 1] * nums[i - 1]        # product of everything to the left
    suffix = 1
    for i in range(len(nums) - 1, -1, -1):
        out[i] *= suffix
        suffix *= nums[i]
    return out`,
    tests: [
      ['product_except_self([1, 2, 3, 4])', '[24, 12, 8, 6]'],
      ['product_except_self([-1, 1, 0, -3, 3])', '[0, 0, 9, 0, 0]'],
      ['product_except_self([0, 0])', '[0, 0]'],
      ['product_except_self([2, 3])', '[3, 2]'],
    ],
  },

  // ───────────────────────── Sliding window (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'longest-substring', group: 'Sliding window', title: 'Longest Substring Without Repeating Characters', tag: 'variable window, jump left',
    prompt: `Return the length of the longest substring of s with no repeated character.

length_of_longest_substring("abcabcbb") -> 3   ("abc")`,
    insight: `Grow the window on the right; when the new character is already inside the window, jump left to one past its last position.
The "last[ch] >= left" check is the trap: "abba" breaks without it because the stale 'a' sits left of the window.
O(n) time, O(alphabet) space.`,
    starter: py`
def length_of_longest_substring(s):
    pass`,
    solution: py`
def length_of_longest_substring(s):
    last = {}                      # char -> last index seen
    left = best = 0
    for right, ch in enumerate(s):
        if ch in last and last[ch] >= left:
            left = last[ch] + 1
        last[ch] = right
        best = max(best, right - left + 1)
    return best`,
    tests: [
      ['length_of_longest_substring("abcabcbb")', '3'],
      ['length_of_longest_substring("bbbbb")', '1'],
      ['length_of_longest_substring("pwwkew")', '3'],
      ['length_of_longest_substring("")', '0'],
      ['length_of_longest_substring("abba")', '2'],
    ],
  },
  {
    id: 'char-replacement', group: 'Sliding window', title: 'Longest Repeating Character Replacement', tag: 'variable window + max frequency',
    prompt: `s is uppercase letters. You may change at most k characters to any other letter. Return the length of the longest substring that can be made of one repeated letter.

character_replacement("AABABBA", 1) -> 4   ("AABA" -> "AAAA")`,
    insight: `A window is fixable when (length - count of its most common letter) <= k: change everything else.
Grow right; when the window stops being fixable, move left by ONE (the window slides, it never shrinks below the best size).
The trap: max_freq is never decreased when left moves. That is fine: the answer only grows when some letter reaches a higher count, so a stale, too-high max_freq can only keep the window at its best size, never report a bigger one.
O(n) time, O(26) space.`,
    starter: py`
def character_replacement(s, k):
    pass`,
    solution: py`
def character_replacement(s, k):
    count = {}
    left = max_freq = 0
    for right, ch in enumerate(s):
        count[ch] = count.get(ch, 0) + 1
        max_freq = max(max_freq, count[ch])
        if right - left + 1 - max_freq > k:   # too many to change: slide left by one
            count[s[left]] -= 1
            left += 1
    return len(s) - left`,
    tests: [
      ['character_replacement("ABAB", 2)', '4'],
      ['character_replacement("AABABBA", 1)', '4'],
      ['character_replacement("AAAA", 0)', '4'],
      ['character_replacement("ABCDE", 1)', '2'],
      ['character_replacement("A", 0)', '1'],
      ['character_replacement("ABBB", 0)', '3'],
    ],
  },
  {
    id: 'good-substrings', group: 'Sliding window', title: 'Substrings of Size Three with Distinct Characters', tag: 'fixed-size window',
    prompt: `Return how many substrings of s of length 3 have three distinct characters. Overlapping substrings each count.

count_good_substrings("xyzzaz") -> 1   (only "xyz")
count_good_substrings("aababcabc") -> 4   ("abc", "bca", "cab", "abc")`,
    insight: `Fixed-size window: add s[right], and once the window is longer than 3, remove s[right - 3]. Keep a count per character and how many characters are distinct.
For k = 3 you could just compare the three characters, but say the general version out loud: it is the same code for "substrings of size k with k distinct characters".
O(n) time, O(k) space.`,
    starter: py`
def count_good_substrings(s):
    pass`,
    solution: py`
def count_good_substrings(s, k=3):
    count = {}
    good = 0
    for right, ch in enumerate(s):
        count[ch] = count.get(ch, 0) + 1
        if right >= k:                       # drop the character that left the window
            out = s[right - k]
            count[out] -= 1
            if not count[out]:
                del count[out]
        if right >= k - 1 and len(count) == k:
            good += 1
    return good`,
    tests: [
      ['count_good_substrings("xyzzaz")', '1'],
      ['count_good_substrings("aababcabc")', '4'],
      ['count_good_substrings("ab")', '0'],
      ['count_good_substrings("abc")', '1'],
      ['count_good_substrings("aaa")', '0'],
      ['count_good_substrings("abcabc")', '4'],
    ],
  },
  {
    id: 'min-window', group: 'Sliding window', title: 'Minimum Window Substring', tag: 'variable window, shrink while valid (hard)',
    prompt: `Return the shortest substring of s that contains every character of t, counting duplicates. Return "" if there is none. The answer is unique when it exists.

min_window("ADOBECODEBANC", "ABC") -> "BANC"`,
    insight: `need = Counter(t), and missing = len(t) counts characters still owed. Grow right: if need[ch] > 0 it pays a debt (missing -= 1); decrement need[ch] either way, so extras go negative.
While missing == 0 the window is valid: record it, then shrink from the left; when need[s[left]] goes back above 0 you just gave up a required character and the window is invalid again.
Shortest = record INSIDE the while. O(|s| + |t|) time, O(alphabet) space.`,
    starter: py`
def min_window(s, t):
    pass`,
    solution: py`
from collections import Counter

def min_window(s, t):
    if not t:
        return ""
    need = Counter(t)
    missing = len(t)
    left = 0
    best = (0, float("inf"))                 # (start, end) of the shortest valid window
    for right, ch in enumerate(s):
        if need[ch] > 0:
            missing -= 1
        need[ch] -= 1
        while missing == 0:                  # valid: record, then shrink
            if right - left < best[1] - best[0]:
                best = (left, right)
            need[s[left]] += 1
            if need[s[left]] > 0:
                missing += 1
            left += 1
    return "" if best[1] == float("inf") else s[best[0]:best[1] + 1]`,
    tests: [
      ['min_window("ADOBECODEBANC", "ABC")', '"BANC"'],
      ['min_window("a", "a")', '"a"'],
      ['min_window("a", "aa")', '""'],
      ['min_window("aa", "aa")', '"aa"'],
      ['min_window("ab", "b")', '"b"'],
      ['min_window("abc", "")', '""'],
      ['min_window("cabwefgewcwaefgcf", "cae")', '"cwae"'],
    ],
  },

  // ───────────────────────── Two pointers (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'valid-palindrome', group: 'Two pointers', title: 'Valid Palindrome', tag: 'opposite ends, skip non-alphanumerics',
    prompt: `Return True if s reads the same forwards and backwards after lowercasing it and dropping every character that isn't a letter or digit.

is_palindrome("A man, a plan, a canal: Panama") -> True
is_palindrome("race a car") -> False`,
    insight: `Pointers at both ends. Skip anything that isn't alphanumeric on each side, then compare lowercased characters and move both inward.
The O(n)-space one-liner (clean the string, compare with its reverse) is fine to mention; the two-pointer version is the O(1)-space answer they want.
Watch the inner skip loops: they need their own left < right check or they run off the end on "!!!".`,
    starter: py`
def is_palindrome(s):
    pass`,
    solution: py`
def is_palindrome(s):
    left, right = 0, len(s) - 1
    while left < right:
        while left < right and not s[left].isalnum():
            left += 1
        while left < right and not s[right].isalnum():
            right -= 1
        if s[left].lower() != s[right].lower():
            return False
        left += 1
        right -= 1
    return True`,
    tests: [
      ['is_palindrome("A man, a plan, a canal: Panama")', 'True'],
      ['is_palindrome("race a car")', 'False'],
      ['is_palindrome(" ")', 'True'],
      ['is_palindrome("")', 'True'],
      ['is_palindrome("0P")', 'False'],
      ['is_palindrome(".,!!")', 'True'],
      ['is_palindrome("ab_a")', 'True'],
    ],
  },
  {
    id: 'three-sum', group: 'Two pointers', title: '3Sum', tag: 'sort, fix one, two pointers on the rest',
    prompt: `Return every unique triplet [a, b, c] from nums with a + b + c == 0. No duplicate triplets; any order.

three_sum([-1, 0, 1, 2, -1, -4]) -> [[-1, -1, 2], [-1, 0, 1]]`,
    insight: `Sort. For each i, run Two Sum II (opposite-ends two pointers) on nums[i+1:] for target -nums[i].
Duplicates are the whole difficulty: skip i when nums[i] == nums[i-1], and after a hit move both pointers past equal values.
Early exit: once nums[i] > 0 nothing to its right can sum to 0. O(n²) time, O(1) extra besides the sort and output.`,
    starter: py`
def three_sum(nums):
    pass`,
    solution: py`
def three_sum(nums):
    nums = sorted(nums)
    out = []
    for i in range(len(nums) - 2):
        if nums[i] > 0:
            break
        if i and nums[i] == nums[i - 1]:     # same first number: same triplets
            continue
        left, right = i + 1, len(nums) - 1
        while left < right:
            total = nums[i] + nums[left] + nums[right]
            if total < 0:
                left += 1
            elif total > 0:
                right -= 1
            else:
                out.append([nums[i], nums[left], nums[right]])
                left += 1
                right -= 1
                while left < right and nums[left] == nums[left - 1]:
                    left += 1
    return out`,
    tests: [
      ['three_sum([-1, 0, 1, 2, -1, -4])', '[[-1, -1, 2], [-1, 0, 1]]', ANY_ORDER_NESTED],
      ['three_sum([0, 1, 1])', '[]'],
      ['three_sum([0, 0, 0])', '[[0, 0, 0]]'],
      ['three_sum([0, 0, 0, 0])', '[[0, 0, 0]]'],
      ['three_sum([-2, 0, 1, 1, 2])', '[[-2, 0, 2], [-2, 1, 1]]', ANY_ORDER_NESTED],
      ['three_sum([])', '[]'],
      ['three_sum([-4, -1, -1, 0, 1, 2, 2])', '[[-4, 2, 2], [-1, -1, 2], [-1, 0, 1]]', ANY_ORDER_NESTED],
    ],
  },
  {
    id: 'container-water', group: 'Two pointers', title: 'Container With Most Water', tag: 'opposite ends, move the shorter side',
    prompt: `height[i] is a vertical line at x = i. Pick two lines that, with the x-axis, hold the most water. Return that area.

max_area([1, 8, 6, 2, 5, 4, 8, 3, 7]) -> 49   (lines at 1 and 8: min(8, 7) × 7)`,
    insight: `Start with the widest container (both ends). Area = min(h[l], h[r]) × (r - l).
Always move the SHORTER side inward: keeping it can only give a narrower container capped by the same short line, so no pair using it can beat the current one. Moving the taller side can never help.
O(n) time, O(1) space. Not to be confused with Trapping Rain Water, which sums water over every column.`,
    starter: py`
def max_area(height):
    pass`,
    solution: py`
def max_area(height):
    left, right = 0, len(height) - 1
    best = 0
    while left < right:
        best = max(best, min(height[left], height[right]) * (right - left))
        if height[left] < height[right]:     # the short side limits every narrower pair: drop it
            left += 1
        else:
            right -= 1
    return best`,
    tests: [
      ['max_area([1, 8, 6, 2, 5, 4, 8, 3, 7])', '49'],
      ['max_area([1, 1])', '1'],
      ['max_area([4, 3, 2, 1, 4])', '16'],
      ['max_area([1, 2, 1])', '2'],
      ['max_area([2, 3, 10, 5, 7, 8, 9])', '36'],
    ],
  },

  // ───────────────────────── Slow and fast pointers (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'fast-slow', group: 'Slow and fast pointers', title: 'Linked List Cycle and Middle', tag: 'fast and slow pointers (T13)',
    prompt: `Implement both with O(1) extra space:
  has_cycle(head) -> True if the list loops back on itself
  middle(head)    -> the middle node (the second of the two middles for even length)

1->2->3->4->5    middle is node 3
1->2->3->4->5->6 middle is node 4`,
    insight: `Slow moves 1, fast moves 2. If there's a cycle they meet inside it; if fast falls off the end there isn't one.
When fast reaches the end, slow is in the middle.
The loop condition "while fast and fast.next" covers both empty and odd/even lengths.`,
    starter: py`
def has_cycle(head):
    pass

def middle(head):
    pass`,
    solution: py`
def has_cycle(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
        if slow is fast:
            return True
    return False

def middle(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
    return slow`,
    tests: [
      ['has_cycle(linked([3, 2, 0, -4], 1))', 'True'],
      ['has_cycle(linked([1, 2], 0))', 'True'],
      ['has_cycle(linked([1, 2, 3]))', 'False'],
      ['has_cycle(linked([]))', 'False'],
      ['middle(linked([1, 2, 3, 4, 5])).val', '3'],
      ['middle(linked([1, 2, 3, 4, 5, 6])).val', '4'],
      ['middle(linked([7])).val', '7'],
    ],
  },
  {
    id: 'cycle-start', group: 'Slow and fast pointers', title: 'Linked List Cycle II', tag: 'Floyd: meet, then reset one pointer to head',
    prompt: `Return the node where the cycle begins, or None if there is no cycle. O(1) extra space; do not modify the list.

3->2->0->-4 with -4 pointing back at 2:  detect_cycle(head) -> the node 2 (index 1)`,
    insight: `Slow moves 1, fast moves 2 until they meet inside the cycle. Then move one pointer back to head and step both by 1: they meet at the cycle start.
Why: if the start is a steps from head and they met b steps into the cycle of length c, fast walked twice as far, so a + b is a multiple of c. Walking a more from the meeting point lands on the start.
The trap: return the node, not its value (values can repeat), and handle "no cycle" by fast falling off the end. O(n) time, O(1) space.`,
    starter: py`
def detect_cycle(head):
    pass`,
    solution: py`
def detect_cycle(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
        if slow is fast:               # met inside the cycle
            slow = head                # a steps from head == a steps from the meeting point
            while slow is not fast:
                slow, fast = slow.next, fast.next
            return slow
    return None`,
    setup: py`
def cycle_index(vals, pos=-1):
    head = linked(vals, pos)
    node, i = head, 0
    target = detect_cycle(head)
    if target is None:
        return -1
    while node is not target:
        node, i = node.next, i + 1
    return i`,
    tests: [
      ['cycle_index([3, 2, 0, -4], 1)', '1'],
      ['cycle_index([1, 2], 0)', '0'],
      ['cycle_index([1], 0)', '0'],
      ['cycle_index([1, 2, 3])', '-1'],
      ['cycle_index([])', '-1'],
      ['cycle_index([1, 1, 1, 1, 1], 2)', '2'],
      ['cycle_index(list(range(10)), 9)', '9'],
    ],
  },
  {
    id: 'remove-nth-end', group: 'Slow and fast pointers', title: 'Remove Nth Node From End of List', tag: 'gap of n between two pointers + dummy',
    prompt: `Remove the n-th node from the end of the list (1 <= n <= length) in one pass and return the head.

remove_nth_from_end(1->2->3->4->5, 2) -> 1->2->3->5`,
    insight: `Put a dummy before head. Move fast n steps ahead, then move both until fast is on the last node: slow sits just before the node to delete.
The trap: removing the head itself (n == length). The dummy makes that case ordinary; without it you need a special case.
O(n) time, one pass, O(1) space.`,
    starter: py`
def remove_nth_from_end(head, n):
    pass`,
    solution: py`
def remove_nth_from_end(head, n):
    dummy = ListNode(0, head)
    slow = fast = dummy
    for _ in range(n):             # open a gap of n nodes
        fast = fast.next
    while fast.next:               # fast on the last node -> slow before the target
        slow, fast = slow.next, fast.next
    slow.next = slow.next.next
    return dummy.next`,
    tests: [
      ['unlinked(remove_nth_from_end(linked([1, 2, 3, 4, 5]), 2))', '[1, 2, 3, 5]'],
      ['unlinked(remove_nth_from_end(linked([1]), 1))', '[]'],
      ['unlinked(remove_nth_from_end(linked([1, 2]), 1))', '[1]'],
      ['unlinked(remove_nth_from_end(linked([1, 2]), 2))', '[2]'],
      ['unlinked(remove_nth_from_end(linked([1, 2, 3]), 3))', '[2, 3]'],
      ['unlinked(remove_nth_from_end(linked([7, 7, 7]), 2))', '[7, 7]'],
    ],
  },

  // ───────────────────────── Linked list reversal (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'reverse-list', group: 'Linked list reversal', title: 'Reverse Linked List', tag: 'prev / curr / next',
    prompt: `Reverse a singly linked list in place and return the new head.

1->2->3->4->5  ->  5->4->3->2->1`,
    insight: `Three pointers. Each step: save next, point curr back at prev, advance both. Return prev (curr is None at the end).
Python's tuple assignment does it in one line, but be able to write the four-line version and draw it.
Reverse-in-k-groups, palindrome list and reorder list all reuse this.`,
    starter: py`
def reverse_list(head):
    pass`,
    solution: py`
def reverse_list(head):
    prev, curr = None, head
    while curr:
        nxt = curr.next            # save
        curr.next = prev           # reverse the pointer
        prev, curr = curr, nxt     # advance
    return prev`,
    tests: [
      ['unlinked(reverse_list(linked([1, 2, 3, 4, 5])))', '[5, 4, 3, 2, 1]'],
      ['unlinked(reverse_list(linked([1, 2])))', '[2, 1]'],
      ['unlinked(reverse_list(linked([1])))', '[1]'],
      ['unlinked(reverse_list(linked([])))', '[]'],
    ],
  },
  {
    id: 'reorder-list', group: 'Linked list reversal', title: 'Reorder List', tag: 'find middle, reverse second half, merge',
    prompt: `Reorder L0->L1->...->Ln into L0->Ln->L1->Ln-1->L2->... in place (relink nodes, do not copy values). Return nothing.

reorder_list(1->2->3->4->5)   list becomes 1->5->2->4->3`,
    insight: `Three templates in a row: fast/slow to find the middle, reverse the second half, then zip the two halves together.
The trap: cut the list at the middle (slow.next = None) before reversing, or the first half still points into the second and you build a cycle.
O(n) time, O(1) space. Pushing everything into an array works but is O(n) space; say so and do the in-place version.`,
    starter: py`
def reorder_list(head):
    pass`,
    solution: py`
def reorder_list(head):
    if not head:
        return
    slow = fast = head
    while fast.next and fast.next.next:     # slow ends at the end of the first half
        slow, fast = slow.next, fast.next.next
    prev, curr = None, slow.next
    slow.next = None                         # cut
    while curr:                              # reverse the second half
        curr.next, prev, curr = prev, curr, curr.next
    first, second = head, prev
    while second:                            # zip: second half is never longer
        nxt1, nxt2 = first.next, second.next
        first.next, second.next = second, nxt1
        first, second = nxt1, nxt2`,
    setup: py`
def reordered(vals):
    head = linked(vals)
    reorder_list(head)
    return unlinked(head)`,
    tests: [
      ['reordered([1, 2, 3, 4])', '[1, 4, 2, 3]'],
      ['reordered([1, 2, 3, 4, 5])', '[1, 5, 2, 4, 3]'],
      ['reordered([1, 2, 3])', '[1, 3, 2]'],
      ['reordered([1, 2])', '[1, 2]'],
      ['reordered([1])', '[1]'],
      ['reordered([])', '[]'],
      ['reordered([1, 2, 3, 4, 5, 6])', '[1, 6, 2, 5, 3, 4]'],
    ],
  },
  {
    id: 'reverse-k-group', group: 'Linked list reversal', title: 'Reverse Nodes in k-Group', tag: 'reverse a sublist, reconnect (hard)',
    prompt: `Reverse the nodes of the list k at a time and return the new head. A last group shorter than k stays as it is. Relink nodes, do not swap values.

reverse_k_group(1->2->3->4->5, 2) -> 2->1->4->3->5
reverse_k_group(1->2->3->4->5, 3) -> 3->2->1->4->5`,
    insight: `Dummy before head; group_prev is the node before the current group. Walk k steps to find the group's last node; if you fall off, stop.
Reverse the k nodes with the usual prev/curr loop, starting prev at the node AFTER the group so the reversed tail is already reconnected.
Then group_prev.next becomes the old last node, and the old first node (now the tail) is the next group_prev. The trap: losing either end of the group while relinking.
O(n) time, O(1) space.`,
    starter: py`
def reverse_k_group(head, k):
    pass`,
    solution: py`
def reverse_k_group(head, k):
    dummy = ListNode(0, head)
    group_prev = dummy
    while True:
        kth = group_prev
        for _ in range(k):                   # find the group's last node
            kth = kth.next
            if not kth:
                return dummy.next            # short group: leave it
        group_next = kth.next
        prev, curr = group_next, group_prev.next
        while curr is not group_next:        # reverse; tail already points at group_next
            curr.next, prev, curr = prev, curr, curr.next
        first = group_prev.next              # old first is the new tail
        group_prev.next = kth
        group_prev = first`,
    tests: [
      ['unlinked(reverse_k_group(linked([1, 2, 3, 4, 5]), 2))', '[2, 1, 4, 3, 5]'],
      ['unlinked(reverse_k_group(linked([1, 2, 3, 4, 5]), 3))', '[3, 2, 1, 4, 5]'],
      ['unlinked(reverse_k_group(linked([1, 2, 3, 4, 5, 6]), 3))', '[3, 2, 1, 6, 5, 4]'],
      ['unlinked(reverse_k_group(linked([1, 2, 3]), 1))', '[1, 2, 3]'],
      ['unlinked(reverse_k_group(linked([1, 2]), 3))', '[1, 2]'],
      ['unlinked(reverse_k_group(linked([1, 2]), 2))', '[2, 1]'],
      ['unlinked(reverse_k_group(linked([]), 2))', '[]'],
    ],
  },

  // ───────────────────────── Binary search (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'search-range', group: 'Binary search', title: 'Find First and Last Position of Element in Sorted Array', tag: 'lower bound twice',
    prompt: `nums is sorted ascending. Return [first, last] index of target, or [-1, -1] if it is absent. O(log n).

search_range([5, 7, 7, 8, 8, 10], 8) -> [3, 4]`,
    insight: `Two leftmost-true searches: first = lower_bound(target), last = lower_bound(target + 1) - 1.
Check first < len(nums) and nums[first] == target before trusting it.
The trap: finding one match and scanning outward is O(n) on [2, 2, 2, ..., 2]. O(log n) time, O(1) space.`,
    starter: py`
def search_range(nums, target):
    pass`,
    solution: py`
def search_range(nums, target):
    def lower_bound(x):                # first index with nums[i] >= x
        lo, hi = 0, len(nums)
        while lo < hi:
            mid = (lo + hi) // 2
            if nums[mid] >= x:
                hi = mid
            else:
                lo = mid + 1
        return lo
    first = lower_bound(target)
    if first == len(nums) or nums[first] != target:
        return [-1, -1]
    return [first, lower_bound(target + 1) - 1]`,
    tests: [
      ['search_range([5, 7, 7, 8, 8, 10], 8)', '[3, 4]'],
      ['search_range([5, 7, 7, 8, 8, 10], 6)', '[-1, -1]'],
      ['search_range([], 0)', '[-1, -1]'],
      ['search_range([1], 1)', '[0, 0]'],
      ['search_range([2, 2, 2, 2], 2)', '[0, 3]'],
      ['search_range([1, 2, 3], 3)', '[2, 2]'],
      ['search_range([1, 3], 4)', '[-1, -1]'],
    ],
  },
  {
    id: 'rotated-min', group: 'Binary search', title: 'Find Minimum in Rotated Sorted Array', tag: 'compare mid with the right end',
    prompt: `nums is a sorted array of distinct values, rotated some number of times. Return its minimum in O(log n).

find_min([4, 5, 6, 7, 0, 1, 2]) -> 0`,
    insight: `Compare nums[mid] with nums[hi]. If nums[mid] > nums[hi], the drop is to the right of mid: lo = mid + 1. Otherwise mid could be the minimum: hi = mid.
The trap: comparing with nums[lo] instead. An unrotated array [1, 2, 3] fools that version; nums[hi] works for every rotation including none.
O(log n) time, O(1) space.`,
    starter: py`
def find_min(nums):
    pass`,
    solution: py`
def find_min(nums):
    lo, hi = 0, len(nums) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] > nums[hi]:       # minimum is strictly right of mid
            lo = mid + 1
        else:                          # mid..hi is sorted: minimum is mid or left of it
            hi = mid
    return nums[lo]`,
    tests: [
      ['find_min([3, 4, 5, 1, 2])', '1'],
      ['find_min([4, 5, 6, 7, 0, 1, 2])', '0'],
      ['find_min([11, 13, 15, 17])', '11'],
      ['find_min([1])', '1'],
      ['find_min([2, 1])', '1'],
      ['find_min([5, 1, 2, 3, 4])', '1'],
      ['find_min([2, 3, 4, 5, 1])', '1'],
    ],
  },
  {
    id: 'rotated-search', group: 'Binary search', title: 'Search in Rotated Sorted Array', tag: 'one half is always sorted',
    prompt: `nums is a sorted array of distinct values, rotated some number of times. Return the index of target, or -1. O(log n).

search([4, 5, 6, 7, 0, 1, 2], 0) -> 4`,
    insight: `At every mid, at least one of the halves [lo, mid] and [mid, hi] is sorted. Find which (nums[lo] <= nums[mid] means the left one), check whether target is inside that sorted range, and keep that half or the other.
The trap: "<=" in nums[lo] <= nums[mid]. When lo == mid the left half is a single element and is sorted; "<" sends [3, 1] the wrong way.
O(log n) time, O(1) space.`,
    starter: py`
def search(nums, target):
    pass`,
    solution: py`
def search(nums, target):
    lo, hi = 0, len(nums) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if nums[mid] == target:
            return mid
        if nums[lo] <= nums[mid]:                  # left half sorted
            if nums[lo] <= target < nums[mid]:
                hi = mid - 1
            else:
                lo = mid + 1
        else:                                      # right half sorted
            if nums[mid] < target <= nums[hi]:
                lo = mid + 1
            else:
                hi = mid - 1
    return -1`,
    tests: [
      ['search([4, 5, 6, 7, 0, 1, 2], 0)', '4'],
      ['search([4, 5, 6, 7, 0, 1, 2], 3)', '-1'],
      ['search([4, 5, 6, 7, 0, 1, 2], 7)', '3'],
      ['search([1], 0)', '-1'],
      ['search([1], 1)', '0'],
      ['search([3, 1], 1)', '1'],
      ['search([5, 1, 3], 5)', '0'],
      ['search([1, 3, 5, 7], 7)', '3'],
    ],
  },

  // ───────────────────────── Top K elements (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'kth-largest', group: 'Top K elements', title: 'Kth Largest Element in an Array', tag: 'heap of size k',
    prompt: `Return the kth largest element of nums (k = 1 is the maximum). Duplicates count separately.

kth_largest([3, 2, 1, 5, 6, 4], 2) -> 5`,
    insight: `Keep a MIN-heap of the k largest seen so far; its root is the kth largest. Push each number, pop when the size exceeds k.
O(n log k) time, O(k) space. Python only has a min-heap: negate values for a max-heap.
Quickselect is O(n) average: name it as the follow-up.`,
    starter: py`
def kth_largest(nums, k):
    pass`,
    solution: py`
import heapq

def kth_largest(nums, k):
    heap = []                      # min-heap holding the k largest so far
    for x in nums:
        heapq.heappush(heap, x)
        if len(heap) > k:
            heapq.heappop(heap)
    return heap[0]`,
    tests: [
      ['kth_largest([3, 2, 1, 5, 6, 4], 2)', '5'],
      ['kth_largest([3, 2, 3, 1, 2, 4, 5, 5, 6], 4)', '4'],
      ['kth_largest([1], 1)', '1'],
      ['kth_largest([-1, -1], 2)', '-1'],
    ],
  },
  {
    id: 'top-k-frequent', group: 'Top K elements', title: 'Top K Frequent Elements', tag: 'counting + heap',
    prompt: `Return the k most frequent values in nums, in any order. The answer is unique.

top_k_frequent([1, 1, 1, 2, 2, 3], 2) -> [1, 2]`,
    insight: `Count with Counter, then keep the k best. heapq.nlargest(k, counts, key=counts.get) is O(n log k).
Follow-up they like: bucket sort by frequency (index = count, at most n buckets) for O(n).
Sorting all the counts is O(n log n): fine to mention, then say why the heap is better when k is small.`,
    starter: py`
def top_k_frequent(nums, k):
    pass`,
    solution: py`
import heapq
from collections import Counter

def top_k_frequent(nums, k):
    counts = Counter(nums)
    return heapq.nlargest(k, counts, key=counts.get)`,
    tests: [
      ['top_k_frequent([1, 1, 1, 2, 2, 3], 2)', '[1, 2]', ANY_ORDER],
      ['top_k_frequent([1], 1)', '[1]', ANY_ORDER],
      ['top_k_frequent([4, 4, 5, 5, 6], 2)', '[4, 5]', ANY_ORDER],
      ['top_k_frequent([7, 7, 8, 8, 8, 9, 9, 9, 9], 1)', '[9]', ANY_ORDER],
    ],
  },
  {
    id: 'merge-k-lists', group: 'Top K elements', title: 'Merge K Sorted Lists', tag: 'heap-based k-way merge',
    prompt: `lists is a list of sorted linked lists (ListNode heads, possibly None). Merge them into one sorted linked list and return its head.

ListNode(val, next) is predefined. The tests build lists with linked([1, 4, 5]).

[1->4->5, 1->3->4, 2->6] -> 1->1->2->3->4->4->5->6`,
    insight: `Keep one candidate per list in a min-heap; pop the smallest, push its successor.
Push (value, list index, node): the index breaks ties so Python never tries to compare two ListNodes.
O(N log k) for N total nodes. A dummy head removes the "first node" special case.`,
    starter: py`
def merge_k_lists(lists):
    pass`,
    solution: py`
import heapq

def merge_k_lists(lists):
    heap = [(node.val, i, node) for i, node in enumerate(lists) if node]
    heapq.heapify(heap)
    dummy = tail = ListNode()
    while heap:
        _, i, node = heapq.heappop(heap)
        tail.next = node
        tail = node
        if node.next:
            heapq.heappush(heap, (node.next.val, i, node.next))
    return dummy.next`,
    tests: [
      ['unlinked(merge_k_lists([linked([1, 4, 5]), linked([1, 3, 4]), linked([2, 6])]))', '[1, 1, 2, 3, 4, 4, 5, 6]'],
      ['unlinked(merge_k_lists([]))', '[]'],
      ['unlinked(merge_k_lists([linked([])]))', '[]'],
      ['unlinked(merge_k_lists([linked([2, 2]), linked([]), linked([2])]))', '[2, 2, 2]'],
    ],
  },

  // ───────────────────────── Binary tree traversal (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'max-depth', group: 'Binary tree traversal', title: 'Maximum Depth of Binary Tree', tag: 'post-order: 1 + max of children',
    prompt: `Return the number of nodes on the longest path from the root down to a leaf.

max_depth(tree([3, 9, 20, None, None, 15, 7])) -> 3`,
    insight: `The smallest post-order recursion: an empty tree has depth 0, any other node is 1 + the deeper child.
The trap is the base case: return 0 for None (not 1 for a leaf) and the empty tree and one-sided chains fall out for free. A skewed tree makes the recursion depth n, so say you would switch to an explicit stack or BFS if n can be huge.
O(n) time, O(height) space.`,
    starter: py`
def max_depth(root):
    pass`,
    solution: py`
def max_depth(root):
    if not root:
        return 0                               # empty tree: depth 0
    return 1 + max(max_depth(root.left), max_depth(root.right))`,
    tests: [
      ['max_depth(tree([3, 9, 20, None, None, 15, 7]))', '3'],
      ['max_depth(tree([]))', '0'],
      ['max_depth(tree([1]))', '1'],
      ['max_depth(tree([1, None, 2]))', '2'],
      ['max_depth(tree([1, 2, None, 3, None, 4]))', '4'],
      ['max_depth(tree([1, 1, 1, 1, 1, 1, 1]))', '3'],
    ],
  },
  {
    id: 'level-order', group: 'Binary tree traversal', title: 'Binary Tree Level Order Traversal', tag: 'BFS level by level',
    prompt: `Return the node values level by level, left to right.

level_order(tree([3, 9, 20, None, None, 15, 7])) -> [[3], [9, 20], [15, 7]]`,
    insight: `The level-by-level BFS variant: at the top of each round, len(queue) is exactly the size of the current level. Loop that many times, then the queue holds the next level.
Right-side view, zigzag, level averages and "minutes/rounds" problems are all this loop.`,
    starter: py`
def level_order(root):
    pass`,
    solution: py`
from collections import deque

def level_order(root):
    levels = []
    queue = deque([root] if root else [])
    while queue:
        level = []
        for _ in range(len(queue)):            # exactly the nodes of this level
            node = queue.popleft()
            level.append(node.val)
            if node.left:
                queue.append(node.left)
            if node.right:
                queue.append(node.right)
        levels.append(level)
    return levels`,
    tests: [
      ['level_order(tree([3, 9, 20, None, None, 15, 7]))', '[[3], [9, 20], [15, 7]]'],
      ['level_order(tree([1]))', '[[1]]'],
      ['level_order(tree([]))', '[]'],
      ['level_order(tree([1, 2, None, 3]))', '[[1], [2], [3]]'],
    ],
  },
  {
    id: 'build-tree', group: 'Binary tree traversal', title: 'Construct Binary Tree from Preorder and Inorder Traversal', tag: 'divide by the root, index map',
    prompt: `preorder and inorder are traversals of the same tree with distinct values. Rebuild the tree and return its root. (Tests serialise it with level(root), a level-order list.)

level(build_tree([3, 9, 20, 15, 7], [9, 3, 15, 20, 7])) -> [3, 9, 20, None, None, 15, 7]`,
    insight: `preorder[0] is the root; its position in inorder splits the rest into the left subtree (everything before it) and the right subtree (everything after).
Two traps: searching inorder with .index() every call makes it O(n²), so build a value -> index map once; and slicing lists also copies, so pass bounds and consume preorder with a moving pointer, building the LEFT subtree first because that is the order preorder lists them.
Distinct values are what make the split unambiguous. O(n) time, O(n) space.`,
    starter: py`
def build_tree(preorder, inorder):
    pass`,
    solution: py`
def build_tree(preorder, inorder):
    where = {v: i for i, v in enumerate(inorder)}     # value -> inorder index
    nxt = 0                                             # next root in preorder

    def build(lo, hi):                                  # subtree made of inorder[lo:hi]
        nonlocal nxt
        if lo >= hi:
            return None
        root = TreeNode(preorder[nxt])
        nxt += 1
        mid = where[root.val]
        root.left = build(lo, mid)                      # left first: preorder order
        root.right = build(mid + 1, hi)
        return root

    return build(0, len(inorder))`,
    setup: py`
def level(root):
    out, queue = [], [root]
    for node in queue:
        out.append(node.val if node else None)
        if node:
            queue += [node.left, node.right]
    while out and out[-1] is None:
        out.pop()
    return out`,
    tests: [
      ['level(build_tree([3, 9, 20, 15, 7], [9, 3, 15, 20, 7]))', '[3, 9, 20, None, None, 15, 7]'],
      ['level(build_tree([-1], [-1]))', '[-1]'],
      ['level(build_tree([], []))', '[]'],
      ['level(build_tree([1, 2, 3], [3, 2, 1]))', '[1, 2, None, 3]'],
      ['level(build_tree([1, 2, 3], [1, 2, 3]))', '[1, None, 2, None, 3]'],
      ['level(build_tree([1, 2, 4, 5, 3, 6], [4, 2, 5, 1, 6, 3]))', '[1, 2, 3, 4, 5, 6]'],
    ],
  },
  {
    id: 'max-path-sum', group: 'Binary tree traversal', title: 'Binary Tree Maximum Path Sum', tag: 'post-order: return one arm, update global (hard)',
    prompt: `A path is any sequence of nodes joined by edges, each node used at most once; it need not pass through the root. Return the largest sum of node values over all non-empty paths.

max_path_sum(tree([-10, 9, 20, None, None, 15, 7])) -> 42   (15 -> 20 -> 7)`,
    insight: `Diameter's skeleton with sums. Each call RETURNS the best downward arm to its parent (node + the better child arm, only one side) and UPDATES a global with the path that bends here (node + left arm + right arm).
The trap is negatives: clamp each child arm at 0 (max(arm, 0)) so a losing subtree is simply dropped, and start best at -inf, not 0, or an all-negative tree like [-3] answers 0 instead of -3.
O(n) time, O(height) space.`,
    starter: py`
def max_path_sum(root):
    pass`,
    solution: py`
def max_path_sum(root):
    best = float("-inf")

    def arm(node):                     # best sum of a path going down from node
        nonlocal best
        if not node:
            return 0
        left = max(arm(node.left), 0)  # a negative arm is better left out
        right = max(arm(node.right), 0)
        best = max(best, node.val + left + right)   # path that bends here
        return node.val + max(left, right)          # parent may extend one side only

    arm(root)
    return best`,
    tests: [
      ['max_path_sum(tree([1, 2, 3]))', '6'],
      ['max_path_sum(tree([-10, 9, 20, None, None, 15, 7]))', '42'],
      ['max_path_sum(tree([-3]))', '-3'],
      ['max_path_sum(tree([-2, -1]))', '-1'],
      ['max_path_sum(tree([2, -1]))', '2'],
      ['max_path_sum(tree([1, -2, 3]))', '4'],
      ['max_path_sum(tree([5, 4, 8, 11, None, 13, 4, 7, 2, None, None, None, 1]))', '48'],
    ],
  },

  // ───────────────────────── Graphs and matrices (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'word-search', group: 'Graphs and matrices', title: 'Word Search', tag: 'grid DFS with backtracking',
    prompt: `Return True if word can be spelled by a path of horizontally or vertically adjacent cells in board, using each cell at most once.

exist([["A","B","C","E"],["S","F","C","S"],["A","D","E","E"]], "ABCCED") -> True`,
    insight: `Try every cell as a start; DFS matches word[i] at (r, c) then recurses into the four neighbours for word[i + 1].
The trap is reuse: mark the cell visited before recursing (overwrite it with "#") and RESTORE it on the way back, or "ABCB" wrongly succeeds and a later start sees a corrupted board.
Cheap prunes interviewers like: bail out if the word has more of some letter than the board does. O(rows · cols · 3^L) time, O(L) recursion space.`,
    starter: py`
def exist(board, word):
    pass`,
    solution: py`
def exist(board, word):
    rows, cols = len(board), len(board[0])

    def dfs(r, c, i):
        if i == len(word):
            return True
        if not (0 <= r < rows and 0 <= c < cols) or board[r][c] != word[i]:
            return False
        board[r][c] = "#"                              # mark: no reuse on this path
        found = any(dfs(r + dr, c + dc, i + 1) for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        board[r][c] = word[i]                          # restore for other paths
        return found

    return any(dfs(r, c, 0) for r in range(rows) for c in range(cols))`,
    tests: [
      ['exist([["A","B","C","E"],["S","F","C","S"],["A","D","E","E"]], "ABCCED")', 'True'],
      ['exist([["A","B","C","E"],["S","F","C","S"],["A","D","E","E"]], "SEE")', 'True'],
      ['exist([["A","B","C","E"],["S","F","C","S"],["A","D","E","E"]], "ABCB")', 'False'],
      ['exist([["a"]], "a")', 'True'],
      ['exist([["a", "b"]], "ba")', 'True'],
      ['exist([["a", "a"]], "aaa")', 'False'],
      ['exist([["C","A","A"],["A","A","A"],["B","C","D"]], "AAB")', 'True'],
    ],
  },
  {
    id: 'course-schedule', group: 'Graphs and matrices', title: 'Course Schedule', tag: 'topological sort / cycle detection',
    prompt: `There are n courses 0..n-1. prerequisites[i] = [a, b] means you must take b before a. Return True if you can finish all courses.

can_finish(2, [[1, 0]])         -> True
can_finish(2, [[1, 0], [0, 1]]) -> False`,
    insight: `"Can you finish" = "is the dependency graph acyclic". Kahn's algorithm: repeatedly take a node with in-degree 0 and decrement its neighbours.
If you took all n nodes there is no cycle; nodes stuck with in-degree > 0 are on a cycle.
O(V + E). The DFS alternative uses three colours (unvisited / in progress / done).`,
    starter: py`
def can_finish(n, prerequisites):
    pass`,
    solution: py`
from collections import deque

def can_finish(n, prerequisites):
    graph = [[] for _ in range(n)]
    indegree = [0] * n
    for course, pre in prerequisites:
        graph[pre].append(course)
        indegree[course] += 1
    queue = deque(i for i in range(n) if indegree[i] == 0)
    taken = 0
    while queue:
        node = queue.popleft()
        taken += 1
        for nxt in graph[node]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                queue.append(nxt)
    return taken == n`,
    tests: [
      ['can_finish(2, [[1, 0]])', 'True'],
      ['can_finish(2, [[1, 0], [0, 1]])', 'False'],
      ['can_finish(4, [[1, 0], [2, 1], [3, 2]])', 'True'],
      ['can_finish(3, [[0, 1], [1, 2], [2, 0]])', 'False'],
      ['can_finish(1, [])', 'True'],
    ],
  },
  {
    id: 'rotting-oranges', group: 'Graphs and matrices', title: 'Rotting Oranges', tag: 'multi-source BFS, level by level',
    prompt: `grid: 0 empty, 1 fresh orange, 2 rotten orange. Every minute, fresh oranges next to (4-directionally) a rotten one rot. Return the minutes until no fresh orange remains, or -1 if that never happens.

rotting_oranges([[2, 1, 1],
                 [1, 1, 0],
                 [0, 1, 1]]) -> 4`,
    insight: `"Spreads simultaneously" + "minutes" = multi-source BFS. Put EVERY rotten orange in the queue at distance 0; the answer is the number of layers.
Count the fresh oranges up front and decrement as they rot; if any are left, return -1.
Same shape as Walls and Gates and 01 Matrix. O(rows · cols).`,
    starter: py`
def rotting_oranges(grid):
    pass`,
    solution: py`
from collections import deque

def rotting_oranges(grid):
    rows, cols = len(grid), len(grid[0])
    queue = deque()
    fresh = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == 2:
                queue.append((r, c, 0))            # every source starts at minute 0
            elif grid[r][c] == 1:
                fresh += 1
    minutes = 0
    while queue:
        r, c, minutes = queue.popleft()
        for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == 1:
                grid[nr][nc] = 2
                fresh -= 1
                queue.append((nr, nc, minutes + 1))
    return -1 if fresh else minutes`,
    tests: [
      ['rotting_oranges([[2, 1, 1], [1, 1, 0], [0, 1, 1]])', '4'],
      ['rotting_oranges([[2, 1, 1], [0, 1, 1], [1, 0, 1]])', '-1'],
      ['rotting_oranges([[0, 2]])', '0'],
      ['rotting_oranges([[0]])', '0'],
      ['rotting_oranges([[1]])', '-1'],
      ['rotting_oranges([[2, 1, 1, 1, 2]])', '2'],
    ],
  },
  {
    id: 'pacific-atlantic', group: 'Graphs and matrices', title: 'Pacific Atlantic Water Flow', tag: 'reverse BFS from both borders',
    prompt: `heights is a grid. Water flows from a cell to a neighbour (up/down/left/right) of equal or lower height. The Pacific touches the top and left edges, the Atlantic the bottom and right. Return [r, c] of every cell that can reach both oceans, in any order.

pacific_atlantic([[1, 2], [4, 3]]) -> [[0, 1], [1, 0], [1, 1]]`,
    insight: `Do not search from every cell. Flip the direction: start from each ocean's border cells and walk UPHILL (to neighbours of equal or greater height). That gives the set each ocean can reach; the answer is the intersection.
The trap is the comparison: going backwards it is heights[next] >= heights[cur]; equal heights flow both ways. Also handle an empty grid.
O(rows · cols) time and space: each cell is visited at most once per ocean.`,
    starter: py`
def pacific_atlantic(heights):
    pass`,
    solution: py`
def pacific_atlantic(heights):
    if not heights:
        return []
    rows, cols = len(heights), len(heights[0])

    def reach(starts):                         # cells that can drain to these borders
        seen, stack = set(starts), list(starts)
        while stack:
            r, c = stack.pop()
            for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if (0 <= nr < rows and 0 <= nc < cols and (nr, nc) not in seen
                        and heights[nr][nc] >= heights[r][c]):   # walk uphill
                    seen.add((nr, nc))
                    stack.append((nr, nc))
        return seen

    pacific = reach([(0, c) for c in range(cols)] + [(r, 0) for r in range(rows)])
    atlantic = reach([(rows - 1, c) for c in range(cols)] + [(r, cols - 1) for r in range(rows)])
    return [[r, c] for r, c in pacific & atlantic]`,
    tests: [
      ['pacific_atlantic([[1, 2, 2, 3, 5], [3, 2, 3, 4, 4], [2, 4, 5, 3, 1], [6, 7, 1, 4, 5], [5, 1, 1, 2, 4]])', '[[0, 4], [1, 3], [1, 4], [2, 2], [3, 0], [3, 1], [4, 0]]', ANY_ORDER],
      ['pacific_atlantic([[1, 2], [4, 3]])', '[[0, 1], [1, 0], [1, 1]]', ANY_ORDER],
      ['pacific_atlantic([[1]])', '[[0, 0]]', ANY_ORDER],
      ['pacific_atlantic([[1, 1], [1, 1]])', '[[0, 0], [0, 1], [1, 0], [1, 1]]', ANY_ORDER],
      ['pacific_atlantic([[3, 1, 2]])', '[[0, 0], [0, 1], [0, 2]]', ANY_ORDER],
      ['pacific_atlantic([])', '[]', ANY_ORDER],
    ],
  },
  {
    id: 'word-ladder', group: 'Graphs and matrices', title: 'Word Ladder', tag: 'BFS on an implicit graph',
    prompt: `Change begin into end one letter at a time; every intermediate word must be in words. Return the number of words in the shortest sequence (counting begin and end), or 0 if impossible.

ladder_length("hit", "cog", ["hot", "dot", "dog", "lot", "log", "cog"]) -> 5
(hit -> hot -> dot -> dog -> cog)`,
    insight: `The graph isn't given: nodes are words, edges join words one letter apart. Generate neighbours on the fly by trying 26 letters at each position and checking the word set.
That's O(26 · L) per word instead of comparing against every other word.
Shortest transformation = BFS. Follow-up: bidirectional BFS from both ends.`,
    starter: py`
def ladder_length(begin, end, words):
    pass`,
    solution: py`
import string
from collections import deque

def ladder_length(begin, end, words):
    words = set(words)
    if end not in words:
        return 0
    queue = deque([(begin, 1)])
    seen = {begin}
    while queue:
        word, steps = queue.popleft()
        if word == end:
            return steps
        for i in range(len(word)):
            for ch in string.ascii_lowercase:
                nxt = word[:i] + ch + word[i + 1:]
                if nxt in words and nxt not in seen:
                    seen.add(nxt)
                    queue.append((nxt, steps + 1))
    return 0`,
    tests: [
      ['ladder_length("hit", "cog", ["hot", "dot", "dog", "lot", "log", "cog"])', '5'],
      ['ladder_length("hit", "cog", ["hot", "dot", "dog", "lot", "log"])', '0'],
      ['ladder_length("a", "c", ["a", "b", "c"])', '2'],
      ['ladder_length("hot", "dog", ["hot", "dog"])', '0'],
    ],
  },

  // ───────────────────────── Backtracking (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'subsets', group: 'Backtracking', title: 'Subsets', tag: 'backtracking (T8)',
    prompt: `Return every subset of nums (distinct integers), in any order.

subsets([1, 2, 3]) -> [[], [1], [2], [3], [1, 2], [1, 3], [2, 3], [1, 2, 3]]`,
    insight: `Output is "all combinations" and n is tiny: backtracking. Choose, recurse, un-choose.
Record a COPY of the path (path[:]) at every node of the recursion tree. The start index stops you from generating [2, 1] after [1, 2].
2ⁿ subsets, O(n · 2ⁿ) total.`,
    starter: py`
def subsets(nums):
    pass`,
    solution: py`
def subsets(nums):
    result, path = [], []

    def backtrack(start):
        result.append(path[:])                 # every node of the tree is an answer
        for i in range(start, len(nums)):
            path.append(nums[i])               # choose
            backtrack(i + 1)                   # explore
            path.pop()                         # un-choose

    backtrack(0)
    return result`,
    tests: [
      ['subsets([1, 2, 3])', '[[], [1], [2], [3], [1, 2], [1, 3], [2, 3], [1, 2, 3]]', ANY_ORDER_NESTED],
      ['subsets([])', '[[]]', ANY_ORDER_NESTED],
      ['subsets([0])', '[[], [0]]', ANY_ORDER_NESTED],
      ['len(subsets([1, 2, 3, 4, 5]))', '32'],
    ],
  },
  {
    id: 'permutations', group: 'Backtracking', title: 'Permutations', tag: 'backtracking with a used set',
    prompt: `nums are distinct integers. Return every ordering of them, in any order.

permute([1, 2, 3]) -> [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]]`,
    insight: `Subsets with the start index swapped for a "used" marker: order matters now, so every unused number is a candidate at every position. Record only when the path is full.
The trap is appending path itself instead of path[:]: every answer then aliases one list that ends up empty.
n! permutations of length n: O(n · n!) time, O(n) space besides the output.`,
    starter: py`
def permute(nums):
    pass`,
    solution: py`
def permute(nums):
    result, path, used = [], [], [False] * len(nums)

    def backtrack():
        if len(path) == len(nums):
            result.append(path[:])             # copy, not the live list
            return
        for i, x in enumerate(nums):
            if not used[i]:
                used[i] = True                 # choose
                path.append(x)
                backtrack()                    # explore
                path.pop()                     # un-choose
                used[i] = False

    backtrack()
    return result`,
    tests: [
      ['permute([1, 2, 3])', '[[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]]', ANY_ORDER],
      ['permute([0, 1])', '[[0, 1], [1, 0]]', ANY_ORDER],
      ['permute([1])', '[[1]]', ANY_ORDER],
      ['permute([])', '[[]]', ANY_ORDER],
      ['len(permute([1, 2, 3, 4, 5, 6]))', '720'],
      ['len({tuple(p) for p in permute([1, 2, 3, 4])})', '24'],
    ],
  },
  {
    id: 'combination-sum', group: 'Backtracking', title: 'Combination Sum', tag: 'backtracking with reuse (T8)',
    prompt: `candidates are distinct positive integers. Return every unique combination that sums to target; a number may be used any number of times. Any order.

combination_sum([2, 3, 6, 7], 7) -> [[2, 2, 3], [7]]`,
    insight: `Same skeleton as Subsets with two changes: recurse with i (not i + 1) so a number can be reused, and only record when the remaining target hits 0.
Prune when the remaining target goes negative (sort first and you can break out of the loop early).`,
    starter: py`
def combination_sum(candidates, target):
    pass`,
    solution: py`
def combination_sum(candidates, target):
    candidates = sorted(candidates)
    result, path = [], []

    def backtrack(start, remaining):
        if remaining == 0:
            result.append(path[:])
            return
        for i in range(start, len(candidates)):
            if candidates[i] > remaining:
                break                              # sorted: nothing later fits either
            path.append(candidates[i])
            backtrack(i, remaining - candidates[i])    # i, not i + 1: reuse allowed
            path.pop()

    backtrack(0, target)
    return result`,
    tests: [
      ['combination_sum([2, 3, 6, 7], 7)', '[[2, 2, 3], [7]]', ANY_ORDER_NESTED],
      ['combination_sum([2, 3, 5], 8)', '[[2, 2, 2, 2], [2, 3, 3], [3, 5]]', ANY_ORDER_NESTED],
      ['combination_sum([2], 1)', '[]', ANY_ORDER_NESTED],
      ['combination_sum([1], 2)', '[[1, 1]]', ANY_ORDER_NESTED],
    ],
  },
  {
    id: 'sudoku-solver', group: 'Backtracking', title: 'Sudoku Solver', tag: 'backtracking with constraint sets (hard)',
    prompt: `board is a 9x9 list of lists of "1"-"9" or "." for empty. Fill it IN PLACE so every row, column and 3x3 box holds 1-9 once (the puzzle has exactly one solution); return nothing. (Tests call solved(rows), which solves a copy given as 9 strings and returns it as 9 strings.)

solved(["53..7....", "6..195...", ...]) -> ["534678912", "672195348", ...]`,
    insight: `Keep three arrays of sets (rows, cols, boxes) so "can I put d here?" is O(1); box index is (r // 3) * 3 + c // 3.
Recurse over the list of empty cells: try each legal digit, place it, recurse, and on failure UNDO both the board and the three sets. Return True up the stack the moment the last cell is filled so the solved board is not undone.
The trap is forgetting that undo, or returning nothing so the caller cannot tell success from failure. Worst case is exponential (9^empties); bounded since the board is 9x9. Picking the empty cell with the fewest options first is the speed-up interviewers ask about.`,
    starter: py`
def solve_sudoku(board):
    pass`,
    solution: py`
def solve_sudoku(board):
    rows = [set() for _ in range(9)]
    cols = [set() for _ in range(9)]
    boxes = [set() for _ in range(9)]
    empty = []
    for r in range(9):
        for c in range(9):
            d = board[r][c]
            if d == ".":
                empty.append((r, c))
            else:
                rows[r].add(d); cols[c].add(d); boxes[r // 3 * 3 + c // 3].add(d)

    def fill(i):
        if i == len(empty):
            return True                                  # every cell filled
        r, c = empty[i]
        b = r // 3 * 3 + c // 3
        for d in "123456789":
            if d not in rows[r] and d not in cols[c] and d not in boxes[b]:
                board[r][c] = d
                rows[r].add(d); cols[c].add(d); boxes[b].add(d)
                if fill(i + 1):
                    return True                          # keep the solution
                rows[r].remove(d); cols[c].remove(d); boxes[b].remove(d)
        board[r][c] = "."                                # dead end: undo
        return False

    fill(0)`,
    setup: py`
def solved(rows):
    board = [list(row) for row in rows]
    solve_sudoku(board)
    return ["".join(row) for row in board]

def valid(rows, puzzle):
    """Each row, column and box is 1-9 and every given clue is kept."""
    groups = [rows[r] for r in range(9)] + ["".join(rows[r][c] for r in range(9)) for c in range(9)]
    groups += ["".join(rows[r][c] for r in range(br, br + 3) for c in range(bc, bc + 3))
               for br in (0, 3, 6) for bc in (0, 3, 6)]
    clues_kept = all(p in (".", s) for pr, sr in zip(puzzle, rows) for p, s in zip(pr, sr))
    return clues_kept and all(sorted(g) == list("123456789") for g in groups)`,
    tests: [
      ['solved(["53..7....", "6..195...", ".98....6.", "8...6...3", "4..8.3..1", "7...2...6", ".6....28.", "...419..5", "....8..79"])', '["534678912", "672195348", "198342567", "859761423", "426853791", "713924856", "961537284", "287419635", "345286179"]'],
      ['solved(["53467891.", "672195348", "198342567", "859761423", "426853791", "713924856", "961537284", "287419635", "345286179"])', '["534678912", "672195348", "198342567", "859761423", "426853791", "713924856", "961537284", "287419635", "345286179"]'],
      ['solved(["534678912", "672195348", "198342567", "859761423", "426853791", "713924856", "961537284", "287419635", "345286179"])', '["534678912", "672195348", "198342567", "859761423", "426853791", "713924856", "961537284", "287419635", "345286179"]'],
      ['valid(solved(["8........", "..36.....", ".7..9.2..", ".5...7...", "....457..", "...1...3.", "..1....68", "..85...1.", ".9....4.."]), ["8........", "..36.....", ".7..9.2..", ".5...7...", "....457..", "...1...3.", "..1....68", "..85...1.", ".9....4.."])', 'True'],
      ['valid(solved([".........", ".........", ".98....6.", "8...6...3", "4..8.3..1", "7...2...6", ".6....28.", "...419..5", "....8..79"]), [".........", ".........", ".98....6.", "8...6...3", "4..8.3..1", "7...2...6", ".6....28.", "...419..5", "....8..79"])', 'True'],
    ],
  },
  {
    id: 'n-queens', group: 'Backtracking', title: 'N-Queens', tag: 'row-by-row backtracking, diagonal sets (hard)',
    prompt: `Place n queens on an n x n board so no two attack each other. Return every distinct board, each as n strings of "Q" and ".", in any order.

solve_n_queens(4) -> [[".Q..", "...Q", "Q...", "..Q."], ["..Q.", "Q...", "...Q", ".Q.."]]`,
    insight: `One queen per row, so recurse over rows and choose a column. Three sets answer "is this attacked?" in O(1): columns, r - c (one diagonal direction) and r + c (the other).
The trap is the diagonal keys: cells on a "\\" diagonal share r - c, cells on a "/" diagonal share r + c. Add to all three before recursing and remove after.
n = 2 and n = 3 have no solutions, n = 1 has one. Roughly O(n!) time, O(n) space besides the output.`,
    starter: py`
def solve_n_queens(n):
    pass`,
    solution: py`
def solve_n_queens(n):
    result, queens = [], []                    # queens[r] = column of the queen in row r
    cols, diag, anti = set(), set(), set()

    def place(r):
        if r == n:
            result.append(["." * c + "Q" + "." * (n - c - 1) for c in queens])
            return
        for c in range(n):
            if c in cols or r - c in diag or r + c in anti:
                continue                       # attacked
            cols.add(c); diag.add(r - c); anti.add(r + c); queens.append(c)
            place(r + 1)
            cols.remove(c); diag.remove(r - c); anti.remove(r + c); queens.pop()

    place(0)
    return result`,
    tests: [
      ['solve_n_queens(4)', '[[".Q..", "...Q", "Q...", "..Q."], ["..Q.", "Q...", "...Q", ".Q.."]]', ANY_ORDER],
      ['solve_n_queens(1)', '[["Q"]]', ANY_ORDER],
      ['solve_n_queens(2)', '[]', ANY_ORDER],
      ['solve_n_queens(3)', '[]', ANY_ORDER],
      ['len(solve_n_queens(6))', '4'],
      ['len(solve_n_queens(8))', '92'],
    ],
  },

  // ───────────────────────── Dynamic programming (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'climbing-stairs', group: 'Dynamic programming', title: 'Climbing Stairs', tag: '1-D DP: Fibonacci',
    prompt: `You climb a staircase of n steps, taking 1 or 2 steps at a time. Return how many distinct ways reach the top.

climb_stairs(3) -> 3   (1+1+1, 1+2, 2+1)`,
    insight: `The last move is a 1-step or a 2-step, so ways(n) = ways(n - 1) + ways(n - 2): Fibonacci, with ways(1) = 1, ways(2) = 2.
Only the last two values matter, so keep two variables instead of a table.
The trap: plain recursion without memo is O(2ⁿ); the interviewer will ask for n = 45. Say "top-down with lru_cache, then compress bottom-up".
O(n) time, O(1) space.`,
    starter: py`
def climb_stairs(n):
    pass`,
    solution: py`
def climb_stairs(n):
    a, b = 1, 1             # ways to reach step i - 1 and step i, starting at i = 0
    for _ in range(n - 1):
        a, b = b, a + b
    return b`,
    tests: [
      ['climb_stairs(1)', '1'],
      ['climb_stairs(2)', '2'],
      ['climb_stairs(3)', '3'],
      ['climb_stairs(5)', '8'],
      ['climb_stairs(10)', '89'],
      ['climb_stairs(45)', '1836311903'],
    ],
  },
  {
    id: 'coin-change', group: 'Dynamic programming', title: 'Coin Change', tag: 'unbounded knapsack DP',
    prompt: `Return the fewest coins from coins (unlimited of each) that add up to amount, or -1 if it cannot be made.

coin_change([1, 2, 5], 11) -> 3   (5 + 5 + 1)`,
    insight: `dp[a] = fewest coins for amount a = 1 + min(dp[a - c]) over coins c <= a, with dp[0] = 0 and "infinity" for unreachable.
The trap: greedy (take the biggest coin first) is wrong. coins [1, 3, 4], amount 6: greedy gives 4+1+1 = 3 coins, the answer is 3+3 = 2.
Edge cases: amount 0 is 0 coins, not -1; return -1 when dp[amount] is still infinity.
O(amount · len(coins)) time, O(amount) space.`,
    starter: py`
def coin_change(coins, amount):
    pass`,
    solution: py`
def coin_change(coins, amount):
    INF = amount + 1                       # more coins than could ever be needed
    dp = [0] + [INF] * amount
    for a in range(1, amount + 1):
        for c in coins:
            if c <= a:
                dp[a] = min(dp[a], dp[a - c] + 1)
    return dp[amount] if dp[amount] != INF else -1`,
    tests: [
      ['coin_change([1, 2, 5], 11)', '3'],
      ['coin_change([2], 3)', '-1'],
      ['coin_change([1], 0)', '0'],
      ['coin_change([1], 2)', '2'],
      ['coin_change([1, 3, 4], 6)', '2'],
      ['coin_change([2, 5, 10, 1], 27)', '4'],
      ['coin_change([186, 419, 83, 408], 6249)', '20'],
    ],
  },
  {
    id: 'lcs', group: 'Dynamic programming', title: 'Longest Common Subsequence', tag: '2-D DP over two strings',
    prompt: `Return the length of the longest subsequence (characters in order, not necessarily adjacent) common to text1 and text2.

longest_common_subsequence("abcde", "ace") -> 3   ("ace")`,
    insight: `dp[i][j] = LCS of the first i chars of text1 and first j of text2. If the last chars match, dp[i][j] = dp[i-1][j-1] + 1; otherwise max(dp[i-1][j], dp[i][j-1]).
Pad with an extra row and column of zeros so the empty-prefix cases need no special code.
The follow-up: each row only reads the previous row, so you can keep two rows (O(min(m, n)) space). Do not confuse it with longest common substring, which resets to 0 on a mismatch.
O(m · n) time, O(m · n) space (O(n) with rolling rows).`,
    starter: py`
def longest_common_subsequence(text1, text2):
    pass`,
    solution: py`
def longest_common_subsequence(text1, text2):
    prev = [0] * (len(text2) + 1)          # row i - 1 of the table
    for a in text1:
        cur = [0]
        for j, b in enumerate(text2):
            cur.append(prev[j] + 1 if a == b else max(prev[j + 1], cur[j]))
        prev = cur
    return prev[-1]`,
    tests: [
      ['longest_common_subsequence("abcde", "ace")', '3'],
      ['longest_common_subsequence("abc", "abc")', '3'],
      ['longest_common_subsequence("abc", "def")', '0'],
      ['longest_common_subsequence("", "abc")', '0'],
      ['longest_common_subsequence("a", "a")', '1'],
      ['longest_common_subsequence("bsbininm", "jmjkbkjkv")', '1'],
      ['longest_common_subsequence("ezupkr", "ubmrapg")', '2'],
    ],
  },
  {
    id: 'lis', group: 'Dynamic programming', title: 'Longest Increasing Subsequence', tag: 'DP, or patience sorting + bisect',
    prompt: `Return the length of the longest strictly increasing subsequence of nums.

length_of_lis([10, 9, 2, 5, 3, 7, 101, 18]) -> 4   (2, 3, 7, 101)`,
    insight: `The O(n²) DP: dp[i] = 1 + max(dp[j]) for j < i with nums[j] < nums[i]. Say it first, then improve.
The O(n log n) version (the reference below): keep tails, where tails[k] = the smallest possible last value of an increasing subsequence of length k + 1. For each x, bisect_left(tails, x) finds the first tail >= x: replace it, or append if x is bigger than all. len(tails) is the answer.
The trap: tails is not itself a valid subsequence, only its length is right. bisect_left (not bisect_right) keeps it strict, so [7, 7, 7] gives 1.
O(n log n) time, O(n) space.`,
    starter: py`
def length_of_lis(nums):
    pass`,
    solution: py`
from bisect import bisect_left

def length_of_lis(nums):
    tails = []                  # tails[k] = smallest tail of an increasing run of length k + 1
    for x in nums:
        i = bisect_left(tails, x)
        if i == len(tails):
            tails.append(x)     # x extends the longest run
        else:
            tails[i] = x        # x is a better (smaller) tail for length i + 1
    return len(tails)`,
    tests: [
      ['length_of_lis([10, 9, 2, 5, 3, 7, 101, 18])', '4'],
      ['length_of_lis([0, 1, 0, 3, 2, 3])', '4'],
      ['length_of_lis([7, 7, 7, 7, 7])', '1'],
      ['length_of_lis([5])', '1'],
      ['length_of_lis([])', '0'],
      ['length_of_lis([5, 4, 3, 2, 1])', '1'],
      ['length_of_lis([4, 10, 4, 3, 8, 9])', '3'],
    ],
  },
  {
    id: 'edit-distance', group: 'Dynamic programming', title: 'Edit Distance', tag: '2-D DP: insert / delete / replace',
    prompt: `Return the fewest single-character inserts, deletes or replaces that turn word1 into word2.

min_distance("horse", "ros") -> 3   (horse -> rorse -> rose -> ros)`,
    insight: `dp[i][j] = edits to turn the first i chars of word1 into the first j of word2. Base cases: dp[i][0] = i (delete all), dp[0][j] = j (insert all).
If the last chars match, dp[i][j] = dp[i-1][j-1]; otherwise 1 + min(dp[i-1][j] delete, dp[i][j-1] insert, dp[i-1][j-1] replace).
The trap: forgetting the base row and column (an empty string is not 0 edits from "abc"). Rolling rows cut space to O(n).
O(m · n) time, O(n) space with two rows.`,
    starter: py`
def min_distance(word1, word2):
    pass`,
    solution: py`
def min_distance(word1, word2):
    prev = list(range(len(word2) + 1))     # from "" to each prefix of word2: j inserts
    for i, a in enumerate(word1, 1):
        cur = [i]                          # from word1[:i] to "": i deletes
        for j, b in enumerate(word2, 1):
            if a == b:
                cur.append(prev[j - 1])
            else:
                cur.append(1 + min(prev[j], cur[j - 1], prev[j - 1]))   # delete, insert, replace
        prev = cur
    return prev[-1]`,
    tests: [
      ['min_distance("horse", "ros")', '3'],
      ['min_distance("intention", "execution")', '5'],
      ['min_distance("", "")', '0'],
      ['min_distance("", "abc")', '3'],
      ['min_distance("abc", "")', '3'],
      ['min_distance("abc", "abc")', '0'],
      ['min_distance("kitten", "sitting")', '3'],
    ],
  },

  // ───────────────────────── Bit manipulation (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'number-of-1-bits', group: 'Bit manipulation', title: 'Number of 1 Bits', tag: 'n & (n - 1) drops the lowest set bit',
    prompt: `Return how many 1 bits the non-negative integer n has (its Hamming weight).

hamming_weight(11) -> 3   (0b1011)`,
    insight: `n & (n - 1) clears the lowest set bit, so loop until n is 0 and count iterations: one step per set bit, not per bit.
The simple version is n & 1 then n >>= 1, 32 steps. In Python, bin(n).count("1") or n.bit_count() (3.10+) is the honest one-liner; say so, then show the trick.
The trap: in a language with signed ints, shifting a negative right never reaches 0. Python ints are unbounded, so the input here is non-negative.
O(set bits) time, O(1) space.`,
    starter: py`
def hamming_weight(n):
    pass`,
    solution: py`
def hamming_weight(n):
    count = 0
    while n:
        n &= n - 1          # clear the lowest set bit
        count += 1
    return count`,
    tests: [
      ['hamming_weight(11)', '3'],
      ['hamming_weight(128)', '1'],
      ['hamming_weight(0)', '0'],
      ['hamming_weight(1)', '1'],
      ['hamming_weight(2147483645)', '30'],
      ['hamming_weight(4294967295)', '32'],
    ],
  },
  {
    id: 'reverse-bits', group: 'Bit manipulation', title: 'Reverse Bits', tag: 'shift out, shift in',
    prompt: `n is a 32-bit unsigned integer. Return the integer whose 32 bits are n's bits in reverse order.

reverse_bits(43261596) -> 964176192
(00000010100101000001111010011100 -> 00111001011110000010100101000000)`,
    insight: `Do exactly 32 rounds: shift the result left, OR in n's lowest bit, shift n right.
The trap: stopping when n becomes 0. Leading zeros of n become trailing zeros of the answer, so reverse_bits(1) is 2³¹, not 1. That is also why string tricks need format(n, "032b"), not bin(n).
Follow-up "called many times": cache the reverse of each byte and combine four lookups.
O(32) time, O(1) space.`,
    starter: py`
def reverse_bits(n):
    pass`,
    solution: py`
def reverse_bits(n):
    out = 0
    for _ in range(32):     # always 32: leading zeros of n become trailing zeros of out
        out = (out << 1) | (n & 1)
        n >>= 1
    return out`,
    tests: [
      ['reverse_bits(43261596)', '964176192'],
      ['reverse_bits(4294967293)', '3221225471'],
      ['reverse_bits(0)', '0'],
      ['reverse_bits(1)', '2147483648'],
      ['reverse_bits(2147483648)', '1'],
      ['reverse_bits(4294967295)', '4294967295'],
    ],
  },
  {
    id: 'missing-number', group: 'Bit manipulation', title: 'Missing Number', tag: 'XOR cancels pairs',
    prompt: `nums holds n distinct numbers from 0..n, so exactly one is missing. Return it.

missing_number([3, 0, 1]) -> 2`,
    insight: `x ^ x = 0 and x ^ 0 = x, so XOR every index 0..n together with every value: each present number cancels with its index and only the missing one survives.
The other answer is n(n + 1)/2 - sum(nums). Equally O(n); in fixed-width languages the sum can overflow, the XOR cannot, which is why interviewers like it.
The trap: the missing number can be n itself ([0, 1] -> 2), so start the XOR at n, not 0.
O(n) time, O(1) space.`,
    starter: py`
def missing_number(nums):
    pass`,
    solution: py`
def missing_number(nums):
    x = len(nums)                   # index n has no slot in the loop, so start with it
    for i, v in enumerate(nums):
        x ^= i ^ v
    return x`,
    tests: [
      ['missing_number([3, 0, 1])', '2'],
      ['missing_number([0, 1])', '2'],
      ['missing_number([9, 6, 4, 2, 3, 5, 7, 0, 1])', '8'],
      ['missing_number([0])', '1'],
      ['missing_number([1])', '0'],
      ['missing_number([1, 2, 3])', '0'],
    ],
  },
  {
    id: 'sum-two-integers', group: 'Bit manipulation', title: 'Sum of Two Integers', tag: 'XOR adds, AND-shift carries',
    prompt: `Return a + b without using the + or - operators. a and b fit in a signed 32-bit int, and so does the sum.

get_sum(-2, 3) -> 1`,
    insight: `a ^ b is the sum ignoring carries; (a & b) << 1 is the carries. Repeat with those two until there is no carry.
The trap, in Python: ints are unbounded, so a negative carry keeps shifting left forever. Mask every step with 0xFFFFFFFF to simulate 32-bit wraparound, which makes the loop end within 32 rounds.
The result is then an unsigned 32-bit pattern: if bit 31 is set it is negative, so convert back with ~(a ^ MASK) (flip the low 32 bits, then Python's ~ sign-extends) instead of a - 2³².
O(32) time, O(1) space.`,
    starter: py`
def get_sum(a, b):
    pass`,
    solution: py`
def get_sum(a, b):
    MASK, MAX = 0xFFFFFFFF, 0x7FFFFFFF
    a, b = a & MASK, b & MASK               # work on 32-bit two's-complement patterns
    while b:
        a, b = (a ^ b) & MASK, ((a & b) << 1) & MASK   # sum without carry, carry
    return a if a <= MAX else ~(a ^ MASK)   # bit 31 set: back to a negative Python int`,
    tests: [
      ['get_sum(1, 2)', '3'],
      ['get_sum(-2, 3)', '1'],
      ['get_sum(-1, 1)', '0'],
      ['get_sum(-2, -3)', '-5'],
      ['get_sum(0, 0)', '0'],
      ['get_sum(-12, 7)', '-5'],
      ['get_sum(1000, -1000)', '0'],
      ['get_sum(2147483646, 1)', '2147483647'],
    ],
  },
  {
    id: 'counting-bits', group: 'Bit manipulation', title: 'Counting Bits', tag: 'DP on bits: i >> 1',
    prompt: `Return a list ans of length n + 1 where ans[i] is the number of 1 bits in i.

count_bits(5) -> [0, 1, 1, 2, 1, 2]`,
    insight: `i >> 1 is i without its lowest bit and is smaller than i, so it is already computed: ans[i] = ans[i >> 1] + (i & 1).
Equivalent: ans[i] = ans[i & (i - 1)] + 1 (drop the lowest set bit).
The point of the question is beating n separate popcounts (O(n log n)) with reuse. Edge case: n = 0 returns [0].
O(n) time, O(1) space besides the output.`,
    starter: py`
def count_bits(n):
    pass`,
    solution: py`
def count_bits(n):
    ans = [0] * (n + 1)
    for i in range(1, n + 1):
        ans[i] = ans[i >> 1] + (i & 1)   # i >> 1 is smaller, already filled
    return ans`,
    tests: [
      ['count_bits(2)', '[0, 1, 1]'],
      ['count_bits(5)', '[0, 1, 1, 2, 1, 2]'],
      ['count_bits(0)', '[0]'],
      ['count_bits(1)', '[0, 1]'],
      ['count_bits(8)', '[0, 1, 1, 2, 1, 2, 2, 3, 1]'],
    ],
  },

  // ───────────────────────── Overlapping intervals (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'insert-interval', group: 'Overlapping intervals', title: 'Insert Interval', tag: 'three-phase sweep: before, overlap, after',
    prompt: `intervals is sorted by start and non-overlapping. Insert new_interval, merging where needed, and return the result (still sorted, non-overlapping). Touching intervals ([1, 5] and [5, 7]) merge.

insert([[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8]) -> [[1, 2], [3, 10], [12, 16]]`,
    insight: `The input is already sorted, so no sort: one pass in three phases. Copy every interval that ends before the new one starts; absorb every interval that starts at or before the new one's end (widen start/end with min/max); copy the rest.
The traps: an empty list, a new interval that goes first or last, and touching endpoints (<= vs <).
O(n) time, O(n) for the output.`,
    starter: py`
def insert(intervals, new_interval):
    pass`,
    solution: py`
def insert(intervals, new_interval):
    out, i, n = [], 0, len(intervals)
    start, end = new_interval
    while i < n and intervals[i][1] < start:      # entirely before
        out.append(intervals[i])
        i += 1
    while i < n and intervals[i][0] <= end:       # overlaps (or touches): absorb
        start = min(start, intervals[i][0])
        end = max(end, intervals[i][1])
        i += 1
    out.append([start, end])
    out.extend(intervals[i:])                     # entirely after
    return out`,
    tests: [
      ['insert([[1, 3], [6, 9]], [2, 5])', '[[1, 5], [6, 9]]'],
      ['insert([[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8])', '[[1, 2], [3, 10], [12, 16]]'],
      ['insert([], [5, 7])', '[[5, 7]]'],
      ['insert([[1, 5]], [2, 3])', '[[1, 5]]'],
      ['insert([[1, 5]], [6, 8])', '[[1, 5], [6, 8]]'],
      ['insert([[3, 5]], [0, 1])', '[[0, 1], [3, 5]]'],
      ['insert([[1, 5]], [5, 7])', '[[1, 7]]'],
    ],
  },
  {
    id: 'merge-intervals', group: 'Overlapping intervals', title: 'Merge Intervals', tag: 'sort, then sweep',
    prompt: `Merge all overlapping intervals and return them sorted by start. Touching intervals ([1, 4] and [4, 5]) count as overlapping.

merge([[1, 3], [2, 6], [8, 10], [15, 18]]) -> [[1, 6], [8, 10], [15, 18]]`,
    insight: `Sort by start. Then each interval either overlaps the last merged one (start <= last end: extend the end with max) or starts a new one.
The max matters: [1, 4] then [2, 3] must stay [1, 4].
O(n log n) for the sort, O(n) sweep.`,
    starter: py`
def merge(intervals):
    pass`,
    solution: py`
def merge(intervals):
    merged = []
    for start, end in sorted(intervals):
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged`,
    tests: [
      ['merge([[1, 3], [2, 6], [8, 10], [15, 18]])', '[[1, 6], [8, 10], [15, 18]]'],
      ['merge([[1, 4], [4, 5]])', '[[1, 5]]'],
      ['merge([[1, 4], [2, 3]])', '[[1, 4]]'],
      ['merge([[8, 10], [1, 3], [2, 6]])', '[[1, 6], [8, 10]]'],
      ['merge([])', '[]'],
    ],
  },
  {
    id: 'non-overlapping', group: 'Overlapping intervals', title: 'Non-overlapping Intervals', tag: 'greedy: sort by end, keep earliest finisher',
    prompt: `Return the minimum number of intervals to remove so the rest do not overlap. Touching intervals ([1, 2] and [2, 3]) do not overlap.

erase_overlap_intervals([[1, 2], [2, 3], [3, 4], [1, 3]]) -> 1   (remove [1, 3])`,
    insight: `Flip it: keep the maximum number of non-overlapping intervals (activity selection), answer = n - kept.
Sort by END and greedily keep each interval that starts at or after the last kept end: finishing earliest leaves the most room.
The trap: sorting by start and keeping the first one; a long interval that starts early ([1, 100]) then blocks everything. O(n log n) time, O(1) besides the sort.`,
    starter: py`
def erase_overlap_intervals(intervals):
    pass`,
    solution: py`
def erase_overlap_intervals(intervals):
    kept, last_end = 0, float("-inf")
    for start, end in sorted(intervals, key=lambda iv: iv[1]):
        if start >= last_end:          # fits after the last kept one
            kept += 1
            last_end = end
    return len(intervals) - kept`,
    tests: [
      ['erase_overlap_intervals([[1, 2], [2, 3], [3, 4], [1, 3]])', '1'],
      ['erase_overlap_intervals([[1, 2], [1, 2], [1, 2]])', '2'],
      ['erase_overlap_intervals([[1, 2], [2, 3]])', '0'],
      ['erase_overlap_intervals([])', '0'],
      ['erase_overlap_intervals([[1, 100], [11, 22], [1, 11], [2, 12]])', '2'],
      ['erase_overlap_intervals([[0, 2], [1, 3], [2, 4], [3, 5], [4, 6]])', '2'],
    ],
  },
  {
    id: 'single-threaded-cpu', group: 'Overlapping intervals', title: 'Single-Threaded CPU', tag: 'sort by arrival + min-heap of ready tasks',
    prompt: `tasks[i] = [enqueue_time, processing_time]. One CPU: when idle it picks the available task with the shortest processing time (ties: smallest index) and runs it to completion. If nothing is available it waits for the next arrival. Return the order of task indices.

get_order([[1, 2], [2, 4], [3, 2], [4, 1]]) -> [0, 2, 3, 1]`,
    insight: `Sort indices by enqueue time. Keep a clock; push every task with enqueue <= clock into a heap of (processing, index), pop one, advance the clock by its processing time.
The trap: when the heap is empty, jump the clock to the next arrival instead of ticking one unit at a time (or looping forever).
Tuples in the heap give the index tiebreak for free. O(n log n) time, O(n) space.`,
    starter: py`
def get_order(tasks):
    pass`,
    solution: py`
import heapq

def get_order(tasks):
    order = sorted(range(len(tasks)), key=lambda i: tasks[i][0])
    ready, out, time, i = [], [], 0, 0      # ready: (processing, index)
    while len(out) < len(tasks):
        if not ready and time < tasks[order[i]][0]:
            time = tasks[order[i]][0]        # idle: jump to the next arrival
        while i < len(order) and tasks[order[i]][0] <= time:
            heapq.heappush(ready, (tasks[order[i]][1], order[i]))
            i += 1
        proc, idx = heapq.heappop(ready)
        time += proc
        out.append(idx)
    return out`,
    tests: [
      ['get_order([[1, 2], [2, 4], [3, 2], [4, 1]])', '[0, 2, 3, 1]'],
      ['get_order([[7, 10], [7, 12], [7, 5], [7, 4], [7, 2]])', '[4, 3, 2, 0, 1]'],
      ['get_order([[5, 2]])', '[0]'],
      ['get_order([])', '[]'],
      ['get_order([[1, 1], [10, 2], [10, 1]])', '[0, 2, 1]'],
      ['get_order([[0, 3], [1, 1], [1, 1]])', '[0, 1, 2]'],
      ['get_order([[0, 5], [1, 3], [2, 1]])', '[0, 2, 1]'],
    ],
  },

  // ───────────────────────── Monotonic stack (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'next-greater-i', group: 'Monotonic stack', title: 'Next Greater Element I', tag: 'monotonic stack + hash map',
    prompt: `nums1 is a subset of nums2, all values distinct. For each x in nums1, return the first element to the RIGHT of x in nums2 that is greater than x, or -1.

next_greater_element([4, 1, 2], [1, 3, 4, 2]) -> [-1, 3, -1]`,
    insight: `Answer the question for every value of nums2 once, then look nums1 up in a dict.
Walk nums2 with a stack of values still waiting (decreasing from bottom to top); a bigger value pops and answers everything smaller on top.
Brute force (scan right for each query) is O(n·m): name it, then do O(n + m) time, O(n) space.`,
    starter: py`
def next_greater_element(nums1, nums2):
    pass`,
    solution: py`
def next_greater_element(nums1, nums2):
    nxt, stack = {}, []            # stack: values still waiting for a greater one
    for x in nums2:
        while stack and stack[-1] < x:
            nxt[stack.pop()] = x
        stack.append(x)
    return [nxt.get(x, -1) for x in nums1]`,
    tests: [
      ['next_greater_element([4, 1, 2], [1, 3, 4, 2])', '[-1, 3, -1]'],
      ['next_greater_element([2, 4], [1, 2, 3, 4])', '[3, -1]'],
      ['next_greater_element([], [1, 2])', '[]'],
      ['next_greater_element([5], [5])', '[-1]'],
      ['next_greater_element([2], [2, 1, 3])', '[3]'],
      ['next_greater_element([1, 3, 5, 2, 4], [6, 5, 4, 3, 2, 1, 7])', '[7, 7, 7, 7, 7]'],
    ],
  },
  {
    id: 'next-greater-ii', group: 'Monotonic stack', title: 'Next Greater Element II', tag: 'monotonic stack, loop twice for the circle',
    prompt: `nums is circular (after the last element comes the first). For each element return the next strictly greater element searching forward around the circle, or -1.

next_greater_elements([1, 2, 1]) -> [2, -1, 2]`,
    insight: `Same stack of waiting indices, but walk the array TWICE (i in range(2n), value nums[i % n]). The second lap lets elements near the end find answers near the start.
Push indices only on the first lap; the second lap only resolves. Keep the stack of indices, not values, because duplicates are allowed.
The trap: equal values are not greater ([3, 3, 3] is all -1). O(n) time, O(n) space.`,
    starter: py`
def next_greater_elements(nums):
    pass`,
    solution: py`
def next_greater_elements(nums):
    n = len(nums)
    answer, stack = [-1] * n, []       # stack: indices still waiting
    for i in range(2 * n):
        x = nums[i % n]
        while stack and nums[stack[-1]] < x:
            answer[stack.pop()] = x
        if i < n:
            stack.append(i)
    return answer`,
    tests: [
      ['next_greater_elements([1, 2, 1])', '[2, -1, 2]'],
      ['next_greater_elements([1, 2, 3, 4, 3])', '[2, 3, 4, -1, 4]'],
      ['next_greater_elements([])', '[]'],
      ['next_greater_elements([5])', '[-1]'],
      ['next_greater_elements([3, 3, 3])', '[-1, -1, -1]'],
      ['next_greater_elements([5, 4, 3, 2, 1])', '[-1, 5, 5, 5, 5]'],
    ],
  },
  {
    id: 'daily-temperatures', group: 'Monotonic stack', title: 'Daily Temperatures', tag: 'monotonic stack (T10)',
    prompt: `For each day, return how many days you wait until a warmer temperature, or 0 if none comes.

daily_temperatures([73, 74, 75, 71, 69, 72, 76, 73]) -> [1, 1, 4, 2, 1, 1, 0, 0]`,
    insight: `"Next greater element" = monotonic stack. The stack holds INDICES of days still waiting, with decreasing temperatures.
A new warmer day resolves every colder day on top of the stack: pop them and write the distance.
Each index is pushed and popped once: O(n).`,
    starter: py`
def daily_temperatures(temps):
    pass`,
    solution: py`
def daily_temperatures(temps):
    answer = [0] * len(temps)
    stack = []                     # indices still waiting for a warmer day
    for i, t in enumerate(temps):
        while stack and temps[stack[-1]] < t:
            j = stack.pop()
            answer[j] = i - j
        stack.append(i)
    return answer`,
    tests: [
      ['daily_temperatures([73, 74, 75, 71, 69, 72, 76, 73])', '[1, 1, 4, 2, 1, 1, 0, 0]'],
      ['daily_temperatures([30, 40, 50, 60])', '[1, 1, 1, 0]'],
      ['daily_temperatures([30, 20, 10])', '[0, 0, 0]'],
      ['daily_temperatures([50, 50, 51])', '[2, 1, 0]'],
      ['daily_temperatures([])', '[]'],
    ],
  },
  {
    id: 'largest-rectangle', group: 'Monotonic stack', title: 'Largest Rectangle in Histogram', tag: 'increasing stack, pop to measure (hard)',
    prompt: `heights are bar heights of width 1. Return the area of the largest rectangle that fits inside the histogram.

largest_rectangle_area([2, 1, 5, 6, 2, 3]) -> 10   (bars 5 and 6, height 5, width 2)`,
    insight: `Each bar is the shortest bar of some best rectangle: it extends left and right until a shorter bar. Keep a stack of indices with increasing heights.
When a shorter bar arrives, pop: the popped bar's right limit is the current index, its left limit is the new stack top, so width = i - stack[-1] - 1 (or i if the stack is empty).
The trap: bars left on the stack at the end. Append a sentinel 0 height so everything gets popped. O(n) time, O(n) space.`,
    starter: py`
def largest_rectangle_area(heights):
    pass`,
    solution: py`
def largest_rectangle_area(heights):
    stack, best = [], 0                    # stack: indices with increasing heights
    for i, h in enumerate(heights + [0]):  # sentinel 0 flushes the stack
        while stack and heights[stack[-1]] >= h:
            height = heights[stack.pop()]
            width = i - stack[-1] - 1 if stack else i
            best = max(best, height * width)
        stack.append(i)
    return best`,
    tests: [
      ['largest_rectangle_area([2, 1, 5, 6, 2, 3])', '10'],
      ['largest_rectangle_area([2, 4])', '4'],
      ['largest_rectangle_area([])', '0'],
      ['largest_rectangle_area([5])', '5'],
      ['largest_rectangle_area([1, 1, 1, 1])', '4'],
      ['largest_rectangle_area([1, 2, 3, 4, 5])', '9'],
      ['largest_rectangle_area([2, 1, 2])', '3'],
      ['largest_rectangle_area([0, 0])', '0'],
    ],
  },

  // ───────────────────────── Prefix sum (blog.codeinmotion.io/p/leetcode-patterns)
  {
    id: 'range-sum-query', group: 'Prefix sum', title: 'Range Sum Query - Immutable', tag: 'design: prefix sums, O(1) query',
    prompt: `Design NumArray(nums) where nums never changes:
  sum_range(left, right) -> sum of nums[left..right], inclusive. Called many times.

a = NumArray([-2, 0, 3, -5, 2, -1])
a.sum_range(0, 2) -> 1
a.sum_range(2, 5) -> -1`,
    insight: `Precompute prefix[i] = sum of the first i numbers (prefix has n + 1 entries, prefix[0] = 0). Then sum(left..right) = prefix[right + 1] - prefix[left].
The leading 0 is the trick: it removes the left == 0 special case. Off-by-one on right + 1 is what interviewers watch for.
O(n) build, O(1) per query, O(n) space. itertools.accumulate(nums, initial=0) builds it in one line.`,
    starter: py`
class NumArray:
    def __init__(self, nums):
        pass

    def sum_range(self, left, right):
        pass`,
    solution: py`
from itertools import accumulate

class NumArray:
    def __init__(self, nums):
        self.prefix = list(accumulate(nums, initial=0))   # prefix[i] = sum(nums[:i])

    def sum_range(self, left, right):
        return self.prefix[right + 1] - self.prefix[left]`,
    tests: [
      ['ops(NumArray, ([-2, 0, 3, -5, 2, -1],), [("sum_range", 0, 2), ("sum_range", 2, 5), ("sum_range", 0, 5)])', '[1, -1, -3]'],
      ['ops(NumArray, ([7],), [("sum_range", 0, 0)])', '[7]'],
      ['ops(NumArray, ([1, 2, 3],), [("sum_range", 1, 1), ("sum_range", 0, 2), ("sum_range", 2, 2)])', '[2, 6, 3]'],
      ['ops(NumArray, ([5, -5, 5],), [("sum_range", 0, 1), ("sum_range", 1, 2), ("sum_range", 0, 2)])', '[0, 0, 5]'],
      ['ops(NumArray, ([0, 0, 0],), [("sum_range", 0, 2), ("sum_range", 1, 1)])', '[0, 0]'],
    ],
  },
  {
    id: 'continuous-subarray-sum', group: 'Prefix sum', title: 'Continuous Subarray Sum', tag: 'prefix sum mod k + first index',
    prompt: `Return True if nums (non-negative) has a contiguous subarray of length at least 2 whose sum is a multiple of k (0 counts as a multiple).

check_subarray_sum([23, 2, 4, 6, 7], 6) -> True   ([2, 4])`,
    insight: `Two prefixes with the same remainder mod k mean the numbers between them sum to a multiple of k. Map remainder -> FIRST index it appeared.
Seed {0: -1} so a qualifying prefix starting at index 0 counts. Store only the first index (never overwrite) to make the subarray as long as possible.
The trap: length >= 2. [0] with k = 1 is False; [0, 0] is True. O(n) time, O(min(n, k)) space.`,
    starter: py`
def check_subarray_sum(nums, k):
    pass`,
    solution: py`
def check_subarray_sum(nums, k):
    first = {0: -1}                    # remainder -> first index seen
    prefix = 0
    for i, x in enumerate(nums):
        prefix = (prefix + x) % k
        if prefix in first:
            if i - first[prefix] >= 2:
                return True
        else:
            first[prefix] = i
    return False`,
    tests: [
      ['check_subarray_sum([23, 2, 4, 6, 7], 6)', 'True'],
      ['check_subarray_sum([23, 2, 6, 4, 7], 6)', 'True'],
      ['check_subarray_sum([23, 2, 6, 4, 7], 13)', 'False'],
      ['check_subarray_sum([0], 1)', 'False'],
      ['check_subarray_sum([0, 0], 1)', 'True'],
      ['check_subarray_sum([5, 0, 0, 0], 3)', 'True'],
      ['check_subarray_sum([6, 1], 6)', 'False'],
      ['check_subarray_sum([1, 2, 3], 5)', 'True'],
    ],
  },
  {
    id: 'subarray-sum-k', group: 'Prefix sum', title: 'Subarray Sum Equals K', tag: 'prefix sum + hash map',
    prompt: `Count the contiguous subarrays of nums whose sum is exactly k. Numbers can be negative.

subarray_sum([1, 1, 1], 2) -> 2`,
    insight: `sum(i..j) = prefix[j] - prefix[i-1]. So at each position, the number of subarrays ending here with sum k is the number of earlier prefixes equal to prefix - k.
Seed the counts with {0: 1} for subarrays starting at index 0. Look up before you record the current prefix.
Sliding window does NOT work: negatives break monotonicity. Say that out loud. O(n) time and space.`,
    starter: py`
def subarray_sum(nums, k):
    pass`,
    solution: py`
from collections import defaultdict

def subarray_sum(nums, k):
    seen = defaultdict(int)        # prefix sum -> how many times it occurred
    seen[0] = 1
    prefix = count = 0
    for x in nums:
        prefix += x
        count += seen[prefix - k]
        seen[prefix] += 1
    return count`,
    tests: [
      ['subarray_sum([1, 1, 1], 2)', '2'],
      ['subarray_sum([1, 2, 3], 3)', '2'],
      ['subarray_sum([1, -1, 0], 0)', '3'],
      ['subarray_sum([3], 3)', '1'],
      ['subarray_sum([], 0)', '0'],
    ],
  },

  // ───────────────────────── Amazon / Meta / Uber favourites (part 2)
  {
    id: 'lru-cache', group: 'Amazon / Meta / Uber', title: '11. LRU Cache', tag: 'design: hash map + doubly linked list',
    prompt: `Design LRUCache(capacity) with O(1) operations:
  get(key)        -> value, or -1 if missing. Counts as a use.
  put(key, value) -> insert or update. If over capacity, evict the least recently used key.

c = LRUCache(2); c.put(1, 1); c.put(2, 2); c.get(1) -> 1
c.put(3, 3)   # evicts 2
c.get(2) -> -1`,
    insight: `Dict gives O(1) lookup; a doubly linked list gives O(1) "move to most recent" and "evict oldest". The dict maps key -> node.
Sentinel head and tail nodes remove every None check. Nodes store the key too, so eviction can delete from the dict.
OrderedDict (move_to_end, popitem(last=False)) is the three-line version: say you know it, then offer to write the linked list.`,
    starter: py`
class LRUCache:
    def __init__(self, capacity):
        pass

    def get(self, key):
        pass

    def put(self, key, value):
        pass`,
    solution: py`
class Node:
    def __init__(self, key=None, value=None):
        self.key, self.value = key, value
        self.prev = self.next = None

class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.nodes = {}                            # key -> Node
        self.head, self.tail = Node(), Node()      # sentinels: head.next is oldest, tail.prev is newest
        self.head.next, self.tail.prev = self.tail, self.head

    def _unlink(self, node):
        node.prev.next, node.next.prev = node.next, node.prev

    def _append(self, node):
        last = self.tail.prev
        last.next = self.tail.prev = node
        node.prev, node.next = last, self.tail

    def get(self, key):
        if key not in self.nodes:
            return -1
        node = self.nodes[key]
        self._unlink(node)
        self._append(node)
        return node.value

    def put(self, key, value):
        if key in self.nodes:
            self._unlink(self.nodes[key])
        node = self.nodes[key] = Node(key, value)
        self._append(node)
        if len(self.nodes) > self.capacity:
            oldest = self.head.next
            self._unlink(oldest)
            del self.nodes[oldest.key]`,
    tests: [
      ['ops(LRUCache, (2,), [("put", 1, 1), ("put", 2, 2), ("get", 1), ("put", 3, 3), ("get", 2), ("put", 4, 4), ("get", 1), ("get", 3), ("get", 4)])', '[None, None, 1, None, -1, None, -1, 3, 4]'],
      ['ops(LRUCache, (2,), [("put", 1, 1), ("put", 2, 2), ("put", 1, 10), ("put", 3, 3), ("get", 1), ("get", 2)])', '[None, None, None, None, 10, -1]'],
      ['ops(LRUCache, (1,), [("get", 5), ("put", 5, 50), ("get", 5), ("put", 6, 60), ("get", 5), ("get", 6)])', '[-1, None, 50, None, -1, 60]'],
    ],
  },
  {
    id: 'meeting-rooms-ii', group: 'Amazon / Meta / Uber', title: '12. Meeting Rooms II', tag: 'heap / sweep line',
    prompt: `Given meeting intervals [start, end), return the minimum number of rooms needed. A meeting ending at 10 frees its room for one starting at 10.

min_rooms([[0, 30], [5, 10], [15, 20]]) -> 2`,
    insight: `Sort by start. A min-heap holds the end times of rooms in use. For each meeting, if the earliest-ending room is free (end <= start) reuse it, otherwise open a new one.
Answer = heap size at the end (it never shrinks with heapreplace) or the max seen.
Sweep-line alternative: +1 at each start, -1 at each end, sort, track the running max. Both O(n log n).`,
    starter: py`
def min_rooms(intervals):
    pass`,
    solution: py`
import heapq

def min_rooms(intervals):
    ends = []                                  # end times of rooms in use
    for start, end in sorted(intervals):
        if ends and ends[0] <= start:
            heapq.heapreplace(ends, end)       # reuse the room that frees up first
        else:
            heapq.heappush(ends, end)
    return len(ends)`,
    tests: [
      ['min_rooms([[0, 30], [5, 10], [15, 20]])', '2'],
      ['min_rooms([[7, 10], [2, 4]])', '1'],
      ['min_rooms([[1, 5], [5, 10]])', '1'],
      ['min_rooms([[1, 10], [2, 9], [3, 8]])', '3'],
      ['min_rooms([])', '0'],
    ],
  },
  {
    id: 'min-remove-parens', group: 'Amazon / Meta / Uber', title: '14. Minimum Remove to Make Valid Parentheses', tag: 'stack of indices',
    prompt: `s has lowercase letters and parentheses. Remove the minimum number of parentheses so the result is valid, and return it. Any valid answer of the right length is accepted.

min_remove_to_make_valid("lee(t(c)o)de)") -> "lee(t(c)o)de"
min_remove_to_make_valid("))((")          -> ""`,
    insight: `Stack of INDICES of unmatched "(". A ")" with an empty stack is unmatched: mark it for removal. Whatever is left on the stack at the end is unmatched too.
Build the result by skipping the marked indices.
O(n). Meta asks this constantly; the follow-up is doing it with two counters and two passes for O(1) extra space.`,
    starter: py`
def min_remove_to_make_valid(s):
    pass`,
    solution: py`
def min_remove_to_make_valid(s):
    remove = set()
    stack = []                     # indices of unmatched "("
    for i, ch in enumerate(s):
        if ch == "(":
            stack.append(i)
        elif ch == ")":
            if stack:
                stack.pop()
            else:
                remove.add(i)
    remove.update(stack)
    return "".join(ch for i, ch in enumerate(s) if i not in remove)`,
    setup: py`
def _judge(fn, s):
    out = fn(s)
    balance = 0
    for ch in out:
        balance += (ch == "(") - (ch == ")")
        if balance < 0:
            return ("unbalanced", out)
    if balance:
        return ("unbalanced", out)
    rest = iter(s)
    if not all(ch in rest for ch in out):
        return ("not a subsequence of the input", out)
    return len(out)`,
    tests: [
      ['_judge(min_remove_to_make_valid, "lee(t(c)o)de)")', '12'],
      ['_judge(min_remove_to_make_valid, "a)b(c)d")', '6'],
      ['_judge(min_remove_to_make_valid, "))((")', '0'],
      ['_judge(min_remove_to_make_valid, "(a(b(c)d)")', '8'],
      ['_judge(min_remove_to_make_valid, "abc")', '3'],
    ],
  },
  {
    id: 'trapping-rain-water', group: 'Amazon / Meta / Uber', title: '15. Trapping Rain Water', tag: 'two pointers',
    prompt: `height[i] is the height of a bar of width 1. Return how much water is trapped after rain.

trap([0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]) -> 6`,
    insight: `Water above bar i = min(max to its left, max to its right) - height[i].
Two pointers: always advance the side with the smaller max, because that side's water level is already decided by its own max (the other side is at least as tall).
O(n) time, O(1) space. The stepping stone is two prefix-max arrays, O(n) space.`,
    starter: py`
def trap(height):
    pass`,
    solution: py`
def trap(height):
    left, right = 0, len(height) - 1
    left_max = right_max = water = 0
    while left < right:
        if height[left] < height[right]:
            left_max = max(left_max, height[left])
            water += left_max - height[left]
            left += 1
        else:
            right_max = max(right_max, height[right])
            water += right_max - height[right]
            right -= 1
    return water`,
    tests: [
      ['trap([0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1])', '6'],
      ['trap([4, 2, 0, 3, 2, 5])', '9'],
      ['trap([2, 0, 2])', '2'],
      ['trap([3, 2, 1])', '0'],
      ['trap([])', '0'],
    ],
  },
  {
    id: 'alien-dictionary', group: 'Amazon / Meta / Uber', title: '16. Alien Dictionary', tag: 'topological sort (hard)',
    prompt: `words is sorted in an alien language's alphabetical order. Return the letters in that order as a string (any valid order), or "" if the input is inconsistent.

alien_order(["wrt", "wrf", "er", "ett", "rftt"]) -> "wertf"
alien_order(["z", "x", "z"])                     -> ""
alien_order(["abc", "ab"])                       -> ""   (a prefix can't come after the longer word)`,
    insight: `Each ADJACENT pair of words gives at most one edge: the first position where they differ says first[i] comes before second[i]. Nothing after that position tells you anything.
Then it's Course Schedule: Kahn's algorithm; if you can't place every letter there's a cycle.
Traps: include letters that have no edges; the prefix case ("abc" before "ab") is invalid; don't double-count a repeated edge in the in-degree.`,
    starter: py`
def alien_order(words):
    pass`,
    solution: py`
from collections import deque

def alien_order(words):
    graph = {c: set() for w in words for c in w}
    indegree = dict.fromkeys(graph, 0)
    for a, b in zip(words, words[1:]):
        for x, y in zip(a, b):
            if x != y:
                if y not in graph[x]:
                    graph[x].add(y)
                    indegree[y] += 1
                break
        else:
            if len(a) > len(b):            # "abc" before "ab" is impossible
                return ""
    queue = deque(c for c in graph if indegree[c] == 0)
    order = []
    while queue:
        c = queue.popleft()
        order.append(c)
        for nxt in graph[c]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                queue.append(nxt)
    return "".join(order) if len(order) == len(graph) else ""`,
    setup: py`
def _consistent(fn, words):
    out = fn(words)
    if len(set(out)) != len(out) or set(out) != {c for w in words for c in w}:
        return ("must contain each letter exactly once", out)
    rank = {c: i for i, c in enumerate(out)}
    key = lambda w: [rank[c] for c in w]
    return all(key(a) <= key(b) for a, b in zip(words, words[1:]))`,
    tests: [
      ['alien_order(["wrt", "wrf", "er", "ett", "rftt"])', '"wertf"'],
      ['alien_order(["z", "x"])', '"zx"'],
      ['alien_order(["z", "x", "z"])', '""'],
      ['alien_order(["abc", "ab"])', '""'],
      ['_consistent(alien_order, ["ab", "adc"])', 'True'],
      ['_consistent(alien_order, ["z", "z"])', 'True'],
    ],
  },
  {
    id: 'word-break', group: 'Amazon / Meta / Uber', title: '17. Word Break', tag: 'dynamic programming',
    prompt: `Return True if s can be split into a sequence of words from the list. Words may be reused.

word_break("leetcode", ["leet", "code"])                       -> True
word_break("catsandog", ["cats", "dog", "sand", "and", "cat"]) -> False`,
    insight: `dp[i] = "s[:i] can be segmented". dp[0] = True. dp[i] is True if some j < i has dp[j] and s[j:i] in the word set.
Plain recursion is exponential on inputs like "aaaa…ab"; the last test is there to time it out. Memoising on the start index is the same DP top-down.
O(n² ) substring checks (× slice cost). Bound j by the longest word length for a cheap speed-up.`,
    starter: py`
def word_break(s, words):
    pass`,
    solution: py`
def word_break(s, words):
    words = set(words)
    dp = [True] + [False] * len(s)         # dp[i]: s[:i] can be segmented
    for i in range(1, len(s) + 1):
        dp[i] = any(dp[j] and s[j:i] in words for j in range(i))
    return dp[-1]`,
    tests: [
      ['word_break("leetcode", ["leet", "code"])', 'True'],
      ['word_break("applepenapple", ["apple", "pen"])', 'True'],
      ['word_break("catsandog", ["cats", "dog", "sand", "and", "cat"])', 'False'],
      ['word_break("", ["a"])', 'True'],
      ['word_break("aaaaaaa", ["aaaa", "aaa"])', 'True'],
      ['word_break("a" * 40 + "b", ["a", "aa", "aaa", "aaaa"])', 'False'],
    ],
  },
  {
    id: 'hit-counter', group: 'Amazon / Meta / Uber', title: '18a. Design a Hit Counter', tag: 'design: deque as a sliding window',
    prompt: `Design HitCounter:
  hit(timestamp)      -> record a hit at that second
  get_hits(timestamp) -> number of hits in the past 300 seconds, i.e. with time in (timestamp - 300, timestamp]

Timestamps arrive in non-decreasing order.`,
    insight: `Timestamps are monotonic, so a deque is a sliding window: append on the right, pop expired ones from the left.
Each hit is appended once and popped once: amortised O(1).
Follow-ups: huge traffic -> store (timestamp, count) pairs or 300 fixed buckets (O(1) memory); out-of-order events -> buckets or a sorted structure.`,
    starter: py`
class HitCounter:
    def __init__(self):
        pass

    def hit(self, timestamp):
        pass

    def get_hits(self, timestamp):
        pass`,
    solution: py`
from collections import deque

class HitCounter:
    WINDOW = 300

    def __init__(self):
        self.hits = deque()

    def hit(self, timestamp):
        self.hits.append(timestamp)

    def get_hits(self, timestamp):
        while self.hits and self.hits[0] <= timestamp - self.WINDOW:
            self.hits.popleft()
        return len(self.hits)`,
    tests: [
      ['ops(HitCounter, (), [("hit", 1), ("hit", 2), ("hit", 3), ("get_hits", 4), ("hit", 300), ("get_hits", 300), ("get_hits", 301)])', '[None, None, None, 3, None, 4, 3]'],
      ['ops(HitCounter, (), [("get_hits", 1), ("hit", 1), ("hit", 1), ("get_hits", 1), ("get_hits", 301)])', '[0, None, None, 2, 0]'],
    ],
  },
  {
    id: 'rate-limiter', group: 'Amazon / Meta / Uber', title: '18b. Sliding-Window Rate Limiter', tag: 'design: deque as a sliding window',
    prompt: `Design RateLimiter(limit, window):
  allow(timestamp) -> True if fewer than limit requests were allowed in (timestamp - window, timestamp]; if so, record this one. Otherwise False (rejected requests are not recorded).

r = RateLimiter(2, 10)
r.allow(1) -> True, r.allow(2) -> True, r.allow(3) -> False, r.allow(11) -> True`,
    insight: `Same deque as the hit counter: evict expired timestamps, then compare the length with the limit.
Only record allowed requests, otherwise a client that keeps hammering never gets back in.
Talk about the alternatives: fixed window (cheap, bursts at the boundary), token bucket (allows bursts, O(1) state), per-user dict of limiters, Redis for many servers.`,
    starter: py`
class RateLimiter:
    def __init__(self, limit, window):
        pass

    def allow(self, timestamp):
        pass`,
    solution: py`
from collections import deque

class RateLimiter:
    def __init__(self, limit, window):
        self.limit, self.window = limit, window
        self.times = deque()

    def allow(self, timestamp):
        while self.times and self.times[0] <= timestamp - self.window:
            self.times.popleft()
        if len(self.times) >= self.limit:
            return False
        self.times.append(timestamp)
        return True`,
    tests: [
      ['ops(RateLimiter, (2, 10), [("allow", 1), ("allow", 2), ("allow", 3), ("allow", 11), ("allow", 12), ("allow", 12)])', '[True, True, False, True, True, False]'],
      ['ops(RateLimiter, (1, 5), [("allow", 0), ("allow", 4), ("allow", 5), ("allow", 9), ("allow", 10)])', '[True, False, True, False, True]'],
    ],
  },

  // ───────────────────────── BFS and DFS (bfs_dfs_patterns_templates.pdf, part 1)
  {
    id: 'grid-shortest-path', group: 'BFS and DFS', title: 'Shortest path in a grid with obstacles', tag: 'BFS shortest path (T1)',
    prompt: `grid has 0 (open) and 1 (wall). Return the fewest steps from the top-left to the bottom-right moving up, down, left or right, or -1 if it can't be reached.

shortest_path([[0, 0, 0],
               [1, 1, 0],
               [0, 0, 0]]) -> 4`,
    insight: `Unweighted shortest path = BFS. The first time BFS reaches a cell is by a shortest route, because it explores in rings of increasing distance.
Queue holds (row, col, distance). Mark on enqueue. Check the start and end cells for walls.
O(rows · cols). DFS finds *a* path, not the shortest: that's the main reason to pick BFS.`,
    starter: py`
def shortest_path(grid):
    pass`,
    solution: py`
from collections import deque

def shortest_path(grid):
    rows, cols = len(grid), len(grid[0])
    if grid[0][0] or grid[rows - 1][cols - 1]:
        return -1
    queue = deque([(0, 0, 0)])
    seen = {(0, 0)}
    while queue:
        r, c, dist = queue.popleft()
        if (r, c) == (rows - 1, cols - 1):
            return dist
        for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= nr < rows and 0 <= nc < cols and not grid[nr][nc] and (nr, nc) not in seen:
                seen.add((nr, nc))                 # mark on ENQUEUE
                queue.append((nr, nc, dist + 1))
    return -1`,
    tests: [
      ['shortest_path([[0, 0, 0], [1, 1, 0], [0, 0, 0]])', '4'],
      ['shortest_path([[0, 1], [1, 0]])', '-1'],
      ['shortest_path([[0]])', '0'],
      ['shortest_path([[1, 0], [0, 0]])', '-1'],
      ['shortest_path([[0, 0, 0, 0], [0, 1, 1, 0], [0, 1, 0, 0], [0, 0, 0, 0]])', '6'],
      ['shortest_path([[0, 1, 0, 0, 0], [0, 1, 0, 1, 0], [0, 0, 0, 1, 0]])', '10'],
    ],
  },
  {
    id: 'open-the-lock', group: 'BFS and DFS', title: 'Open the Lock', tag: 'BFS on an implicit graph',
    prompt: `A lock has 4 wheels, each 0-9 and wrapping (9 -> 0). It starts at "0000". One move turns one wheel one step. Entering any combination in deadends jams the lock. Return the fewest moves to reach target, or -1.

open_lock(["0201", "0101", "0102", "1212", "2002"], "0202") -> 6`,
    insight: `State = the 4-digit string; 8 neighbours (each wheel ±1). Dead ends are just nodes you may not enter: treat them as already visited.
Edge cases: "0000" itself is a dead end; target is "0000".
At most 10⁴ states, so plain BFS is instant.`,
    starter: py`
def open_lock(deadends, target):
    pass`,
    solution: py`
from collections import deque

def open_lock(deadends, target):
    dead = set(deadends)
    if "0000" in dead:
        return -1
    queue = deque([("0000", 0)])
    seen = {"0000"}
    while queue:
        state, turns = queue.popleft()
        if state == target:
            return turns
        for i in range(4):
            for step in (1, -1):
                nxt = state[:i] + str((int(state[i]) + step) % 10) + state[i + 1:]
                if nxt not in seen and nxt not in dead:
                    seen.add(nxt)
                    queue.append((nxt, turns + 1))
    return -1`,
    tests: [
      ['open_lock(["0201", "0101", "0102", "1212", "2002"], "0202")', '6'],
      ['open_lock(["8888"], "0009")', '1'],
      ['open_lock(["8887", "8889", "8878", "8898", "8788", "8988", "7888", "9888"], "8888")', '-1'],
      ['open_lock(["0000"], "8888")', '-1'],
      ['open_lock([], "0000")', '0'],
    ],
  },
  {
    id: 'tree-traversals', group: 'BFS and DFS', title: 'DFS on trees: the three orders', tag: 'pre / in / post-order',
    prompt: `Implement all three traversals, each returning a list of values. TreeNode(val, left, right) is predefined.

        1
         \\
          2
         /
        3
preorder -> [1, 2, 3]   inorder -> [1, 3, 2]   postorder -> [3, 2, 1]`,
    insight: `Pre-order: node, left, right (copying / serialising a tree). In-order: left, node, right (sorted order in a BST). Post-order: left, right, node (anything where the parent needs its children's answers first: heights, deletion).
Know one iterative version too: in-order with an explicit stack ("go left as far as you can, pop, go right").`,
    starter: py`
def preorder(root):
    pass

def inorder(root):
    pass

def postorder(root):
    pass`,
    solution: py`
def preorder(root):
    return [root.val] + preorder(root.left) + preorder(root.right) if root else []

def postorder(root):
    return postorder(root.left) + postorder(root.right) + [root.val] if root else []

def inorder(root):                 # iterative: the one worth memorising
    out, stack, node = [], [], root
    while stack or node:
        while node:
            stack.append(node)
            node = node.left
        node = stack.pop()
        out.append(node.val)
        node = node.right
    return out`,
    tests: [
      ['preorder(tree([1, None, 2, 3]))', '[1, 2, 3]'],
      ['inorder(tree([1, None, 2, 3]))', '[1, 3, 2]'],
      ['postorder(tree([1, None, 2, 3]))', '[3, 2, 1]'],
      ['inorder(tree([4, 2, 6, 1, 3, 5, 7]))', '[1, 2, 3, 4, 5, 6, 7]'],
      ['preorder(tree([4, 2, 6, 1, 3, 5, 7]))', '[4, 2, 1, 3, 6, 5, 7]'],
      ['postorder(tree([4, 2, 6, 1, 3, 5, 7]))', '[1, 3, 2, 5, 7, 6, 4]'],
      ['[preorder(None), inorder(None), postorder(None)]', '[[], [], []]'],
    ],
  },
  {
    id: 'diameter', group: 'BFS and DFS', title: 'Diameter of Binary Tree', tag: 'post-order: return to parent, update global (T3)',
    prompt: `Return the length in edges of the longest path between any two nodes. The path does not have to pass through the root.

diameter(tree([1, 2, 3, 4, 5])) -> 3   (4 -> 2 -> 1 -> 3)`,
    insight: `The T3 template. Each call RETURNS one thing to its parent (its height) but UPDATES a global with another (left height + right height = the best path bending at this node).
Max Path Sum, Balanced Tree, Longest Univalue Path and Count Good Nodes are the same skeleton with different blanks: base case, what the global sees, what goes upward.`,
    starter: py`
def diameter(root):
    pass`,
    solution: py`
def diameter(root):
    best = 0

    def height(node):              # number of nodes on the longest downward path
        nonlocal best
        if not node:
            return 0
        left, right = height(node.left), height(node.right)
        best = max(best, left + right)         # path that bends at this node
        return 1 + max(left, right)            # what the parent can use

    height(root)
    return best`,
    tests: [
      ['diameter(tree([1, 2, 3, 4, 5]))', '3'],
      ['diameter(tree([1, 2]))', '1'],
      ['diameter(tree([1]))', '0'],
      ['diameter(tree([1, 2, None, 3, 4, 5, None, None, 6]))', '4'],
    ],
  },
  {
    id: 'validate-bst', group: 'BFS and DFS', title: 'Validate Binary Search Tree', tag: 'DFS with bounds / in-order',
    prompt: `Return True if the tree is a valid BST: everything in a node's left subtree is strictly smaller, everything in its right subtree strictly larger.

is_valid_bst(tree([2, 1, 3]))                   -> True
is_valid_bst(tree([5, 4, 6, None, None, 3, 7])) -> False   (3 is in 5's right subtree)`,
    insight: `Comparing a node only with its children is the classic wrong answer. Pass a (low, high) range down: going left tightens high, going right tightens low.
Equivalent: in-order traversal must be strictly increasing.
O(n) time, O(height) stack.`,
    starter: py`
def is_valid_bst(root):
    pass`,
    solution: py`
def is_valid_bst(root, low=float("-inf"), high=float("inf")):
    if not root:
        return True
    if not low < root.val < high:
        return False
    return is_valid_bst(root.left, low, root.val) and is_valid_bst(root.right, root.val, high)`,
    tests: [
      ['is_valid_bst(tree([2, 1, 3]))', 'True'],
      ['is_valid_bst(tree([5, 1, 4, None, None, 3, 6]))', 'False'],
      ['is_valid_bst(tree([5, 4, 6, None, None, 3, 7]))', 'False'],
      ['is_valid_bst(tree([1, 1]))', 'False'],
      ['is_valid_bst(tree([]))', 'True'],
    ],
  },

  // ───────────────────────── More patterns (bfs_dfs_patterns_templates.pdf, part 2.5)
  {
    id: 'number-of-provinces', group: 'More patterns', title: 'Number of Provinces', tag: 'union find (T11)',
    prompt: `is_connected is an n × n matrix; is_connected[i][j] == 1 means cities i and j are directly connected. A province is a group of directly or indirectly connected cities. Return the number of provinces.

find_circle_num([[1, 1, 0],
                 [1, 1, 0],
                 [0, 0, 1]]) -> 2`,
    insight: `"Number of groups" = union find. Start with n groups; every union that actually joins two different roots reduces the count by one.
find follows parents to the root with path compression; union by size keeps trees flat. Near O(1) per operation.
DFS from each unvisited city works too; union find wins when edges arrive one at a time.`,
    starter: py`
def find_circle_num(is_connected):
    pass`,
    solution: py`
def find_circle_num(is_connected):
    n = len(is_connected)
    parent = list(range(n))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]          # path compression (halving)
            x = parent[x]
        return x

    groups = n
    for i in range(n):
        for j in range(i + 1, n):
            if is_connected[i][j]:
                a, b = find(i), find(j)
                if a != b:
                    parent[a] = b
                    groups -= 1
    return groups`,
    tests: [
      ['find_circle_num([[1, 1, 0], [1, 1, 0], [0, 0, 1]])', '2'],
      ['find_circle_num([[1, 0, 0], [0, 1, 0], [0, 0, 1]])', '3'],
      ['find_circle_num([[1, 0, 0, 1], [0, 1, 1, 0], [0, 1, 1, 1], [1, 0, 1, 1]])', '1'],
      ['find_circle_num([[1]])', '1'],
    ],
  },
  {
    id: 'koko-bananas', group: 'More patterns', title: 'Koko Eating Bananas', tag: 'binary search on the answer (T7)',
    prompt: `Koko eats at speed k bananas/hour; each hour she picks one pile and eats up to k from it. Return the minimum integer k that finishes all piles within h hours.

min_eating_speed([3, 6, 7, 11], 8) -> 4`,
    insight: `"Minimise the maximum / minimum speed to finish in time" = binary search on the ANSWER, not on the array.
The predicate "can finish at speed k" is monotonic: False, False, …, True, True. Find the leftmost True.
Hours for a pile = ceil(p / k) = (p + k - 1) // k. O(n log max(piles)).`,
    starter: py`
def min_eating_speed(piles, h):
    pass`,
    solution: py`
def min_eating_speed(piles, h):
    lo, hi = 1, max(piles)
    while lo < hi:
        mid = (lo + hi) // 2
        if sum((p + mid - 1) // mid for p in piles) <= h:
            hi = mid               # mid works: try smaller
        else:
            lo = mid + 1
    return lo`,
    tests: [
      ['min_eating_speed([3, 6, 7, 11], 8)', '4'],
      ['min_eating_speed([30, 11, 23, 4, 20], 5)', '30'],
      ['min_eating_speed([30, 11, 23, 4, 20], 6)', '23'],
      ['min_eating_speed([1], 1)', '1'],
      ['min_eating_speed([1000000000], 2)', '500000000'],
    ],
  },
  {
    id: 'min-cost-stairs', group: 'More patterns', title: 'Min Cost Climbing Stairs', tag: '1-D dynamic programming (T12)',
    prompt: `cost[i] is the price of stepping on stair i; from it you climb 1 or 2 stairs. Start on stair 0 or 1. Return the minimum cost to get past the last stair.

min_cost_climbing_stairs([10, 15, 20]) -> 15`,
    insight: `dp[i] = cheapest way to stand on stair i = cost[i] + min(dp[i-1], dp[i-2]). The top is reached from either of the last two stairs.
Only the previous two values matter, so compress the array into two variables: O(n) time, O(1) space.
Say the recurrence out loud before coding: that's what's being graded.`,
    starter: py`
def min_cost_climbing_stairs(cost):
    pass`,
    solution: py`
def min_cost_climbing_stairs(cost):
    prev2 = prev1 = 0              # cheapest cost to stand on the two stairs below
    for c in cost:
        prev2, prev1 = prev1, c + min(prev1, prev2)
    return min(prev1, prev2)`,
    tests: [
      ['min_cost_climbing_stairs([10, 15, 20])', '15'],
      ['min_cost_climbing_stairs([1, 100, 1, 1, 1, 100, 1, 1, 100, 1])', '6'],
      ['min_cost_climbing_stairs([0, 0])', '0'],
      ['min_cost_climbing_stairs([5, 3])', '3'],
    ],
  },
  {
    id: 'jump-game', group: 'More patterns', title: 'Jump Game', tag: 'greedy',
    prompt: `nums[i] is the maximum jump length from index i. Starting at index 0, return True if you can reach the last index.

can_jump([2, 3, 1, 1, 4]) -> True
can_jump([3, 2, 1, 0, 4]) -> False`,
    insight: `Greedy: track the furthest index reachable so far. If you ever stand on an index beyond it, you're stuck.
Greedy is only correct with an exchange argument: here, reaching further never hurts, so the furthest reach dominates every other choice.
O(n) time, O(1) space.`,
    starter: py`
def can_jump(nums):
    pass`,
    solution: py`
def can_jump(nums):
    furthest = 0
    for i, jump in enumerate(nums):
        if i > furthest:
            return False
        furthest = max(furthest, i + jump)
    return True`,
    tests: [
      ['can_jump([2, 3, 1, 1, 4])', 'True'],
      ['can_jump([3, 2, 1, 0, 4])', 'False'],
      ['can_jump([0])', 'True'],
      ['can_jump([0, 1])', 'False'],
      ['can_jump([2, 0, 0])', 'True'],
    ],
  },

  // ───────────────────────── Templates from memory (part 3; the ones not already drilled above)
  {
    id: 'course-order', group: 'Templates from memory', title: 'T4. Topological sort: Course Schedule II', tag: "Kahn's algorithm",
    prompt: `Same input as Course Schedule, but return a valid order to take all n courses, or [] if impossible. Any valid order is accepted.

find_order(4, [[1, 0], [2, 0], [3, 1], [3, 2]]) -> [0, 1, 2, 3] or [0, 2, 1, 3]`,
    insight: `Write Kahn's from memory: build adjacency + in-degrees, queue the zeros, pop / append to order / decrement neighbours.
The only blanks: what the nodes are and which way the edge points (prerequisite -> course).
len(order) < n means a cycle.`,
    starter: py`
def find_order(n, prerequisites):
    pass`,
    solution: py`
from collections import deque

def find_order(n, prerequisites):
    graph = [[] for _ in range(n)]
    indegree = [0] * n
    for course, pre in prerequisites:
        graph[pre].append(course)
        indegree[course] += 1
    queue = deque(i for i in range(n) if indegree[i] == 0)
    order = []
    while queue:
        node = queue.popleft()
        order.append(node)
        for nxt in graph[node]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                queue.append(nxt)
    return order if len(order) == n else []`,
    setup: py`
def _valid_order(fn, n, prerequisites):
    order = fn(n, prerequisites)
    if sorted(order) != list(range(n)):
        return ("not a permutation of all courses", order)
    pos = {c: i for i, c in enumerate(order)}
    return all(pos[pre] < pos[course] for course, pre in prerequisites)`,
    tests: [
      ['_valid_order(find_order, 4, [[1, 0], [2, 0], [3, 1], [3, 2]])', 'True'],
      ['_valid_order(find_order, 2, [[1, 0]])', 'True'],
      ['find_order(2, [[0, 1], [1, 0]])', '[]'],
      ['find_order(1, [])', '[0]'],
      ['_valid_order(find_order, 3, [])', 'True'],
    ],
  },
  {
    id: 'min-subarray-len', group: 'Templates from memory', title: 'T5. Sliding window: Minimum Size Subarray Sum', tag: 'variable-size window',
    prompt: `nums are positive. Return the length of the shortest contiguous subarray with sum >= target, or 0 if there is none.

min_subarray_len(7, [2, 3, 1, 2, 4, 3]) -> 2   ([4, 3])`,
    insight: `Variable window skeleton: for each right, add it; WHILE the window is valid (or invalid, depending on the problem), record and shrink from the left.
Blanks: the window state, the validity condition, and whether you record inside the while (shortest) or after it (longest).
Works because all numbers are positive: growing only increases the sum, shrinking only decreases it.`,
    starter: py`
def min_subarray_len(target, nums):
    pass`,
    solution: py`
def min_subarray_len(target, nums):
    best = len(nums) + 1
    left = total = 0
    for right, x in enumerate(nums):
        total += x
        while total >= target:                 # valid: record, then try to shrink
            best = min(best, right - left + 1)
            total -= nums[left]
            left += 1
    return best if best <= len(nums) else 0`,
    tests: [
      ['min_subarray_len(7, [2, 3, 1, 2, 4, 3])', '2'],
      ['min_subarray_len(4, [1, 4, 4])', '1'],
      ['min_subarray_len(11, [1, 1, 1, 1])', '0'],
      ['min_subarray_len(15, [1, 2, 3, 4, 5])', '5'],
    ],
  },
  {
    id: 'two-sum-sorted', group: 'Templates from memory', title: 'T6. Two pointers: Two Sum II (sorted input)', tag: 'opposite ends',
    prompt: `nums is sorted ascending. Return the 1-indexed positions of the two numbers that add up to target, using O(1) extra space. Exactly one solution exists.

two_sum_sorted([2, 7, 11, 15], 9) -> [1, 2]`,
    insight: `Pointers at both ends. Sum too small: only moving left up can help. Too big: only moving right down can help. Each step discards one element for good.
O(n) time, O(1) space. Same skeleton as Container With Most Water, 3Sum's inner loop and Valid Palindrome.`,
    starter: py`
def two_sum_sorted(nums, target):
    pass`,
    solution: py`
def two_sum_sorted(nums, target):
    left, right = 0, len(nums) - 1
    while left < right:
        total = nums[left] + nums[right]
        if total == target:
            return [left + 1, right + 1]
        if total < target:
            left += 1
        else:
            right -= 1
    return []`,
    tests: [
      ['two_sum_sorted([2, 7, 11, 15], 9)', '[1, 2]'],
      ['two_sum_sorted([2, 3, 4], 6)', '[1, 3]'],
      ['two_sum_sorted([-1, 0], -1)', '[1, 2]'],
      ['two_sum_sorted([1, 2, 3, 4, 4, 9], 8)', '[4, 5]'],
    ],
  },
  {
    id: 'lower-bound', group: 'Templates from memory', title: 'T7. Binary search: leftmost true', tag: 'half-open search',
    prompt: `nums is sorted ascending. Return the first index i with nums[i] >= target, or len(nums) if there is none. Do not use bisect.

lower_bound([1, 2, 2, 2, 3], 2) -> 1
lower_bound([1, 2, 3], 4)       -> 3`,
    insight: `One template for every binary search: find the leftmost position where a monotonic predicate becomes True.
lo, hi = 0, n (hi is one PAST the last candidate). while lo < hi: if pred(mid): hi = mid, else: lo = mid + 1. Return lo.
No off-by-one decisions to remember: it never uses mid - 1 and never loops forever. Koko, first bad version and search insert position are this with a different predicate.`,
    starter: py`
def lower_bound(nums, target):
    pass`,
    solution: py`
def lower_bound(nums, target):
    lo, hi = 0, len(nums)          # answer is in [lo, hi]
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] >= target:    # predicate true: answer is mid or to its left
            hi = mid
        else:
            lo = mid + 1
    return lo`,
    tests: [
      ['lower_bound([1, 2, 2, 2, 3], 2)', '1'],
      ['lower_bound([1, 2, 3], 4)', '3'],
      ['lower_bound([], 1)', '0'],
      ['lower_bound([1, 3, 5], 0)', '0'],
      ['lower_bound([1, 3, 5], 4)', '2'],
      ['lower_bound(list(range(0, 2000000, 2)), 1999999)', '1000000'],
    ],
  },
  {
    id: 'union-find', group: 'Templates from memory', title: 'T11. Union Find class', tag: 'path compression + union by size',
    prompt: `Write the class from memory:
  UnionFind(n)   -> n separate elements 0..n-1
  find(x)        -> representative of x's group
  union(a, b)    -> merge the groups; return False if they were already together, else True
  components()   -> current number of groups`,
    insight: `parent[i] = i to start. find: walk to the root, compressing the path. union: find both roots; if equal return False; attach the smaller tree under the larger; decrement the count.
The boolean from union is what solves Redundant Connection (the first edge whose union returns False) and cycle detection in an undirected graph.`,
    starter: py`
class UnionFind:
    def __init__(self, n):
        pass

    def find(self, x):
        pass

    def union(self, a, b):
        pass

    def components(self):
        pass`,
    solution: py`
class UnionFind:
    def __init__(self, n):
        self.parent = list(range(n))
        self.size = [1] * n
        self.count = n

    def find(self, x):
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a, b):
        ra, rb = self.find(a), self.find(b)
        if ra == rb:
            return False
        if self.size[ra] < self.size[rb]:
            ra, rb = rb, ra
        self.parent[rb] = ra                   # smaller tree under larger
        self.size[ra] += self.size[rb]
        self.count -= 1
        return True

    def components(self):
        return self.count`,
    setup: py`
def _groups(cls):
    uf = cls(6)
    uf.union(0, 1); uf.union(2, 3); uf.union(1, 3)
    return [uf.find(0) == uf.find(2), uf.find(0) == uf.find(4), uf.find(5) == 5, uf.components()]`,
    tests: [
      ['ops(UnionFind, (5,), [("union", 0, 1), ("union", 1, 2), ("union", 0, 2), ("components",), ("find", 3)])', '[True, True, False, 3, 3]'],
      ['_groups(UnionFind)', '[True, False, True, 3]'],
      ['ops(UnionFind, (1,), [("components",), ("find", 0), ("union", 0, 0)])', '[1, 0, False]'],
    ],
  },
  {
    id: 'house-robber', group: 'Templates from memory', title: 'T12. 1-D DP: House Robber', tag: 'dp, then compress to two variables',
    prompt: `nums[i] is the money in house i. You can't rob two adjacent houses. Return the maximum you can take.

rob([2, 7, 9, 3, 1]) -> 12   (2 + 9 + 1)`,
    insight: `State: dp[i] = best using houses up to i. Choice at i: skip it (dp[i-1]) or rob it (dp[i-2] + nums[i]).
Template: define the state in one sentence, write the recurrence, set base cases, then notice only the last two values are needed and compress.`,
    starter: py`
def rob(nums):
    pass`,
    solution: py`
def rob(nums):
    skip = take = 0                # best up to the previous-previous / previous house
    for x in nums:
        skip, take = take, max(take, skip + x)
    return take`,
    tests: [
      ['rob([1, 2, 3, 1])', '4'],
      ['rob([2, 7, 9, 3, 1])', '12'],
      ['rob([2, 1, 1, 2])', '4'],
      ['rob([5])', '5'],
      ['rob([])', '0'],
    ],
  },

  // ───────────────────────── SQL and APIs: hydrate transactions with users (SQL runs on in-memory SQLite)
  {
    id: 'hydrate-tx', group: 'SQL and APIs', prep: true, title: 'Hydrate Transactions with Users', tag: 'hash join in Python = LEFT JOIN',
    prompt: `transactions and users are lists of dicts (as two API calls or two tables would give you). Return a new list of transactions, same order, each with a "user" key holding {"name", "email"} of its user, or None when the user doesn't exist. Don't mutate the inputs.

TX    = [{"id": 10, "user_id": 1, "amount": 25.0}, {"id": 13, "user_id": 9, "amount": 99.0}]
USERS = [{"id": 1, "name": "Ana", "email": "ana@x.io"}]
hydrate(TX, USERS) -> [{"id": 10, "user_id": 1, "amount": 25.0, "user": {"name": "Ana", "email": "ana@x.io"}},
                       {"id": 13, "user_id": 9, "amount": 99.0, "user": None}]

Then talk it through: what's the SQL for this, and why LEFT and not INNER?`,
    insight: `Index users by id once ({u["id"]: u for u in users}), then one pass over transactions: {**t, "user": ...}. O(n + m). The nested loop is O(n · m): that is the answer they want you to beat.
This IS a LEFT OUTER JOIN: every transaction survives, a missing user becomes None (NULL). An INNER JOIN silently drops the orphan transaction, so totals stop adding up. Say which one the product wants: a ledger never drops rows.
Discussion they push on:
- Nest the user under "user" rather than merging keys: t["id"] and u["id"] would clash (in SQL: alias the columns).
- Duplicate user ids: the dict keeps the last one; in SQL a duplicate on the right side multiplies rows. Ask which is the truth, or put a UNIQUE / primary key on users.id.
- Over an API this is the N+1 problem: one GET /users/{id} per transaction is n round trips. Collect the distinct user_ids and do one batch call (GET /users?ids=1,2,3 or WHERE id = ANY(...)), the same hash join on the result.
- Memory: users that don't fit in memory → do it in the DB, or stream transactions sorted by user_id and merge (sort-merge join).`,
    starter: py`
def hydrate(transactions, users):
    pass`,
    solution: py`
def hydrate(transactions, users):
    by_id = {u["id"]: {"name": u["name"], "email": u["email"]} for u in users}
    return [{**t, "user": by_id.get(t["user_id"])} for t in transactions]`,
    setup: py`
import copy
TX = [{"id": 10, "user_id": 1, "amount": 25.0}, {"id": 11, "user_id": 2, "amount": 40.0},
      {"id": 13, "user_id": 9, "amount": 99.0}, {"id": 15, "user_id": None, "amount": 5.0}]
USERS = [{"id": 1, "name": "Ana", "email": "ana@x.io"}, {"id": 2, "name": "Ben", "email": "ben@x.io"},
         {"id": 3, "name": "Cy", "email": "cy@x.io"}]

def untouched():
    tx, users = copy.deepcopy(TX), copy.deepcopy(USERS)
    hydrate(tx, users)
    return tx == TX and users == USERS`,
    tests: [
      ['[t["user"] and t["user"]["name"] for t in hydrate(TX, USERS)]', '["Ana", "Ben", None, None]'],
      ['hydrate(TX, USERS)[0]', '{"id": 10, "user_id": 1, "amount": 25.0, "user": {"name": "Ana", "email": "ana@x.io"}}'],
      ['len(hydrate(TX, USERS))', '4'],
      ['hydrate([], USERS)', '[]'],
      ['hydrate(TX[:1], [])[0]["user"]', 'None'],
      ['untouched()', 'True'],
    ],
  },
  {
    id: 'sql-left-join', group: 'SQL and APIs', prep: true, title: 'SQL: Hydrate with LEFT JOIN', tag: 'keep every left row, NULLs on the right',
    prompt: `Tables (SQLite, already loaded):
users(id, name, email)                                    -- 1 Ana, 2 Ben, 3 Cy
transactions(id, user_id, amount, status, created_at)     -- user 9 doesn't exist; one row has user_id NULL

Set QUERY to return every transaction as (id, amount, name, email), ordered by transaction id. Transactions whose user is missing still appear, with NULL name and email.

run(QUERY) -> [(10, 25.0, 'Ana', 'ana@x.io'), (11, 40.0, 'Ben', 'ben@x.io'), (12, 15.5, 'Ana', 'ana@x.io'),
               (13, 99.0, None, None), (14, 10.0, 'Ben', 'ben@x.io'), (15, 5.0, None, None)]`,
    insight: `FROM transactions t LEFT JOIN users u ON u.id = t.user_id. The table whose rows must all survive goes on the LEFT.
INNER JOIN returns 4 rows here: 13 (user 9) and 15 (user_id NULL) vanish. NULL never equals anything, not even NULL, so a NULL key never matches.
Questions to expect:
- "How many rows can a LEFT JOIN return?" At least the left table's count; more if a left row matches several right rows (fan-out).
- "RIGHT JOIN?" The same with the tables swapped; most people rewrite it as a LEFT JOIN.
- "FULL OUTER JOIN?" Keeps unmatched rows from both sides (users with no transactions too). SQLite has it since 3.39; Postgres always has.
- "Index?" users.id is the primary key, so each lookup is an index probe; for the reverse direction (user → transactions) index transactions.user_id.`,
    starter: py`
QUERY = """
-- write your SQL here
"""`,
    solution: py`
QUERY = """
SELECT t.id, t.amount, u.name, u.email
FROM transactions t
LEFT JOIN users u ON u.id = t.user_id
ORDER BY t.id
"""`,
    setup: py`
import sqlite3
DB = sqlite3.connect(":memory:")
DB.executescript("""
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL);
CREATE TABLE transactions (id INTEGER PRIMARY KEY, user_id INTEGER, amount REAL NOT NULL,
                           status TEXT NOT NULL, created_at TEXT NOT NULL);
INSERT INTO users VALUES (1, 'Ana', 'ana@x.io'), (2, 'Ben', 'ben@x.io'), (3, 'Cy', 'cy@x.io');
INSERT INTO transactions VALUES
  (10, 1, 25.0, 'completed', '2026-01-01'), (11, 2, 40.0, 'pending',   '2026-01-02'),
  (12, 1, 15.5, 'completed', '2026-01-03'), (13, 9, 99.0, 'completed', '2026-01-04'),
  (14, 2, 10.0, 'failed',    '2026-01-05'), (15, NULL, 5.0, 'completed', '2026-01-06');
""")

def run(q):
    return [tuple(r) for r in DB.execute(q).fetchall()]`,
    tests: [
      ['run(QUERY)', "[(10, 25.0, 'Ana', 'ana@x.io'), (11, 40.0, 'Ben', 'ben@x.io'), (12, 15.5, 'Ana', 'ana@x.io'), (13, 99.0, None, None), (14, 10.0, 'Ben', 'ben@x.io'), (15, 5.0, None, None)]"],
      ['len(run(QUERY))', '6'],
    ],
  },
  {
    id: 'sql-anti-join', group: 'SQL and APIs', prep: true, title: 'SQL: Users With No Transactions', tag: 'LEFT JOIN … WHERE right.id IS NULL',
    prompt: `Same tables. Set QUERY to return (id, name) of every user who has no transactions, ordered by id.

run(QUERY) -> [(3, 'Cy')]

Then: why does WHERE id NOT IN (SELECT user_id FROM transactions) return nothing here?`,
    insight: `The anti-join: LEFT JOIN transactions t ON t.user_id = u.id WHERE t.id IS NULL. Unmatched users get an all-NULL right side, and the WHERE keeps only those.
Test t.id (a NOT NULL column of the right table), not some nullable column, or a real row with a NULL in it looks unmatched.
NOT IN trap: transactions has a row with user_id NULL. x NOT IN (1, 2, 9, NULL) is "x <> 1 AND … AND x <> NULL", and x <> NULL is unknown, so the whole thing is never true: zero rows. NOT EXISTS (SELECT 1 FROM transactions t WHERE t.user_id = u.id) is the safe equivalent and what Postgres plans as an anti-join anyway.`,
    starter: py`
QUERY = """
-- write your SQL here
"""`,
    solution: py`
QUERY = """
SELECT u.id, u.name
FROM users u
LEFT JOIN transactions t ON t.user_id = u.id
WHERE t.id IS NULL
ORDER BY u.id
"""`,
    setup: py`
import sqlite3
DB = sqlite3.connect(":memory:")
DB.executescript("""
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL);
CREATE TABLE transactions (id INTEGER PRIMARY KEY, user_id INTEGER, amount REAL NOT NULL,
                           status TEXT NOT NULL, created_at TEXT NOT NULL);
INSERT INTO users VALUES (1, 'Ana', 'ana@x.io'), (2, 'Ben', 'ben@x.io'), (3, 'Cy', 'cy@x.io');
INSERT INTO transactions VALUES
  (10, 1, 25.0, 'completed', '2026-01-01'), (11, 2, 40.0, 'pending',   '2026-01-02'),
  (12, 1, 15.5, 'completed', '2026-01-03'), (13, 9, 99.0, 'completed', '2026-01-04'),
  (14, 2, 10.0, 'failed',    '2026-01-05'), (15, NULL, 5.0, 'completed', '2026-01-06');
""")

def run(q):
    return [tuple(r) for r in DB.execute(q).fetchall()]`,
    tests: [
      ['run(QUERY)', "[(3, 'Cy')]"],
      ['run("SELECT id, name FROM users WHERE id NOT IN (SELECT user_id FROM transactions)")', '[]'],
    ],
  },
  {
    id: 'sql-totals', group: 'SQL and APIs', prep: true, title: 'SQL: Totals Per User, Zeros Included', tag: 'COUNT(t.id), COALESCE(SUM, 0)',
    prompt: `Same tables. Set QUERY to return (id, name, tx_count, total) for every user, including users with no transactions (count 0, total 0), ordered by id.

run(QUERY) -> [(1, 'Ana', 2, 40.5), (2, 'Ben', 2, 50.0), (3, 'Cy', 0, 0)]`,
    insight: `users LEFT JOIN transactions, GROUP BY u.id, u.name.
Two traps, both from the NULL row a LEFT JOIN makes for Cy:
- COUNT(*) counts that row: Cy gets 1. COUNT(t.id) skips NULLs: 0.
- SUM over only NULLs is NULL, not 0: wrap it, COALESCE(SUM(t.amount), 0).
Follow-ups: "Only users with total > 30?" HAVING, not WHERE (WHERE runs before grouping). "Money as REAL?" No: NUMERIC(12,2) or integer cents in Postgres; floats round.`,
    starter: py`
QUERY = """
-- write your SQL here
"""`,
    solution: py`
QUERY = """
SELECT u.id, u.name, COUNT(t.id), COALESCE(SUM(t.amount), 0)
FROM users u
LEFT JOIN transactions t ON t.user_id = u.id
GROUP BY u.id, u.name
ORDER BY u.id
"""`,
    setup: py`
import sqlite3
DB = sqlite3.connect(":memory:")
DB.executescript("""
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL);
CREATE TABLE transactions (id INTEGER PRIMARY KEY, user_id INTEGER, amount REAL NOT NULL,
                           status TEXT NOT NULL, created_at TEXT NOT NULL);
INSERT INTO users VALUES (1, 'Ana', 'ana@x.io'), (2, 'Ben', 'ben@x.io'), (3, 'Cy', 'cy@x.io');
INSERT INTO transactions VALUES
  (10, 1, 25.0, 'completed', '2026-01-01'), (11, 2, 40.0, 'pending',   '2026-01-02'),
  (12, 1, 15.5, 'completed', '2026-01-03'), (13, 9, 99.0, 'completed', '2026-01-04'),
  (14, 2, 10.0, 'failed',    '2026-01-05'), (15, NULL, 5.0, 'completed', '2026-01-06');
""")

def run(q):
    return [tuple(r) for r in DB.execute(q).fetchall()]`,
    tests: [
      ['run(QUERY)', "[(1, 'Ana', 2, 40.5), (2, 'Ben', 2, 50.0), (3, 'Cy', 0, 0)]"],
    ],
  },
  {
    id: 'sql-on-vs-where', group: 'SQL and APIs', prep: true, title: 'SQL: Filter in ON, Not WHERE', tag: 'a WHERE on the right table makes it an INNER JOIN',
    prompt: `Same tables. Set QUERY to return (id, name, completed_total) for every user: the sum of their 'completed' transactions only, 0 if none, ordered by id. Ben has only pending and failed transactions; he must still appear with 0.

run(QUERY) -> [(1, 'Ana', 40.5), (2, 'Ben', 0), (3, 'Cy', 0)]`,
    insight: `Put the filter on the right table into the ON clause: LEFT JOIN transactions t ON t.user_id = u.id AND t.status = 'completed'.
WHERE t.status = 'completed' runs after the join: Ben's and Cy's rows have t.status NULL (or not 'completed'), so they're filtered out and the LEFT JOIN behaves like an INNER JOIN. This is the most common LEFT JOIN bug and the classic interview question.
Rule: conditions on the LEFT table go in WHERE; conditions on the RIGHT table go in ON, unless you're deliberately testing IS NULL (the anti-join).
Alternative: SUM(CASE WHEN t.status = 'completed' THEN t.amount ELSE 0 END), or Postgres's SUM(t.amount) FILTER (WHERE t.status = 'completed').`,
    starter: py`
QUERY = """
-- write your SQL here
"""`,
    solution: py`
QUERY = """
SELECT u.id, u.name, COALESCE(SUM(t.amount), 0)
FROM users u
LEFT JOIN transactions t ON t.user_id = u.id AND t.status = 'completed'
GROUP BY u.id, u.name
ORDER BY u.id
"""`,
    setup: py`
import sqlite3
DB = sqlite3.connect(":memory:")
DB.executescript("""
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL);
CREATE TABLE transactions (id INTEGER PRIMARY KEY, user_id INTEGER, amount REAL NOT NULL,
                           status TEXT NOT NULL, created_at TEXT NOT NULL);
INSERT INTO users VALUES (1, 'Ana', 'ana@x.io'), (2, 'Ben', 'ben@x.io'), (3, 'Cy', 'cy@x.io');
INSERT INTO transactions VALUES
  (10, 1, 25.0, 'completed', '2026-01-01'), (11, 2, 40.0, 'pending',   '2026-01-02'),
  (12, 1, 15.5, 'completed', '2026-01-03'), (13, 9, 99.0, 'completed', '2026-01-04'),
  (14, 2, 10.0, 'failed',    '2026-01-05'), (15, NULL, 5.0, 'completed', '2026-01-06');
""")

def run(q):
    return [tuple(r) for r in DB.execute(q).fetchall()]`,
    tests: [
      ['run(QUERY)', "[(1, 'Ana', 40.5), (2, 'Ben', 0), (3, 'Cy', 0)]"],
      ['len(run("SELECT u.id FROM users u LEFT JOIN transactions t ON t.user_id = u.id WHERE t.status = \'completed\' GROUP BY u.id"))', '1'],
    ],
  },
  {
    id: 'sql-latest-per-user', group: 'SQL and APIs', prep: true, title: 'SQL: Latest Transaction Per User', tag: 'ROW_NUMBER() window, then LEFT JOIN rn = 1',
    prompt: `Same tables. Set QUERY to return (user_id, name, tx_id, amount) with each user's most recent transaction by created_at, or NULLs if they have none, ordered by user id.

run(QUERY) -> [(1, 'Ana', 12, 15.5), (2, 'Ben', 14, 10.0), (3, 'Cy', None, None)]`,
    insight: `Rank inside each user: ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC, id DESC) AS rn, in a CTE. Then users LEFT JOIN that ON user_id = u.id AND rn = 1 (rn in ON, same rule as the previous problem: in WHERE it would drop Cy).
The id DESC tie-break makes it deterministic when two rows share a timestamp.
Postgres alternatives: DISTINCT ON (user_id) … ORDER BY user_id, created_at DESC; or LEFT JOIN LATERAL (SELECT … ORDER BY created_at DESC LIMIT 1), which with an index on (user_id, created_at DESC) is one index probe per user.`,
    starter: py`
QUERY = """
-- write your SQL here
"""`,
    solution: py`
QUERY = """
WITH ranked AS (
  SELECT t.*, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC, id DESC) AS rn
  FROM transactions t
)
SELECT u.id, u.name, r.id, r.amount
FROM users u
LEFT JOIN ranked r ON r.user_id = u.id AND r.rn = 1
ORDER BY u.id
"""`,
    setup: py`
import sqlite3
DB = sqlite3.connect(":memory:")
DB.executescript("""
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL);
CREATE TABLE transactions (id INTEGER PRIMARY KEY, user_id INTEGER, amount REAL NOT NULL,
                           status TEXT NOT NULL, created_at TEXT NOT NULL);
INSERT INTO users VALUES (1, 'Ana', 'ana@x.io'), (2, 'Ben', 'ben@x.io'), (3, 'Cy', 'cy@x.io');
INSERT INTO transactions VALUES
  (10, 1, 25.0, 'completed', '2026-01-01'), (11, 2, 40.0, 'pending',   '2026-01-02'),
  (12, 1, 15.5, 'completed', '2026-01-03'), (13, 9, 99.0, 'completed', '2026-01-04'),
  (14, 2, 10.0, 'failed',    '2026-01-05'), (15, NULL, 5.0, 'completed', '2026-01-06');
""")

def run(q):
    return [tuple(r) for r in DB.execute(q).fetchall()]`,
    tests: [
      ['run(QUERY)', "[(1, 'Ana', 12, 15.5), (2, 'Ben', 14, 10.0), (3, 'Cy', None, None)]"],
    ],
  },
  {
    id: 'tx-store', group: 'SQL and APIs', prep: true, title: 'Design: Transaction Store with Cursor Pages', tag: 'dict by id + sorted list per user',
    prompt: `Design the in-memory store behind a tiny transactions API:

add_user(user_id, name)
add_tx(tx_id, user_id, amount, ts)      # ts is an int; user_id may be unknown
get(tx_id) -> {"id", "amount", "ts", "user": {"id", "name"} or None}, or None if no such tx
page(user_id, limit, cursor=None) -> {"items": [tx_id, ...], "next": cursor or None}
    newest first by (ts, tx_id); pass "next" back as cursor for the following page

s.add_tx(1, 7, 5.0, 100); s.add_tx(2, 7, 6.0, 200); s.add_tx(3, 7, 7.0, 300)
s.page(7, 2)          -> {"items": [3, 2], "next": (200, 2)}
s.page(7, 2, (200, 2)) -> {"items": [1], "next": None}`,
    insight: `Two structures: tx by id (dict, O(1) get) and, per user, a list of (ts, tx_id) kept sorted with bisect.insort. get hydrates at read time from the users dict, like a LEFT JOIN, so a renamed user shows the new name.
page: bisect_left(keys, cursor) finds where the previous page stopped; take the limit keys just before it, reversed. next is the last key returned, or None when nothing older is left. O(log n + limit).
Discussion:
- Cursor vs offset: OFFSET 1000 scans and drops 1000 rows, and a new row arriving between pages shifts everything (duplicates or skips). A cursor on (ts, id) is stable and is an index range scan in SQL: WHERE (ts, id) < (:ts, :id) ORDER BY ts DESC, id DESC LIMIT :n, with an index on (user_id, ts DESC, id DESC).
- The tie-break id matters: two rows with the same ts would otherwise straddle a page boundary.
- Return the cursor opaque (base64 of the tuple) so clients can't build their own and you can change it.
- Out-of-order ts inserts are why insort (O(n) shift) beats append; at scale this is the DB index's job.`,
    starter: py`
class TxStore:
    def __init__(self):
        pass

    def add_user(self, user_id, name):
        pass

    def add_tx(self, tx_id, user_id, amount, ts):
        pass

    def get(self, tx_id):
        pass

    def page(self, user_id, limit, cursor=None):
        pass`,
    solution: py`
from bisect import bisect_left, insort
from collections import defaultdict

class TxStore:
    def __init__(self):
        self.users = {}
        self.txs = {}
        self.by_user = defaultdict(list)       # user_id -> sorted [(ts, tx_id)]

    def add_user(self, user_id, name):
        self.users[user_id] = name

    def add_tx(self, tx_id, user_id, amount, ts):
        self.txs[tx_id] = (user_id, amount, ts)
        insort(self.by_user[user_id], (ts, tx_id))

    def get(self, tx_id):
        if tx_id not in self.txs:
            return None
        user_id, amount, ts = self.txs[tx_id]
        name = self.users.get(user_id)
        user = None if name is None else {"id": user_id, "name": name}
        return {"id": tx_id, "amount": amount, "ts": ts, "user": user}

    def page(self, user_id, limit, cursor=None):
        keys = self.by_user.get(user_id, [])
        end = len(keys) if cursor is None else bisect_left(keys, tuple(cursor))
        start = max(0, end - limit)
        items = keys[start:end][::-1]
        return {"items": [k[1] for k in items], "next": items[-1] if items and start > 0 else None}`,
    tests: [
      ['ops(TxStore, [], [("add_user", 7, "Ana"), ("add_tx", 1, 7, 5.0, 100), ("add_tx", 2, 8, 6.0, 200), ("get", 1), ("get", 2), ("get", 99)])',
       '[None, None, None, {"id": 1, "amount": 5.0, "ts": 100, "user": {"id": 7, "name": "Ana"}}, {"id": 2, "amount": 6.0, "ts": 200, "user": None}, None]'],
      ['ops(TxStore, [], [("add_tx", 1, 7, 5.0, 100), ("add_tx", 3, 7, 7.0, 300), ("add_tx", 2, 7, 6.0, 200), ("page", 7, 2), ("page", 7, 2, (200, 2)), ("page", 7, 5), ("page", 8, 3)])',
       '[None, None, None, {"items": [3, 2], "next": (200, 2)}, {"items": [1], "next": None}, {"items": [3, 2, 1], "next": None}, {"items": [], "next": None}]'],
      ['ops(TxStore, [], [("add_tx", 1, 7, 1.0, 100), ("add_tx", 2, 7, 1.0, 100), ("add_tx", 3, 7, 1.0, 100), ("page", 7, 2), ("page", 7, 2, (100, 2))])',
       '[None, None, None, {"items": [3, 2], "next": (100, 2)}, {"items": [1], "next": None}]'],
    ],
  },

  // ───────────────────────── Python internals (python_internals_for_interviews.pdf)
  {
    id: 'py-iterator', group: 'Python internals', title: 'Iterable vs iterator: Countdown', tag: 'part 1: iterator protocol',
    prompt: `Write Countdown(start), an ITERABLE that yields start, start-1, …, 1.

It must be loopable more than once (each loop gets a fresh iterator) and must not itself be an iterator (no __next__ on Countdown).

list(Countdown(3)) -> [3, 2, 1]`,
    insight: `Iterable: has __iter__, hands out a fresh iterator. Iterator: has __next__, holds the cursor, raises StopIteration, and its __iter__ returns itself.
Two ways: a separate CountdownIterator class, or make __iter__ a generator function (the generator object is the iterator).
Why it matters: a list can be looped twice; map / zip / generators / files are one-pass.`,
    starter: py`
class Countdown:
    def __init__(self, start):
        self.start = start`,
    solution: py`
class Countdown:
    def __init__(self, start):
        self.start = start

    def __iter__(self):
        return CountdownIterator(self.start)       # fresh cursor per loop

class CountdownIterator:
    def __init__(self, current):
        self.current = current

    def __iter__(self):
        return self                                # iterators are iterable too

    def __next__(self):
        if self.current <= 0:
            raise StopIteration
        self.current -= 1
        return self.current + 1

# Short version:  def __iter__(self): yield from range(self.start, 0, -1)`,
    tests: [
      ['list(Countdown(3))', '[3, 2, 1]'],
      ['(lambda c: (list(c), list(c)))(Countdown(2))', '([2, 1], [2, 1])'],
      ['(lambda it: iter(it) is it)(iter(Countdown(1)))', 'True'],
      ['hasattr(Countdown(1), "__next__")', 'False'],
      ['list(Countdown(0))', '[]'],
      ['2 in Countdown(3), sum(Countdown(4))', '(True, 10)'],
    ],
  },
  {
    id: 'py-generator', group: 'Python internals', title: 'Generators: infinite fib and take', tag: 'part 2: generators, laziness',
    prompt: `Write:
  fib()             -> a generator yielding 0, 1, 1, 2, 3, 5, … forever
  take(n, iterable) -> a list of the first n items (fewer if it runs out), without consuming more than n

take(8, fib()) -> [0, 1, 1, 2, 3, 5, 8, 13]`,
    insight: `A generator function returns a generator object; the body runs only when next() is called and pauses at each yield, keeping its locals alive.
Lazy means an infinite sequence costs constant memory. itertools.islice is the lazy slice.
One-liner to say: "Generators are iterators you write as functions."`,
    starter: py`
def fib():
    pass

def take(n, iterable):
    pass`,
    solution: py`
from itertools import islice

def fib():
    a, b = 0, 1
    while True:
        yield a
        a, b = b, a + b

def take(n, iterable):
    return list(islice(iterable, n))`,
    tests: [
      ['take(8, fib())', '[0, 1, 1, 2, 3, 5, 8, 13]'],
      ['take(0, fib())', '[]'],
      ['take(3, iter([1]))', '[1]'],
      ['type(fib()).__name__', '"generator"'],
      ['(lambda g: (take(2, g), next(g)))(fib())', '([0, 1], 1)'],
    ],
  },
  {
    id: 'py-pipeline', group: 'Python internals', title: 'Generator pipeline: log errors', tag: 'part 2.3: pipelines',
    prompt: `Build a lazy two-stage pipeline over log lines like "GET /a 200":
  parse(lines)    -> yields (method, path, status) with status as int, skipping blank lines
  errors(records) -> yields the path of every record with status >= 500

list(errors(parse(["GET /a 200", "", "POST /b 503"]))) -> ["/b"]

Both must be lazy: the last test feeds an infinite stream.`,
    insight: `Each stage is a generator that pulls from the previous one. Nothing runs until the consumer asks, and only one item is in flight at a time, so a 50 GB file costs constant memory.
Building a list inside a stage breaks the laziness (and hangs on an infinite input).
Generator expressions work as stages too: (r for r in records if …).`,
    starter: py`
def parse(lines):
    pass

def errors(records):
    pass`,
    solution: py`
def parse(lines):
    for line in lines:
        if line.strip():
            method, path, status = line.split()
            yield method, path, int(status)

def errors(records):
    for _method, path, status in records:
        if status >= 500:
            yield path`,
    setup: 'import itertools',
    tests: [
      ['list(errors(parse(["GET /a 200", "", "POST /b 503", "GET /c 500"])))', '["/b", "/c"]'],
      ['list(parse(["GET /a 200", "   "]))', '[("GET", "/a", 200)]'],
      ['list(errors(parse([])))', '[]'],
      ['next(errors(parse(itertools.cycle(["GET /ok 200", "GET /x 500"]))))', '"/x"'],
    ],
  },
  {
    id: 'py-yield-from', group: 'Python internals', title: 'yield from: flatten', tag: 'part 2.2: yield from',
    prompt: `Write flatten(nested), a generator that yields the leaves of arbitrarily nested lists/tuples in order. Strings are leaves: don't split them into characters.

list(flatten([1, [2, [3, 4]], 5])) -> [1, 2, 3, 4, 5]`,
    insight: `yield from sub delegates to a sub-iterator: it re-yields everything, forwards send()/throw(), and evaluates to the sub-generator's return value.
Recursive generators are the natural use: "yield from flatten(child)".
Without it you'd write "for x in flatten(child): yield x", which works for plain iteration but not for send/throw.`,
    starter: py`
def flatten(nested):
    pass`,
    solution: py`
def flatten(nested):
    for item in nested:
        if isinstance(item, (list, tuple)):
            yield from flatten(item)
        else:
            yield item`,
    tests: [
      ['list(flatten([1, [2, [3, 4]], 5]))', '[1, 2, 3, 4, 5]'],
      ['list(flatten([]))', '[]'],
      ['list(flatten([[], [[]], ()]))', '[]'],
      ['list(flatten(["ab", ["cd", ("e",)]]))', '["ab", "cd", "e"]'],
      ['type(flatten([])).__name__', '"generator"'],
    ],
  },
  {
    id: 'py-contextmanager', group: 'Python internals', title: 'Context manager via a generator', tag: 'part 2.4 / 5.3',
    prompt: `Write tagged(log, name) with @contextmanager. On entry it appends "enter <name>" to log; on exit it appends "exit <name>", even when the body raises. The exception must still propagate.

with tagged(log, "a"):
    log.append("body")
# log == ["enter a", "body", "exit a"]`,
    insight: `@contextmanager turns a generator into a context manager: code before yield is __enter__, code after is __exit__, and the yielded value is what "as" binds.
An exception in the with-body is thrown INTO the generator at the yield, so the cleanup must sit in try/finally or it's skipped.
Class version: __enter__ / __exit__(exc_type, exc, tb); returning True from __exit__ swallows the exception.`,
    starter: py`
from contextlib import contextmanager

@contextmanager
def tagged(log, name):
    yield`,
    solution: py`
from contextlib import contextmanager

@contextmanager
def tagged(log, name):
    log.append(f"enter {name}")
    try:
        yield
    finally:                       # runs on normal exit AND when the body raises
        log.append(f"exit {name}")`,
    setup: py`
def _use(cm, boom=False):
    log = []
    try:
        with cm(log, "a"):
            log.append("body")
            if boom:
                raise KeyError("x")
    except KeyError:
        log.append("caught")
    return log`,
    tests: [
      ['_use(tagged)', '["enter a", "body", "exit a"]'],
      ['_use(tagged, boom=True)', '["enter a", "body", "exit a", "caught"]'],
    ],
  },
  {
    id: 'py-decorators', group: 'Python internals', title: 'Decorators: count_calls and retry(times)', tag: 'part 5.1: closures, functools.wraps',
    prompt: `Write two decorators:

@count_calls     -> the wrapped function gains a .calls attribute counting invocations.
                    Its __name__ and __doc__ must survive.

@retry(times)    -> call the function up to times attempts in total; return the first success,
                    re-raise the last exception if every attempt fails.`,
    insight: `A decorator is a function that takes a function and returns a replacement; @d above f means f = d(f).
A decorator WITH arguments is three levels: retry(times) returns the decorator, which returns the wrapper.
functools.wraps copies __name__, __doc__ and sets __wrapped__; forgetting it is the thing interviewers look for. Always pass *args, **kwargs through.`,
    starter: py`
import functools

def count_calls(fn):
    pass

def retry(times):
    pass`,
    solution: py`
import functools

def count_calls(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        wrapper.calls += 1
        return fn(*args, **kwargs)
    wrapper.calls = 0
    return wrapper

def retry(times):
    def decorator(fn):
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            for attempt in range(times):
                try:
                    return fn(*args, **kwargs)
                except Exception:
                    if attempt == times - 1:
                        raise
        return wrapper
    return decorator`,
    setup: py`
def _count(dec):
    @dec
    def add(a, b=0):
        "adds"
        return a + b
    add(1)
    add(2, b=3)
    return [add(2, b=3), add.calls, add.__name__, add.__doc__]

def _retry(factory, fail_times, times):
    state = {"n": 0}
    @factory(times)
    def flaky():
        state["n"] += 1
        if state["n"] <= fail_times:
            raise ValueError("no")
        return "ok"
    try:
        return [flaky(), state["n"], flaky.__name__]
    except ValueError:
        return ["raised", state["n"], flaky.__name__]`,
    tests: [
      ['_count(count_calls)', '[5, 3, "add", "adds"]'],
      ['_retry(retry, 2, 3)', '["ok", 3, "flaky"]'],
      ['_retry(retry, 5, 3)', '["raised", 3, "flaky"]'],
      ['_retry(retry, 0, 1)', '["ok", 1, "flaky"]'],
    ],
  },
  {
    id: 'py-gotchas', group: 'Python internals', title: 'Fix two classic bugs', tag: 'part 5.2 / 5.6: late binding, mutable defaults',
    prompt: `Both functions below are broken in the way interviewers love. Fix them.

make_multipliers(n) should return n functions where the i-th multiplies by i:
  [f(10) for f in make_multipliers(3)] -> [0, 10, 20]

append_to(item, bucket) should append to bucket, or to a NEW list when none is given:
  append_to(1) -> [1];  append_to(2) -> [2]`,
    insight: `Late binding: closures capture VARIABLES, not values. Every lambda looks up i when it's called, after the loop finished, so they all see the last value. Bind it now with a default argument (lambda x, i=i: …) or functools.partial.
Mutable default: default values are evaluated ONCE, at def time, and shared by every call. Use None as the sentinel and create the list inside.`,
    starter: py`
def make_multipliers(n):
    return [lambda x: i * x for i in range(n)]

def append_to(item, bucket=[]):
    bucket.append(item)
    return bucket`,
    solution: py`
def make_multipliers(n):
    return [lambda x, i=i: i * x for i in range(n)]    # default arg binds the current value

def append_to(item, bucket=None):
    if bucket is None:
        bucket = []                # a fresh list per call
    bucket.append(item)
    return bucket`,
    tests: [
      ['[f(10) for f in make_multipliers(3)]', '[0, 10, 20]'],
      ['[append_to(1), append_to(2)]', '[[1], [2]]'],
      ['append_to(3, [1, 2])', '[1, 2, 3]'],
      ['(lambda b: append_to(1, b) is b)([])', 'True'],
    ],
  },
  {
    id: 'py-property', group: 'Python internals', title: 'property and classmethod: Temperature', tag: 'part 3.3',
    prompt: `Write Temperature(celsius):
  .celsius          read/write property; setting below -273.15 raises ValueError (also from the constructor)
  .fahrenheit       read-only computed property (c * 9 / 5 + 32); assigning to it raises AttributeError
  .from_fahrenheit(f)   alternative constructor that also works for subclasses

Temperature(100).fahrenheit -> 212.0`,
    insight: `property makes a method look like an attribute, so you can add validation later without changing callers. A property with no setter is read-only (AttributeError for free).
classmethod receives the class: return cls(...) so a subclass gets an instance of itself. staticmethod is just a plain function in the class namespace.
Route the constructor through the property (self.celsius = …) so validation lives in one place.`,
    starter: py`
class Temperature:
    def __init__(self, celsius):
        pass`,
    solution: py`
class Temperature:
    def __init__(self, celsius):
        self.celsius = celsius                 # goes through the setter

    @property
    def celsius(self):
        return self._celsius

    @celsius.setter
    def celsius(self, value):
        if value < -273.15:
            raise ValueError("below absolute zero")
        self._celsius = value

    @property
    def fahrenheit(self):                      # no setter: read-only
        return self._celsius * 9 / 5 + 32

    @classmethod
    def from_fahrenheit(cls, f):
        return cls((f - 32) * 5 / 9)           # cls, not Temperature: subclasses work`,
    setup: py`
def _temp(T):
    class Sub(T):
        pass
    t = T(20)
    out = [type(Sub.from_fahrenheit(212)).__name__]
    for attr, bad in (("celsius", -300), ("fahrenheit", 1)):
        try:
            setattr(t, attr, bad)
            out.append("no error")
        except (ValueError, AttributeError) as e:
            out.append(type(e).__name__)
    try:
        T(-300)
        out.append("no error")
    except ValueError:
        out.append("ValueError")
    return out + [t.celsius]`,
    tests: [
      ['Temperature(100).fahrenheit', '212.0'],
      ['Temperature.from_fahrenheit(32).celsius', '0.0'],
      ['_temp(Temperature)', '["Sub", "ValueError", "AttributeError", "ValueError", 20]'],
    ],
  },
  {
    id: 'py-descriptor', group: 'Python internals', title: 'Descriptor: Positive', tag: 'part 3.4: what property is made of',
    prompt: `Write a descriptor Positive so that this works:

class Order:
    qty = Positive()
    price = Positive()

Assigning a value <= 0 raises ValueError. Each instance keeps its own values. Accessing it on the class (Order.qty) returns the descriptor itself.`,
    insight: `A descriptor is a class attribute whose object defines __get__ / __set__; attribute access on instances is routed through it. property, methods, classmethod and staticmethod are all descriptors.
__set_name__(owner, name) tells the descriptor which attribute it was assigned to, so it can store under a private name on the instance.
Storing the value on the descriptor itself is the bug: it's shared by every instance. __get__ gets instance=None for class access.`,
    starter: py`
class Positive:
    pass`,
    solution: py`
class Positive:
    def __set_name__(self, owner, name):
        self.private = "_" + name              # where the value lives on each instance

    def __get__(self, instance, owner=None):
        if instance is None:
            return self                        # accessed on the class
        return getattr(instance, self.private)

    def __set__(self, instance, value):
        if value <= 0:
            raise ValueError(f"{self.private[1:]} must be positive")
        setattr(instance, self.private, value)`,
    setup: py`
def _desc(D):
    class Order:
        qty = D()
        price = D()
        def __init__(self, qty, price):
            self.qty, self.price = qty, price
    a, b = Order(2, 5.0), Order(7, 1.5)
    out = [a.qty, a.price, b.qty, isinstance(Order.qty, D)]
    try:
        a.qty = 0
        out.append("no error")
    except ValueError:
        out.append("ValueError")
    return out + [a.qty]`,
    tests: [
      ['_desc(Positive)', '[2, 5.0, 7, True, "ValueError", 2]'],
    ],
  },
  {
    id: 'py-dunder', group: 'Python internals', title: 'Dunder methods: Vector', tag: 'part 3.5: feel built in',
    prompt: `Write Vector(x, y) that behaves like a built-in value:
  repr(Vector(1, 2))             -> "Vector(1, 2)"
  Vector(1, 2) + Vector(3, 4)    == Vector(4, 6)
  usable in a set / as a dict key (equal vectors hash equal)
  abs(Vector(3, 4))              -> 5.0
  bool(Vector(0, 0))             -> False
  x, y = Vector(1, 2)            (iterable)
  Vector(1, 2) == (1, 2)         -> False`,
    insight: `Defining __eq__ sets __hash__ to None, so the class becomes unhashable until you define __hash__ too. Hash must agree with equality: hash the same tuple you compare.
Return NotImplemented (not False, not raise) for foreign types so Python can try the other operand.
__repr__ is for developers and should look like the constructor call; __bool__ falls back to __len__ when missing. A frozen dataclass gives you most of this for free: say so.`,
    starter: py`
class Vector:
    def __init__(self, x, y):
        self.x, self.y = x, y`,
    solution: py`
import math

class Vector:
    def __init__(self, x, y):
        self.x, self.y = x, y

    def __repr__(self):
        return f"Vector({self.x!r}, {self.y!r})"

    def __iter__(self):
        yield self.x
        yield self.y

    def __eq__(self, other):
        if not isinstance(other, Vector):
            return NotImplemented
        return tuple(self) == tuple(other)

    def __hash__(self):
        return hash(tuple(self))               # must agree with __eq__

    def __add__(self, other):
        if not isinstance(other, Vector):
            return NotImplemented
        return Vector(self.x + other.x, self.y + other.y)

    def __abs__(self):
        return math.hypot(self.x, self.y)

    def __bool__(self):
        return bool(abs(self))`,
    tests: [
      ['repr(Vector(1, 2))', '"Vector(1, 2)"'],
      ['Vector(1, 2) + Vector(3, 4) == Vector(4, 6)', 'True'],
      ['len({Vector(1, 2), Vector(1, 2), Vector(2, 1)})', '2'],
      ['abs(Vector(3, 4))', '5.0'],
      ['bool(Vector(0, 0)), bool(Vector(0, 1))', '(False, True)'],
      ['tuple(Vector(1, 2))', '(1, 2)'],
      ['Vector(1, 2) == (1, 2)', 'False'],
    ],
  },
  {
    id: 'py-registry', group: 'Python internals', title: '__init_subclass__: plugin registry', tag: 'part 4.2: what to use before a metaclass',
    prompt: `Write a base class Plugin so that subclasses register themselves at definition time:

class Csv(Plugin, name="csv"): ...
class Json(Plugin, name="json"): ...

Plugin.registry        -> {"csv": Csv, "json": Json}
Plugin.create("json")  -> a Json instance`,
    insight: `__init_subclass__ runs on the base every time a subclass is defined, and receives the keyword arguments from the class statement. It covers the registry use case without a metaclass.
Reach for __init_subclass__ or a class decorator first; metaclasses don't compose (two bases with different metaclasses conflict).
Real metaclass users: ORMs, abc.ABCMeta, Enum, Pydantic.`,
    starter: py`
class Plugin:
    registry = {}`,
    solution: py`
class Plugin:
    registry = {}

    def __init_subclass__(cls, name, **kwargs):
        super().__init_subclass__(**kwargs)
        Plugin.registry[name] = cls

    @classmethod
    def create(cls, name):
        return cls.registry[name]()`,
    setup: py`
def _reg(Base):
    class A(Base, name="a"):
        pass
    class B(Base, name="b"):
        pass
    return [sorted(Base.registry), Base.registry["a"] is A, type(Base.create("b")) is B]`,
    tests: [
      ['_reg(Plugin)', '[["a", "b"], True, True]'],
    ],
  },
  {
    id: 'py-metaclass', group: 'Python internals', title: 'Metaclass: Singleton', tag: 'part 4: class creation',
    prompt: `Write a metaclass Singleton so that every class using it has exactly one instance:

class Config(metaclass=Singleton): ...
Config() is Config()   -> True

__init__ must run only once, and different classes get different instances.`,
    insight: `Classes are objects; their class is the metaclass (type by default). Calling Config() invokes type(Config).__call__, which normally runs __new__ then __init__.
Overriding __call__ on the metaclass intercepts instantiation of every class that uses it, so you can cache the instance.
Keep the cache keyed by class. In real code a module-level object is the Pythonic singleton: say that too.`,
    starter: py`
class Singleton(type):
    pass`,
    solution: py`
class Singleton(type):
    _instances = {}

    def __call__(cls, *args, **kwargs):            # runs when you write Config()
        if cls not in Singleton._instances:
            Singleton._instances[cls] = super().__call__(*args, **kwargs)
        return Singleton._instances[cls]`,
    setup: py`
def _single(M):
    class Config(metaclass=M):
        def __init__(self):
            self.n = 0
    class Other(metaclass=M):
        pass
    a = Config()
    a.n = 5
    b = Config()
    return [a is b, b.n, Other() is a, Other() is Other(), type(Config) is M]`,
    tests: [
      ['_single(Singleton)', '[True, 5, False, True, True]'],
    ],
  },
  {
    id: 'py-proxy', group: 'Python internals', title: '__getattr__: recording proxy', tag: 'part 5.5: __getattr__ vs __getattribute__',
    prompt: `Write Recorder(target). Any attribute that Recorder itself doesn't have is looked up on the target, and its name is appended to recorder.calls.

r = Recorder([3, 1, 2])
r.sort(); r.count(1)
r.calls  -> ["sort", "count"]
r.target -> [1, 2, 3]`,
    insight: `__getattr__ is the FALLBACK: it runs only when normal lookup fails, so r.calls and r.target never reach it. That's what makes a proxy this short.
__getattribute__ runs on EVERY access; touching self.anything inside it recurses forever unless you go through super().__getattribute__ / object.__getattribute__.
Gotcha: implicit dunder lookups (len(r), r[0]) bypass __getattr__ because they're looked up on the type.`,
    starter: py`
class Recorder:
    def __init__(self, target):
        self.target = target
        self.calls = []`,
    solution: py`
class Recorder:
    def __init__(self, target):
        self.target = target
        self.calls = []

    def __getattr__(self, name):               # only called when normal lookup fails
        self.calls.append(name)
        return getattr(self.target, name)`,
    setup: py`
def _proxy(P):
    p = P([3, 1, 2])
    p.sort()
    n = p.count(1)
    return [p.calls, n, p.target]`,
    tests: [
      ['_proxy(Recorder)', '[["sort", "count"], 1, [1, 2, 3]]'],
      ['Recorder("abc").upper()', '"ABC"'],
    ],
  },
];

// [deck, question, answer]
const CARDS = [
  // ───────────────────────── Pattern recognition (bfs_dfs_patterns_templates.pdf, part 2)
  ['patterns', 'What are the four checks to run before writing any code?',
    `1. Constraints -> the complexity budget.
2. Input shape -> candidate data structures.
3. Output shape -> candidate algorithm families.
4. Keywords in the prompt -> the pattern.
Each check narrows the candidates. Say them out loud: it's the signal of seniority.`],
  ['patterns', 'n ≤ 20. What does that tell you?',
    `Exponential is allowed (2ⁿ, n!): brute force, backtracking, bitmask DP, try all subsets or permutations.`],
  ['patterns', 'n is around 10³ - 10⁴. Budget and patterns?',
    `O(n²): 2-D DP, pairwise comparisons. (n ≤ ~500 allows O(n³): Floyd-Warshall, interval DP.)`],
  ['patterns', 'n is 10⁵ - 10⁶. Budget and patterns?',
    `O(n log n) or O(n): sorting, heaps, two pointers, sliding window, hash maps, 1-D DP, greedy, BFS/DFS.
Rule of thumb: ~10⁸ simple operations per second, so n² = 10¹⁰ is far too slow.
Line to say: "n is up to 10⁵, so I need n log n or better, which rules out the nested loop."`],
  ['patterns', 'n ≥ 10⁷, or the answer range is huge. Patterns?',
    `O(log n) or O(1): binary search on the answer, a math formula, bit tricks.`],
  ['patterns', 'Input is a 2-D grid. What do you reach for?',
    `BFS/DFS flood fill (islands), multi-source BFS (distances, "minutes until…"), DP for counting paths or min path sum.`],
  ['patterns', 'Input is intervals. What do you reach for?',
    `Sort by start, then sweep (merge). A min-heap of end times for "how many overlap at once" (meeting rooms).`],
  ['patterns', 'Input is a linked list. What do you reach for?',
    `Fast/slow pointers (cycle, middle), a dummy head (merging, deleting), reverse in place (prev / curr / next).`],
  ['patterns', 'Input is a string. Which pattern for: substrings / palindromes / brackets / prefixes / anagrams?',
    `Substrings -> sliding window.
Palindromes -> two pointers.
Brackets -> stack.
Prefixes -> trie.
Anagrams -> hash map (sorted or count key).`],
  ['patterns', 'Output is "all combinations / subsets / paths" (a list of lists).', `Backtracking: choose, recurse, un-choose. Expect small n.`],
  ['patterns', 'Output is a single optimum (max/min profit, cost, number of ways).', `DP, greedy or math. DP if choices interact; greedy only if you can give an exchange argument.`],
  ['patterns', 'Output is "the Kth something".', `Heap of size k (k small), quickselect (average O(n)), or binary search on the value.`],
  ['patterns', 'Output is an ordering (valid task order).', `Topological sort; sometimes a custom-key sort or a heap.`],
  ['patterns', 'Keywords: "substring", "subarray with a condition", "contains all", "max/min window".', `Sliding window. (If numbers can be negative and you need an exact sum: prefix sum + hash map instead.)`],
  ['patterns', 'Keywords: "next greater/smaller element", "previous warmer day", "largest rectangle".', `Monotonic stack of indices.`],
  ['patterns', 'Keywords: "connected components", "number of groups/provinces", "redundant connection".', `Union Find (or DFS/BFS when the whole graph is known up front).`],
  ['patterns', 'Keywords: "minimize the maximum", "minimum capacity/speed to finish in time", "first/last occurrence".', `Binary search, usually on the answer with a monotonic "is it feasible" predicate.`],
  ['patterns', 'Keywords: "K largest/smallest", "top K", "median", "schedule".', `Heap.`],
  ['patterns', 'Keywords: "number of ways", "can you reach", "longest/shortest subsequence", "optimal".', `Dynamic programming.`],
  ['patterns', '"Given n up to 10⁵ and an array of heights, return for each bar the number of bars until a taller one." Run the procedure.',
    `1. 10⁵ -> O(n) or O(n log n); no nested loop.
2. Unsorted array where order matters (can't sort).
3. Output: one number per element.
4. "Until a taller one" = next greater element -> monotonic stack.`],
  ['patterns', '"Some grid cells are on fire; each minute fire spreads to 4 neighbours. Minutes until everything burns, or -1?" Run the procedure.',
    `1. Up to 10⁶ cells -> linear in cells.
2. 2-D grid.
3. A single number of rounds.
4. "Spreads simultaneously", "minutes" -> multi-source BFS; answer = number of layers, -1 if a cell is never reached. It's Rotting Oranges.`],
  ['patterns', 'BFS or DFS? Decide in 10 seconds.',
    `BFS: shortest path in an unweighted graph, levels, "minimum number of steps/rounds", multi-source spreading.
DFS: explore everything (components, flood fill), paths/backtracking, tree problems where a node needs its children's answers, cycle detection, topological order.
Either works for plain reachability. In Python, use an explicit stack or BFS when the graph can be a long chain: recursion depth.`],
  ['patterns', 'In BFS, when do you mark a node as seen, and why?',
    `When you ENQUEUE it, not when you pop it. Otherwise the same node gets queued by several neighbours before it's processed: wasted work, and wrong counts in level-based problems.`],
  ['patterns', 'How do you turn plain BFS into level-by-level BFS?',
    `At the top of each round take size = len(queue) and pop exactly that many nodes; what remains is the next level. Needed for "minutes/rounds" and tree levels.`],
  ['patterns', 'What are the blanks in the BFS template?',
    `What a state is (cell, word, (r, c, keys-bitmask)); how to generate neighbours; what the goal test is. Everything else is the same every time.`],
  ['patterns', 'When is greedy safe?',
    `Only when an exchange argument holds: swapping any other choice for the greedy one never makes the result worse. Classics: interval scheduling (earliest end first), Jump Game (furthest reach), assigning cookies (sort both). If you can't argue it, use DP.`],

  // ───────────────────────── Python: say it out loud (python_internals_for_interviews.pdf)
  ['python', 'Iterable vs iterator.',
    `An iterable has __iter__ and gives you a fresh iterator. An iterator has __next__, holds the cursor, and raises StopIteration when done; its __iter__ returns itself.
for calls iter() once, then next() until StopIteration.
A list is an iterable, not an iterator: next([1, 2]) is a TypeError.`],
  ['python', 'What does this print?\n```\nm = map(str.upper, ["a", "b"])\nprint(list(m))\nprint(list(m))\n```',
    `['A', 'B'] then [].
map / filter / zip / generators / files are iterators: one pass only. The classic bug is looping over one twice.`],
  ['python', 'What is a generator, in one breath?',
    `An iterator you write as a function. Calling it returns a generator object without running the body; each next() runs to the next yield and pauses with its locals intact. Lazy, so it handles streams and infinite sequences in constant memory, and stages compose into pipelines.`],
  ['python', 'What do yield from, send, close and a generator\'s return do?',
    `yield from sub: delegates to a sub-iterator, forwarding send/throw, and evaluates to its return value.
send(v): resumes the generator and makes the paused yield expression evaluate to v.
close(): raises GeneratorExit at the paused yield so finally blocks run.
return x in a generator: ends it; x rides on StopIteration.value.`],
  ['python', 'How does attribute lookup work, and what is the MRO?',
    `obj.attr: data descriptors on the type -> the instance __dict__ -> non-data descriptors and class attributes along the MRO -> __getattr__ as a fallback.
The MRO is the linearised order of base classes (C3): children before parents, left to right, each class once. super() means "next class in the MRO of the instance", not "my parent", which is why cooperative multiple inheritance works.`],
  ['python', '__new__ vs __init__.',
    `__new__ creates and returns the instance (it's a static method taking the class); __init__ initialises the instance that already exists.
You override __new__ for immutable types (subclassing int, str, tuple), singletons and caching. If __new__ returns something that isn't an instance of the class, __init__ is skipped.`],
  ['python', 'property vs classmethod vs staticmethod.',
    `classmethod receives the class, so it's the tool for alternative constructors and works correctly in subclasses.
staticmethod is a plain function living in the class namespace.
property turns a method into an attribute so you can add validation later without changing callers.`],
  ['python', 'What is a descriptor?',
    `An object stored on a class that defines __get__ / __set__ / __delete__; attribute access on instances is routed through it. property, functions (that's how methods bind self), classmethod and staticmethod are descriptors.
Data descriptors (with __set__) win over the instance dict; non-data descriptors lose to it. __set_name__ tells it its attribute name.`],
  ['python', 'What happens to hashing when you define __eq__?',
    `Python sets __hash__ to None, so instances become unhashable until you define __hash__ too. Objects that compare equal must hash equal, and the hash must not change while the object is in a set or dict, so hash immutable fields only.`],
  ['python', 'When do you reach for a dataclass, and what are the gotchas?',
    `For classes that are mostly data: it writes __init__, __repr__, __eq__ for you. frozen=True makes it immutable and hashable; order=True adds comparisons; slots=True saves memory.
Gotchas: mutable defaults need field(default_factory=list); eq without frozen makes it unhashable; __post_init__ is where validation goes.`],
  ['python', 'ABCs vs Protocols.',
    `ABCs are nominal: you inherit to promise an interface and get an error at instantiation if you forgot an abstract method.
Protocols are structural: anything with the right methods matches, checked by the type checker. That fits duck typing and third-party classes you can't modify.`],
  ['python', 'What is a metaclass, and when would you use one?',
    `A metaclass customises class creation; type is the default one (classes are instances of type). I'd reach for __init_subclass__ or a class decorator first because they compose better; metaclasses conflict if two bases have different ones.
Real users: ORMs, abc.ABCMeta, Enum, Pydantic. Typical jobs: registries, enforcing a contract at definition time, rewriting the class namespace.`],
  ['python', 'What does this print, and why?\n```\nfs = [lambda: i for i in range(3)]\nprint([f() for f in fs])\n```',
    `[2, 2, 2].
Closures capture variables, not values. Each lambda looks up i when called, by which point the loop has finished. Bind it with a default argument (lambda i=i: i) or functools.partial.`],
  ['python', 'What does this print?\n```\ndef add(x, acc=[]):\n    acc.append(x)\n    return acc\n\nadd(1)\nprint(add(2))\n```',
    `[1, 2].
Defaults are evaluated once, when def runs, and shared between calls. Use acc=None and create the list inside the function.`],
  ['python', 'Explain decorators, including ones that take arguments.',
    `@d over f means f = d(f): a function that takes a function and returns a replacement, usually a closure wrapper(*args, **kwargs).
With arguments it's three levels: @retry(3) calls retry(3), which returns the real decorator.
Use functools.wraps so __name__, __doc__ and the signature survive. Stacked decorators apply bottom-up.`],
  ['python', 'How do context managers work?',
    `with calls __enter__ (its return value is bound by "as") and guarantees __exit__(exc_type, exc, tb) on the way out, exception or not. Returning True from __exit__ swallows the exception.
@contextmanager builds one from a generator: before yield is enter, after is exit, and the cleanup must be in try/finally.
ExitStack manages a dynamic number of them; suppress(...) ignores chosen exceptions.`],
  ['python', '__getattr__ vs __getattribute__.',
    `__getattr__ runs only when normal lookup fails: the hook for proxies and lazy attributes.
__getattribute__ runs on every access; using self.x inside it recurses forever unless you call super().__getattribute__.
Gotcha: implicit special-method lookups (len(x), x + y) go to the type and bypass both.`],
  ['python', '== vs is, and shallow vs deep copy.',
    `== compares values (__eq__); is compares identity. Use is only for None and other singletons; small-int and string interning make "is" look like it works until it doesn't.
Shallow copy (list(x), x[:], copy.copy) makes a new container holding the SAME inner objects; copy.deepcopy copies recursively.
[[0] * 3] * 3 is three references to one row.`],
  ['python', 'What does this print?\n```\ngrid = [[0] * 2] * 2\ngrid[0][0] = 1\nprint(grid)\n```',
    `[[1, 0], [1, 0]].
The outer * 2 copies the reference to the same inner list. Build grids with a comprehension: [[0] * cols for _ in range(rows)].`],
  ['python', 'GIL, threads vs processes vs asyncio: the one-paragraph answer.',
    `In CPython the GIL lets only one thread execute Python bytecode at a time. Threads still help for I/O-bound work because the GIL is released while waiting on I/O. CPU-bound work needs multiprocessing (separate interpreters, pickling costs) or native code that releases the GIL (NumPy). asyncio is single-threaded cooperative concurrency: great for many concurrent I/O waits, but one blocking call stalls the whole loop. (3.13 ships an optional free-threaded build without the GIL.)`],
  ['python', 'Strategy, Factory and Observer the Pythonic way.',
    `Functions are first-class, so most patterns shrink.
Strategy: pass a function (key=, a callable argument) instead of a class hierarchy.
Factory: a dict mapping names to classes or callables, or a classmethod alternative constructor.
Observer: a list of callbacks you call in a loop.
Say the pattern name, then show the short version.`],
  ['python', 'Why does a list work as a dict key... or not?',
    `It doesn't: dict keys and set members must be hashable, and mutable built-ins (list, dict, set) aren't. Use a tuple or frozenset. A tuple is hashable only if everything inside it is.`],

  // ───────────────────────── DDIA: general context (summary, not the book's text)
  ['ddia', 'The three goals the book opens with.',
    `Reliability: keeps working correctly when things go wrong (hardware faults, software bugs, human error). Tolerate faults so they don't become failures.
Scalability: you can describe the load (requests/s, read/write ratio, fan-out) and keep performance acceptable as it grows.
Maintainability: operable, simple, evolvable, because most of the cost of software is after launch.`],
  ['ddia', 'How should you talk about performance?',
    `Percentiles, not averages. p50 is the typical user; p95 / p99 / p999 are the tail, and tail latency matters because the slowest requests often belong to the most valuable users, and one page fans out to many backend calls (tail amplification).
Throughput for batch systems, response time for online systems. SLOs are stated in percentiles.`],
  ['ddia', 'Relational vs document vs graph data models.',
    `Document (JSON): good locality and schema flexibility when data is a self-contained tree and you load it whole; weak at joins and many-to-many.
Relational: joins, many-to-one and many-to-many, schema enforced on write.
Graph: when relationships are the data and anything can connect to anything.
"Schemaless" really means schema-on-read: the schema lives in application code.`],
  ['ddia', 'B-trees vs LSM-trees.',
    `B-tree: fixed-size pages updated in place, plus a write-ahead log for crash safety. Predictable reads; the default in most relational databases.
LSM-tree: writes go to an in-memory memtable and a log, flushed to immutable sorted files (SSTables) merged by background compaction. Higher write throughput and better compression; reads may check several files (Bloom filters help) and compaction can interfere with latency.
Rule of thumb: LSM for write-heavy, B-tree for read-heavy and predictable latency.`],
  ['ddia', 'OLTP vs OLAP, and why column stores exist.',
    `OLTP: many small transactions touching a few rows by key, user-facing. Row-oriented storage.
OLAP: a few huge analytic queries scanning millions of rows but only some columns. A data warehouse is a separate copy fed by ETL.
Column storage keeps each column together, so scans read only what they need and compress extremely well.`],
  ['ddia', 'Encoding and schema evolution: what must stay true?',
    `Old and new code run side by side during rolling upgrades, so you need backward compatibility (new code reads old data) and forward compatibility (old code reads new data).
Protobuf / Thrift / Avro manage this with field tags or schema resolution: add only optional fields or fields with defaults, never reuse a tag number. JSON works but has no enforced schema and is larger.`],
  ['ddia', 'The three replication topologies.',
    `Single-leader: all writes go to one node, followers replicate its log. Simple, no write conflicts; the leader is the bottleneck and failover is delicate.
Multi-leader: several nodes accept writes (multi-datacentre, offline clients). Needs conflict resolution.
Leaderless (Dynamo style): clients write to and read from several replicas; quorums with w + r > n so reads overlap the latest write; read repair and anti-entropy fix stale replicas.`],
  ['ddia', 'Synchronous vs asynchronous replication, and replication-lag anomalies.',
    `Sync: the write waits for the follower. Durable, but one slow follower blocks writes. Async: fast, but a leader crash can lose acknowledged writes. Semi-sync is the usual compromise.
Lag anomalies and their fixes: reading your own write (read-your-writes: read from the leader after writing), time going backwards (monotonic reads: stick a user to one replica), seeing an answer before its question (consistent prefix reads).`],
  ['ddia', 'How do you resolve write conflicts?',
    `Last-write-wins: simple, silently drops data, and depends on clocks you can't trust.
Version vectors detect concurrent writes so the application (or a CRDT) can merge them.
Best of all: avoid conflicts by routing all writes for a given record through one leader.`],
  ['ddia', 'Partitioning (sharding): the main choices.',
    `By key range: efficient range scans, but hot spots when keys are sequential (timestamps).
By hash of key: spreads load evenly, loses range queries.
Skew and hot keys (a celebrity) need special handling, like splitting the key.
Secondary indexes: local per partition (scatter-gather reads) or global (cheaper reads, updated asynchronously).
Rebalancing: don't use hash mod N, which moves almost everything; use a fixed number of partitions, or consistent hashing.`],
  ['ddia', 'ACID, honestly.',
    `Atomicity: all of a transaction's writes or none (abortability).
Consistency: your application's invariants hold; mostly the application's job.
Isolation: concurrent transactions don't step on each other; in practice it's a spectrum of levels.
Durability: committed data survives crashes (a WAL and/or replication).`],
  ['ddia', 'Isolation levels and the anomalies they allow.',
    `Read committed: no dirty reads or dirty writes. Still allows non-repeatable reads.
Snapshot isolation (MVCC, "repeatable read" in Postgres): each transaction sees a consistent snapshot; readers don't block writers. Still allows write skew and phantoms.
Serializable: as if run one at a time. Implemented by actual serial execution, two-phase locking, or serializable snapshot isolation (optimistic).
Lost update: two read-modify-write cycles clobber each other; fix with atomic operations, SELECT FOR UPDATE, or compare-and-set.
Write skew: two transactions read the same data, then write different rows, breaking an invariant (two doctors both going off call).`],
  ['ddia', 'Why are distributed systems hard?',
    `Partial failure: some parts are broken in ways you can't distinguish.
Networks: a timeout doesn't tell you whether the request was lost, the node died, or the reply was lost.
Clocks: wall clocks drift and jump; don't order events by timestamps across machines. Use monotonic clocks for durations and logical clocks for ordering.
Process pauses (GC, VM stalls): a node can believe it still holds a lease after it expired. Fix with fencing tokens: a monotonically increasing number the storage checks.`],
  ['ddia', 'Linearizability and CAP.',
    `Linearizable: the system behaves as if there were one copy of the data and every operation took effect atomically at some point between its start and end. Needed for locks, leader election and uniqueness constraints.
CAP, usefully stated: when the network partitions, you must choose between staying linearizable (refuse some requests) and staying available (serve possibly stale data). Without a partition you're trading consistency against latency instead.`],
  ['ddia', 'Consensus and two-phase commit.',
    `Consensus: several nodes agree on one value despite failures. It's equivalent to total order broadcast (a replicated log) and is what Raft, Paxos and ZooKeeper/etcd provide. It needs a majority quorum, so it tolerates fewer than half the nodes failing.
2PC: a coordinator asks every participant to prepare, then tells them to commit. If the coordinator dies after prepare, participants are stuck in doubt holding locks; it's atomic commit, not fault-tolerant consensus.`],
  ['ddia', 'Batch vs stream processing.',
    `Batch (MapReduce, Spark): bounded immutable input, derived output; a failed job is just re-run because inputs don't change.
Stream (Kafka + Flink): unbounded input processed as it arrives. A log-based broker keeps messages in an append-only partitioned log; consumers track offsets and can replay.
Hard parts of streams: event time vs processing time, windows and late events, and joins over time.`],
  ['ddia', '"Exactly-once" processing: what does it really mean?',
    `Delivery is at-least-once (retry until acknowledged) or at-most-once. "Exactly-once" is really effectively-once: at-least-once delivery plus idempotent operations or deduplication (idempotency keys), or atomically committing the output together with the consumer offset.
In an interview: say "at-least-once with idempotent consumers".`],
  ['ddia', 'Change data capture, event sourcing and derived data.',
    `One system of record; everything else (caches, search indexes, warehouses) is derived data you can rebuild.
CDC: stream the database's change log to consumers so they stay in sync without dual writes, which race and diverge.
Event sourcing: store immutable events as the source of truth and derive the current state by folding over them.
The unifying idea: the log is the truth, and tables are materialised views of it.`],
  ['ddia', 'A checklist for any system design answer.',
    `1. Requirements: functional, then scale (QPS, data size, read/write ratio) and latency/consistency targets.
2. API and data model.
3. High-level boxes: clients, load balancer, stateless services, storage, cache, queue.
4. Storage choice justified by access pattern; how you partition and replicate it.
5. Consistency: what must be strongly consistent, what can be eventual.
6. Bottlenecks and failure modes: hot keys, single points of failure, retries with idempotency, back-pressure.
7. Trade-offs you made and what you'd monitor.`],

  // ───────────────────────── SQL and Postgres (PREP)
  ['sql', 'What does a LEFT OUTER JOIN return?',
    `Every row of the left table, at least once. Matching right rows are joined on; a left row with no match gets NULLs for every right column. More rows than the left table only if a left row matches several right rows.`],
  ['sql', 'Hydrate transactions with users: LEFT or INNER, and what goes on the left?',
    `transactions LEFT JOIN users ON users.id = transactions.user_id. Transactions on the left because every one must survive; INNER silently drops orphans (deleted user, user_id NULL) and totals stop adding up.`],
  ['sql', 'Why does WHERE right.col = x break a LEFT JOIN?',
    `WHERE runs after the join. Unmatched rows have NULL in right.col, NULL = x is unknown, so they're filtered out: the LEFT JOIN becomes an INNER JOIN. Put conditions on the right table in ON (… AND t.status = 'completed').`],
  ['sql', 'How do you find users with no transactions?',
    `Anti-join: users LEFT JOIN transactions t ON t.user_id = u.id WHERE t.id IS NULL (test a NOT NULL column of the right table). Or NOT EXISTS (SELECT 1 …). Avoid NOT IN: one NULL in the subquery makes it return nothing.`],
  ['sql', 'COUNT(*) vs COUNT(t.id) after a LEFT JOIN?',
    `COUNT(*) counts the NULL-padded row, so a user with no transactions gets 1. COUNT(t.id) skips NULLs: 0. Same for SUM: SUM over only NULLs is NULL, so COALESCE(SUM(t.amount), 0).`],
  ['sql', 'Why does NULL never match in a join?',
    `NULL = anything (even NULL) is unknown, not true. So a row with user_id NULL matches no user, and a LEFT JOIN is the only way to keep it. Use IS NULL / IS NOT DISTINCT FROM to compare NULLs.`],
  ['sql', 'INNER, LEFT, RIGHT, FULL OUTER, CROSS: one line each.',
    `INNER: only matches. LEFT: all left + matches. RIGHT: all right + matches (rewrite as LEFT). FULL OUTER: all rows from both, NULLs on whichever side is missing. CROSS: every pair (n × m).`],
  ['sql', 'Latest row per group?',
    `ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC, id DESC) in a CTE, then LEFT JOIN … AND rn = 1 to keep groups with none. Postgres: DISTINCT ON (user_id), or LEFT JOIN LATERAL (… LIMIT 1) with an index on (user_id, created_at DESC).`],
  ['sql', 'WHERE vs HAVING?',
    `WHERE filters rows before grouping; HAVING filters groups after aggregation (HAVING SUM(amount) > 100). Aggregates can't appear in WHERE.`],
  ['sql', 'Postgres isolation levels in one breath?',
    `Read Committed (default): fresh snapshot per statement, lost updates possible in read-then-write code. Repeatable Read: one snapshot per transaction (snapshot isolation), concurrent update of the same row errors; write skew still possible. Serializable: SSI, aborts anomalies with 40001; retry.`],
  ['sql', 'Prevent a double spend on one account row?',
    `UPDATE accounts SET balance = balance - x WHERE id = $1 AND balance >= x and check rows affected, or SELECT … FOR UPDATE (lock rows in a fixed order to avoid deadlocks). Plus CHECK (balance >= 0) and an idempotency key UNIQUE for retries.`],
  ['sql', 'Transactional outbox: what problem, what fix?',
    `Dual write: committing to the DB and publishing to Kafka can't be atomic, so a crash loses or invents events. Write the event to an outbox table in the same transaction; a relay (or CDC on the WAL) publishes after commit. At-least-once, so consumers dedupe.`],
  ['sql', 'Read-your-writes with replicas?',
    `Replicas lag. After a write, read that user's data from the primary for a few seconds, or pass the commit LSN and wait until the replica's replay LSN reaches it. Pin a session to one replica for monotonic reads.`],
  ['sql', 'Offset vs keyset (cursor) pagination?',
    `OFFSET n scans and throws away n rows and shifts when rows are inserted. Keyset: WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT k with a matching index: constant cost, stable pages.`],
  ['sql', 'Why is ILIKE \'%x%\' slow and what fixes it?',
    `A leading wildcard can't use a B-tree, so it's a sequential scan. pg_trgm GIN index for substring/fuzzy; tsvector + GIN for full-text words with ranking. EXPLAIN ANALYZE should show a Bitmap Index Scan.`],

  // ───────────────────────── React Context and performance (PREP)
  ['react', 'When does a useContext consumer re-render?',
    `When the nearest Provider's value changes by Object.is: every consumer of that context, whatever field it reads. No selectors. Plus the normal case of its parent re-rendering.`],
  ['react', 'Why does value={{ a, b }} hurt?',
    `It's a new object every time the provider renders, so Object.is fails and every consumer re-renders even if a and b didn't change. useMemo the object; pass setState directly (it's stable).`],
  ['react', 'Does React.memo stop context re-renders?',
    `No. memo compares props; a context change schedules the consumer directly. Memo the children below the consumer instead, with stable props.`],
  ['react', 'Three ways to shrink context re-renders?',
    `Split contexts by update frequency (user/theme vs search query); split state from dispatch so writers never re-render; colocate fast-changing state and share a deferred or debounced copy.`],
  ['react', 'The children pattern and why it helps?',
    `<Provider>{children}</Provider> where children come from the parent: when the provider's state changes, those elements keep their identity and don't re-render; only actual consumers do.`],
  ['react', 'How do Redux / Zustand avoid the context problem?',
    `The store reference in context never changes. Components subscribe via useSelector / useSyncExternalStore with a selector and re-render only when their selected slice changes.`],
  ['react', 'When is Context the right tool?',
    `Low-frequency, app-wide values: theme, locale, auth user, a client instance. It's dependency injection, not a state manager. High-frequency shared state belongs in a store with selectors.`],
  ['react', 'useDeferredValue vs debounce?',
    `useDeferredValue renders expensive results at low, interruptible priority while the input stays urgent; no fixed delay. Debounce waits a fixed time; still right for network requests.`],
  ['react', 'How do you show a context re-render problem?',
    `React DevTools Profiler: record the interaction, check "why did this render?" (Context changed). Highlight updates. Measure in a production build.`],
];

// id -> [why it's worth knowing, code]. A second reference solution leaning on iterators, generators,
// itertools and friends. Verified against the same tests (needs Python 3.10+ for pairwise / bisect key).
const FANCY = {
  'group-anagrams': [`itertools.groupby only groups ADJACENT items, so sort by the same key first. That makes it O(n log n) on top of the key cost: the defaultdict version is better, but interviewers love asking why groupby "doesn't work" unsorted.`, py`
from itertools import groupby

def group_anagrams(words):
    key = lambda w: "".join(sorted(w))
    return [list(group) for _, group in groupby(sorted(words, key=key), key=key)]`],
  'top-k-frequent': [`Counter.most_common(k) is the whole problem; it uses heapq.nlargest internally, so it's still O(n log k).`, py`
from collections import Counter

def top_k_frequent(nums, k):
    return [value for value, _ in Counter(nums).most_common(k)]`],
  'merge-intervals': [`As a generator it holds only the interval being built, so it also works on a stream of intervals that arrive already sorted.`, py`
def merged(sorted_intervals):
    current = None
    for start, end in sorted_intervals:
        if current and start <= current[1]:
            current[1] = max(current[1], end)
        else:
            if current:
                yield current
            current = [start, end]
    if current:
        yield current

def merge(intervals):
    return list(merged(sorted(intervals)))`],
  'number-of-islands': [`itertools.product replaces the nested loops, and sum() over booleans does the counting: sink() returns True exactly once per island.`, py`
from itertools import product

def num_islands(grid):
    def sink(r, c):
        if grid[r][c] != "1":
            return False
        stack = [(r, c)]
        while stack:
            r, c = stack.pop()
            if 0 <= r < len(grid) and 0 <= c < len(grid[0]) and grid[r][c] == "1":
                grid[r][c] = "0"
                stack += (r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)
        return True

    return sum(sink(r, c) for r, c in product(range(len(grid)), range(len(grid[0])))) if grid else 0`],
  'course-schedule': [`The standard library has topological sort: graphlib.TopologicalSorter (3.9+). Write Kahn's by hand in the interview, then mention this exists.`, py`
from graphlib import CycleError, TopologicalSorter

def can_finish(n, prerequisites):
    sorter = TopologicalSorter()
    for course, pre in prerequisites:
        sorter.add(course, pre)            # add(node, *predecessors)
    try:
        sorter.prepare()                   # raises if there is a cycle
        return True
    except CycleError:
        return False`],
  'product-except-self': [`itertools.accumulate with operator.mul builds running products lazily; initial=1 shifts them so position i holds the product of everything before i.`, py`
from itertools import accumulate
from operator import mul

def product_except_self(nums):
    prefix = accumulate(nums[:-1], mul, initial=1)
    suffix = list(accumulate(reversed(nums[1:]), mul, initial=1))[::-1]
    return [p * s for p, s in zip(prefix, suffix)]`],
  'merge-k-lists': [`heapq.merge is a lazy k-way merge over any sorted iterables. Wrap each linked list in a generator and it does the heap work for you.`, py`
import heapq

def nodes(node):
    while node:
        nxt = node.next                    # read before the consumer relinks the node
        yield node
        node = nxt

def merge_k_lists(lists):
    dummy = tail = ListNode()
    for node in heapq.merge(*map(nodes, lists), key=lambda n: n.val):
        tail.next = node
        tail = node
    tail.next = None
    return dummy.next`],
  'lru-cache': [`OrderedDict is a hash map + doubly linked list already: move_to_end and popitem(last=False) are both O(1). Offer this first, then write the linked list if they want the internals.`, py`
from collections import OrderedDict

class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.data = OrderedDict()

    def get(self, key):
        if key not in self.data:
            return -1
        self.data.move_to_end(key)             # most recently used goes last
        return self.data[key]

    def put(self, key, value):
        self.data[key] = value
        self.data.move_to_end(key)
        if len(self.data) > self.capacity:
            self.data.popitem(last=False)      # evict the oldest`],
  'meeting-rooms-ii': [`Sweep line in three lines: turn intervals into +1 / -1 events with chain, sort, and take the max of the running total from accumulate. An end at time t sorts before a start at t because -1 < 1.`, py`
from itertools import accumulate, chain

def min_rooms(intervals):
    events = sorted(chain.from_iterable(((start, 1), (end, -1)) for start, end in intervals))
    return max(accumulate(delta for _, delta in events), default=0)`],
  'subarray-sum-k': [`accumulate(nums) is the stream of prefix sums; Counter returns 0 for a missing key without inserting it.`, py`
from collections import Counter
from itertools import accumulate

def subarray_sum(nums, k):
    seen = Counter({0: 1})
    count = 0
    for prefix in accumulate(nums):
        count += seen[prefix - k]
        seen[prefix] += 1
    return count`],
  'min-remove-parens': [`One small generator, used twice: forward it drops unmatched ")", and run over the reversed result with the roles swapped it drops unmatched "(". This is also the O(1)-extra-state follow-up.`, py`
def drop_unmatched(chars, opener, closer):
    depth = 0
    for ch in chars:
        if ch == opener:
            depth += 1
        elif ch == closer:
            if depth == 0:
                continue                   # nothing to close: skip it
            depth -= 1
        yield ch

def min_remove_to_make_valid(s):
    forward = list(drop_unmatched(s, "(", ")"))
    backward = drop_unmatched(reversed(forward), ")", "(")
    return "".join(reversed(list(backward)))`],
  'trapping-rain-water': [`accumulate(height, max) is the running maximum. This is the prefix-max / suffix-max solution (O(n) space) that the two-pointer version optimises.`, py`
from itertools import accumulate

def trap(height):
    left = accumulate(height, max)
    right = reversed(list(accumulate(reversed(height), max)))
    return sum(min(l, r) - h for l, r, h in zip(left, right, height))`],
  'alien-dictionary': [`pairwise gives adjacent words, zip + next(generator, default) finds the first differing letters, and graphlib does the ordering and the cycle detection.`, py`
from graphlib import CycleError, TopologicalSorter
from itertools import chain, pairwise

def alien_order(words):
    sorter = TopologicalSorter()
    for letter in chain.from_iterable(words):
        sorter.add(letter)                     # letters with no constraints still count
    for a, b in pairwise(words):
        diff = next(((x, y) for x, y in zip(a, b) if x != y), None)
        if diff:
            sorter.add(diff[1], diff[0])       # diff[0] comes before diff[1]
        elif len(a) > len(b):
            return ""
    try:
        return "".join(sorter.static_order())
    except CycleError:
        return ""`],
  'word-break': [`Top-down DP is plain recursion plus functools.cache. any() over a generator short-circuits on the first split that works.`, py`
from functools import cache

def word_break(s, words):
    words = frozenset(words)

    @cache
    def can_split(i):                          # can s[i:] be segmented?
        return i == len(s) or any(s[i:j] in words and can_split(j) for j in range(i + 1, len(s) + 1))

    return can_split(0)`],
  'grid-shortest-path': [`Write BFS once as a generator that lazily yields (state, distance) in order. The problem then shrinks to "what are the neighbours" plus next(..., default), which stops the search at the first hit.`, py`
from collections import deque

def bfs(starts, neighbours):
    seen = set(starts)
    queue = deque((s, 0) for s in seen)
    while queue:
        state, dist = queue.popleft()
        yield state, dist
        for nxt in neighbours(state):
            if nxt not in seen:
                seen.add(nxt)
                queue.append((nxt, dist + 1))

def shortest_path(grid):
    rows, cols = len(grid), len(grid[0])

    def open_neighbours(cell):
        r, c = cell
        for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= nr < rows and 0 <= nc < cols and not grid[nr][nc]:
                yield nr, nc

    if grid[0][0]:
        return -1
    goal = (rows - 1, cols - 1)
    return next((dist for cell, dist in bfs([(0, 0)], open_neighbours) if cell == goal), -1)`],
  'rotting-oranges': [`The same BFS generator with many sources. The answer is the largest distance it yields, and comparing how many cells it reached with the number of oranges tells you whether any stayed fresh.`, py`
from collections import deque
from itertools import product

def bfs(starts, neighbours):
    seen = set(starts)
    queue = deque((s, 0) for s in seen)
    while queue:
        state, dist = queue.popleft()
        yield state, dist
        for nxt in neighbours(state):
            if nxt not in seen:
                seen.add(nxt)
                queue.append((nxt, dist + 1))

def rotting_oranges(grid):
    rows, cols = len(grid), len(grid[0])
    cells = list(product(range(rows), range(cols)))

    def fresh_neighbours(cell):
        r, c = cell
        for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == 1:
                yield nr, nc

    rotten = [(r, c) for r, c in cells if grid[r][c] == 2]
    oranges = sum(grid[r][c] != 0 for r, c in cells)
    minutes = [dist for _, dist in bfs(rotten, fresh_neighbours)]
    return max(minutes, default=0) if len(minutes) == oranges else -1`],
  'word-ladder': [`Same BFS generator; only the neighbour generator changes. product(range(len(word)), ascii_lowercase) enumerates every (position, letter) replacement.`, py`
from collections import deque
from itertools import product
from string import ascii_lowercase

def bfs(starts, neighbours):
    seen = set(starts)
    queue = deque((s, 0) for s in seen)
    while queue:
        state, dist = queue.popleft()
        yield state, dist
        for nxt in neighbours(state):
            if nxt not in seen:
                seen.add(nxt)
                queue.append((nxt, dist + 1))

def ladder_length(begin, end, words):
    words = set(words)

    def one_letter_away(word):
        for i, ch in product(range(len(word)), ascii_lowercase):
            candidate = word[:i] + ch + word[i + 1:]
            if candidate in words:
                yield candidate

    return next((dist + 1 for word, dist in bfs([begin], one_letter_away) if word == end), 0)`],
  'open-the-lock': [`Same BFS generator again: once it's in your fingers, an implicit-graph problem is just its neighbour function.`, py`
from collections import deque
from itertools import product

def bfs(starts, neighbours):
    seen = set(starts)
    queue = deque((s, 0) for s in seen)
    while queue:
        state, dist = queue.popleft()
        yield state, dist
        for nxt in neighbours(state):
            if nxt not in seen:
                seen.add(nxt)
                queue.append((nxt, dist + 1))

def open_lock(deadends, target):
    dead = set(deadends)

    def turns(state):
        for i, step in product(range(4), (1, -1)):
            nxt = state[:i] + str((int(state[i]) + step) % 10) + state[i + 1:]
            if nxt not in dead:
                yield nxt

    if "0000" in dead:
        return -1
    return next((dist for state, dist in bfs(["0000"], turns) if state == target), -1)`],
  'tree-traversals': [`Recursive generators with yield from: lazy, no intermediate lists, and the three orders differ only in where the node's own yield sits.`, py`
def walk_pre(node):
    if node:
        yield node.val
        yield from walk_pre(node.left)
        yield from walk_pre(node.right)

def walk_in(node):
    if node:
        yield from walk_in(node.left)
        yield node.val
        yield from walk_in(node.right)

def walk_post(node):
    if node:
        yield from walk_post(node.left)
        yield from walk_post(node.right)
        yield node.val

def preorder(root):
    return list(walk_pre(root))

def inorder(root):
    return list(walk_in(root))

def postorder(root):
    return list(walk_post(root))`],
  'level-order': [`A generator of levels: each level is built from the previous one with a nested comprehension, no queue or size counter needed.`, py`
def levels(root):
    level = [root] if root else []
    while level:
        yield [node.val for node in level]
        level = [child for node in level for child in (node.left, node.right) if child]

def level_order(root):
    return list(levels(root))`],
  'validate-bst': [`A BST is valid exactly when its in-order walk is strictly increasing. A lazy in-order generator + pairwise + all() stops at the first violation.`, py`
from itertools import pairwise

def walk_in(node):
    if node:
        yield from walk_in(node.left)
        yield node.val
        yield from walk_in(node.right)

def is_valid_bst(root):
    return all(a < b for a, b in pairwise(walk_in(root)))`],
  'koko-bananas': [`bisect can binary-search the ANSWER: range(1, max + 1) is a lazy indexable sequence, and key= (3.10+) maps each speed to "fast enough?", which goes False…False, True…True.`, py`
from bisect import bisect_left

def min_eating_speed(piles, h):
    def fast_enough(speed):
        return sum(-(-p // speed) for p in piles) <= h     # -(-a // b) is ceil division

    speeds = range(1, max(piles) + 1)
    return speeds[bisect_left(speeds, True, key=fast_enough)]`],
  'subsets': [`itertools.combinations for every size r. chain.from_iterable(combinations(nums, r) for r in …) is the classic "powerset" recipe from the itertools docs.`, py`
from itertools import chain, combinations

def subsets(nums):
    powerset = chain.from_iterable(combinations(nums, r) for r in range(len(nums) + 1))
    return [list(subset) for subset in powerset]`],
  'combination-sum': [`Backtracking as a recursive generator: no shared path list to push and pop, and the caller can stop after the first few results.`, py`
def combos(candidates, target, start=0):
    if target == 0:
        yield []
        return
    for i in range(start, len(candidates)):
        if candidates[i] <= target:
            for rest in combos(candidates, target - candidates[i], i):
                yield [candidates[i], *rest]

def combination_sum(candidates, target):
    return list(combos(candidates, target))`],
  'min-cost-stairs': [`The two rolling DP variables are a fold: functools.reduce carries the (two below, one below) pair across the costs.`, py`
from functools import reduce

def min_cost_climbing_stairs(cost):
    return min(reduce(lambda prev, c: (prev[1], c + min(prev)), cost, (0, 0)))`],
  'jump-game': [`accumulate(..., max, initial=0) is the furthest index reachable BEFORE each position; all() stops at the first index you can't stand on.`, py`
from itertools import accumulate

def can_jump(nums):
    reach = accumulate((i + jump for i, jump in enumerate(nums)), max, initial=0)
    return all(i <= furthest for i, furthest in zip(range(len(nums)), reach))`],
  'course-order': [`graphlib again: static_order() is a generator of nodes in dependency order and raises CycleError when there's no valid order.`, py`
from graphlib import CycleError, TopologicalSorter

def find_order(n, prerequisites):
    sorter = TopologicalSorter({course: () for course in range(n)})
    for course, pre in prerequisites:
        sorter.add(course, pre)
    try:
        return list(sorter.static_order())
    except CycleError:
        return []`],
  'lower-bound': [`What you'd write outside an interview. Know the family: bisect_left (first >= target), bisect_right (first > target), insort, and key= since 3.10.`, py`
from bisect import bisect_left

def lower_bound(nums, target):
    return bisect_left(nums, target)`],
  'kth-largest': [`heapq.nlargest keeps a heap of size k for you: O(n log k).`, py`
import heapq

def kth_largest(nums, k):
    return heapq.nlargest(k, nums)[-1]`],
  'house-robber': [`Same fold as Min Cost Climbing Stairs: reduce carries (best without the previous house, best so far).`, py`
from functools import reduce

def rob(nums):
    return reduce(lambda best, x: (best[1], max(best[1], best[0] + x)), nums, (0, 0))[1]`],
  'py-iterator': [`Make __iter__ a generator function: each call returns a fresh generator object, which is the iterator. No second class.`, py`
class Countdown:
    def __init__(self, start):
        self.start = start

    def __iter__(self):
        yield from range(self.start, 0, -1)`],
  'py-pipeline': [`Stages as generator expressions: same laziness, no def/yield ceremony. Nothing runs until something iterates the result.`, py`
def parse(lines):
    fields = (line.split() for line in lines if line.strip())
    return ((method, path, int(status)) for method, path, status in fields)

def errors(records):
    return (path for _method, path, status in records if status >= 500)`],
  'py-contextmanager': [`The class form of the same thing. __exit__ runs whether or not the body raised; returning a falsy value lets the exception propagate.`, py`
class tagged:
    def __init__(self, log, name):
        self.log, self.name = log, name

    def __enter__(self):
        self.log.append(f"enter {self.name}")
        return self

    def __exit__(self, exc_type, exc, tb):
        self.log.append(f"exit {self.name}")
        return False                           # don't swallow the exception`],
  'py-gotchas': [`functools.partial binds the value now, so there's no closure to go stale; operator.mul replaces the lambda. "or" is NOT a safe None check for the bucket: an empty list passed in is falsy too.`, py`
from functools import partial
from operator import mul

def make_multipliers(n):
    return [partial(mul, i) for i in range(n)]

def append_to(item, bucket=None):
    bucket = [] if bucket is None else bucket
    bucket.append(item)
    return bucket`],
};
