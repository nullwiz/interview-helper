// Guided lessons for index.html: a voice walks through runnable code while the lines it is talking about light up.
//
// A lesson is chapters; a chapter is narration (`say`) plus either `code` (Python, run in Pyodide) or `cards`.
// Narration markup:
//   {shown|spoken}   show one thing, say another (names a voice would mangle)
//   `code`           shown as inline code, spoken as plain words
// A sentence can be { t: "...", hl: "snippet" } or hl: ["from", "to"]: while it is spoken, the code lines
// containing those snippets light up (for a cards chapter, hl is the card's key).
// `prelude` is Python that runs before every chapter of the lesson (tables, helpers); the page shows it folded.
// `blurb` is the paragraph on the lesson's start screen.
// `for` ties a lesson to an existing design ('d/id') or problem ('p/id'): that page links here, and its text
// is given to Claude as background when you ask a question. `practice` lists what to do next.
//
// The voice is pre-rendered: after editing any `say`, run tools/narrate.py (see its header) to rebuild
// audio/guided and guided-audio.js. Until then the page falls back to the browser's own voice for that chapter.
// `node verify.mjs` runs every chapter's code and checks every highlight anchor.

const SQL_TABLES = py`
import sqlite3

db = sqlite3.connect(":memory:")
db.row_factory = sqlite3.Row
db.executescript("""
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL);
CREATE TABLE transactions (id INTEGER PRIMARY KEY, user_id INTEGER, amount REAL NOT NULL,
                           status TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE refunds (id INTEGER PRIMARY KEY, transaction_id INTEGER NOT NULL, amount REAL NOT NULL);

INSERT INTO users VALUES (1, 'Ana', 'ana@x.io'), (2, 'Ben', 'ben@x.io'), (3, 'Cy', 'cy@x.io');
INSERT INTO transactions VALUES                    -- user 9 does not exist; one row has no user at all
  (10, 1, 25.0, 'completed', '2026-01-01'), (11, 2, 40.0, 'pending',   '2026-01-02'),
  (12, 1, 15.5, 'completed', '2026-01-03'), (13, 9, 99.0, 'completed', '2026-01-04'),
  (14, 2, 10.0, 'failed',    '2026-01-05'), (15, NULL, 5.0, 'completed', '2026-01-06');
INSERT INTO refunds VALUES (1, 10, 5.0), (2, 10, 3.0), (3, 12, 2.0);
""")

def fetch(sql, *args):
    """Run a query and return its rows as plain dicts."""
    return [dict(r) for r in db.execute(sql, args)]

def show(sql, *args, title=None):
    """Run a query and print the result as a small table."""
    cur = db.execute(sql, args)
    cols = [c[0] for c in cur.description]
    rows = [["NULL" if v is None else str(v) for v in r] for r in cur]
    widths = [max([len(c)] + [len(r[i]) for r in rows]) for i, c in enumerate(cols)]
    if title:
        print("-- " + title)
    print("  ".join(c.ljust(w) for c, w in zip(cols, widths)))
    for r in rows:
        print("  ".join(v.ljust(w) for v, w in zip(r, widths)))
    print(f"({len(rows)} row{'' if len(rows) == 1 else 's'})")
    print()
`;

const USERS_API = py`
class UsersAPI:
    """Stands in for the users service that another team owns. It counts round trips."""
    ROWS = {1: {"id": 1, "name": "Ana", "email": "ana@x.io"},
            2: {"id": 2, "name": "Ben", "email": "ben@x.io"},
            3: {"id": 3, "name": "Cy", "email": "cy@x.io"}}

    def __init__(self, ms_per_call=8, down=False):
        self.calls, self.ms_per_call, self.down = 0, ms_per_call, down

    def _round_trip(self):
        self.calls += 1
        if self.down:
            raise TimeoutError("users service timed out")

    def get(self, user_id):
        self._round_trip()
        return self.ROWS.get(user_id)

    def get_many(self, ids):
        self._round_trip()
        return [self.ROWS[i] for i in sorted(ids) if i in self.ROWS]
`;

const GUIDED = [
  // ───────────────────────────────────────────────────────────── the existing worked example, out loud
  {
    id: 'tx-api', for: 'd/tx-api', group: 'Asked by name', minutes: 7,
    title: 'Hydrate transactions with users',
    tag: 'N+1, LEFT JOIN, cursor, app-side hash join',
    blurb: "The question you were told to expect: return a page of transactions with each one's user attached. Six small runnable steps, from the version that makes one call per row to the one you can defend: a LEFT JOIN, the right index, a cursor, and what to do when users live in another service.",
    practice: ['p/hydrate-tx', 'p/sql-left-join', 'p/tx-store'],
    prelude: SQL_TABLES + '\n' + USERS_API,
    chapters: [
      {
        tab: 'The N+1', title: 'The version you must not write',
        say: [
          "This is the question you were told to expect. Return a page of transactions, and attach each one's user: their name and their email.",
          { t: "Here is the version that comes to mind first. One query for the page, and then one call to the users service for every row.", hl: ["for r in rows", "page.append"] },
          "It works. It is also exactly what the interviewer is waiting to see if you notice.",
          { t: "Look at the output. Six rows cost six round trips. A real page of fifty costs fifty.", hl: "calls to the users service" },
          "At eight milliseconds a call, that is four hundred milliseconds of waiting, and the whole page has a budget of two hundred.",
          "This shape has a name: the {N+1|N plus one} problem. One query, plus N more. Say the name out loud, and say that you are going to remove it.",
          "Noticing this is most of what the question tests. The rest of this walkthrough is how you fix it.",
        ],
        code: py`
users_api = UsersAPI()
rows = fetch("SELECT * FROM transactions ORDER BY created_at DESC LIMIT 50")

page = []
for r in rows:
    user = users_api.get(r["user_id"])    # one round trip per row
    page.append({**r, "user": user})

print(f"{len(rows)} rows -> {users_api.calls} calls to the users service")
print(f"at {users_api.ms_per_call} ms each, that is {users_api.calls * users_api.ms_per_call} ms of waiting")
print(f"a real page of 50 rows: {50 * users_api.ms_per_call} ms, against a 200 ms budget")
`,
      },
      {
        tab: 'LEFT JOIN', title: 'One database: it is a LEFT JOIN',
        say: [
          "Start in the easy world, where users and transactions live in one database. Then hydrating is a single join.",
          { t: "A left join, not an inner join. That one word is the point of the exercise.", hl: "LEFT JOIN users" },
          "Compare the two results underneath. The left join returns all six transactions. Two have no name: user nine was deleted, and one transaction never had a user.",
          { t: "The inner join returns four. Nothing failed. It just quietly dropped the money.", hl: "INNER JOIN users" },
          { t: "The last two queries show the damage. The ledger total is one hundred ninety four dollars and fifty cents. Through the inner join, it is ninety dollars and fifty cents.", hl: ["ledger_total", "inner_join_total"] },
          "A ledger view that silently loses rows is a correctness bug, not a cosmetic one. Say that sentence in the interview.",
          { t: "One more detail. The sort is created at, then id. The id is a tie break, and it matters two chapters from now.", hl: "ORDER BY t.created_at DESC, t.id DESC" },
        ],
        code: py`
show("""
SELECT t.id, t.amount, u.name, u.email
FROM transactions t
LEFT JOIN users u ON u.id = t.user_id
ORDER BY t.created_at DESC, t.id DESC
""", title="LEFT JOIN: every transaction survives")

show("""
SELECT t.id, t.amount, u.name, u.email
FROM transactions t
INNER JOIN users u ON u.id = t.user_id
ORDER BY t.created_at DESC, t.id DESC
""", title="INNER JOIN: two transactions are gone")

show("SELECT SUM(amount) AS ledger_total FROM transactions")
show("""
SELECT SUM(t.amount) AS inner_join_total
FROM transactions t INNER JOIN users u ON u.id = t.user_id
""")
`,
      },
      {
        tab: 'The index', title: 'The index that makes the page fast',
        say: [
          "Now make that page fast. The query filters by user, sorts newest first, and stops at fifty.",
          { t: "Ask the database how it plans to run it. Before the index, it scans the whole table, and then builds a temporary structure just to sort.", hl: "plan(\"before" },
          { t: "This is the index. User id first, because that is the filter. Then created at and id, in the same order as the sort.", hl: "CREATE INDEX" },
          { t: "Afterwards, the plan is a single search on that index. The rows come out already ordered, so the database reads fifty and stops. There is no sort step at all.", hl: "plan(\"after" },
          "This runs on {SQLite|S Q lite}, so the wording is its own. In Postgres you would run explain, and look for an index scan in place of a sequential scan plus a sort.",
          "In the interview, say it in one line: one index serves the filter, the sort, and the tie break.",
        ],
        code: py`
QUERY = """
SELECT id, amount, created_at FROM transactions
WHERE user_id = 1
ORDER BY created_at DESC, id DESC
LIMIT 50
"""

def plan(label):
    print(label)
    for step in db.execute("EXPLAIN QUERY PLAN " + QUERY):
        print("   ", step["detail"])

plan("before: no index")
db.execute("CREATE INDEX tx_user_recent ON transactions (user_id, created_at DESC, id DESC)")
plan("after: one index for the filter, the sort and the tie-break")
`,
      },
      {
        tab: 'Cursor', title: 'Cursor pagination, not OFFSET',
        say: [
          "Pages. The obvious way is limit and offset. It has two problems, and this demo shows the worse one.",
          { t: "Read page one. Two rows, newest first: fifteen and fourteen.", hl: "page1 = fetch" },
          { t: "Now a new transaction arrives, while the user is still reading.", hl: "INSERT INTO transactions" },
          { t: "Page two by offset skips two rows from the top. But the top has moved, so transaction fourteen comes back a second time.", hl: "page 2 by OFFSET" },
          { t: "The cursor version does not count from the top. It says: give me the rows that sort after the last one I handed out.", hl: "WHERE (created_at, id) < (?, ?)" },
          "That comparison on a pair of columns is a single seek on the index from the last chapter. Offset ten thousand would read ten thousand rows and throw them away.",
          "The id is in the pair because created at is not unique. Two transactions in the same millisecond would otherwise be skipped or repeated.",
          "Hand the cursor to clients as an opaque string, base sixty four of the pair, so you can change the scheme later without breaking anyone.",
        ],
        code: py`
PAGE = 2
by_offset = "SELECT id, created_at FROM transactions ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?"
by_cursor = """
SELECT id, created_at FROM transactions
WHERE (created_at, id) < (?, ?)
ORDER BY created_at DESC, id DESC
LIMIT ?
"""

page1 = fetch(by_offset, PAGE, 0)
print("page 1:          ", [r["id"] for r in page1])
last = page1[-1]                                   # the cursor is the last row we handed out

db.execute("INSERT INTO transactions VALUES (16, 3, 70.0, 'completed', '2026-01-07')")
print("... a new transaction arrives while the user reads page 1")

print("page 2 by OFFSET:", [r["id"] for r in fetch(by_offset, PAGE, PAGE)], " <- 14 again")
print("page 2 by cursor:", [r["id"] for r in fetch(by_cursor, last["created_at"], last["id"], PAGE)])
`,
      },
      {
        tab: 'Hash join', title: 'Users live in another service: join it yourself',
        say: [
          "Now the real constraint. Users live in another team's service. You cannot join across it.",
          "So you do the join yourself, in three moves.",
          { t: "One. Fetch the page from your own database. One query.", hl: "rows = fetch" },
          { t: "Two. Collect the distinct user ids on that page, and ask the users service for all of them in a single call.", hl: ["ids = {", "users = users_api.get_many"] },
          { t: "Three. Build a dictionary by id, and probe it once for each row.", hl: ["by_id = {", "page = ["] },
          "That is a hash join, done in the application. Build a table from the small side, probe it from the big side. Linear work, in place of one round trip per row.",
          { t: "And look at dot get. With square brackets, a missing user raises an error. With get, a missing user becomes none, and the transaction still ships. That is the whole left join, in one method call.", hl: "by_id.get" },
          "The output shows six rows, and one call.",
        ],
        code: py`
users_api = UsersAPI()
rows = fetch("SELECT * FROM transactions ORDER BY created_at DESC, id DESC LIMIT 50")   # one query

ids = {r["user_id"] for r in rows if r["user_id"] is not None}    # distinct: 50 rows may be 3 users
users = users_api.get_many(ids)                                   # ONE call, not 50
by_id = {u["id"]: u for u in users}

page = [{**r, "user": by_id.get(r["user_id"])} for r in rows]

for t in page:
    print(t["id"], t["amount"], t["user"] and t["user"]["name"])
print(f"\n{len(rows)} rows -> {users_api.calls} call to the users service")
`,
      },
      {
        tab: 'Degrade', title: 'When the users service is down',
        say: [
          "The last thing they will ask: the users service is slow, or down. What do you return?",
          { t: "You return the page anyway. The money is in your database, and it is correct. The name is decoration, so degrade the decoration.", hl: ["except TimeoutError", "by_id, partial"] },
          { t: "The response says which part is missing, so the client can show a placeholder and try again.", hl: "\"partial\": partial" },
          "In production, put a tight timeout on that call, around fifty milliseconds, and a circuit breaker, so a sick dependency cannot take your read path down with it.",
          "Then the two cheap wins. Cache users, because names change rarely and a stale name is harmless. And serve list pages from a read replica, sending a client to the primary for a few seconds after its own write.",
          "So the talk track is: name the {N+1|N plus one}. Left join if it is one database. An index for the sort. A cursor, not offset. Batch and hash join across services. Degrade when the other side is down.",
        ],
        code: py`
def hydrate(rows, users_api):
    ids = {r["user_id"] for r in rows if r["user_id"] is not None}
    try:
        by_id = {u["id"]: u for u in users_api.get_many(ids)}
        partial = []
    except TimeoutError:
        by_id, partial = {}, ["user"]              # degrade the decoration, keep the money
    return {"data": [{**r, "user": by_id.get(r["user_id"])} for r in rows], "partial": partial}

rows = fetch("SELECT id, user_id, amount FROM transactions ORDER BY id LIMIT 3")
for api in (UsersAPI(), UsersAPI(down=True)):
    out = hydrate(rows, api)
    print("partial:", out["partial"])
    for t in out["data"]:
        print("   ", t)
`,
      },
    ],
  },

  // ───────────────────────────────────────────────────────────── the talk-it-through round
  {
    id: 'sql-joins', for: 'd/sql-joins', group: 'Asked by name', minutes: 7,
    title: 'SQL joins: the four traps',
    tag: 'LEFT vs INNER, ON vs WHERE, fan-out, NULL',
    blurb: "Four ways a join quietly returns the wrong rows, each one run against the same small tables so you can watch it happen: the row an INNER JOIN drops, a WHERE that undoes a LEFT JOIN, a SUM that doubles, and NULL inside NOT IN. Then the two patterns you will be asked to write on the spot.",
    practice: ['p/sql-on-vs-where', 'p/sql-totals', 'p/sql-anti-join', 'p/sql-latest-per-user'],
    prelude: SQL_TABLES,
    chapters: [
      {
        tab: 'The guarantee', title: 'What LEFT JOIN guarantees',
        say: [
          "This round has no editor. You talk through joins out loud, so start from the guarantee.",
          { t: "A left join keeps every row of the left table. When nothing matches on the right, the right hand columns are null.", hl: "LEFT JOIN users u" },
          "In the result, transaction thirteen points at user nine, who does not exist, and transaction fifteen has no user id at all. Both are still there, with a null name.",
          { t: "The counts make the same point. Six transactions in the table. Only four survive an inner join.", hl: ["left_rows", "INNER JOIN users"] },
          "Fifteen is worth a sentence of its own. Null never equals anything, not even another null. So a null key can never match.",
          "Then say which side must survive. In a ledger it is always the transactions. Whatever must not disappear goes on the left.",
        ],
        code: py`
show("""
SELECT t.id, t.user_id, u.name
FROM transactions t
LEFT JOIN users u ON u.id = t.user_id
ORDER BY t.id
""", title="LEFT JOIN")

show("SELECT COUNT(*) AS left_rows FROM transactions")
show("""
SELECT COUNT(*) AS inner_rows
FROM transactions t
INNER JOIN users u ON u.id = t.user_id
""")
`,
      },
      {
        tab: 'ON vs WHERE', title: 'Trap one: the filter that turns LEFT into INNER',
        say: [
          "Trap one. You write a left join, and then you filter the right hand table in the where clause.",
          { t: "The question here is: every user, with their completed transactions. This version looks right.", hl: "WHERE t.status = 'completed'" },
          "But the where clause runs after the join. For Cy, who has no transactions, status is null. Null equals completed is not true, so the row is thrown away. Ben, who has nothing completed, goes with it.",
          "Your left join has quietly become an inner join.",
          { t: "The fix is to move the condition into the on clause. Now it decides which rows are allowed to match, not which rows survive.", hl: "AND t.status = 'completed'" },
          "Every user comes back. Ben and Cy appear once each, with nulls.",
          "The rule to say out loud: conditions on the right table belong in on. Conditions on the left table belong in where.",
        ],
        code: py`
show("""
SELECT u.name, t.id, t.status
FROM users u
LEFT JOIN transactions t ON t.user_id = u.id
WHERE t.status = 'completed'
ORDER BY u.id, t.id
""", title="filter in WHERE: Ben and Cy are gone")

show("""
SELECT u.name, t.id, t.status
FROM users u
LEFT JOIN transactions t ON t.user_id = u.id
                        AND t.status = 'completed'
ORDER BY u.id, t.id
""", title="filter in ON: every user survives")
`,
      },
      {
        tab: 'Fan-out', title: 'Trap two: fan-out makes SUM lie',
        say: [
          "Trap two is the one that produces wrong money.",
          { t: "The true total of all transactions is one hundred ninety four fifty.", hl: "true_total" },
          { t: "Now someone joins refunds, to report them side by side. Transaction ten has two refunds, so it now appears on two rows.", hl: "LEFT JOIN refunds r ON" },
          "And the sum counts its twenty five dollars twice. The total is suddenly two hundred nineteen fifty. Nothing warned you.",
          "This is called fan out. A one to many join multiplies the rows on the one side.",
          { t: "The fix is to aggregate before you join. Collapse refunds to one row per transaction, and then join that.", hl: ["LEFT JOIN (", ") r ON r.transaction_id"] },
          "One row in, one row out, and the total is right again.",
          "If a sum grows when you add a join, say fan out, and reach for a subquery that groups first.",
        ],
        code: py`
show("SELECT SUM(amount) AS true_total FROM transactions")

show("""
SELECT SUM(t.amount) AS total_after_join
FROM transactions t
LEFT JOIN refunds r ON r.transaction_id = t.id
""", title="join first, then SUM: transaction 10 is counted twice")

show("""
SELECT SUM(t.amount) AS total, SUM(r.refunded) AS refunded
FROM transactions t
LEFT JOIN (
    SELECT transaction_id, SUM(amount) AS refunded
    FROM refunds
    GROUP BY transaction_id
) r ON r.transaction_id = t.id
""", title="aggregate first, then join")
`,
      },
      {
        tab: 'NULL', title: 'Trap three: NULL',
        say: [
          "Trap three is null itself. Two short examples.",
          { t: "Count star counts rows. Count of a column counts the rows where that column is not null. Six, and five.", hl: "COUNT(user_id)" },
          { t: "Now find the users who have no transactions. Not in, with a subquery, reads naturally.", hl: "WHERE id NOT IN" },
          "It returns nothing. Not even Cy.",
          "The reason: the subquery contains a null. Is Cy's id different from null? The answer is unknown, never true. So not in can never pass.",
          { t: "Not exists does not have this problem. It asks whether a matching row exists, and that is always simply yes or no.", hl: "WHERE NOT EXISTS" },
          "So the habit is: for the question, is there no match, write not exists.",
        ],
        code: py`
show("SELECT COUNT(*) AS all_rows, COUNT(user_id) AS with_user FROM transactions")

show("""
SELECT name FROM users
WHERE id NOT IN (SELECT user_id FROM transactions)
""", title="NOT IN with a NULL in the list: no rows at all")

show("""
SELECT name FROM users u
WHERE NOT EXISTS (SELECT 1 FROM transactions t WHERE t.user_id = u.id)
""", title="NOT EXISTS: Cy, who has no transactions")
`,
      },
      {
        tab: 'Two patterns', title: 'The anti-join, and the latest row per group',
        say: [
          "Two patterns you will be asked to write on the spot.",
          { t: "First, the anti join. Left join, then keep only the rows where the right side is null. These are the transactions with no user.", hl: ["LEFT JOIN users u ON u.id = t.user_id", "WHERE u.id IS NULL"] },
          "It is the same question as not exists, and the database usually plans them the same way. Test the primary key for null, because that column can only be null when nothing matched.",
          { t: "Second, the latest row for each group, without a window function. For every transaction, ask: is my date the maximum for my user?", hl: ["WHERE t.created_at = (", "ORDER BY t.user_id"] },
          "That inner query is a correlated subquery. It runs once per outer row, so it wants an index on user id and created at.",
          "With window functions you would write row number, partitioned by user, ordered by date descending, and keep the first. Mention both.",
        ],
        code: py`
show("""
SELECT t.id, t.user_id
FROM transactions t
LEFT JOIN users u ON u.id = t.user_id
WHERE u.id IS NULL
""", title="anti-join: transactions with no user")

show("""
SELECT t.user_id, t.id, t.created_at
FROM transactions t
WHERE t.created_at = (
    SELECT MAX(x.created_at) FROM transactions x WHERE x.user_id = t.user_id
)
ORDER BY t.user_id
""", title="latest transaction per user, no window function")
`,
      },
      {
        tab: 'No join', title: 'When you cannot join at all',
        say: [
          "The last case: the right hand table is not in your database at all. Users live in another service.",
          "You page the left table, collect the distinct user ids on that page, fetch them in one batch call, and join in the application.",
          { t: "Build a dictionary from the small side.", hl: "by_id = {" },
          { t: "Then probe it once per row. Get, not square brackets, so a missing user gives none and the row survives. Left join semantics, by hand.", hl: ["for t in transactions", "print(t[\"id\"]"] },
          "That is a hash join, and it is what the database does internally when it picks one.",
          "The whole talk track, in order: the guarantee. On versus where. Fan out and sums. Null and not exists. And the join you do yourself when you cannot join at all.",
          "The lesson on hydrating transactions walks through that last case in full.",
        ],
        code: py`
transactions = fetch("SELECT id, user_id, amount FROM transactions ORDER BY id")
users = fetch("SELECT id, name FROM users")          # pretend this came from another service

by_id = {u["id"]: u for u in users}                  # build: one pass over the small side

for t in transactions:                               # probe: one lookup per row
    user = by_id.get(t["user_id"])                   # .get keeps the row when there is no user
    print(t["id"], t["amount"], user["name"] if user else None)
`,
      },
    ],
  },

  // ───────────────────────────────────────────────────────────── the recruiter-call topic
  {
    id: 'hash-tables', for: 'p/q-hash-collision', group: 'Named topics', minutes: 6,
    title: 'Hash tables and collisions',
    tag: 'hash first, then ==',
    blurb: "Build a hash table small enough to read, force two keys into the same bucket, and watch what that costs. Then the two rules every key has to follow, and how to say all of it in a five-minute prescreen.",
    practice: ['p/q-hash-collision', 'p/q-detect-collision', 'p/two-sum'],
    chapters: [
      {
        tab: 'How it works', title: 'What a dict does with your key',
        say: [
          "Hash tables come up on the recruiter call, so you need to explain one without an editor. Here is a tiny one.",
          { t: "A table is a row of buckets. This one has eight.", hl: "self.buckets = " },
          { t: "To store a key, hash it, and take the remainder by the number of buckets. That picks one bucket.", hl: "1. hash picks the bucket" },
          { t: "Then walk that one bucket, comparing with equals. If the key is already there, overwrite it. If not, append.", hl: ["for pair in bucket", "bucket.append"] },
          { t: "A lookup is the same two steps. Hash to find the bucket. Equals to find the key inside it.", hl: ["def get", "raise KeyError"] },
          "So the cost of a lookup is the length of one bucket, not the size of the table. With a good hash, a bucket holds about one key. That is where constant time comes from.",
          { t: "Now look at the output. Three, eleven and nineteen all leave a remainder of three when divided by eight. They share a bucket. That is a collision, and the table still returns the right values.", hl: "for key in" },
          "A real Python dictionary does not chain lists like this. It probes for another free slot in one flat array. The two steps are the same: hash first, then equals.",
        ],
        code: py`
class Table:
    def __init__(self, size=8):
        self.buckets = [[] for _ in range(size)]

    def put(self, key, value):
        bucket = self.buckets[hash(key) % len(self.buckets)]   # 1. hash picks the bucket
        for pair in bucket:
            if pair[0] == key:                                  # 2. == finds the key inside it
                pair[1] = value
                return
        bucket.append([key, value])

    def get(self, key):
        for k, v in self.buckets[hash(key) % len(self.buckets)]:
            if k == key:
                return v
        raise KeyError(key)

t = Table()
for key in [3, 11, 19, 4, 7]:
    t.put(key, f"value for {key}")
t.put(11, "overwritten")

print(t.get(19), "|", t.get(11))
for i, bucket in enumerate(t.buckets):
    print(i, [k for k, _ in bucket])
`,
      },
      {
        tab: 'Force one', title: 'Force a collision',
        say: [
          "A classic follow up: make two keys collide on purpose.",
          { t: "You control two methods. {`__hash__`|Dunder hash} says which bucket. {`__eq__`|Dunder E Q} says whether two keys are the same key.", hl: ["def __hash__", "return isinstance"] },
          { t: "Return a constant from the hash, and every key lands in one bucket.", hl: "return 42" },
          { t: "The dictionary still keeps both. Same hash, not equal, two entries. And each lookup still finds its own value.", hl: ["d = {a", "print(d[Key(1)]"] },
          "So a collision costs speed, never correctness. Equals is the final judge.",
          { t: "The built in answer interviewers enjoy: in {CPython|C Python}, the hash of minus one and the hash of minus two are both minus two. Minus one is reserved as an error code in the C layer.", hl: "hash(-1), hash(-2)" },
          { t: "And the opposite case. One, one point zero, and true have the same hash, and they are also equal. So that is one key, not a collision. The dictionary ends up with a single entry.", hl: "1.0: \"float\"" },
        ],
        code: py`
class Key:
    def __init__(self, v):
        self.v = v
    def __hash__(self):
        return 42                              # every Key lands in the same bucket
    def __eq__(self, other):
        return isinstance(other, Key) and self.v == other.v

a, b = Key(1), Key(2)
d = {a: "first", b: "second"}

print(hash(a) == hash(b), a == b, len(d))
print(d[Key(1)], d[Key(2)])

print(hash(-1), hash(-2))                      # a collision built into CPython
print({1: "int", 1.0: "float", True: "bool"})  # equal keys are one key
`,
      },
      {
        tab: 'The cost', title: 'What a collision costs',
        say: [
          "If collisions never break anything, why does anyone care? Because of what they cost.",
          { t: "Two key classes. Good spreads its hashes out. Bad sends everything to one bucket.", hl: ["class Good", "return 42"] },
          { t: "Build a dictionary of n keys with each, and time it.", hl: ["def build_ms", "return (time"] },
          "Read the table. For good keys, doubling n roughly doubles the time. For bad keys, doubling n makes it about four times slower.",
          "Every insert has to compare against everything already in the bucket. So one lookup is linear, and building the table is quadratic.",
          "That is a real attack, called hash flooding. Send a server thousands of keys that collide, and one request can burn seconds of {CPU|C P U}.",
          "Python's defence is that the hashes of strings and bytes are randomised on every start, with a secret seed. An attacker cannot predict which strings will collide.",
          "The sentence to say: constant time on average, linear in the worst case, and the worst case is every key in one bucket.",
        ],
        code: py`
import time

class Good:
    def __init__(self, v):
        self.v = v
    def __hash__(self):
        return hash(self.v)                    # spread out
    def __eq__(self, other):
        return self.v == other.v

class Bad(Good):
    def __hash__(self):
        return 42                              # everything collides

def build_ms(cls, n):
    start = time.perf_counter()
    d = {cls(i): i for i in range(n)}
    return (time.perf_counter() - start) * 1000

print("    n      good       bad")
for n in (200, 400, 800, 1600):
    print(f"{n:5} {build_ms(Good, n):7.1f}ms {build_ms(Bad, n):7.1f}ms")
`,
      },
      {
        tab: 'Detect them', title: 'Detect collisions',
        say: [
          "The second exercise: given a list of keys, report the groups that collide.",
          "Mirror what the dictionary does. Two steps, hash and then equals.",
          { t: "Group the keys by their hash, in a dictionary of lists.", hl: "buckets.setdefault" },
          { t: "Inside a bucket, only add a key if it is not equal to one already there. The in operator on a list does that equals check for you.", hl: ["if k not in b", "b.append"] },
          { t: "Any bucket left holding two or more keys is a collision.", hl: "return [b for b" },
          { t: "Minus one and minus two collide. One, one point zero, and true do not: they are equal, so they are one key. Three ordinary strings do not collide either.", hl: ["print(find_collisions([-1", "print(find_collisions([\"a\""] },
          "The bucketing is linear. The equals scan is quadratic within a bucket, which is fine, because real buckets are tiny. And if one is not tiny, that is exactly what you were asked to detect.",
        ],
        code: py`
def find_collisions(keys):
    buckets = {}
    for k in keys:
        b = buckets.setdefault(hash(k), [])
        if k not in b:                 # == check: equal keys are the same key
            b.append(k)
    return [b for b in buckets.values() if len(b) > 1]

print(find_collisions([-1, -2, 3, 3]))
print(find_collisions([1, 1.0, True]))
print(find_collisions(["a", "b", "c"]))
`,
      },
      {
        tab: 'The rules', title: 'The two rules, and what they push on',
        say: [
          "Finally, the rules, because the follow up questions all come from here.",
          "Rule one. If two objects are equal, they must have the same hash. Otherwise the dictionary looks in the wrong bucket, and never finds the equal key.",
          { t: "Python protects you a little. Define equals without hash, and the class becomes unhashable. It cannot be a key at all.", hl: ["class Point:", "print(\"TypeError"] },
          { t: "Add a hash built from the same fields that equals compares, and it works.", hl: ["class Point2", "print(d[Point2(1, 2)])"] },
          { t: "Rule two. Never change a key after you put it in. Here we move the point. Its hash changes, so every lookup goes to the wrong place.", hl: "p.x = 5" },
          { t: "All three lookups say false. The entry is still inside the dictionary, and nothing can reach it.", hl: "print(p in d" },
          "That is why lists cannot be keys and tuples can, and why keys should be immutable.",
          "Two more facts to have ready. A dictionary resizes when it is about two thirds full, which keeps the buckets short. And since Python three point seven, it remembers insertion order.",
        ],
        code: py`
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y
    def __eq__(self, other):
        return (self.x, self.y) == (other.x, other.y)

try:
    {Point(1, 2): "home"}
except TypeError as e:
    print("TypeError:", e)

class Point2(Point):
    def __hash__(self):
        return hash((self.x, self.y))          # the same fields __eq__ compares

p = Point2(1, 2)
d = {p: "home"}
print(d[Point2(1, 2)])

p.x = 5                                        # mutate a key that is already in the dict
print(p in d, Point2(1, 2) in d, Point2(5, 2) in d)
`,
      },
    ],
  },

  // ───────────────────────────────────────────────────────────── a coding pattern, start to finish
  {
    id: 'sliding-window', for: 'p/longest-substring', group: 'Coding patterns', minutes: 6,
    title: 'Sliding window: longest substring',
    tag: 'brute force, the window, the abba trap, the template',
    blurb: "From the brute force to the window, with a trace that shows both pointers moving. Includes the one input that breaks the obvious version, and the template that covers the rest of the pattern.",
    practice: ['p/longest-substring', 'p/char-replacement', 'p/min-window'],
    chapters: [
      {
        tab: 'Brute force', title: 'Say the brute force first',
        say: [
          "The problem: given a string, return the length of the longest substring with no repeated character.",
          "Say the brute force first, out loud. It shows you understand the problem, and it gives you something to improve.",
          { t: "Try every starting position. From each one, extend to the right until you hit a character you have already seen.", hl: ["for i in range", "seen.add"] },
          "That is quadratic. For each of n starts, up to n steps.",
          "Now find the waste. When the scan from position zero stops at a repeat, the scan from position one walks over almost the same characters again. All of that work is thrown away.",
          "The fix is to stop restarting. Keep one window, and move its two edges.",
        ],
        code: py`
def brute(s):
    best = 0
    for i in range(len(s)):                # every start
        seen = set()
        for j in range(i, len(s)):         # extend until a repeat
            if s[j] in seen:
                break
            seen.add(s[j])
        best = max(best, len(seen))
    return best

for s in ["abcabcbb", "bbbbb", "pwwkew", ""]:
    print(repr(s), "->", brute(s))
`,
      },
      {
        tab: 'The window', title: 'One window, two edges',
        say: [
          "Here is the window. Two indexes, left and right. Everything between them has no repeats.",
          { t: "Right moves one step at a time, taking in a new character.", hl: "for right, ch in enumerate(s)" },
          { t: "We remember the last index where we saw each character.", hl: "last[ch] = right" },
          { t: "If the new character is already inside the window, the window is broken. Repair it by jumping left to one past the earlier copy.", hl: ["if ch in last", "left = last[ch] + 1"] },
          { t: "Then measure. The window length is right minus left plus one.", hl: "best = max(best" },
          "Follow the trace underneath. A, b, c grow the window to three. Then the second a arrives, and left jumps from zero to one. The window is now b, c, a. Still three.",
          "Near the end, two b's in a row squeeze the window down to a single character. The best stays at three.",
          "Left only ever moves forward, and right only moves forward. So the whole thing is one pass.",
        ],
        code: py`
def length_of_longest_substring(s, trace=False):
    last = {}                      # char -> last index seen
    left = best = 0
    for right, ch in enumerate(s):
        if ch in last and last[ch] >= left:
            left = last[ch] + 1    # jump past the earlier copy
        last[ch] = right
        best = max(best, right - left + 1)
        if trace:
            print(f"{right:5}  {ch}  {left:4}  {s[left:right + 1]:<6} {best:4}")
    return best

print("right  ch  left  window best")
length_of_longest_substring("abcabcbb", trace=True)
`,
      },
      {
        tab: 'The trap', title: 'The trap: abba',
        say: [
          "There is one trap in this solution, and interviewers use a specific input to find it.",
          { t: "This version drops half of the condition. It jumps whenever the character has been seen before, anywhere.", hl: "missing: and last[ch] >= left" },
          "Try a, b, b, a. At the second b, left jumps to index two. Good. Then the final a arrives. Its earlier copy is at index zero, which is already outside the window.",
          "The broken version jumps anyway, to index one. Left has moved backwards, and the window now contains both b's. It reports three. The right answer is two.",
          { t: "The full condition asks one more thing: is that earlier copy at or after left? If it is behind the window, it is stale, and you ignore it.", hl: "only if the copy is inside the window" },
          "When you finish coding this, test a, b, b, a yourself, before the interviewer does. And say why you picked it.",
        ],
        code: py`
def broken(s):
    last, left, best = {}, 0, 0
    for right, ch in enumerate(s):
        if ch in last:                         # missing: and last[ch] >= left
            left = last[ch] + 1
        last[ch] = right
        best = max(best, right - left + 1)
    return best

def fixed(s):
    last, left, best = {}, 0, 0
    for right, ch in enumerate(s):
        if ch in last and last[ch] >= left:    # only if the copy is inside the window
            left = last[ch] + 1
        last[ch] = right
        best = max(best, right - left + 1)
    return best

for s in ["abba", "tmmzuxt"]:
    print(repr(s), "broken:", broken(s), " fixed:", fixed(s))
`,
      },
      {
        tab: 'Cost and edges', title: 'Say the cost, test the edges',
        say: [
          "Now the part people skip: say the cost, and test the edges.",
          { t: "Time is linear. One loop, and each step does a dictionary lookup and a little arithmetic.", hl: "for right, ch in enumerate(s)" },
          { t: "Space is the size of the alphabet, not the size of the string. The dictionary holds one entry per distinct character.", hl: "last = {}" },
          { t: "Then the edge cases. The empty string, a single space, all the same letter, and the a, b, b, a trap.", hl: "cases = {" },
          "The empty string works with no special case, because the loop simply never runs, and best stays at zero. Point that out. It shows you checked.",
          "If they ask for the substring itself, not its length, also keep the left index of the best window, and slice at the end.",
        ],
        code: py`
def length_of_longest_substring(s):
    last = {}
    left = best = 0
    for right, ch in enumerate(s):
        if ch in last and last[ch] >= left:
            left = last[ch] + 1
        last[ch] = right
        best = max(best, right - left + 1)
    return best

cases = {"": 0, " ": 1, "bbbbb": 1, "abcabcbb": 3, "abba": 2, "dvdf": 3, "añoña": 3}
for s, want in cases.items():
    got = length_of_longest_substring(s)
    print("ok " if got == want else "BAD", repr(s), got)
`,
      },
      {
        tab: 'The template', title: 'Turn it into a template',
        say: [
          "Last step: turn this one solution into a template, because the same shape solves a whole family.",
          "Every variable size window has three moves.",
          { t: "Grow. Right advances, and the new character enters the window's bookkeeping.", hl: "1. grow" },
          { t: "Shrink. While the window breaks the rule, move left forward and undo its bookkeeping.", hl: ["2. shrink", "left += 1"] },
          { t: "Measure. Once the window is valid again, compare it with the best so far.", hl: "3. measure" },
          "Here the rule is at most k distinct characters, and the bookkeeping is a counter. In the last problem the rule was no repeats, and we could jump left directly without stepping.",
          "It is still linear, even with a loop inside a loop. Left moves forward at most n times in total, over the whole run.",
          "To recognise the pattern, listen for the words longest or shortest, then substring or subarray, then a condition you can maintain as the edges move. Character replacement, and minimum window substring, are the same template.",
        ],
        code: py`
from collections import Counter

def longest_with_k_distinct(s, k):
    count = Counter()
    left = best = 0
    for right, ch in enumerate(s):
        count[ch] += 1                         # 1. grow: take the new character in
        while len(count) > k:                  # 2. shrink until the window is valid again
            count[s[left]] -= 1
            if count[s[left]] == 0:
                del count[s[left]]
            left += 1
        best = max(best, right - left + 1)     # 3. measure a valid window
    return best

print(longest_with_k_distinct("eceba", 2))     # "ece"
print(longest_with_k_distinct("aaabbcc", 2))   # "aaabb"
print(longest_with_k_distinct("abc", 0))
`,
      },
    ],
  },
  // ───────────────────────────────────────────────────────────── Python internals, as one story
  {
    id: 'python-dsl', group: 'Python internals', minutes: 8,
    title: 'Python DSLs: the five tricks',
    tag: 'operators, chaining, decorators, with blocks, descriptors, parsing',
    blurb: "What a domain-specific language is, the five tricks Python libraries use to build one, and how to parse your own. Every example is live: change it and run it.",
    practice: ['p/py-dunder', 'p/py-decorators', 'p/py-contextmanager', 'p/py-descriptor', 'p/py-registry'],
    chapters: [
      {
        tab: "Intro", title: "A small language inside a big one",
        say: [
          "A {DSL|D S L} is a domain specific language: a small language built to do one job well.",
          "{SQL|S Q L} is one. It only talks about data. Regular expressions are another. They only talk about patterns in text.",
          "A Python {DSL|D S L} comes in two kinds.",
          "An internal one is ordinary Python, arranged so that it reads like a language of its own.",
          "An external one is a string or a file with its own grammar, which Python reads and interprets.",
          "You already use both kinds every day. Look at the code on the right.",
          { t: "Here, paths are joined with a slash. Nobody is dividing anything. {`pathlib`|Path lib} taught the slash a new meaning.", hl: "config = Path" },
          { t: "This is a regular expression: a whole language, packed into a string.", hl: "re.findall" },
          { t: "And this is the format mini language: everything after the colon inside an {f-string|f string}.", hl: ["pnl = 1234567","0.0731"] },
          "The output is underneath. Change the pattern or a format, and press run.",
        ],
        notes: [
          "A DSL trades generality for fit: it can only talk about one domain, and that is the point.",
          "Internal (also called embedded) DSL: valid Python that reads like its own language. External DSL: text with its own grammar that a program parses.",
          "pathlib joins paths with the slash because Path defines the __truediv__ method. Nothing is divided.",
          "The regex in the example means: a word boundary, then three or four capital letters, then a word boundary. So it finds tickers like BTC, ETH and DOGE.",
          "Format mini-language: in the first f-string, the part after the colon means right-align in 16 characters, use commas as thousands separators, show 2 decimals. The second one, dot one percent, multiplies by 100 and shows one decimal with a percent sign.",
          "Other DSLs people already use: SQL, CSS selectors, Jinja templates, Makefiles, pandas query strings.",
          "A normal library gives you functions to call. A DSL gives you a vocabulary and a way to combine it, so code reads like statements about the problem.",
        ],
        code: py`
from pathlib import Path
import re

# 1. Internal DSL: here "/" means "join these paths"
config = Path("/etc") / "myapp" / "settings.toml"
print(config)

# 2. External DSL: regex is its own language, living in a string
print(re.findall(r"\b[A-Z]{3,4}\b", "Long BTC and ETH, short DOGE"))

# 3. Another one: the format mini-language after the ":"
pnl = 1234567.891
print(f"{pnl:>16,.2f} USD")
print(f"{0.0731:.1%}")
`,
      },
      {
        tab: "Operators", title: "Operators that take notes",
        say: [
          "Here is the trick behind most Python {DSLs|D S L's}.",
          "When Python sees a greater-than sign, it does not compare anything itself. It calls a method named {`__gt__`|dunder G T} on the object to the left.",
          "And that method may return whatever it likes.",
          { t: "So in this Field class, greater-than does not answer true or false. It returns a {`Cond`|cond} object: a small note that says, this field, this operator, this value.", hl: ["class Field","def __eq__"] },
          { t: "The {`&`|ampersand} operator does the same thing. It glues two notes into a bigger note.", hl: ["def __and__","return Cond(self, \"OR\""] },
          { t: "Now look at the rule. It reads like a sentence, but nothing was evaluated. Python only built a tree of objects.", hl: "rule = (pnl" },
          { t: "Notice the parentheses. The {`&`|ampersand} binds tighter than greater-than, so every comparison needs its own pair. That is the price of borrowing Python's grammar.", hl: "rule = (pnl" },
          { t: "Once you hold the tree, you can do anything with it. Here we translate it to {SQL|S Q L}, and we also run it against a plain dictionary.", hl: ["print(rule.to_sql","print(rule.matches({\"pnl\": 20_000"] },
          "This is exactly how {SQLAlchemy|sequel alchemy}, pandas, and {Django|jango} queries work.",
          "Try it. Change the numbers, or give Field a less-than method.",
        ],
        notes: [
          "Writing a > b makes Python call a.__gt__(b). The method can return any object, not only True or False. Here it returns a Cond.",
          "The & operator calls __and__, the | operator calls __or__, and ~ calls __invert__.",
          "When answering out loud, call & the ampersand and | the pipe. Reserve the words and, or, not for the Python keywords, so the two are never confused.",
          "The keywords and, or and not CANNOT be overloaded. They ask the object for a plain truth value and short-circuit. That is why these DSLs use & and | instead.",
          "Why the parentheses: & and | have HIGHER precedence than comparison operators. Without parentheses, pnl > 1000000 & win_rate >= 0.6 is read as pnl > (1000000 & win_rate) >= 0.6, which is wrong. So each comparison must be wrapped in its own parentheses.",
          "To add less-than: add a __lt__ method to the Field class that returns Cond(self.name, '<', value), and add an entry '<' mapped to operator.lt in the OPS dictionary so matches can evaluate it.",
          "The tree: the rule object is a Cond whose left and right are other Cond objects. to_sql and matches both walk that tree recursively.",
          "Defining __eq__ on Field means Field objects are no longer hashable unless __hash__ is also defined, so they cannot be dictionary keys.",
          "Chained comparisons such as 1 < x < 5 do not work with this trick, because Python expands them using the and keyword.",
          "Real libraries send values as bound parameters instead of pasting them into the SQL text, to prevent SQL injection. This example pastes them only to keep it short.",
        ],
        code: py`
import operator

class Cond:
    """A note describing a comparison. Nothing is computed yet."""
    def __init__(self, left, op, right):
        self.left, self.op, self.right = left, op, right

    def __and__(self, other):          # a & b
        return Cond(self, "AND", other)

    def __or__(self, other):           # a | b
        return Cond(self, "OR", other)

    def to_sql(self):
        if self.op in ("AND", "OR"):
            return f"({self.left.to_sql()} {self.op} {self.right.to_sql()})"
        return f"{self.left} {self.op} {self.right!r}"

    def matches(self, row):
        if self.op == "AND":
            return self.left.matches(row) and self.right.matches(row)
        if self.op == "OR":
            return self.left.matches(row) or self.right.matches(row)
        return OPS[self.op](row[self.left], self.right)

OPS = {">": operator.gt, ">=": operator.ge, "=": operator.eq}

class Field:
    def __init__(self, name):
        self.name = name
    def __gt__(self, value):  return Cond(self.name, ">", value)
    def __ge__(self, value):  return Cond(self.name, ">=", value)
    def __eq__(self, value):  return Cond(self.name, "=", value)

pnl, win_rate, role = Field("pnl"), Field("win_rate"), Field("role")

# Reads like a sentence. Evaluates nothing. Builds a tree.
rule = (pnl > 1_000_000) & (win_rate >= 0.6) | (role == "vip")

print(rule.to_sql())
print(rule.matches({"pnl": 5_000_000, "win_rate": 0.71, "role": "copy"}))
print(rule.matches({"pnl": 20_000, "win_rate": 0.9, "role": "copy"}))
`,
      },
      {
        tab: "Chaining", title: "Sentences made of methods",
        say: [
          "The second trick is method chaining, also called a fluent interface.",
          "Every method does one small thing, and then returns an object you can keep calling.",
          { t: "Here, where, order by, and limit each return a new Query. Nothing touches a database.", hl: ["def where","return replace(self, n=n)"] },
          { t: "The chain is only a description. It becomes real {SQL|S Q L} at the very end, when you ask for it.", hl: ["def sql","return out"] },
          "That delay has a name: lazy evaluation. It lets the library see your whole request before it does any work.",
          { t: "Each step also returns a fresh copy, instead of changing the old one. So you can branch two queries from one base, safely.", hl: ["whales = Query","calm = whales"] },
          "Pandas, {Django|jango} query sets, and {Polars|polars} all read this way.",
        ],
        notes: [
          "Each method returns a NEW Query made with dataclasses.replace. The dataclass is frozen, so a Query can never be changed after it is built.",
          "Returning self and mutating would also allow chaining, but then two queries branched from the same base would share and corrupt each other's state. Returning copies avoids that.",
          "Lazy evaluation: where, order_by and limit only record what was asked. The SQL string is produced only when the sql method is called. Seeing the whole request first lets a library optimize or combine steps.",
          "In real libraries the final trigger differs: Django querysets run when you iterate them, Polars lazy frames run on collect, SQLAlchemy runs when you execute the statement.",
          "To add a new step, for example choosing columns: add a field to the dataclass, add a method that returns replace(self, ...) with that field set, and use the field inside sql.",
          "wheres is a tuple, not a list, because a frozen dataclass should hold immutable values. Adding a condition builds a new tuple.",
          "Chaining and operator overloading combine well: where could accept the Cond objects from the previous chapter instead of strings.",
          "pandas also chains methods, but pandas is eager: every step runs immediately. Polars lazy frames, Django querysets and SQLAlchemy are the lazy ones.",
        ],
        code: py`
from dataclasses import dataclass, replace

@dataclass(frozen=True)
class Query:
    table: str
    wheres: tuple = ()
    order: str = ""
    n: int | None = None

    def where(self, cond):
        return replace(self, wheres=self.wheres + (cond,))

    def order_by(self, col, desc=False):
        return replace(self, order=col + (" DESC" if desc else ""))

    def limit(self, n):
        return replace(self, n=n)

    def sql(self):                      # only here does it become SQL
        out = f"SELECT * FROM {self.table}"
        if self.wheres:
            out += " WHERE " + " AND ".join(self.wheres)
        if self.order:
            out += f" ORDER BY {self.order}"
        if self.n is not None:
            out += f" LIMIT {self.n}"
        return out

whales = Query("wallets").where("pnl_30d > 1000000")   # a reusable base

top  = whales.order_by("pnl_30d", desc=True).limit(5)
calm = whales.where("max_drawdown < 0.15").order_by("fills_per_day")

print(top.sql())
print(calm.sql())
print(whales.sql())                     # the base is untouched
`,
      },
      {
        tab: "Decorators", title: "Decorators that sign things up",
        say: [
          "Trick three is the decorator.",
          "A decorator is a function that receives another function, at the moment that function is defined.",
          { t: "A {DSL|D S L} uses that moment to write the function down in a registry. Here, on stores each handler next to a pattern, and hands the function back unchanged.", hl: ["def on(pattern)","return register"] },
          { t: "So these three functions read like a table of rules. When this happens, do that.", hl: ["@on(\"position.opened\")","settle  {wallet}"] },
          { t: "Later, emit looks at the event name, and calls every handler whose pattern matches.", hl: ["def emit","fn(event, **data)"] },
          "{Flask|flask} routes, {pytest|pie test} fixtures, and {Click|click} commands are the same idea. You decorate to declare.",
        ],
        notes: [
          "Writing @on('position.opened') above def alert is the same as writing alert = on('position.opened')(alert) after the function.",
          "on is a decorator factory: it takes the pattern and returns register, which is the real decorator that receives the function.",
          "The decorator runs once, when the function is defined, which normally means when the module is imported. It does not run each time the function is called.",
          "register returns the function unchanged, so alert can still be called directly like any normal function.",
          "The patterns use fnmatch, where a star matches anything. So position.* matches position.opened and position.closed, and *.closed matches anything ending in .closed.",
          "Handlers run in the order they were defined, because HANDLERS is a list.",
          "A catch: registration is a side effect of importing. If the module with the handlers is never imported, nothing is registered.",
          "Flask's app.route, pytest's fixture and Click's command decorators all register functions in the same way.",
        ],
        code: py`
import fnmatch

HANDLERS = []            # the registry: (pattern, function)

def on(pattern):
    def register(fn):
        HANDLERS.append((pattern, fn))
        return fn        # hand the function back unchanged
    return register

@on("position.opened")
def alert(event, wallet, **data):
    print(f"  ALERT   {wallet} opened {data['side']} {data['coin']}")

@on("position.*")
def audit(event, wallet, **data):
    print(f"  audit   {event} by {wallet}")

@on("*.closed")
def settle(event, wallet, **data):
    print(f"  settle  {wallet} pnl={data.get('pnl', 0):+,.0f}")

def emit(event, **data):
    print(event)
    for pattern, fn in HANDLERS:
        if fnmatch.fnmatch(event, pattern):
            fn(event, **data)

emit("position.opened", wallet="swing-whale", side="short", coin="ETH")
emit("position.closed", wallet="swing-whale", pnl=41250)
`,
      },
      {
        tab: "With blocks", title: "Indentation as structure",
        say: [
          "Trick four uses the with statement.",
          "A with block runs some code on the way in, and some code on the way out.",
          "A {DSL|D S L} uses that to make Python's indentation mean nesting.",
          { t: "This tag function writes an opening tag, lets the indented body run, and then writes the closing tag.", hl: ["def tag","on the way out"] },
          { t: "So the shape of the code is the shape of the document.", hl: ["with tag(\"table\"","text(f\"{pnl_m}"] },
          { t: "And because it is still Python, you get loops and conditions for free. That is the big win of an internal {DSL|D S L}. You never have to invent your own for loop.", hl: "for name, pnl_m in whales" },
          "{Airflow|air flow} pipelines and {PyMC|pie M C} models are built from the same pattern.",
        ],
        notes: [
          "The contextmanager decorator turns a generator function into a context manager. Code before the yield runs on entering the with block, code after the yield runs on leaving it.",
          "The same thing can be written as a class with __enter__ and __exit__ methods.",
          "depth is a global counter of how deeply nested we are. It is increased on the way in and decreased on the way out, and it controls the indentation of the output.",
          "class_ has a trailing underscore because class is a reserved word in Python. The code strips the underscore with rstrip before writing the attribute.",
          "A global works for a demo. Real libraries keep a stack, often in a contextvar, so that threads and async tasks do not interfere with each other.",
          "If the body raises an exception, the code after the yield is skipped unless the yield is wrapped in try and finally.",
          "A with statement can also hand a value to the block using the as keyword: whatever is yielded becomes that value.",
          "The win over an external template language: loops, conditions and functions come free from Python.",
        ],
        code: py`
from contextlib import contextmanager

out, depth = [], 0

@contextmanager
def tag(name, **attrs):
    global depth
    attr = "".join(f' {k.rstrip("_")}="{v}"' for k, v in attrs.items())
    out.append("  " * depth + f"<{name}{attr}>")     # on the way in
    depth += 1
    yield                                             # the indented body runs here
    depth -= 1
    out.append("  " * depth + f"</{name}>")           # on the way out

def text(s):
    out.append("  " * depth + str(s))

whales = [("swing-whale", 28.0), ("focus-whale", 1.0), ("slow-whale", 0.4)]

with tag("table", class_="scoreboard"):
    for name, pnl_m in whales:                # plain Python inside the DSL
        with tag("tr"):
            with tag("td"):
                text(name)
            with tag("td", class_="up" if pnl_m >= 1 else "flat"):
                text(f"{pnl_m}M USD")

print("\n".join(out))
`,
      },
      {
        tab: "Class bodies", title: "Classes that describe instead of do",
        say: [
          "Trick five turns a class body into a form that you fill in.",
          { t: "Look at the Order class. It has no methods. It only declares what an order looks like.", hl: ["class Order","leverage = Field"] },
          { t: "The magic is a hook called {`__set_name__`|dunder set name}. Python calls it once for each field, and tells the field which attribute name it was given.", hl: ["def __set_name__","self.name = name"] },
          { t: "Then {`__set__`|dunder set} runs every time someone assigns a value. That is where we validate.", hl: ["def __set__","obj.__dict__"] },
          "Objects like this are called descriptors. They are also how properties work under the hood.",
          { t: "The result: bad data is turned away with a clear message, and the class reads like a schema.", hl: ["for bad in","rejected"] },
          "{Pydantic|pie dantic}, {Django|jango} models, data classes, and {SQLAlchemy|sequel alchemy} tables are all built on this.",
        ],
        notes: [
          "A descriptor is an object stored on a class that defines __get__, __set__ or __delete__. Python calls those methods when the attribute is read, assigned or deleted on an instance.",
          "__set_name__ is called automatically once, when the class body finishes, with the owner class and the attribute name. That is how each Field learns it is called coin or side.",
          "__set__ validates the value and then stores it in the instance's own __dict__. There is no __get__, so reading the attribute just returns the stored value.",
          "Model's __init__ assigns with setattr, so every value passes through the validation in __set__.",
          "This small version does not check for missing required fields. You could add that in Model's __init__ by looping over the class's Field attributes.",
          "A gotcha: bool is a subclass of int in Python, so True would pass as a valid leverage here.",
          "Other ways libraries build this: __init_subclass__, metaclasses (Django models), class decorators (dataclasses), and reading type annotations (Pydantic).",
          "Properties, methods, classmethod and staticmethod are all implemented with descriptors.",
        ],
        code: py`
class Field:
    def __init__(self, kind, *, min=None, choices=None):
        self.kind, self.min, self.choices = kind, min, choices

    def __set_name__(self, owner, name):       # Python tells us our own name
        self.name = name

    def __set__(self, obj, value):             # runs on every assignment
        if not isinstance(value, self.kind):
            raise TypeError(f"{self.name}: expected {self.kind.__name__}, got {value!r}")
        if self.min is not None and value < self.min:
            raise ValueError(f"{self.name}: {value} is below the minimum {self.min}")
        if self.choices and value not in self.choices:
            raise ValueError(f"{self.name}: {value!r} is not one of {self.choices}")
        obj.__dict__[self.name] = value

class Model:
    def __init__(self, **values):
        for name, value in values.items():
            setattr(self, name, value)
    def __repr__(self):
        return f"{type(self).__name__}({self.__dict__})"

# The DSL: a class body that is pure description.
class Order(Model):
    coin     = Field(str)
    side     = Field(str, choices=("long", "short"))
    size_usd = Field(float, min=10.0)
    leverage = Field(int, min=1)

print(Order(coin="BTC", side="long", size_usd=250.0, leverage=3))

for bad in ({"side": "sideways"}, {"size_usd": 2.5}, {"leverage": "10x"}):
    try:
        Order(coin="BTC", **bad)
    except (TypeError, ValueError) as e:
        print("rejected ->", e)
`,
      },
      {
        tab: "Own grammar", title: "Writing your own grammar",
        say: [
          "So far we borrowed Python's grammar. An external {DSL|D S L} brings its own.",
          { t: "The rule here is a plain string. Someone could type it into a text box, and you could store it in a database.", hl: "RULE = " },
          "Reading it takes three small steps.",
          { t: "Step one. The tokenizer chops the text into words, numbers, and symbols.", hl: ["TOKEN = re.compile","return tokens"] },
          { t: "Step two. The parser checks the order of those tokens against the grammar, and builds plain data that describes the rule.", hl: ["def parse","return {\"size_pct\""] },
          { t: "Step three. The interpreter walks that data, and decides what to do for each wallet.", hl: ["def run","else \"skip\""] },
          "The upside is control. The language can only say what you allow, so it is safe to accept from users, and the error messages can speak their language.",
          "The cost is that everything is on you: the grammar, the errors, and the tooling. For bigger grammars, people reach for a parser library such as {Lark|lark}.",
          "Try breaking the rule. Delete the word when, and read the error.",
        ],
        notes: [
          "The tokenizer uses ONE regular expression with named groups: num, word, op and pct. After a match, m.lastgroup tells which kind matched.",
          "The parser is a tiny recursive descent parser. The take function removes the next token and checks it is the expected kind or word, otherwise it raises SyntaxError with a readable message.",
          "The grammar is: the word mirror, a number, a percent sign, the word when, then one condition, then any number of 'and condition'. A condition is a field name, an operator, and a number.",
          "The parser returns plain data: a dictionary with size_pct and a list of condition tuples. That data is the abstract syntax tree of this little language.",
          "The interpreter is the run function. It looks each operator up in the OPS dictionary and applies it to the wallet's statistics.",
          "It is safe for user input because the rule is never executed as Python. It can only do what the interpreter implements.",
          "To support a new operator such as equals: add it to the op group in the TOKEN regex and add it to the OPS dictionary.",
          "Supporting or, or parentheses, needs precedence rules, so the parser needs one function per precedence level. At that point a parser library such as Lark or pyparsing is worth it.",
          "An unknown field name currently fails with a KeyError inside run. A better DSL would check field names in the parser and report it there.",
        ],
        code: py`
import re

RULE = "mirror 2% when pnl_30d > 1000000 and drawdown < 0.15 and positions <= 8"

# 1. Tokenizer: text -> list of (kind, value)
TOKEN = re.compile(r"\s*(?:(?P<num>\d+(?:\.\d+)?)|(?P<word>[a-z_]\w*)|(?P<op><=|>=|<|>)|(?P<pct>%))")

def tokenize(text):
    pos, tokens, text = 0, [], text.rstrip()
    while pos < len(text):
        m = TOKEN.match(text, pos)
        if not m:
            raise SyntaxError(f"I don't understand {text[pos:].split()[0]!r}")
        tokens.append((m.lastgroup, m.group(m.lastgroup)))
        pos = m.end()
    return tokens

# 2. Parser: tokens -> plain data that describes the rule
#    grammar:  rule := "mirror" NUM "%" "when" cond ("and" cond)*
#              cond := WORD OP NUM
def parse(text):
    toks = tokenize(text)
    def take(kind, value=None):
        if not toks:
            raise SyntaxError(f"the rule ended early, expected {value or kind}")
        k, v = toks.pop(0)
        if k != kind or (value and v != value):
            raise SyntaxError(f"expected {value or kind}, got {v!r}")
        return v
    take("word", "mirror")
    size = float(take("num"))
    take("pct")
    take("word", "when")
    conds = []
    while True:
        conds.append((take("word"), take("op"), float(take("num"))))
        if not toks:
            break
        take("word", "and")
    return {"size_pct": size, "conds": conds}

# 3. Interpreter: walk that data and act on it
OPS = {">": lambda a, b: a > b, "<": lambda a, b: a < b,
       ">=": lambda a, b: a >= b, "<=": lambda a, b: a <= b}

def run(rule, wallets, equity=10_000):
    for name, stats in wallets.items():
        ok = all(OPS[op](stats[field], value) for field, op, value in rule["conds"])
        size = equity * rule["size_pct"] / 100
        print(f"{name:<12}", f"mirror {size:,.0f} USD" if ok else "skip")

rule = parse(RULE)
print(rule, "\n")
run(rule, {
    "swing-whale": {"pnl_30d": 28_000_000, "drawdown": 0.11, "positions": 8},
    "lev-whale":   {"pnl_30d": 4_950_000,  "drawdown": 0.31, "positions": 3},
    "small-fish":  {"pnl_30d": 40_000,     "drawdown": 0.05, "positions": 2},
})
`,
      },
      {
        tab: "Borrow Python's", title: "Or borrow Python's parser",
        say: [
          "There is a middle path, and it is a good one for rules and formulas.",
          "Write the rule in Python's syntax, but never run it directly. Let Python's own parser read the string, and hand you the tree.",
          { t: "The {`ast`|A S T} module does that. The letters stand for abstract syntax tree.", hl: "tree = ast.parse" },
          { t: "Then you walk the tree, and reject every kind of node that is not on your allow list.", hl: ["for node in ast.walk","is not allowed in a rule"] },
          { t: "Comparisons, names, numbers, and, or, not. Nothing else. No function calls, no attribute access, no imports.", hl: ["ALLOWED = ","ast.Name, ast.Load"] },
          "Look at the tree in the output. That is what Python actually sees when it reads a rule.",
          { t: "The last lines try to sneak something dangerous in. Each attempt is blocked before any code runs.", hl: ["for evil in","blocked"] },
          "You get a real grammar for free, and you decide exactly how much power to hand out.",
        ],
        notes: [
          "ast.parse with mode eval parses a single expression and returns a tree of node objects without running anything.",
          "ast.walk visits every node in the tree. The code rejects any node whose type is not in the ALLOWED tuple. This is an allow-list: everything is forbidden unless listed. That is safer than a block-list.",
          "Only after the check does it compile the tree and evaluate it, with builtins emptied and the facts passed as the only variables.",
          "Blocked on purpose: function calls (Call), attribute access (Attribute), indexing (Subscript), comprehensions and lambdas. Those are the doors to escaping a sandbox.",
          "To allow arithmetic you would add ast.BinOp and operators such as ast.Add and ast.Mult to ALLOWED. Be careful with power and large multiplications, because they can eat memory and time.",
          "Never call eval on raw user input. The allow-list check is what makes this acceptable.",
          "An even stricter option is to not use eval at all and write a small evaluator that walks the nodes yourself, for example with ast.NodeVisitor.",
          "A name that is not provided as a fact raises NameError when the rule is called.",
          "Compared with writing your own grammar: you get precedence, parentheses and syntax errors for free, but users must write Python-style syntax.",
        ],
        code: py`
import ast

# The only kinds of syntax a rule may contain.
ALLOWED = (ast.Expression, ast.BoolOp, ast.And, ast.Or, ast.UnaryOp, ast.Not,
           ast.Compare, ast.Gt, ast.GtE, ast.Lt, ast.LtE, ast.Eq,
           ast.Name, ast.Load, ast.Constant)

def compile_rule(source):
    tree = ast.parse(source, mode="eval")          # Python's own parser
    for node in ast.walk(tree):                    # inspect every node
        if not isinstance(node, ALLOWED):
            raise SyntaxError(f"{type(node).__name__} is not allowed in a rule")
    code = compile(tree, "<rule>", "eval")
    return lambda **facts: eval(code, {"__builtins__": {}}, facts)

# What Python sees when it reads a rule:
print(ast.dump(ast.parse("pnl > 1e6 and dd < 0.15", mode="eval").body, indent=2))

rule = compile_rule("pnl_30d > 1e6 and drawdown < 0.15 and not positions > 8")
print(rule(pnl_30d=28e6, drawdown=0.11, positions=8))
print(rule(pnl_30d=28e6, drawdown=0.40, positions=8))

for evil in ("__import__('os').getcwd()", "wallet.secret_key", "[x for x in y]"):
    try:
        compile_rule(evil)
    except SyntaxError as e:
        print("blocked ->", e)
`,
      },
      {
        tab: "Choosing", title: "How it works, and when to bother",
        say: [
          "Let's put it together.",
          "A Python {DSL|D S L} lets people say what they want, in the words of their own problem, and leaves the how to your library.",
          { t: "Underneath, it is always the same two steps. First, capture a description: a tree, a registry, a schema. Then, interpret that description later.", hl: "pipeline" },
          { t: "If the people writing it are programmers, stay inside Python. Operators for expressions. Chaining for pipelines. Decorators for registration. With blocks for nesting. Class bodies for schemas.", hl: "internal" },
          { t: "If they are not programmers, or the text arrives from outside, parse a string. Use the {`ast`|A S T} module when Python syntax is acceptable, and your own grammar when it is not.", hl: "external" },
          { t: "And one warning. A {DSL|D S L} is a cost. Somebody has to learn it, debug it, and read its error messages. If plain functions and a dictionary do the job, use those.", hl: "warning" },
          "That is the tour. Go back to any chapter, change the code, and break things. That is the fastest way to make it stick.",
        ],
        notes: [
          "Every DSL has two phases: capture a description (a tree, a registry, a schema), then interpret it later.",
          "Internal DSL when the authors are programmers: they get editor support, debugging and all of Python for free.",
          "External DSL when the authors are not programmers, when the text is stored or sent over the network, or when it comes from untrusted users.",
          "The ast approach is the middle: Python syntax, parsed safely, with an allow-list.",
          "Costs of a DSL: people must learn it, errors are harder to debug, string DSLs get no autocomplete or type checking, and it needs documentation and tests.",
          "Rule of thumb: start with plain functions and data. Build a DSL when the same pattern is written many times and people need to read it at a glance.",
          "Plain configuration in YAML, TOML or JSON is the alternative when you only need data and no logic.",
          "The five internal tricks from this lesson: operator overloading, method chaining, decorators, with blocks, and declarative class bodies with descriptors.",
        ],
        cards: [ { "k": "pipeline", "title": "How every DSL works", "rows": [ [ "Capture", "code or text that says what, not how" ], [ "Describe", "a tree, a registry, a schema: plain data" ], [ "Interpret", "later, turn it into SQL, HTML, a decision" ] ] }, { "k": "internal", "title": "Written by programmers: stay inside Python", "rows": [ [ "Operators", "__gt__ and __and__ return notes", "SQLAlchemy, pandas, pathlib" ], [ "Chaining", "each method returns a new object", "Django querysets, Polars" ], [ "Decorators", "register a function when it is defined", "Flask, pytest, Click" ], [ "With blocks", "enter and exit code makes indentation nest", "Airflow, PyMC" ], [ "Class bodies", "__set_name__ and descriptors", "Pydantic, Django models" ] ] }, { "k": "external", "title": "Text from outside: parse a string", "rows": [ [ "ast module", "Python syntax, checked against an allow-list", "rules, formulas, filters" ], [ "Own grammar", "tokenizer, parser, interpreter", "regex, SQL, Jinja, Lark" ] ] }, { "k": "warning", "title": "Before you build one", "text": "A DSL has to be learned, debugged and documented. If plain functions and a dict do the job, use those." } ],
      },
    ],
  },
];

// ── Narration helpers shared by the page, verify.mjs and tools/narrate.py, so all three agree on what is spoken.
const guidedText = item => typeof item === 'string' ? item : item.t;
const guidedSpoken = raw => raw.replace(/\{[^|}]*\|([^}]*)\}/g, '$1').replace(/`/g, '');
// One sentence at a time gives the voice natural pauses; very short sentences ride along with the next one.
function guidedParts(item) {
  const parts = [];
  for (const bit of guidedSpoken(guidedText(item)).match(/[^.!?]+[.!?]*\s*/g).map(b => b.trim()).filter(Boolean)) {
    if (parts.length && parts[parts.length - 1].length < 30) parts[parts.length - 1] += ' ' + bit;
    else parts.push(bit);
  }
  return parts;
}
// FNV-1a over everything a chapter says: the audio manifest stores it, so stale audio is never played.
function guidedHash(chapter) {
  let x = 0x811c9dc5;
  for (const ch of chapter.say.map(s => guidedParts(s).join('\n')).join('\n\n')) x = Math.imul(x ^ ch.codePointAt(0), 0x01000193);
  return (x >>> 0).toString(16).padStart(8, '0');
}
