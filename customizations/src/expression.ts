/**
 * A small, side-effect-free expression language for customization manifests. Manifests are data, so this never calls
 * eval or new Function: it tokenizes, parses into an AST, and evaluates against plain JSON values, lambdas written in
 * the language, and the whitelisted BUILTIN_FUNCTIONS below. Nothing here can make a request or reach host code.
 *
 * Grammar: literals ('text', "text", 12, 1.5, true, false, null), arrays [a, ...b], objects { a: 1, 'b': x, ...c },
 * paths (person.name.display, custom.bg_check_status, row['id'], items[0]), calls f(x), lambdas x => x.id and
 * (a, b) => a + b, ! - + * / % < > <= >= == != && || ?? and a ? b : c, with parentheses for grouping.
 *
 * `==` / `!=` are strict, except that null and undefined (a missing value) equal each other. `===` / `!==` are
 * rejected with a syntax error so authors don't assume JavaScript's two kinds of equality. `<` `>` `<=` `>=` are
 * false whenever either side is null, missing, '' or NaN, so an empty date or number never matches a range.
 *
 * Every evaluation runs on a budget (EvalLimits): run-time nesting (including recursion through lambdas), total
 * steps, and the size of any text or list it builds. Exceeding one throws, which evalExprSafe turns into a fallback.
 */

type Node =
  | { t: "lit"; v: unknown }
  | { t: "id"; name: string }
  | { t: "get"; obj: Node; key: Node }
  | { t: "call"; fn: string; args: Node[] }
  | { t: "lambda"; params: string[]; body: Node }
  | { t: "arr"; items: { spread: boolean; value: Node }[] }
  | { t: "obj"; props: ({ spread: true; value: Node } | { spread: false; key: string; value: Node })[] }
  | { t: "un"; op: string; arg: Node }
  | { t: "bin"; op: string; l: Node; r: Node }
  | { t: "cond"; test: Node; then: Node; else: Node };

/** A parsed expression. Opaque to callers; use it with the analyzers or keep it to check syntax. */
export type ExprNode = Node;

export type Scope = Record<string, unknown>;

/** Maximum nesting for parsing and evaluation; deeper expressions throw instead of exhausting the stack. */
export const MAX_DEPTH = 200;
/** Expressions longer than this are rejected; a manifest has no reason to need more. */
export const MAX_EXPRESSION_LENGTH = 2000;

export const FORBIDDEN_KEYS: ReadonlySet<string> = new Set(["__proto__", "prototype", "constructor"]);

// ---------------------------------------------------------------------------------------------------------------
// Evaluation budget
// ---------------------------------------------------------------------------------------------------------------

/** Limits on one evaluation, so a hostile or careless expression can't hang a screen or exhaust memory. */
export interface EvalLimits {
  /** Nodes evaluated plus loop iterations in built-ins (map, filter, find, concat, join, replace, split). */
  maxSteps: number;
  /** Nesting of evaluation and lambda calls, counted at run time (so recursive lambdas are caught too). */
  maxDepth: number;
  /** Longest text `+`, concat, join or replace may build. */
  maxStringLen: number;
  /** Longest list an array literal, spread, concat, map, filter or split may build. */
  maxArrayLen: number;
}

/** Mutable state threaded through one evaluation and every lambda it creates. */
export interface EvalState extends EvalLimits {
  steps: number;
  depth: number;
}

export const DEFAULT_EVAL_LIMITS: Readonly<EvalLimits> = Object.freeze({ maxSteps: 10_000, maxDepth: MAX_DEPTH, maxStringLen: 50_000, maxArrayLen: 5_000 });

export function createEvalState(limits: Partial<EvalLimits> = {}): EvalState {
  return { ...DEFAULT_EVAL_LIMITS, ...limits, steps: 0, depth: 0 };
}

function step(state: EvalState, n = 1): void {
  state.steps += n;
  if (state.steps > state.maxSteps) throw new Error(`Expression took more than ${state.maxSteps} steps`);
}

function checkStringLen(state: EvalState, len: number): void {
  if (len > state.maxStringLen) throw new Error(`Expression built text longer than ${state.maxStringLen} characters`);
}

function checkArrayLen(state: EvalState, len: number): void {
  if (len > state.maxArrayLen) throw new Error(`Expression built a list longer than ${state.maxArrayLen} items`);
}

/** Run `fn` one level deeper; the depth is restored however `fn` exits. */
function deeper<T>(state: EvalState, fn: () => T): T {
  state.depth++;
  try {
    if (state.depth > state.maxDepth) throw new Error("Expression recursion is too deep");
    return fn();
  } finally {
    state.depth--;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Values & helpers
// ---------------------------------------------------------------------------------------------------------------

/** Lambdas created by the evaluator. Built-ins only ever call functions from this set, never host functions. */
const lambdas = new WeakSet<object>();
type Lambda = (...args: unknown[]) => unknown;
const isLambda = (f: unknown): f is Lambda => typeof f === "function" && lambdas.has(f);
const callLambda = (f: unknown, ...args: unknown[]) => {
  if (!isLambda(f)) throw new Error("Expected a function (x => ...)");
  return f(...args);
};

/** Raw JSON-encoded lists (how multiSelect values are sometimes stored) longer than this aren't parsed. */
const MAX_JSON_LIST_LENGTH = 1_000_000;

/** An array, or a JSON-encoded array string such as a raw multiSelect value '["a","b"]'; null for anything else. */
function asList(v: unknown): unknown[] | null {
  if (Array.isArray(v)) return v;
  if (typeof v === "string" && v.length <= MAX_JSON_LIST_LENGTH && v.trimStart().startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(v);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Not JSON; treat it as text.
    }
  }
  return null;
}

const arr = (v: unknown): unknown[] => asList(v) ?? [];
const str = (v: unknown): string => (v === null || v === undefined ? "" : String(v));
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "" || typeof v === "boolean") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Values relational operators refuse to compare: JavaScript would treat null and "" as 0. */
const isBlank = (v: unknown) => v === null || v === undefined || v === "" || (typeof v === "number" && Number.isNaN(v));

/** YYYY-MM-DD, optionally at exactly midnight UTC ("1990-05-15T00:00:00.000Z", how the API serializes date-only columns). */
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.000)?Z?)?$/;
const DAY_MS = 86400000;

/**
 * Date-only values (how ChurchApps stores birthdays and custom dates) are local calendar dates, not UTC midnight,
 * so "1990-05-15" and "1990-05-15T00:00:00.000Z" are May 15 in every time zone.
 */
function toDate(v: unknown): Date | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  if (typeof v === "string") {
    const m = DATE_ONLY.exec(v);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  if (typeof v !== "string" && typeof v !== "number") return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** Whole calendar days between two dates, ignoring time of day and DST shifts. */
const dayDiff = (from: Date, to: Date) => Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS);
const pad = (n: number) => String(n).padStart(2, "0");
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Whole years from `from` to a later `to` (a birthday counts on the day it falls). */
function wholeYears(from: Date, to: Date): number {
  let years = to.getFullYear() - from.getFullYear();
  if (to.getMonth() < from.getMonth() || (to.getMonth() === from.getMonth() && to.getDate() < from.getDate())) years--;
  return years;
}

/** Signed whole years from `date` to today: negative for future dates. */
function yearsSince(d: unknown): number | null {
  const date = toDate(d);
  if (!date) return null;
  const now = new Date();
  return startOfDay(date) <= startOfDay(now) ? wholeYears(date, now) : -wholeYears(now, date);
}

/** Age in whole years; null when the date is empty, invalid or in the future. */
function age(d: unknown): number | null {
  const date = toDate(d);
  if (!date || startOfDay(date) > startOfDay(new Date())) return null;
  return wholeYears(date, new Date());
}

function formatDate(v: unknown, format?: unknown): string {
  const d = toDate(v);
  if (!d) return "";
  switch (format) {
    case "iso": return isoDay(d);
    case "long": return d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
    case "monthDay": return d.toLocaleDateString(undefined, { month: "long", day: "numeric" });
    case "monthYear": return d.toLocaleDateString(undefined, { year: "numeric", month: "long" });
    case "dateTime": return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    default: return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }
}

function formatCurrency(v: unknown, currency?: unknown): string {
  const n = num(v);
  if (n === null) return "";
  const code = typeof currency === "string" && /^[A-Za-z]{3}$/.test(currency) ? currency.toUpperCase() : "USD";
  return new Intl.NumberFormat(undefined, { style: "currency", currency: code }).format(n);
}

function formatNumber(v: unknown, decimals?: unknown): string {
  const n = num(v);
  if (n === null) return "";
  const d = num(decimals);
  const digits = d === null ? undefined : Math.max(0, Math.min(10, Math.floor(d)));
  return new Intl.NumberFormat(undefined, digits === undefined ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

function isEmpty(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object" && !(v instanceof Date)) return Object.keys(v as object).length === 0;
  return false;
}

/** Numbers among the arguments, flattening list arguments one level. */
function numbersOf(state: EvalState, args: unknown[]): number[] {
  const out: number[] = [];
  for (const a of args) {
    for (const v of Array.isArray(a) ? a : [a]) {
      step(state);
      const n = num(v);
      if (n !== null) out.push(n);
    }
  }
  return out;
}

/** Smallest (dir 1) or largest (dir -1) number in a loop, so huge lists never overflow the call stack like Math.min(...n). */
function extreme(state: EvalState, args: unknown[], dir: 1 | -1): number | null {
  let best: number | null = null;
  for (const n of numbersOf(state, args)) if (best === null || (dir === 1 ? n < best : n > best)) best = n;
  return best;
}

function concat(state: EvalState, ...args: unknown[]): unknown {
  if (Array.isArray(args[0])) {
    const out: unknown[] = [];
    for (const a of args) {
      for (const v of Array.isArray(a) ? a : [a]) {
        step(state);
        out.push(v);
        checkArrayLen(state, out.length);
      }
    }
    return out;
  }
  let text = "";
  for (const a of args) {
    step(state);
    const s = str(a);
    checkStringLen(state, text.length + s.length);
    text += s;
  }
  return text;
}

function join(state: EvalState, list: unknown, sep?: unknown): string {
  const separator = sep === undefined ? ", " : str(sep);
  let text = "";
  let first = true;
  for (const v of arr(list)) {
    step(state);
    const s = str(v);
    const add = first ? s : separator + s;
    checkStringLen(state, text.length + add.length);
    text += add;
    first = false;
  }
  return text;
}

function split(state: EvalState, s: unknown, sep?: unknown): string[] {
  const text = str(s);
  if (text === "") return [];
  const parts = text.split(sep === undefined ? "," : str(sep));
  checkArrayLen(state, parts.length);
  step(state, parts.length);
  return parts.map(x => x.trim());
}

function replace(state: EvalState, s: unknown, search: unknown, replacement: unknown): string {
  const text = str(s);
  const find = str(search);
  if (find === "") return text;
  const parts = text.split(find);
  step(state, parts.length);
  const by = str(replacement);
  checkStringLen(state, text.length + (parts.length - 1) * (by.length - find.length));
  return parts.join(by);
}

function mapList(state: EvalState, list: unknown, fn: unknown): unknown[] {
  const items = arr(list);
  checkArrayLen(state, items.length);
  const out: unknown[] = [];
  for (let i = 0; i < items.length; i++) {
    step(state);
    out.push(callLambda(fn, items[i], i));
  }
  return out;
}

function filterList(state: EvalState, list: unknown, fn: unknown): unknown[] {
  const items = arr(list);
  checkArrayLen(state, items.length);
  const out: unknown[] = [];
  for (let i = 0; i < items.length; i++) {
    step(state);
    if (callLambda(fn, items[i], i)) out.push(items[i]);
  }
  return out;
}

function findInList(state: EvalState, list: unknown, fn: unknown): unknown {
  const items = arr(list);
  for (let i = 0; i < items.length; i++) {
    step(state);
    if (callLambda(fn, items[i], i)) return items[i] ?? null;
  }
  return null;
}

function includes(hay: unknown, needle: unknown): boolean {
  const list = asList(hay);
  if (list) return list.includes(needle);
  return typeof hay === "string" ? hay.includes(str(needle)) : false;
}

function len(v: unknown): number {
  const list = asList(v);
  if (list) return list.length;
  if (typeof v === "string") return v.length;
  return v && typeof v === "object" ? Object.keys(v).length : 0;
}

type Builtin = (...args: unknown[]) => unknown;
type BuiltinImpl = (state: EvalState, ...args: unknown[]) => unknown;

/** Built-ins that don't loop or allocate in proportion to their input ignore the evaluation state. */
const pure = (fn: Builtin): BuiltinImpl => (_state, ...args) => fn(...args);

/** The implementations, keyed by name. A null-prototype object, so "constructor" or "toString" lookups never reach Object.prototype. */
const BUILTIN_IMPLS: Readonly<Record<string, BuiltinImpl>> = Object.freeze(Object.assign(Object.create(null) as Record<string, BuiltinImpl>, {
  daysSince: pure((d: unknown) => { const date = toDate(d); return date ? dayDiff(date, new Date()) : null; }),
  daysUntil: pure((d: unknown) => { const date = toDate(d); return date ? dayDiff(new Date(), date) : null; }),
  age: pure(age),
  yearsSince: pure(yearsSince),
  today: pure(() => isoDay(new Date())),
  formatDate: pure(formatDate),
  formatCurrency: pure(formatCurrency),
  formatNumber: pure(formatNumber),
  lower: pure((s: unknown) => str(s).toLowerCase()),
  upper: pure((s: unknown) => str(s).toUpperCase()),
  trim: pure((s: unknown) => str(s).trim()),
  concat,
  coalesce: pure((...args: unknown[]) => { for (const a of args) if (a !== null && a !== undefined && a !== "") return a; return null; }),
  includes: pure(includes),
  len: pure(len),
  map: mapList,
  filter: filterList,
  find: findInList,
  join,
  split,
  replace,
  startsWith: pure((s: unknown, prefix: unknown) => str(s).startsWith(str(prefix))),
  endsWith: pure((s: unknown, suffix: unknown) => str(s).endsWith(str(suffix))),
  abs: pure((n: unknown) => { const v = num(n); return v === null ? null : Math.abs(v); }),
  round: pure((n: unknown, digits?: unknown) => {
    const v = num(n);
    if (v === null) return null;
    const d = Math.max(0, Math.min(10, Math.floor(num(digits) ?? 0)));
    const f = 10 ** d;
    return Math.round(v * f) / f;
  }),
  min: (state: EvalState, ...args: unknown[]) => extreme(state, args, 1),
  max: (state: EvalState, ...args: unknown[]) => extreme(state, args, -1),
  toNumber: pure((v: unknown) => num(v)),
  toString: pure((v: unknown) => str(v)),
  urlEncode: pure((v: unknown) => encodeURIComponent(str(v))),
  isEmpty: pure(isEmpty),
  isNotEmpty: pure((v: unknown) => !isEmpty(v))
}));

/**
 * The only functions expressions can call. A null-prototype object, so "constructor" or "toString" lookups never
 * reach Object.prototype. Called directly, each call gets a fresh evaluation budget.
 */
export const BUILTIN_FUNCTIONS: Readonly<Record<string, Builtin>> = Object.freeze(Object.assign(
  Object.create(null) as Record<string, Builtin>,
  Object.fromEntries(Object.keys(BUILTIN_IMPLS).map(name => [name, (...args: unknown[]) => BUILTIN_IMPLS[name](createEvalState(), ...args)]))
));

const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

// ---------------------------------------------------------------------------------------------------------------
// Tokenizer & parser
// ---------------------------------------------------------------------------------------------------------------

const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")|([A-Za-z_$][\w$]*)|(\.\.\.|===|!==|=>|\?\?|&&|\|\||==|!=|<=|>=|[!+\-*/%<>?:.,()[\]{}]))/y;

function tokenize(src: string): string[] {
  const tokens: string[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < src.length) {
    if (/^\s*$/.test(src.slice(TOKEN.lastIndex))) break;
    const start = TOKEN.lastIndex;
    const m = TOKEN.exec(src);
    if (!m) {
      const ch = src.slice(start).trimStart()[0];
      if (ch === "=") throw new Error(`Assignment "=" isn't allowed; compare with "==" in expression: ${src}`);
      throw new Error(`Unexpected character "${ch}" at ${start} in expression: ${src}`);
    }
    const tok = m[1] ?? m[2] ?? m[3] ?? m[4];
    if (tok === "===" || tok === "!==") throw new Error(`"${tok}" isn't supported; use "${tok === "===" ? "==" : "!="}" (already strict) in expression: ${src}`);
    tokens.push(tok);
  }
  return tokens;
}

const KEYWORDS = new Set(["true", "false", "null", "undefined"]);
const isIdent = (tok: string | undefined) => !!tok && /^[A-Za-z_$][\w$]*$/.test(tok) && !KEYWORDS.has(tok);
/** Only \' \" \\ \n \t are escapes; anything else stays as written. */
const unquote = (tok: string) => tok.slice(1, -1).replace(/\\(['"\\nt])/g, (_, c) => (c === "n" ? "\n" : c === "t" ? "\t" : c));

function parse(src: string): Node {
  if (typeof src !== "string") throw new Error("Expression must be a string");
  if (src.length > MAX_EXPRESSION_LENGTH) throw new Error(`Expression is longer than ${MAX_EXPRESSION_LENGTH} characters`);
  const tokens = tokenize(src);
  if (tokens.length === 0) throw new Error("Expression is empty");
  let pos = 0;
  let depth = 0;
  const peek = (o = 0) => tokens[pos + o];
  const take = (expected?: string) => {
    const tok = tokens[pos++];
    if (expected !== undefined && tok !== expected) throw new Error(`Expected "${expected}" but found "${tok ?? "end"}" in expression: ${src}`);
    if (tok === undefined) throw new Error(`Unexpected end of expression: ${src}`);
    return tok;
  };
  const nested = <T>(fn: () => T): T => {
    if (++depth > MAX_DEPTH) throw new Error(`Expression is nested more than ${MAX_DEPTH} levels deep`);
    try {
      return fn();
    } finally {
      depth--;
    }
  };

  const binary = (ops: string[], next: () => Node) => (): Node => {
    let node = next();
    while (ops.includes(peek())) {
      const op = take();
      node = { t: "bin", op, l: node, r: next() };
    }
    return node;
  };

  /** "(a, b) =>" or "a =>" starting at the current token? */
  const lambdaParams = (): string[] | null => {
    if (isIdent(peek()) && peek(1) === "=>") return [peek()];
    if (peek() !== "(") return null;
    let i = 1;
    const params: string[] = [];
    if (peek(i) === ")") return peek(i + 1) === "=>" ? params : null;
    for (;;) {
      if (!isIdent(peek(i))) return null;
      params.push(peek(i));
      i++;
      if (peek(i) === ",") { i++; continue; }
      if (peek(i) === ")" && peek(i + 1) === "=>") return params;
      return null;
    }
  };

  const expression = (): Node => nested(() => {
    const params = lambdaParams();
    if (params) {
      for (const p of params) if (FORBIDDEN_KEYS.has(p)) throw new Error(`Bad parameter name "${p}" in expression: ${src}`);
      if (params.length === 1 && peek() !== "(") take();
      else { take("("); while (peek() !== ")") take(); take(")"); }
      take("=>");
      return { t: "lambda", params, body: expression() };
    }
    return conditional();
  });

  const primary = (): Node => {
    const tok = take();
    if (tok === "(") {
      const inner = expression();
      take(")");
      return inner;
    }
    if (tok === "[") {
      const items: { spread: boolean; value: Node }[] = [];
      while (peek() !== "]") {
        const spread = peek() === "..." ? (take(), true) : false;
        items.push({ spread, value: expression() });
        if (peek() !== "]") take(",");
      }
      take("]");
      return { t: "arr", items };
    }
    if (tok === "{") {
      const props: Extract<Node, { t: "obj" }>["props"] = [];
      while (peek() !== "}") {
        if (peek() === "...") {
          take("...");
          props.push({ spread: true, value: expression() });
        } else {
          const keyTok = take();
          const key = keyTok[0] === "'" || keyTok[0] === "\"" ? unquote(keyTok) : keyTok;
          if (!/^[\w$'"]/.test(keyTok) || FORBIDDEN_KEYS.has(key)) throw new Error(`Bad object key "${keyTok}" in expression: ${src}`);
          if (peek() === ":") { take(":"); props.push({ spread: false, key, value: expression() }); } else props.push({ spread: false, key, value: { t: "id", name: key } });
        }
        if (peek() !== "}") take(",");
      }
      take("}");
      return { t: "obj", props };
    }
    if (/^\d/.test(tok)) return { t: "lit", v: Number(tok) };
    if (tok[0] === "'" || tok[0] === "\"") return { t: "lit", v: unquote(tok) };
    if (tok === "true" || tok === "false") return { t: "lit", v: tok === "true" };
    if (tok === "null") return { t: "lit", v: null };
    if (tok === "undefined") return { t: "lit", v: undefined };
    if (!isIdent(tok)) throw new Error(`Unexpected "${tok}" in expression: ${src}`);
    if (FORBIDDEN_KEYS.has(tok)) throw new Error(`"${tok}" can't be used in expressions: ${src}`);
    if (peek() === "(") {
      take("(");
      const args: Node[] = [];
      while (peek() !== ")") {
        args.push(expression());
        if (peek() !== ")") take(",");
      }
      take(")");
      return { t: "call", fn: tok, args };
    }
    return { t: "id", name: tok };
  };

  const postfix = (): Node => {
    let node = primary();
    for (;;) {
      if (peek() === ".") {
        take(".");
        const key = take();
        if (!/^[A-Za-z_$\d]/.test(key)) throw new Error(`Bad property "${key}" in expression: ${src}`);
        if (FORBIDDEN_KEYS.has(key)) throw new Error(`Property "${key}" can't be read in expressions: ${src}`);
        if (peek() === "(") throw new Error(`Method calls like ".${key}(...)" aren't supported; call a built-in function instead, e.g. ${key}(value, ...), in expression: ${src}`);
        node = { t: "get", obj: node, key: { t: "lit", v: key } };
      } else if (peek() === "[") {
        take("[");
        const key = expression();
        take("]");
        if (key.t === "lit" && FORBIDDEN_KEYS.has(String(key.v))) throw new Error(`Property "${String(key.v)}" can't be read in expressions: ${src}`);
        node = { t: "get", obj: node, key };
      } else return node;
    }
  };

  const unary = (): Node => (peek() === "!" || peek() === "-" ? nested(() => ({ t: "un", op: take(), arg: unary() })) : postfix());
  const multiplicative = binary(["*", "/", "%"], unary);
  const additive = binary(["+", "-"], multiplicative);
  const relational = binary(["<", ">", "<=", ">="], additive);
  const equality = binary(["==", "!="], relational);
  const and = binary(["&&"], equality);
  const or = binary(["||"], and);
  const coalesce = binary(["??"], or);
  const conditional = (): Node => {
    const test = coalesce();
    if (peek() !== "?") return test;
    take("?");
    const then = expression();
    take(":");
    return { t: "cond", test, then, else: expression() };
  };

  const root = expression();
  if (pos < tokens.length) throw new Error(`Unexpected "${tokens[pos]}" in expression: ${src}`);
  return root;
}

// ---------------------------------------------------------------------------------------------------------------
// Evaluator
// ---------------------------------------------------------------------------------------------------------------

function getProp(obj: unknown, key: unknown): unknown {
  if (obj === null || obj === undefined) return undefined;
  if (typeof obj !== "object" && typeof obj !== "string") return undefined;
  const k = String(key);
  if (FORBIDDEN_KEYS.has(k)) return undefined;
  return hasOwn(Object(obj), k) ? (obj as Record<string, unknown>)[k] : undefined;
}

const looseEq = (l: unknown, r: unknown) => (l === null || l === undefined ? r === null || r === undefined : l === r);

function evaluate(node: Node, scope: Scope, state: EvalState): unknown {
  return deeper(state, () => {
    step(state);
    return evaluateNode(node, scope, state);
  });
}

function evaluateNode(node: Node, scope: Scope, state: EvalState): unknown {
  switch (node.t) {
    case "lit": return node.v;
    case "id": return hasOwn(scope, node.name) ? scope[node.name] : undefined;
    case "get": return getProp(evaluate(node.obj, scope, state), evaluate(node.key, scope, state));
    case "lambda": {
      // Lambdas share the evaluation's state, so recursion through them counts toward maxDepth and maxSteps.
      const fn = (...args: unknown[]) => deeper(state, () => {
        const inner: Scope = Object.assign(Object.create(null), scope);
        node.params.forEach((p, i) => { inner[p] = args[i]; });
        return evaluate(node.body, inner, state);
      });
      lambdas.add(fn);
      return fn;
    }
    case "call": {
      const args = node.args.map(a => evaluate(a, scope, state));
      const local = hasOwn(scope, node.fn) ? scope[node.fn] : undefined;
      if (isLambda(local)) return local(...args);
      if (!hasOwn(BUILTIN_IMPLS, node.fn)) throw new Error(`Unknown function "${node.fn}"`);
      return BUILTIN_IMPLS[node.fn](state, ...args);
    }
    case "arr": {
      const out: unknown[] = [];
      for (const item of node.items) {
        const v = evaluate(item.value, scope, state);
        if (item.spread) {
          for (const x of arr(v)) {
            step(state);
            out.push(x);
            checkArrayLen(state, out.length);
          }
        } else {
          out.push(v);
          checkArrayLen(state, out.length);
        }
      }
      return out;
    }
    case "obj": {
      const out: Record<string, unknown> = {};
      for (const p of node.props) {
        const v = evaluate(p.value, scope, state);
        if (p.spread) {
          if (v && typeof v === "object" && !Array.isArray(v)) {
            for (const [k, val] of Object.entries(v)) {
              step(state);
              if (!FORBIDDEN_KEYS.has(k)) out[k] = val;
            }
          }
        } else out[p.key] = v;
      }
      return out;
    }
    case "un": {
      const v = evaluate(node.arg, scope, state);
      return node.op === "!" ? !v : -Number(v);
    }
    case "cond": return evaluate(node.test, scope, state) ? evaluate(node.then, scope, state) : evaluate(node.else, scope, state);
    case "bin": {
      const l = evaluate(node.l, scope, state);
      switch (node.op) {
        case "&&": return l && evaluate(node.r, scope, state);
        case "||": return l || evaluate(node.r, scope, state);
        case "??": return l ?? evaluate(node.r, scope, state);
      }
      const r = evaluate(node.r, scope, state);
      switch (node.op) {
        case "==": return looseEq(l, r);
        case "!=": return !looseEq(l, r);
        case "<":
        case ">":
        case "<=":
        case ">=":
          // A missing value is never less or greater than anything (JavaScript would say null >= 0 && null <= 90).
          if (isBlank(l) || isBlank(r)) return false;
          if (node.op === "<") return (l as number) < (r as number);
          if (node.op === ">") return (l as number) > (r as number);
          if (node.op === "<=") return (l as number) <= (r as number);
          return (l as number) >= (r as number);
        case "-": return Number(l) - Number(r);
        case "*": return Number(l) * Number(r);
        case "/": return Number(l) / Number(r);
        case "%": return Number(l) % Number(r);
      }
      if (typeof l === "number" && typeof r === "number") return l + r;
      const a = str(l);
      const b = str(r);
      checkStringLen(state, a.length + b.length);
      return a + b;
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Static analysis
// ---------------------------------------------------------------------------------------------------------------

interface Analysis { free: Set<string>; calls: Set<string>; paths: Set<string> }

/** "custom.bg_check_status" for a chain of literal property reads from a free name; null otherwise. */
function staticPath(node: Node, bound: Set<string>): string | null {
  if (node.t === "id") return bound.has(node.name) ? null : node.name;
  if (node.t === "get" && node.key.t === "lit" && (typeof node.key.v === "string" || typeof node.key.v === "number")) {
    const base = staticPath(node.obj, bound);
    return base === null ? null : `${base}.${node.key.v}`;
  }
  return null;
}

function analyze(node: Node, bound: Set<string>, out: Analysis, inChain = false): Analysis {
  switch (node.t) {
    case "id":
      if (!bound.has(node.name)) {
        out.free.add(node.name);
        if (!inChain) out.paths.add(node.name);
      }
      break;
    case "get": {
      const path = staticPath(node, bound);
      if (path !== null && !inChain) out.paths.add(path);
      analyze(node.obj, bound, out, path !== null);
      if (path === null) analyze(node.key, bound, out);
      break;
    }
    case "call":
      if (!bound.has(node.fn)) out.calls.add(node.fn);
      node.args.forEach(a => analyze(a, bound, out));
      break;
    case "lambda": analyze(node.body, new Set([...bound, ...node.params]), out); break;
    case "arr": node.items.forEach(i => analyze(i.value, bound, out)); break;
    case "obj": node.props.forEach(p => analyze(p.value, bound, out)); break;
    case "un": analyze(node.arg, bound, out); break;
    case "bin": analyze(node.l, bound, out); analyze(node.r, bound, out); break;
    case "cond": analyze(node.test, bound, out); analyze(node.then, bound, out); analyze(node.else, bound, out); break;
  }
  return out;
}

const compiled = new Map<string, Node>();
const MAX_CACHE = 2000;

function compile(src: string): Node {
  let node = compiled.get(src);
  if (!node) {
    node = parse(src);
    if (compiled.size >= MAX_CACHE) compiled.clear();
    compiled.set(src, node);
  }
  return node;
}

const analysisOf = (src: string) => analyze(compile(src), new Set(), { free: new Set(), calls: new Set(), paths: new Set() });

// ---------------------------------------------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------------------------------------------

/** Parse an expression (cached). Throws a descriptive Error on any syntax problem. */
export function parseExpr(src: string): ExprNode {
  return compile(src);
}

/**
 * Evaluate one expression against a scope of plain values. Throws on syntax errors, unknown functions and when the
 * evaluation exceeds its budget (DEFAULT_EVAL_LIMITS unless `limits` overrides some of them).
 */
export function evalExpr(src: string, scope: Scope = {}, limits?: Partial<EvalLimits>): unknown {
  return evaluate(compile(src), scope || {}, createEvalState(limits));
}

/** Evaluate and swallow errors: what renderers use for showIf, so one bad expression hides a block instead of crashing a screen. */
export function evalExprSafe(src: string, scope: Scope = {}, fallback: unknown = undefined): unknown {
  try {
    return evalExpr(src, scope);
  } catch {
    return fallback;
  }
}

/** The top-level names an expression reads, e.g. "custom.a || person.id" → custom, person. Lambda parameters don't count. */
export function exprRoots(src: string): Set<string> {
  return analysisOf(src).free;
}

/** The functions an expression calls (other than lambdas it binds). */
export function exprCalls(src: string): Set<string> {
  return analysisOf(src).calls;
}

/** The static dotted paths an expression reads, e.g. "daysSince(custom.bg_check_date)" → custom.bg_check_date. */
export function exprPaths(src: string): Set<string> {
  return analysisOf(src).paths;
}

/** Split "Hello {person.name.first}!" into literal text and {expression} parts. Braces inside an expression nest. */
function templateParts(template: string): { text: string; expr?: string }[] {
  const parts: { text: string; expr?: string }[] = [];
  let text = "";
  for (let i = 0; i < template.length; i++) {
    if (template[i] === "}") throw new Error(`Unmatched "}" in template: ${template}`);
    if (template[i] !== "{") { text += template[i]; continue; }
    let depth = 0;
    let quote = "";
    let j = i;
    for (; j < template.length; j++) {
      const c = template[j];
      if (quote) {
        if (c === "\\") j++;
        else if (c === quote) quote = "";
      } else if (c === "'" || c === "\"") quote = c;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) break;
    }
    if (j >= template.length) throw new Error(`Unclosed "{" in template: ${template}`);
    if (text) parts.push({ text });
    text = "";
    const expr = template.slice(i + 1, j);
    if (!expr.trim()) throw new Error(`Empty "{}" in template: ${template}`);
    parts.push({ text: "", expr });
    i = j;
  }
  if (text) parts.push({ text });
  return parts;
}

/** Every expression inside a template, for validation and dependency checks. Throws on unbalanced braces. */
export function templateExprs(template: string): string[] {
  return templateParts(template).filter(p => p.expr !== undefined).map(p => p.expr as string);
}

/** Fill a display template: each {expr} is evaluated and converted to text (null/undefined become ""). */
export function fillTemplate(template: string, scope: Scope = {}): string {
  return templateParts(template).map(p => (p.expr === undefined ? p.text : str(evalExpr(p.expr, scope)))).join("");
}

/**
 * Fill a URL template. Every {expr} value is passed through encodeURIComponent, so a value can never add its own
 * path segment, query parameter, fragment or protocol. Check the result with isSafeActionUrl before opening it.
 */
export function fillUrlTemplate(template: string, scope: Scope = {}): string {
  return templateParts(template).map(p => (p.expr === undefined ? p.text : encodeURIComponent(str(evalExpr(p.expr, scope))))).join("");
}
