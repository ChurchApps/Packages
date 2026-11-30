import { customKeyOfBind, customKeysInExpr, customKeysInTemplate, walkBlocks } from "./blocks";
import { FORBIDDEN_KEYS } from "./expression";
import { BuiltInColumnMeta, SCREEN_REGISTRY, ScreenMeta, TABLE_REGISTRY } from "./registry";
import type {
  ActionBlock,
  CustomFieldDefinition,
  CustomizationManifest,
  CustomViewDefinition,
  EntityType,
  FieldOverride,
  ScreenCustomization,
  SlotBlock,
  TableColumnCustomization,
  TableCustomization
} from "./types";
import { isPlainObject } from "./util";

/** Every enabled pack combined into one customization. Later packs win where they conflict. */
export interface MergedCustomization {
  /** Pack ids in merge order. */
  packIds: string[];
  /** Union of every pack's allowedHosts, lowercased. */
  allowedHosts: string[];
  objects: Partial<Record<EntityType, { fields: CustomFieldDefinition[] }>>;
  screens: Record<string, ScreenCustomization>;
  tables: Record<string, TableCustomization>;
}

export interface ResolvedScreen {
  screenId: string;
  meta?: ScreenMeta;
  sections: { order: string[]; hidden: string[]; labels: Record<string, string> };
  fieldOverrides: Record<string, FieldOverride>;
  slots: Record<string, SlotBlock[]>;
  customViews: CustomViewDefinition[];
}

export interface ResolvedColumn extends TableColumnCustomization {
  label: string;
  builtIn: boolean;
  /** Shown unless the user turns it off; false means available in the column picker but off by default. */
  defaultVisible: boolean;
}

export interface ResolvedTable {
  tableId: string;
  mode: "patch" | "replace";
  /** Ordered columns, excluding hidden ones. */
  columns: ResolvedColumn[];
  /** Columns removed with `hidden: true`; not even offered in the column picker. */
  hiddenColumnIds: string[];
  defaultSort?: { column: string; direction: "asc" | "desc" };
  rowActions: ActionBlock[];
}

export interface ResolvedSection {
  /** A built-in section id, or "custom:<id>" for a manifest card. */
  id: string;
  label?: string;
  custom: boolean;
  /** The card block for custom sections. */
  block?: SlotBlock;
}

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

// ---------------------------------------------------------------------------------------------------------------
// Nested values
// ---------------------------------------------------------------------------------------------------------------

const segmentsOf = (path: string | string[]) => (Array.isArray(path) ? path.map(String) : String(path).split(".")).filter(s => s !== "");

/** Read `a.b.c` from an object. Only own properties are followed; __proto__/prototype/constructor return undefined. */
export function getNestedValue(obj: unknown, path: string | string[]): unknown {
  let cur: unknown = obj;
  for (const seg of segmentsOf(path)) {
    if (FORBIDDEN_KEYS.has(seg)) return undefined;
    if (cur === null || cur === undefined || typeof cur !== "object") return undefined;
    if (!Object.prototype.hasOwnProperty.call(cur, seg)) return undefined;
    cur = (cur as Record<string, unknown>)[seg];
  }
  return cur;
}

/**
 * Write `a.b.c` on an object, creating plain objects along the way, and return the object. Throws on
 * __proto__/prototype/constructor segments so a bound path can never pollute Object.prototype.
 */
export function setNestedValue<T extends object>(obj: T, path: string | string[], value: unknown): T {
  const segs = segmentsOf(path);
  if (segs.length === 0) throw new Error("Path is empty");
  const bad = segs.find(s => FORBIDDEN_KEYS.has(s));
  if (bad) throw new Error(`"${bad}" can't appear in a path`);
  if (!obj || typeof obj !== "object") throw new Error("Target must be an object");
  let cur = obj as Record<string, unknown>;
  for (const seg of segs.slice(0, -1)) {
    const next = Object.prototype.hasOwnProperty.call(cur, seg) ? cur[seg] : undefined;
    if (!next || typeof next !== "object") cur[seg] = {};
    cur = cur[seg] as Record<string, unknown>;
  }
  cur[segs[segs.length - 1]] = value;
  return obj;
}

// ---------------------------------------------------------------------------------------------------------------
// Merge
// ---------------------------------------------------------------------------------------------------------------

function mergeScreen(into: ScreenCustomization, next: ScreenCustomization) {
  if (isPlainObject(next.sections)) {
    const s = (into.sections ||= {});
    if (Array.isArray(next.sections.order)) s.order = [...next.sections.order];
    if (Array.isArray(next.sections.hidden)) s.hidden = [...new Set([...(s.hidden || []), ...next.sections.hidden])];
    if (isPlainObject(next.sections.labels)) {
      const labels: Record<string, string> = { ...(s.labels || {}) };
      for (const [k, v] of Object.entries(next.sections.labels)) if (!FORBIDDEN_KEYS.has(k) && typeof v === "string") labels[k] = v;
      s.labels = labels;
    }
  }
  if (isPlainObject(next.fieldOverrides)) {
    const o = (into.fieldOverrides ||= {});
    for (const [k, v] of Object.entries(next.fieldOverrides)) if (!FORBIDDEN_KEYS.has(k)) o[k] = { ...(o[k] || {}), ...clone(v) };
  }
  if (isPlainObject(next.slots)) {
    const slots = (into.slots ||= {});
    for (const [k, v] of Object.entries(next.slots)) if (Array.isArray(v) && !FORBIDDEN_KEYS.has(k)) slots[k] = [...(slots[k] || []), ...clone(v)];
  }
  if (Array.isArray(next.customViews)) {
    const views = (into.customViews ||= []);
    for (const v of next.customViews) {
      const i = views.findIndex(x => x.id === v.id);
      if (i >= 0) views[i] = clone(v);
      else views.push(clone(v));
    }
  }
}

function mergeTable(prev: TableCustomization | undefined, next: TableCustomization): TableCustomization {
  if (!prev || next.mode === "replace") return { ...clone(next), mode: next.mode || "patch", columns: clone(next.columns || []), rowActions: clone(next.rowActions || []) };
  const columns = [...(prev.columns || [])];
  for (const col of next.columns || []) {
    const i = columns.findIndex(c => c.id === col.id);
    if (i >= 0) {
      // A later pack moving a column replaces the earlier position rather than combining before + after.
      const merged = { ...columns[i], ...clone(col) };
      if (col.before !== undefined) delete merged.after;
      if (col.after !== undefined) delete merged.before;
      columns[i] = merged;
    } else columns.push(clone(col));
  }
  const rowActions = [...(prev.rowActions || [])];
  for (const a of next.rowActions || []) {
    const i = a.id ? rowActions.findIndex(x => x.id === a.id) : -1;
    if (i >= 0) rowActions[i] = clone(a);
    else rowActions.push(clone(a));
  }
  return { mode: prev.mode || "patch", columns, defaultSort: next.defaultSort ? { ...next.defaultSort } : prev.defaultSort, rowActions };
}

/**
 * Merge packs in order (e.g. sorted by their stored `sort`). Later packs win: field definitions by key, field
 * overrides per property, section order and labels, table column properties and default sort. Slot blocks and
 * row actions accumulate; hidden sections union. A table in "replace" mode discards earlier packs' columns.
 */
export function mergeCustomizationManifests(manifests: (CustomizationManifest | null | undefined)[]): MergedCustomization {
  const merged: MergedCustomization = { packIds: [], allowedHosts: [], objects: {}, screens: {}, tables: {} };
  const hosts = new Set<string>();
  for (const m of manifests || []) {
    if (!isPlainObject(m)) continue;
    if (typeof m.id === "string") merged.packIds.push(m.id);
    for (const h of Array.isArray(m.allowedHosts) ? m.allowedHosts : []) if (typeof h === "string") hosts.add(h.toLowerCase());
    for (const [entity, obj] of Object.entries(isPlainObject(m.objects) ? m.objects : {})) {
      if (FORBIDDEN_KEYS.has(entity) || !obj || !Array.isArray(obj.fields)) continue;
      const target = (merged.objects[entity as EntityType] ||= { fields: [] });
      for (const field of obj.fields) {
        if (!field || typeof field.key !== "string") continue;
        const i = target.fields.findIndex(f => f.key === field.key);
        if (i >= 0) target.fields[i] = clone(field);
        else target.fields.push(clone(field));
      }
    }
    for (const [id, screen] of Object.entries(isPlainObject(m.screens) ? m.screens : {})) {
      if (FORBIDDEN_KEYS.has(id) || !isPlainObject(screen)) continue;
      mergeScreen((merged.screens[id] ||= {}), screen);
    }
    for (const [id, table] of Object.entries(isPlainObject(m.tables) ? m.tables : {})) {
      if (FORBIDDEN_KEYS.has(id) || !isPlainObject(table)) continue;
      merged.tables[id] = mergeTable(merged.tables[id], table);
    }
  }
  merged.allowedHosts = [...hosts];
  return merged;
}

// ---------------------------------------------------------------------------------------------------------------
// Resolve
// ---------------------------------------------------------------------------------------------------------------

/** Everything one screen needs, with empty defaults so renderers never null-check. */
export function resolveScreen(merged: MergedCustomization | null | undefined, screenId: string): ResolvedScreen {
  const s = merged && Object.prototype.hasOwnProperty.call(merged.screens, screenId) ? merged.screens[screenId] : undefined;
  return {
    screenId,
    meta: Object.prototype.hasOwnProperty.call(SCREEN_REGISTRY, screenId) ? SCREEN_REGISTRY[screenId] : undefined,
    sections: { order: s?.sections?.order || [], hidden: s?.sections?.hidden || [], labels: s?.sections?.labels || {} },
    fieldOverrides: s?.fieldOverrides || {},
    slots: s?.slots || {},
    customViews: s?.customViews || []
  };
}

/**
 * Lay out a screen's sections: ids in `sections.order` first (built-ins that are present and custom cards that
 * exist), then the remaining built-ins in their native order, then unlisted custom cards in slot order. Hidden
 * sections are dropped and labels applied.
 */
export function resolveSectionLayout(merged: MergedCustomization | null | undefined, screenId: string, builtInSections: string[]): ResolvedSection[] {
  const screen = resolveScreen(merged, screenId);
  const slot = screen.meta?.sectionSlot;
  const cards = new Map<string, SlotBlock>();
  for (const b of slot ? screen.slots[slot] || [] : []) {
    const id = (b as { id?: unknown }).id;
    if (typeof id === "string" && !cards.has(`custom:${id}`)) cards.set(`custom:${id}`, b);
  }
  const all = [...builtInSections, ...cards.keys()];
  const ordered = [...screen.sections.order.filter(id => all.includes(id)), ...all.filter(id => !screen.sections.order.includes(id))];
  const hidden = new Set(screen.sections.hidden);
  const labels = screen.sections.labels;
  const labelOf = (id: string) => (Object.prototype.hasOwnProperty.call(labels, id) && typeof labels[id] === "string" && labels[id] ? labels[id] : undefined);
  return [...new Set(ordered)].filter(id => !hidden.has(id)).map(id => ({
    id,
    custom: cards.has(id),
    ...(labelOf(id) ? { label: labelOf(id) } : {}),
    ...(cards.has(id) ? { block: cards.get(id) } : {})
  }));
}

/** Custom fields declared for an object, ordered by `sort` (fields without one keep declaration order, last). */
export function resolveObjectFields(merged: MergedCustomization | null | undefined, entityType: EntityType): CustomFieldDefinition[] {
  const fields = merged?.objects?.[entityType]?.fields || [];
  return fields
    .map((f, i) => ({ f, i }))
    .sort((a, b) => (a.f.sort ?? Number.MAX_SAFE_INTEGER) - (b.f.sort ?? Number.MAX_SAFE_INTEGER) || a.i - b.i)
    .map(x => x.f);
}

type BuiltInInput = BuiltInColumnMeta | string;
const SYSTEM_COLUMNS = new Set(["edit", "actions", "deleteOption"]);

function moveColumn(cols: ResolvedColumn[], id: string, anchor: string, after: boolean) {
  const from = cols.findIndex(c => c.id === id);
  if (from < 0 || id === anchor) return;
  const [col] = cols.splice(from, 1);
  const at = cols.findIndex(c => c.id === anchor);
  if (at < 0) {
    cols.splice(from, 0, col);
    return;
  }
  cols.splice(after ? at + 1 : at, 0, col);
}

/**
 * Apply a table customization to the screen's built-in columns (defaults to TABLE_REGISTRY[tableId]).
 *
 * patch: built-ins keep their order; listed built-in ids are overridden (label, display, hidden, ...); new ids are
 * added before trailing system columns (edit/actions/delete); then `before`/`after` moves run in list order.
 * replace: exactly the listed columns in the listed order; listed built-in ids keep their native rendering.
 */
export function resolveTable(merged: MergedCustomization | null | undefined, tableId: string, builtInColumns?: BuiltInInput[]): ResolvedTable {
  const table = merged && Object.prototype.hasOwnProperty.call(merged.tables, tableId) ? merged.tables[tableId] : undefined;
  const registry = Object.prototype.hasOwnProperty.call(TABLE_REGISTRY, tableId) ? TABLE_REGISTRY[tableId].builtInColumns : [];
  const builtIns = (builtInColumns ?? registry).map(c => (typeof c === "string" ? registry.find(r => r.id === c) || { id: c, label: c } : c));
  const mode = table?.mode === "replace" ? "replace" : "patch";
  const custom = (table?.columns || []).filter(c => c && typeof c.id === "string");

  const fromBuiltIn = (b: BuiltInColumnMeta): ResolvedColumn => ({ id: b.id, label: b.label, ...(b.bind ? { bind: b.bind } : {}), ...(b.sortable ? { sortable: true } : {}), builtIn: true, defaultVisible: true });
  const apply = (base: ResolvedColumn | undefined, c: TableColumnCustomization): ResolvedColumn => {
    const col: ResolvedColumn = { ...(base || { builtIn: false, defaultVisible: true, label: c.id }), ...clone(c) } as ResolvedColumn;
    col.label = c.label ?? base?.label ?? c.id;
    col.builtIn = !!base?.builtIn;
    col.defaultVisible = c.defaultVisible ?? base?.defaultVisible ?? true;
    return col;
  };

  let cols: ResolvedColumn[];
  if (mode === "replace") {
    cols = [];
    for (const c of custom) {
      if (cols.some(x => x.id === c.id)) continue;
      const b = builtIns.find(x => x.id === c.id);
      const col = apply(b ? fromBuiltIn(b) : undefined, c);
      delete col.before;
      delete col.after;
      cols.push(col);
    }
  } else {
    cols = builtIns.map(fromBuiltIn);
    for (const c of custom) {
      const i = cols.findIndex(x => x.id === c.id);
      if (i >= 0) {
        cols[i] = apply(cols[i], c);
        continue;
      }
      let insertAt = cols.length;
      while (insertAt > 0 && cols[insertAt - 1].builtIn && SYSTEM_COLUMNS.has(cols[insertAt - 1].id)) insertAt--;
      cols.splice(insertAt, 0, apply(undefined, c));
    }
    for (const c of custom) {
      if (typeof c.before === "string") moveColumn(cols, c.id, c.before, false);
      else if (typeof c.after === "string") moveColumn(cols, c.id, c.after, true);
    }
  }

  const hiddenColumnIds = cols.filter(c => c.hidden === true).map(c => c.id);
  const columnIds = new Set(cols.map(c => c.id));
  const sort = table?.defaultSort;
  return {
    tableId,
    mode,
    columns: cols.filter(c => c.hidden !== true),
    hiddenColumnIds,
    ...(sort && columnIds.has(sort.column) && !hiddenColumnIds.includes(sort.column) ? { defaultSort: { ...sort } } : {}),
    rowActions: clone(table?.rowActions || [])
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Custom field key extraction (so tables and screens fetch only the values they render)
// ---------------------------------------------------------------------------------------------------------------

function addKeys(out: Set<string>, keys: (string | null)[]) {
  for (const k of keys) if (k) out.add(k);
}

/** Custom field keys a table's resolved columns read (binds, expressions and URL templates). */
export function extractCustomFieldKeysFromTable(resolvedColumns: TableColumnCustomization[], rowActions: ActionBlock[] = []): string[] {
  const out = new Set<string>();
  for (const c of resolvedColumns || []) {
    if (!c) continue;
    addKeys(out, [customKeyOfBind(c.bind)]);
    addKeys(out, customKeysInExpr(c.expr));
    addKeys(out, customKeysInTemplate(c.url));
  }
  if (rowActions.length) for (const k of extractCustomFieldKeysFromBlocks(rowActions)) out.add(k);
  return [...out];
}

/** Custom field keys any block in the tree reads (binds, showIf, expr and every template). */
export function extractCustomFieldKeysFromBlocks(blocks: SlotBlock[]): string[] {
  const out = new Set<string>();
  walkBlocks(blocks, b => {
    const r = b as unknown as Record<string, unknown>;
    addKeys(out, [customKeyOfBind(r.bind)]);
    addKeys(out, customKeysInExpr(r.showIf));
    addKeys(out, customKeysInExpr(r.expr));
    for (const k of ["text", "title", "subtitle", "helperText", "url", "to"]) addKeys(out, customKeysInTemplate(r[k]));
    const modal = (b as ActionBlock).modal;
    if (modal) addKeys(out, customKeysInTemplate(modal.title));
    const confirm = (b as ActionBlock).confirm;
    if (confirm) addKeys(out, customKeysInTemplate(confirm.message));
  });
  return [...out];
}
