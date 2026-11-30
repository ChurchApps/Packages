import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { BUILTIN_FUNCTIONS, createEvalState, DEFAULT_EVAL_LIMITS, evalExpr, evalExprSafe, MAX_DEPTH } from "../src/expression";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const localIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Today shifted by whole years and days, as YYYY-MM-DD. */
const shifted = (years: number, days = 0) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + years);
  d.setDate(d.getDate() + days);
  return localIso(d);
};

function withTimeZone(tz: string, fn: () => void) {
  const before = process.env.TZ;
  process.env.TZ = tz;
  try {
    fn();
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
}

describe("evaluation budget", () => {
  test("defaults", () => {
    assert.deepEqual({ ...DEFAULT_EVAL_LIMITS }, { maxSteps: 10_000, maxDepth: MAX_DEPTH, maxStringLen: 50_000, maxArrayLen: 5_000 });
    assert.deepEqual(createEvalState({ maxSteps: 5 }), { ...DEFAULT_EVAL_LIMITS, maxSteps: 5, steps: 0, depth: 0 });
  });

  test("recursive lambdas hit maxDepth instead of overflowing the JS stack", () => {
    assert.throws(() => evalExpr("map([f => f(f)], g => g(g))"), /recursion is too deep/);
    assert.throws(() => evalExpr("find([1], x => map([f => f(f)], g => g(g)))"), /recursion is too deep/);
    assert.equal(evalExprSafe("map([f => f(f)], g => g(g))", {}, "hidden"), "hidden");
  });

  test("depth is restored after a throw, so later evaluations aren't affected", () => {
    assert.throws(() => evalExpr("map([f => f(f)], g => g(g))"));
    assert.deepEqual(evalExpr("map([1, 2], x => x * 2)"), [2, 4]);
  });

  test("a lambda can recurse a bounded number of times", () => {
    // Countdown through a lambda passed to itself: 10 levels is fine, past maxDepth isn't.
    const countdown = "map([(self, n) => n <= 0 ? 'done' : self(self, n - 1)], f => f(f, N))[0]";
    assert.equal(evalExpr(countdown, { N: 10 }), "done");
    assert.throws(() => evalExpr(countdown, { N: 10 }, { maxDepth: 20 }), /recursion is too deep/);
  });

  test("step budget", () => {
    assert.throws(() => evalExpr("map(xs, x => x + 1)", { xs: range(4000) }), /more than 10000 steps/);
    assert.equal(evalExpr("len(map(xs, x => x))", { xs: range(100) }), 100);
    assert.throws(() => evalExpr("1 + 2 + 3 + 4", {}, { maxSteps: 3 }), /more than 3 steps/);
    assert.throws(() => evalExpr("join(xs, '-')", { xs: range(200) }, { maxSteps: 100 }), /steps/);
    assert.throws(() => evalExpr("split(s, ',')", { s: ",".repeat(200) }, { maxSteps: 100 }), /steps/);
    assert.throws(() => evalExpr("replace(s, 'a', 'b')", { s: "a".repeat(200) }, { maxSteps: 100 }), /steps/);
    assert.throws(() => evalExpr("find(xs, x => false)", { xs: range(200) }, { maxSteps: 100 }), /steps/);
    assert.throws(() => evalExpr("filter(xs, x => true)", { xs: range(200) }, { maxSteps: 100 }), /steps/);
    assert.throws(() => evalExpr("concat(xs, xs)", { xs: range(200) }, { maxSteps: 100 }), /steps/);
  });

  test("string size limits on +, concat, join and replace", () => {
    const s = "a".repeat(30_000);
    assert.throws(() => evalExpr("s + s", { s }), /text longer than 50000/);
    assert.throws(() => evalExpr("concat(s, s)", { s }), /text longer than 50000/);
    assert.throws(() => evalExpr("join([s, s], '')", { s }), /text longer than 50000/);
    assert.throws(() => evalExpr("replace(s, 'a', 'bb')", { s: "a".repeat(5_000) }, { maxStringLen: 9_000 }), /text longer than 9000/);
    assert.equal((evalExpr("s + 'b'", { s }) as string).length, 30_001);
  });

  test("array size limits on literals, spreads, concat, map, filter and split", () => {
    const xs = range(3_000);
    assert.throws(() => evalExpr("[...xs, ...xs]", { xs }), /list longer than 5000/);
    assert.throws(() => evalExpr("concat(xs, xs)", { xs }, { maxSteps: 100_000 }), /list longer than 5000/);
    assert.throws(() => evalExpr("map(xs, x => x)", { xs: range(6_000) }, { maxSteps: 100_000 }), /list longer than 5000/);
    assert.throws(() => evalExpr("filter(xs, x => true)", { xs: range(6_000) }, { maxSteps: 100_000 }), /list longer than 5000/);
    assert.throws(() => evalExpr("split(s, ',')", { s: ",".repeat(6_000) }, { maxSteps: 100_000 }), /list longer than 5000/);
    assert.throws(() => evalExpr("[1, 2, 3]", {}, { maxArrayLen: 2 }), /list longer than 2/);
    assert.equal((evalExpr("[...xs]", { xs }) as unknown[]).length, 3_000);
  });

  test("min and max loop instead of spreading, so huge lists never overflow the stack", () => {
    const big = range(200_000);
    assert.equal(evalExpr("min(xs)", { xs: big }, { maxSteps: 1_000_000 }), 0);
    assert.equal(evalExpr("max(xs)", { xs: big }, { maxSteps: 1_000_000 }), 199_999);
    assert.equal(BUILTIN_FUNCTIONS.max(range(5_000)), 4_999);
    assert.equal(evalExpr("min(3, [1, 2], 'x', null)"), 1);
    assert.equal(evalExpr("max()"), null);
  });

  test("calling BUILTIN_FUNCTIONS directly gets a fresh budget each time", () => {
    assert.deepEqual(BUILTIN_FUNCTIONS.split("a,b"), ["a", "b"]);
    assert.equal(BUILTIN_FUNCTIONS.join(["a", "b"], "+"), "a+b");
    assert.throws(() => BUILTIN_FUNCTIONS.concat("a".repeat(30_000), "a".repeat(30_000)), /text longer/);
  });
});

describe("relational operators with empty values", () => {
  test("null, missing, '' and NaN never compare", () => {
    for (const v of [null, undefined, "", NaN]) {
      const scope = { custom: { v } };
      for (const op of ["<", ">", "<=", ">="]) {
        assert.equal(evalExpr(`custom.v ${op} 0`, scope), false, `${String(v)} ${op} 0`);
        assert.equal(evalExpr(`0 ${op} custom.v`, scope), false, `0 ${op} ${String(v)}`);
      }
    }
    assert.equal(evalExpr("custom.missing >= 0 && custom.missing <= 90", { custom: {} }), false);
    assert.equal(evalExpr("daysSince(custom.d) >= 0 && daysSince(custom.d) <= 90", { custom: { d: "" } }), false);
  });

  test("real values still compare", () => {
    assert.equal(evalExpr("0 >= 0"), true);
    assert.equal(evalExpr("-1 < 0"), true);
    assert.equal(evalExpr("'b' > 'a'"), true);
    assert.equal(evalExpr("custom.n <= 2", { custom: { n: 2 } }), true);
    assert.equal(evalExpr("!(custom.n > 2)", { custom: {} }), true);
  });
});

describe("dates", () => {
  test("API midnight-UTC dates are local calendar dates in every time zone", () => {
    for (const tz of ["America/Los_Angeles", "Pacific/Honolulu", "UTC", "Asia/Tokyo", "Pacific/Kiritimati"]) {
      withTimeZone(tz, () => {
        assert.equal(evalExpr("formatDate(d, 'iso')", { d: "1990-05-15T00:00:00.000Z" }), "1990-05-15", tz);
        assert.equal(evalExpr("formatDate(d, 'iso')", { d: "1990-05-15T00:00:00Z" }), "1990-05-15", tz);
        assert.equal(evalExpr("formatDate(d, 'iso')", { d: "1990-05-15T00:00:00" }), "1990-05-15", tz);
        assert.equal(evalExpr("formatDate(d, 'iso')", { d: "1990-05-15" }), "1990-05-15", tz);
        assert.equal(evalExpr("daysSince(d)", { d: `${shifted(0, -3)}T00:00:00.000Z` }), 3, tz);
      });
    }
  });

  test("other timestamps still parse as instants", () => {
    assert.equal(evalExpr("formatDate(d, 'iso')", { d: "1990-05-15T12:00:00" }), "1990-05-15");
    assert.equal(evalExpr("formatDate(d, 'iso')", { d: "not a date" }), "");
  });

  test("age(date)", () => {
    assert.equal(evalExpr("age(d)", { d: shifted(-30) }), 30);
    assert.equal(evalExpr("age(d)", { d: shifted(-30, 1) }), 29, "birthday tomorrow");
    assert.equal(evalExpr("age(d)", { d: shifted(-30, -1) }), 30);
    assert.equal(evalExpr("age(d)", { d: `${shifted(-30)}T00:00:00.000Z` }), 30);
    assert.equal(evalExpr("age(d)", { d: shifted(0) }), 0);
    assert.equal(evalExpr("age(d)", { d: shifted(0, 1) }), null, "future");
    for (const d of [null, undefined, "", "nope"]) assert.equal(evalExpr("age(d)", { d }), null);
    assert.equal(evalExpr("age(person.birthDate) < 18", { person: {} }), false);
  });

  test("yearsSince(date)", () => {
    assert.equal(evalExpr("yearsSince(d)", { d: shifted(-5) }), 5);
    assert.equal(evalExpr("yearsSince(d)", { d: shifted(-5, 1) }), 4);
    assert.equal(evalExpr("yearsSince(d)", { d: shifted(0, -1) }), 0);
    assert.equal(evalExpr("yearsSince(d)", { d: shifted(2) }), -2);
    assert.equal(evalExpr("yearsSince(d)", { d: "" }), null);
    assert.equal(evalExpr("yearsSince(d) >= 1", { d: null }), false);
  });

  test("today()", () => {
    assert.equal(evalExpr("today()"), localIso(new Date()));
    assert.match(evalExpr("today()") as string, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(evalExpr("daysSince(today())"), 0);
  });
});

describe("JSON-encoded lists", () => {
  const scope = { custom: { tags: "[\"Usher\",\"Greeter\"]", text: "[not json", notList: "{\"a\":1}" } };

  test("list functions accept a raw multiSelect string", () => {
    assert.equal(evalExpr("join(custom.tags)", scope), "Usher, Greeter");
    assert.equal(evalExpr("len(custom.tags)", scope), 2);
    assert.equal(evalExpr("includes(custom.tags, 'Usher')", scope), true);
    assert.equal(evalExpr("includes(custom.tags, 'Ush')", scope), false, "list membership, not substring");
    assert.deepEqual(evalExpr("map(custom.tags, t => lower(t))", scope), ["usher", "greeter"]);
    assert.deepEqual(evalExpr("filter(custom.tags, t => t == 'Greeter')", scope), ["Greeter"]);
    assert.deepEqual(evalExpr("[...custom.tags]", scope), ["Usher", "Greeter"]);
    assert.equal(evalExpr("join(t)", { t: "  [1, 2]" }), "1, 2");
  });

  test("text that isn't a JSON list stays text", () => {
    assert.equal(evalExpr("len(custom.text)", scope), 9);
    assert.equal(evalExpr("includes(custom.text, 'json')", scope), true);
    assert.equal(evalExpr("join(custom.text)", scope), "");
    assert.equal(evalExpr("join(custom.notList)", scope), "");
    assert.equal(evalExpr("len('plain')"), 5);
  });
});
