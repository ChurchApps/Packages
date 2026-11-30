import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  BUILTIN_FUNCTIONS,
  evalExpr,
  evalExprSafe,
  exprCalls,
  exprPaths,
  exprRoots,
  fillTemplate,
  fillUrlTemplate,
  MAX_DEPTH,
  parseExpr,
  templateExprs
} from "../src/expression";

const iso = (daysFromToday: number) => {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const scope = {
  person: { id: "p1", name: { first: "Ann", last: "Lee", display: "Ann Lee" }, contactInfo: { email: "ann@example.com" }, tags: ["a", "b"] },
  custom: { bg_check_status: "Cleared", score: 7, empty: "" },
  items: [{ id: 1, n: 5 }, { id: 2, n: 10 }, { id: 3, n: 15 }]
};

describe("operators", () => {
  test("arithmetic, precedence and grouping", () => {
    assert.equal(evalExpr("1 + 2 * 3", {}), 7);
    assert.equal(evalExpr("(1 + 2) * 3", {}), 9);
    assert.equal(evalExpr("10 % 4 - -1", {}), 3);
    assert.equal(evalExpr("7 / 2", {}), 3.5);
    assert.equal(evalExpr("'a' + 1", {}), "a1");
    assert.equal(evalExpr("'x' + null", {}), "x");
  });

  test("comparison and logic", () => {
    assert.equal(evalExpr("custom.score >= 7 && custom.score < 8", scope), true);
    assert.equal(evalExpr("!true || false", {}), false);
    assert.equal(evalExpr("custom.missing ?? 'fallback'", scope), "fallback");
    assert.equal(evalExpr("custom.empty || 'blank'", scope), "blank");
    assert.equal(evalExpr("custom.score > 5 ? 'high' : 'low'", scope), "high");
    assert.equal(evalExpr("custom.score > 50 ? 'high' : custom.score > 5 ? 'mid' : 'low'", scope), "mid");
  });

  test("== is strict except null equals a missing value", () => {
    assert.equal(evalExpr("1 == '1'", {}), false);
    assert.equal(evalExpr("custom.missing == null", scope), true);
    assert.equal(evalExpr("null == undefined", {}), true);
    assert.equal(evalExpr("custom.bg_check_status != null", scope), true);
    assert.equal(evalExpr("custom.bg_check_status == 'Cleared'", scope), true);
    assert.equal(evalExpr("0 == null", {}), false);
    assert.equal(evalExpr("'' != null", {}), true);
  });

  test("paths, indexes, literals, arrays and objects", () => {
    assert.equal(evalExpr("person.name.first", scope), "Ann");
    assert.equal(evalExpr("person['name']['last']", scope), "Lee");
    assert.equal(evalExpr("items[1].n", scope), 10);
    assert.equal(evalExpr("person.tags.length", scope), 2);
    assert.equal(evalExpr("person.nothing.deeper", scope), undefined);
    assert.deepEqual(evalExpr("[1, ...[2, 3]]", {}), [1, 2, 3]);
    assert.deepEqual(evalExpr("{ a: 1, 'b c': 2, ...{ d: 3 } }", {}), { "a": 1, "b c": 2, "d": 3 });
    assert.equal(evalExpr("'it\\'s'", {}), "it's");
    assert.equal(evalExpr("\"dq\"", {}), "dq");
    assert.equal(evalExpr("1.5 + 1", {}), 2.5);
  });

  test("lambdas", () => {
    assert.deepEqual(evalExpr("map(items, x => x.n * 2)", scope), [10, 20, 30]);
    assert.deepEqual(evalExpr("map(items, (x, i) => i)", scope), [0, 1, 2]);
    assert.deepEqual(evalExpr("filter(items, x => x.n > 5)", scope), [{ id: 2, n: 10 }, { id: 3, n: 15 }]);
    assert.deepEqual(evalExpr("find(items, x => x.id == 3)", scope), { id: 3, n: 15 });
    assert.equal(evalExpr("find(items, x => x.id == 9)", scope), null);
    assert.equal(evalExpr("join(map(filter(items, x => x.n >= 10), x => x.id), '-')", scope), "2-3");
  });
});

describe("syntax errors", () => {
  test("=== and !== are rejected with a pointer to == and !=", () => {
    assert.throws(() => parseExpr("a === b"), /"===" isn't supported; use "=="/);
    assert.throws(() => parseExpr("a !== b"), /"!==" isn't supported; use "!="/);
  });

  test("assignment, method calls and junk are rejected", () => {
    assert.throws(() => parseExpr("a = 1"), /Assignment/);
    assert.throws(() => parseExpr("person.name.first.toLowerCase()"), /Method calls/);
    assert.throws(() => parseExpr("items.map(x => x)"), /Method calls/);
    assert.throws(() => parseExpr("1 +"), /Unexpected end/);
    assert.throws(() => parseExpr("(1"), /Expected "\)"/);
    assert.throws(() => parseExpr("a b"), /Unexpected "b"/);
    assert.throws(() => parseExpr("#"), /Unexpected character/);
    assert.throws(() => parseExpr(""), /empty/);
    assert.throws(() => parseExpr("x;y"), /Unexpected character/);
  });

  test("unknown functions throw at evaluation", () => {
    assert.throws(() => evalExpr("eval('1')", {}), /Unknown function "eval"/);
    assert.throws(() => evalExpr("alert(1)", {}), /Unknown function "alert"/);
    assert.equal(evalExprSafe("alert(1)", {}, "fallback"), "fallback");
  });
});

describe("security", () => {
  test("__proto__, prototype and constructor can't be read", () => {
    assert.throws(() => parseExpr("person.__proto__"), /can't be read/);
    assert.throws(() => parseExpr("person.constructor"), /can't be read/);
    assert.throws(() => parseExpr("person['constructor']"), /can't be read/);
    assert.throws(() => parseExpr("x.prototype"), /can't be read/);
    assert.throws(() => parseExpr("constructor"), /can't be used/);
    assert.throws(() => parseExpr("{ __proto__: 1 }"), /Bad object key/);
    assert.throws(() => parseExpr("__proto__ => 1"), /can't be used|Bad parameter/);
    // A computed key is checked at runtime.
    assert.equal(evalExpr("person[k]", { person: {}, k: "constructor" }), undefined);
    assert.equal(evalExpr("person[k]", { person: {}, k: "__proto__" }), undefined);
    assert.equal(evalExpr("s[k]", { s: "abc", k: "constructor" }), undefined);
  });

  test("inherited properties aren't visible", () => {
    assert.equal(evalExpr("o.toString", { o: {} }), undefined);
    assert.equal(evalExpr("o.hasOwnProperty", { o: {} }), undefined);
    assert.equal(evalExpr("toString", {}), undefined);
  });

  test("built-ins can't be reached through the prototype", () => {
    assert.equal(Object.getPrototypeOf(BUILTIN_FUNCTIONS), null);
    assert.throws(() => evalExpr("hasOwnProperty('x')", {}), /Unknown function/);
    assert.throws(() => evalExpr("valueOf()", {}), /Unknown function/);
    assert.ok(Object.isFrozen(BUILTIN_FUNCTIONS));
  });

  test("object spread drops dangerous keys and never pollutes Object.prototype", () => {
    const evil = JSON.parse("{\"__proto__\": {\"polluted\": true}, \"ok\": 1}");
    const out = evalExpr("{ ...evil }", { evil }) as Record<string, unknown>;
    assert.equal(out.ok, 1);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
    assert.equal(Object.getPrototypeOf(out), Object.prototype);
  });

  test("host functions in scope can't be called", () => {
    let called = false;
    const fn = () => { called = true; return 1; };
    assert.throws(() => evalExpr("fn()", { fn }), /Unknown function "fn"/);
    assert.throws(() => evalExpr("map([1], fn)", { fn }), /Expected a function/);
    assert.equal(called, false);
  });

  test("nesting depth is capped", () => {
    assert.equal(MAX_DEPTH, 200);
    assert.throws(() => parseExpr("(".repeat(300) + "1" + ")".repeat(300)), /nested more than 200/);
    assert.throws(() => parseExpr("!".repeat(300) + "true"), /nested more than 200/);
    assert.throws(() => parseExpr("[".repeat(300) + "]".repeat(300)), /nested more than 200/);
    assert.equal(evalExpr("(".repeat(50) + "1" + ")".repeat(50), {}), 1);
    assert.throws(() => evalExpr(Array(400).fill("1").join(" + "), {}), /too deep/);
  });

  test("overlong expressions are rejected", () => {
    assert.throws(() => parseExpr("'" + "a".repeat(3000) + "'"), /longer than/);
  });
});

describe("templates", () => {
  test("fillTemplate interpolates and blanks null", () => {
    assert.equal(fillTemplate("Hi {person.name.first} {person.name.last}!", scope), "Hi Ann Lee!");
    assert.equal(fillTemplate("[{custom.missing}]", scope), "[]");
    assert.equal(fillTemplate("{ { a: 1 }.a }", {}), "1");
    assert.equal(fillTemplate("{'}'}", {}), "}");
    assert.equal(fillTemplate("plain", {}), "plain");
  });

  test("fillUrlTemplate URL-encodes every interpolation", () => {
    const s = { custom: { id: "a/b?c=d&e#f" }, person: { name: { display: "Ann & Bob" }, contactInfo: { email: "a+b@x.com" } } };
    assert.equal(fillUrlTemplate("https://x.com/applicants/{custom.id}", s), "https://x.com/applicants/a%2Fb%3Fc%3Dd%26e%23f");
    assert.equal(fillUrlTemplate("https://x.com/new?email={person.contactInfo.email}&name={person.name.display}", s), "https://x.com/new?email=a%2Bb%40x.com&name=Ann%20%26%20Bob");
    // A value can't change the protocol or host.
    assert.equal(fillUrlTemplate("/{v}", { v: "/evil.com" }), "/%2Fevil.com");
    assert.equal(fillUrlTemplate("{v}", { v: "javascript:alert(1)" }), "javascript%3Aalert(1)");
  });

  test("templateExprs and brace errors", () => {
    assert.deepEqual(templateExprs("a {x} b {y.z}"), ["x", "y.z"]);
    assert.throws(() => templateExprs("a {x"), /Unclosed/);
    assert.throws(() => templateExprs("a }"), /Unmatched/);
    assert.throws(() => templateExprs("a {}"), /Empty/);
  });
});

describe("static analysis", () => {
  test("exprRoots ignores lambda parameters", () => {
    assert.deepEqual([...exprRoots("custom.a || map(items, x => x.id + person.id)")].sort(), ["custom", "items", "person"]);
  });

  test("exprCalls lists functions", () => {
    assert.deepEqual([...exprCalls("daysSince(custom.d) > 7 && isNotEmpty(lower(x))")].sort(), ["daysSince", "isNotEmpty", "lower"]);
  });

  test("exprPaths lists full static paths", () => {
    assert.deepEqual([...exprPaths("daysSince(custom.bg_check_date) > 700 && person.name.first != '' && row[k]")].sort(), ["custom.bg_check_date", "k", "person.name.first", "row"]);
    assert.deepEqual([...exprPaths("map(list, custom => custom.x)")], ["list"]);
  });
});

describe("built-in functions", () => {
  const e = (src: string, s: Record<string, unknown> = {}) => evalExpr(src, s);

  test("the whitelist is exactly the documented set", () => {
    assert.deepEqual(Object.keys(BUILTIN_FUNCTIONS).sort(), [
      "abs", "age", "coalesce", "concat", "daysSince", "daysUntil", "endsWith", "filter", "find", "formatCurrency", "formatDate", "formatNumber", "includes", "isEmpty", "isNotEmpty",
      "join", "len", "lower", "map", "max", "min", "replace", "round", "split", "startsWith", "today", "toNumber", "toString", "trim", "upper", "urlEncode", "yearsSince"
    ].sort());
  });

  test("dates", () => {
    assert.equal(e("daysSince(d)", { d: iso(-10) }), 10);
    assert.equal(e("daysUntil(d)", { d: iso(5) }), 5);
    assert.equal(e("daysSince(d)", { d: iso(0) }), 0);
    assert.equal(e("daysSince(null)"), null);
    assert.equal(e("daysSince('not a date')"), null);
    assert.equal(e("formatDate('2026-03-05', 'iso')"), "2026-03-05");
    assert.equal(e("formatDate('')"), "");
    assert.ok(String(e("formatDate('2026-03-05')")).includes("2026"));
    assert.ok(String(e("formatDate('2026-03-05', 'long')")).includes("2026"));
  });

  test("numbers and currency", () => {
    assert.match(String(e("formatCurrency(1234.5)")), /1,234\.50/);
    assert.match(String(e("formatCurrency(5, 'EUR')")), /5\.00/);
    assert.equal(e("formatCurrency(null)"), "");
    assert.equal(e("formatNumber(1234567)"), "1,234,567");
    assert.equal(e("formatNumber(2, 2)"), "2.00");
    assert.equal(e("abs(-3)"), 3);
    assert.equal(e("round(2.567, 2)"), 2.57);
    assert.equal(e("round(2.5)"), 3);
    assert.equal(e("min(3, 1, 2)"), 1);
    assert.equal(e("max([3, 9, 2])"), 9);
    assert.equal(e("min()"), null);
    assert.equal(e("toNumber('42')"), 42);
    assert.equal(e("toNumber('abc')"), null);
    assert.equal(e("toNumber('')"), null);
  });

  test("text", () => {
    assert.equal(e("lower('AbC')"), "abc");
    assert.equal(e("upper('abc')"), "ABC");
    assert.equal(e("trim('  x ')"), "x");
    assert.equal(e("concat('a', 1, null, 'b')"), "a1b");
    assert.deepEqual(e("concat([1], [2, 3], 4)"), [1, 2, 3, 4]);
    assert.equal(e("replace('a-b-c', '-', '/')"), "a/b/c");
    assert.equal(e("replace('a.b', '.', '')"), "ab");
    assert.equal(e("startsWith('https://x', 'https://')"), true);
    assert.equal(e("endsWith('file.pdf', '.pdf')"), true);
    assert.deepEqual(e("split('a, b,c')"), ["a", "b", "c"]);
    assert.deepEqual(e("split('a|b', '|')"), ["a", "b"]);
    assert.deepEqual(e("split('')"), []);
    assert.equal(e("join(['a', 'b'])"), "a, b");
    assert.equal(e("toString(null)"), "");
    assert.equal(e("toString(5)"), "5");
    assert.equal(e("urlEncode('a b&c')"), "a%20b%26c");
  });

  test("collections and emptiness", () => {
    assert.equal(e("includes(['a', 'b'], 'b')"), true);
    assert.equal(e("includes('hello', 'ell')"), true);
    assert.equal(e("includes(null, 'x')"), false);
    assert.equal(e("len([1, 2])"), 2);
    assert.equal(e("len('abc')"), 3);
    assert.equal(e("len({ a: 1 })"), 1);
    assert.equal(e("len(null)"), 0);
    assert.equal(e("coalesce(null, '', 'x', 'y')"), "x");
    assert.equal(e("coalesce(null)"), null);
    assert.equal(e("coalesce(0, 1)"), 0);
    for (const v of ["null", "''", "'  '", "[]", "{}", "missing"]) assert.equal(e(`isEmpty(${v})`), true, v);
    for (const v of ["0", "false", "'x'", "[1]", "{ a: 1 }"]) assert.equal(e(`isNotEmpty(${v})`), true, v);
    assert.deepEqual(e("map(null, x => x)"), []);
  });
});
