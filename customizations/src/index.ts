declare const __PACKAGE_VERSION__: string | undefined;
export const VERSION = typeof __PACKAGE_VERSION__ !== "undefined" ? __PACKAGE_VERSION__ : "dev";

export * from "./types";
export {
  BUILTIN_FUNCTIONS,
  createEvalState,
  DEFAULT_EVAL_LIMITS,
  evalExpr,
  evalExprSafe,
  exprCalls,
  exprPaths,
  exprRoots,
  fillTemplate,
  fillUrlTemplate,
  FORBIDDEN_KEYS,
  MAX_DEPTH,
  MAX_EXPRESSION_LENGTH,
  parseExpr,
  templateExprs
} from "./expression";
export type { EvalLimits, EvalState, ExprNode, Scope } from "./expression";
export {
  ACTION_TYPES,
  ALLOWED_ICONS,
  BLOCK_COLORS,
  CHOICE_INPUT_TYPES,
  CUSTOM_FIELD_TYPES,
  DEFAULT_DISPLAY_FOR_FIELD_TYPE,
  DEFAULT_INPUT_FOR_FIELD_TYPE,
  DEPRECATED_PERMISSIONS,
  DISPLAY_WIDGET_TYPES,
  ENTITY_TYPES,
  INPUT_TYPES,
  INTERACTIVE_BLOCK_TYPES,
  KNOWN_PERMISSIONS,
  LAYOUT_BLOCK_TYPES,
  LEGACY_PERSON_FIELD_TYPE_MAP,
  LEGACY_PERSON_FIELD_TYPE_REVERSE_MAP,
  OBJECT_TYPES,
  SCREEN_REGISTRY,
  STATIC_INPUT_TYPES,
  TABLE_REGISTRY
} from "./registry";
export type { BuiltInColumnMeta, NativeFieldMeta, ObjectTypeMeta, ScreenMeta, TableMeta } from "./registry";
export { isSafeActionUrl, summarizeManifestImpact, validateCustomizationManifest } from "./validate";
export { regexBacktrackRisk } from "./regex";
export {
  extractCustomFieldKeysFromBlocks,
  extractCustomFieldKeysFromTable,
  getNestedValue,
  mergeCustomizationManifests,
  resolveObjectFields,
  resolveScreen,
  resolveSectionLayout,
  resolveTable,
  setNestedValue
} from "./merge";
export type { MergedCustomization, ResolvedColumn, ResolvedScreen, ResolvedSection, ResolvedTable } from "./merge";
export { walkBlocks } from "./blocks";
export { MAX_BLOCK_DEPTH, MAX_TOTAL_BLOCKS } from "./util";
export { getStarterPack, STARTER_PACKS } from "./starters";
export { CUSTOMIZATIONS_GUIDE } from "./guide";
