import { exprPaths, templateExprs } from "./expression";
import type { ActionBlock, SlotBlock } from "./types";
import { MAX_BLOCK_DEPTH, MAX_TOTAL_BLOCKS } from "./util";

/**
 * Walk every block in a tree: children of cards/grids/stacks, keyValueGrid items, actionGroup actions, form
 * fields and openModal blocks. The visitor gets each block once, parents before children. Trees deeper than
 * MAX_BLOCK_DEPTH or larger than MAX_TOTAL_BLOCKS are cut off there (the validator reports them as errors), so a
 * hostile manifest can't overflow the stack.
 */
export function walkBlocks(blocks: unknown, visit: (block: SlotBlock) => void): void {
  walk(blocks, visit, 1, { count: 0 });
}

function walk(blocks: unknown, visit: (block: SlotBlock) => void, depth: number, seen: { count: number }): void {
  if (!Array.isArray(blocks) || depth > MAX_BLOCK_DEPTH) return;
  for (const b of blocks) {
    if (!b || typeof b !== "object") continue;
    if (++seen.count > MAX_TOTAL_BLOCKS) return;
    const block = b as SlotBlock & Record<string, unknown>;
    visit(block);
    for (const key of ["children", "items", "actions", "fields"]) {
      if (Array.isArray(block[key])) walk(block[key], visit, depth + 1, seen);
    }
    const modal = (block as ActionBlock).modal;
    if (modal && typeof modal === "object" && Array.isArray(modal.blocks)) walk(modal.blocks, visit, depth + 1, seen);
  }
}

/** Custom field keys read by `custom.<key>` paths in one expression. Unparseable expressions yield nothing. */
export function customKeysInExpr(expr: unknown): string[] {
  if (typeof expr !== "string") return [];
  try {
    return [...exprPaths(expr)].filter(p => p.startsWith("custom.")).map(p => p.split(".")[1]).filter(Boolean);
  } catch {
    return [];
  }
}

export function customKeysInTemplate(template: unknown): string[] {
  if (typeof template !== "string") return [];
  try {
    return templateExprs(template).flatMap(customKeysInExpr);
  } catch {
    return [];
  }
}

export function customKeyOfBind(bind: unknown): string | null {
  if (typeof bind !== "string" || !bind.startsWith("custom.")) return null;
  return bind.split(".")[1] || null;
}
