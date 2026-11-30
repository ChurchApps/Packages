/**
 * A static check for regular expressions that can backtrack catastrophically (ReDoS). Custom field
 * `validation.pattern`s run in every admin's browser and on the server, so a pattern like (a+)+ must never ship.
 *
 * The pattern is parsed into a small tree and every group repeated a variable number of times (`*`, `+`, `{n,}`,
 * `{n,m}`) is checked for the classic ambiguities:
 * - it contains another variable repeat, like (a+)+, (a*)*, ([a-z]+)* or (\w+\s?)+, unless a required character at
 *   its start or end that the inner repeats can't match separates the iterations, as in (-[a-z]+)* or (\d{1,3}\.)+;
 * - two of its alternatives can start with the same character, like (a|a)+ or (a|ab)*;
 * - it can match nothing, like (a?)*.
 * It's deliberately conservative: a pattern it rejects can always be rewritten in a form it accepts.
 */

interface CharAtom { kind: "char"; test: (c: string) => boolean }
interface GroupAtom { kind: "group"; alts: Seq[]; zeroWidth: boolean }
interface AssertAtom { kind: "assert" }
type Atom = CharAtom | GroupAtom | AssertAtom;
interface Term { atom: Atom; min: number; max: number }
type Seq = Term[];

/** Characters used to decide whether two character sets overlap. */
const UNIVERSE: string[] = [...Array.from({ length: 128 }, (_, i) => String.fromCharCode(i)), "\u00a0", "\u00e9", "\u2028", "\u4e2d"];

const isDigit = (c: string) => c >= "0" && c <= "9";
const isWord = (c: string) => /\w/.test(c);
const isSpace = (c: string) => /\s/.test(c);
const ANY: CharAtom = { kind: "char", test: () => true };

/** \d \w \s and friends, or null for an escape that stands for one literal character. */
function classEscape(c: string): ((ch: string) => boolean) | null {
  switch (c) {
    case "d": return isDigit;
    case "D": return ch => !isDigit(ch);
    case "w": return isWord;
    case "W": return ch => !isWord(ch);
    case "s": return isSpace;
    case "S": return ch => !isSpace(ch);
    default: return null;
  }
}

const CONTROL_ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t", f: "\f", v: "\v", "0": "\0" };

class Parser {
  i = 0;
  constructor(readonly src: string) {}

  /** The literal character an escape at `i` (just after the backslash) stands for; advances past it. */
  escapedChar(): string {
    const c = this.src[this.i++] ?? "\\";
    if (CONTROL_ESCAPES[c] !== undefined) return CONTROL_ESCAPES[c];
    const hex = c === "x" ? /^[0-9a-fA-F]{2}/.exec(this.src.slice(this.i)) : c === "u" ? /^[0-9a-fA-F]{4}/.exec(this.src.slice(this.i)) : null;
    if (hex) {
      this.i += hex[0].length;
      return String.fromCharCode(parseInt(hex[0], 16));
    }
    return c;
  }

  charClass(): CharAtom {
    const negate = this.src[this.i] === "^";
    if (negate) this.i++;
    const parts: ((c: string) => boolean)[] = [];
    let first = true;
    while (this.i < this.src.length && (this.src[this.i] !== "]" || first)) {
      first = false;
      let lo: string;
      if (this.src[this.i] === "\\") {
        this.i++;
        const cls = classEscape(this.src[this.i]);
        if (cls) {
          this.i++;
          parts.push(cls);
          continue;
        }
        lo = this.escapedChar();
      } else lo = this.src[this.i++];
      if (this.src[this.i] === "-" && this.src[this.i + 1] !== undefined && this.src[this.i + 1] !== "]") {
        this.i++;
        const hi = this.src[this.i] === "\\" ? (this.i++, this.escapedChar()) : this.src[this.i++];
        parts.push(c => c >= lo && c <= hi);
      } else parts.push(c => c === lo);
    }
    this.i++; // "]"
    const inSet = (c: string) => parts.some(p => p(c));
    return { kind: "char", test: negate ? c => !inSet(c) : inSet };
  }

  /** A quantifier at `i`, if any; advances past it (and a lazy/possessive suffix). */
  quantifier(): { min: number; max: number } {
    const c = this.src[this.i];
    let q: { min: number; max: number } | null = null;
    if (c === "*") q = { min: 0, max: Infinity };
    else if (c === "+") q = { min: 1, max: Infinity };
    else if (c === "?") q = { min: 0, max: 1 };
    if (q) this.i++;
    else if (c === "{") {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(this.src.slice(this.i));
      if (m) {
        const min = Number(m[1]);
        q = { min, max: m[2] === undefined ? min : m[3] === "" ? Infinity : Number(m[3]) };
        this.i += m[0].length;
      }
    }
    if (!q) return { min: 1, max: 1 };
    if (this.src[this.i] === "?") this.i++;
    return q;
  }

  atom(): Atom {
    const c = this.src[this.i++];
    if (c === "^" || c === "$") return { kind: "assert" };
    if (c === ".") {
      return {
        kind: "char",
        test: ch => ch !== "\n" && ch !== "\r" && ch !== "\u2028" && ch !== "\u2029"
      };
    }
    if (c === "[") return this.charClass();
    if (c === "(") {
      let zeroWidth = false;
      if (this.src[this.i] === "?") {
        const rest = this.src.slice(this.i);
        const prefix = /^\?(?::|=|!|<=|<!|<[A-Za-z_$][\w$]*>)/.exec(rest)?.[0] ?? "?";
        zeroWidth = prefix === "?=" || prefix === "?!" || prefix === "?<=" || prefix === "?<!";
        this.i += prefix.length;
      }
      const alts = this.alternatives();
      this.i++; // ")"
      return { kind: "group", alts, zeroWidth };
    }
    if (c === "\\") {
      const e = this.src[this.i];
      if (e === "b" || e === "B") {
        this.i++;
        return { kind: "assert" };
      }
      const cls = classEscape(e);
      if (cls) {
        this.i++;
        return { kind: "char", test: cls };
      }
      if (/[1-9]/.test(e) || e === "k") {
        // A backreference can match anything the group did.
        this.i++;
        if (e === "k") this.i = this.src.indexOf(">", this.i) + 1 || this.src.length;
        return ANY;
      }
      const lit = this.escapedChar();
      return { kind: "char", test: ch => ch === lit };
    }
    return { kind: "char", test: ch => ch === c };
  }

  sequence(): Seq {
    const seq: Seq = [];
    while (this.i < this.src.length && this.src[this.i] !== "|" && this.src[this.i] !== ")") {
      const atom = this.atom();
      const { min, max } = atom.kind === "assert" ? { min: 1, max: 1 } : this.quantifier();
      seq.push({ atom, min, max });
    }
    return seq;
  }

  alternatives(): Seq[] {
    const alts = [this.sequence()];
    while (this.src[this.i] === "|") {
      this.i++;
      alts.push(this.sequence());
    }
    return alts;
  }
}

/** Repeated a variable number of times, more than once: *, +, {n,}, {n,m} with m > n. */
const isVariableRepeat = (t: Term) => t.max > t.min && t.max > 1;

/** Character atoms that can slide between iterations: those under a variable repeat anywhere in `seq`. */
function slidingAtoms(seq: Seq, underRepeat: boolean, out: CharAtom[] = []): CharAtom[] {
  for (const t of seq) {
    const repeated = underRepeat || isVariableRepeat(t);
    if (t.atom.kind === "char" && repeated) out.push(t.atom);
    else if (t.atom.kind === "group" && !t.atom.zeroWidth) for (const alt of t.atom.alts) slidingAtoms(alt, repeated, out);
  }
  return out;
}

function hasVariableRepeat(seq: Seq): boolean {
  return seq.some(t => isVariableRepeat(t) || (t.atom.kind === "group" && !t.atom.zeroWidth && t.atom.alts.some(hasVariableRepeat)));
}

function canBeEmpty(seq: Seq): boolean {
  return seq.every(t => t.min === 0 || t.atom.kind === "assert" || (t.atom.kind === "group" && (t.atom.zeroWidth || t.atom.alts.some(canBeEmpty))));
}

/** The character atoms a sequence can start with. */
function firstAtoms(seq: Seq): CharAtom[] {
  const out: CharAtom[] = [];
  for (const t of seq) {
    if (t.atom.kind === "assert" || (t.atom.kind === "group" && t.atom.zeroWidth)) continue;
    if (t.atom.kind === "char") out.push(t.atom);
    else for (const alt of t.atom.alts) out.push(...firstAtoms(alt));
    const optional = t.min === 0 || (t.atom.kind === "group" && t.atom.alts.some(canBeEmpty));
    if (!optional) break;
  }
  return out;
}

const overlaps = (a: CharAtom, b: CharAtom) => UNIVERSE.some(c => a.test(c) && b.test(c));

/** A required single character at the start or end of `seq` that no sliding atom can match, so iterations can't blur. */
function isGuarded(seq: Seq): boolean {
  const sliding = slidingAtoms(seq, false);
  const guards = [seq[0], seq[seq.length - 1]].filter((t): t is Term => !!t && t.atom.kind === "char" && t.min >= 1 && t.min === t.max);
  return guards.some(g => !sliding.some(s => overlaps(s, g.atom as CharAtom)));
}

function riskOfRepeatedGroup(group: GroupAtom): string | null {
  if (group.alts.some(canBeEmpty)) return "a repeated group can match nothing, like (a?)*";
  for (const alt of group.alts) {
    if (hasVariableRepeat(alt) && !isGuarded(alt)) return "a repeated group contains another repeat, like (a+)+ or (\\w+\\s?)+";
  }
  if (group.alts.length > 1) {
    const starts = group.alts.map(firstAtoms);
    for (let i = 0; i < starts.length; i++) {
      for (let j = i + 1; j < starts.length; j++) {
        if (starts[i].some(a => starts[j].some(b => overlaps(a, b)))) return "a repeated group has alternatives that can start the same way, like (a|ab)+";
      }
    }
  }
  return null;
}

function riskIn(seq: Seq): string | null {
  for (const t of seq) {
    if (t.atom.kind !== "group") continue;
    if (isVariableRepeat(t) && !t.atom.zeroWidth) {
      const risk = riskOfRepeatedGroup(t.atom);
      if (risk) return risk;
    }
    for (const alt of t.atom.alts) {
      const risk = riskIn(alt);
      if (risk) return risk;
    }
  }
  return null;
}

/**
 * Why a regular expression source could backtrack catastrophically on a crafted value, or null when it looks safe.
 * Call it on patterns that already compile with `new RegExp`.
 */
export function regexBacktrackRisk(pattern: string): string | null {
  const parser = new Parser(pattern);
  const alts = parser.alternatives();
  for (const alt of alts) {
    const risk = riskIn(alt);
    if (risk) return risk;
  }
  return null;
}
