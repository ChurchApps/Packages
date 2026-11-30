/** Small internal helpers shared by the validator, merger and summary. Not exported from the package. */

export const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Append a key to a JSON path: `a.b` for identifiers, `a['person.overview']` for anything else. */
export function pathKey(base: string, key: string): string {
  const k = /^[A-Za-z_$][\w$]*$/.test(key) ? `.${key}` : `['${key.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}']`;
  return base ? `${base}${k}` : k.startsWith(".") ? k.slice(1) : k;
}

export const pathIndex = (base: string, i: number) => `${base}[${i}]`;

function distance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** ` Did you mean "x"?` when one option is close, else "". */
export function suggest(value: string, options: Iterable<string>): string {
  let best = "";
  let bestScore = Infinity;
  const lower = value.toLowerCase();
  for (const o of options) {
    const d = distance(lower, o.toLowerCase());
    if (d < bestScore) { bestScore = d; best = o; }
  }
  const limit = Math.max(2, Math.floor(value.length / 3));
  return best && bestScore <= limit ? ` Did you mean "${best}"?` : "";
}

/** Deepest block nesting (cards in cards, modal blocks, ...) a manifest may use. */
export const MAX_BLOCK_DEPTH = 20;
/** Most blocks (including keyValueGrid items, actions and form fields) one manifest may contain. */
export const MAX_TOTAL_BLOCKS = 1000;
/** JSON nesting stableStringify follows: each block level is a few JSON levels (slot → array → block → children). */
const MAX_JSON_DEPTH = MAX_BLOCK_DEPTH * 5;

/**
 * JSON with sorted object keys, for comparing definitions regardless of key order. Values nested deeper than any
 * valid manifest can be are written as "[too deep]" instead of overflowing the stack.
 */
export function stableStringify(v: unknown, depth = 0): string {
  if (depth > MAX_JSON_DEPTH) return "\"[too deep]\"";
  if (Array.isArray(v)) return `[${v.map(x => stableStringify(x, depth + 1)).join(",")}]`;
  if (isPlainObject(v)) return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${stableStringify(v[k], depth + 1)}`).join(",")}}`;
  return JSON.stringify(v) ?? "null";
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
