import { BUILTIN_FUNCTIONS, exprCalls, exprPaths, exprRoots, FORBIDDEN_KEYS, parseExpr, templateExprs } from "./expression";
import { walkBlocks } from "./blocks";
import { regexBacktrackRisk } from "./regex";
import {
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
  NativeFieldMeta,
  OBJECT_TYPES,
  SCREEN_REGISTRY,
  ScreenMeta,
  STATIC_INPUT_TYPES,
  TABLE_REGISTRY
} from "./registry";
import {
  CUSTOMIZATION_ENGINE_VERSION,
  CustomFieldDefinition,
  CustomFieldType,
  CustomizationManifest,
  EntityType,
  ManifestImpactSummary,
  ValidationIssue,
  ValidationResult
} from "./types";
import { isPlainObject, MAX_BLOCK_DEPTH, MAX_TOTAL_BLOCKS, pathIndex, pathKey, plural, stableStringify, suggest } from "./util";

// ---------------------------------------------------------------------------------------------------------------
// Allowed keys
// ---------------------------------------------------------------------------------------------------------------

const TOP_KEYS = [
  "$schema", "engine", "id", "name", "description", "version", "allowedHosts", "objects", "screens", "tables"
];
const FIELD_KEYS = [
  "key", "label", "type", "choices", "placeholder", "helperText", "defaultValue", "required", "validation", "permissions", "memberApp", "sort"
];
const MEMBER_APP_MODES = ["view", "edit"];
/** Types the member app's profile page doesn't draw. */
const MEMBER_APP_UNSUPPORTED_TYPES = ["personRef", "groupRef", "fundRef", "file"];
const VALIDATION_KEYS = ["min", "max", "minLength", "maxLength", "pattern", "message"];
const SCREEN_KEYS = ["sections", "fieldOverrides", "slots", "customViews"];
const SECTION_KEYS = ["order", "hidden", "labels"];
const OVERRIDE_KEYS = [
  "hidden", "required", "readOnly", "label", "placeholder", "helperText", "defaultValue", "showIf"
];
const VIEW_KEYS = ["id", "label", "icon", "permissions", "blocks"];
const COMMON_KEYS = ["type", "id", "showIf", "permissions", "grid"];
const DISPLAY_KEYS = [
  ...COMMON_KEYS,
  "bind",
  "expr",
  "label",
  "emptyText",
  "copyable",
  "variant",
  "colorMap",
  "defaultColor",
  "trueLabel",
  "falseLabel",
  "url",
  "target",
  "max",
  "entityType"
];
const INPUT_KEYS = [
  "type",
  "bind",
  "input",
  "label",
  "placeholder",
  "helperText",
  "required",
  "readOnly",
  "defaultValue",
  "choices",
  "validation",
  "showIf",
  "permissions",
  "grid",
  "text",
  "min",
  "max",
  "step"
];
const ACTION_KEYS = [
  "type",
  "id",
  "label",
  "icon",
  "variant",
  "color",
  "action",
  "url",
  "target",
  "to",
  "text",
  "modal",
  "workflowId",
  "webhookKey",
  "confirm",
  "showIf",
  "permissions",
  "grid"
];
const BLOCK_KEYS: Record<string, string[]> = {
  card: [...COMMON_KEYS, "title", "subtitle", "icon", "children"],
  grid: [...COMMON_KEYS, "spacing", "children"],
  stack: [...COMMON_KEYS, "direction", "spacing", "children"],
  keyValueGrid: [...COMMON_KEYS, "columns", "items"],
  stat: [
    ...COMMON_KEYS, "label", "bind", "expr", "display", "icon", "color", "helperText"
  ],
  alert: [...COMMON_KEYS, "severity", "title", "text"],
  divider: [...COMMON_KEYS, "label"],
  actionGroup: [...COMMON_KEYS, "label", "variant", "icon", "actions"],
  form: [...COMMON_KEYS, "title", "submitLabel", "fields"],
  inlineEdit: [
    ...COMMON_KEYS, "bind", "input", "label", "display", "choices", "validation", "colorMap", "defaultColor", "emptyText"
  ]
};
const COLUMN_KEYS = [
  "id",
  "label",
  "bind",
  "expr",
  "display",
  "colorMap",
  "defaultColor",
  "url",
  "target",
  "trueLabel",
  "falseLabel",
  "width",
  "align",
  "sortable",
  "hidden",
  "defaultVisible",
  "before",
  "after",
  "permissions",
  "exportable",
  "max",
  "entityType"
];
const TABLE_KEYS = ["mode", "columns", "defaultSort", "rowActions"];
const ALL_BLOCK_TYPES = [...DISPLAY_WIDGET_TYPES, ...LAYOUT_BLOCK_TYPES, ...INTERACTIVE_BLOCK_TYPES, "input"];

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const FIELD_KEY_PATTERN = /^[a-z][a-z0-9_]*$/;
const BLOCK_ID_PATTERN = /^[A-Za-z0-9][\w-]*$/;
const COLUMN_ID_PATTERN = /^[A-Za-z][\w-]*$/;
const BIND_PATTERN = /^[A-Za-z_$][\w$]*(\.[A-Za-z0-9_$]+)*$/;
const PERMISSION_PATTERN = /^[A-Za-z]+Api\.[A-Za-z][A-Za-z ]*\.[A-Za-z][A-Za-z ]*$/;
const HOST_PATTERN = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const WEBHOOK_KEY_PATTERN = /^[A-Za-z0-9][\w-]*$/;
const MAX_PATTERN_LENGTH = 200;
/** Names every screen and table expression can read in addition to its record. */
const GLOBAL_ROOTS = ["user", "church"];
const SYSTEM_COLUMNS = new Set(["edit", "actions", "deleteOption"]);

/** Field types an input can sensibly edit; types not listed accept any input. */
const INPUTS_FOR_FIELD_TYPE: Partial<Record<string, string[]>> = {
  boolean: ["checkbox", "switch", "yesNo", "consentCheckbox", "select", "radio"],
  date: ["date", "dateTime", "text"],
  dateTime: ["dateTime", "date", "text"],
  number: ["number", "decimal", "currency", "rating", "slider", "text"],
  decimal: ["decimal", "number", "currency", "slider", "text"],
  currency: ["currency", "decimal", "number", "text"],
  rating: ["rating", "number", "slider", "select", "radio"],
  multiSelect: ["multiSelect"],
  select: ["select", "radio", "text"],
  personRef: ["personLookup"],
  groupRef: ["groupLookup"],
  fundRef: ["fundLookup"],
  file: ["file"]
};

// ---------------------------------------------------------------------------------------------------------------
// URL safety
// ---------------------------------------------------------------------------------------------------------------

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F\s]/;

/**
 * Runtime guard for a filled action/link URL. Safe means: an in-app path ("/people/123"), mailto:, tel:, or https://
 * on a host listed in `allowedHosts`. When `allowedHosts` is omitted only the protocol is checked.
 * javascript:, data:, vbscript:, file:, http:// and protocol-relative ("//host") URLs are never safe.
 */
export function isSafeActionUrl(url: string, allowedHosts?: string[]): { safe: boolean; reason?: string } {
  if (typeof url !== "string" || !url) return { safe: false, reason: "URL is empty" };
  const trimmed = url.trim();
  if (!trimmed) return { safe: false, reason: "URL is empty" };
  if (CONTROL_CHARS.test(trimmed)) return { safe: false, reason: "URL contains whitespace or control characters" };
  // Browsers treat "\\" as "/", so "/\\evil.com" is protocol-relative and "/foo\\bar" isn't the path it looks like.
  if (trimmed.includes("\\")) return { safe: false, reason: "URL contains a backslash" };
  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//")) return { safe: false, reason: "Protocol-relative URLs (\"//host\") aren't allowed; use https:// or an in-app /path" };
    return { safe: true };
  }
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(trimmed)?.[1]?.toLowerCase();
  if (!scheme) return { safe: false, reason: "URL must start with https://, mailto:, tel: or /" };
  if (scheme === "mailto" || scheme === "tel") return { safe: true };
  if (scheme === "http") return { safe: false, reason: "http:// isn't allowed; use https://" };
  if (scheme !== "https") return { safe: false, reason: `"${scheme}:" URLs aren't allowed; use https://, mailto:, tel: or /` };
  if (!/^https:\/\//i.test(trimmed)) return { safe: false, reason: "https URLs must start with \"https://\"" };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { safe: false, reason: "URL is malformed" };
  }
  if (parsed.username || parsed.password) return { safe: false, reason: "URLs can't contain a user name or password" };
  if (allowedHosts === undefined) return { safe: true };
  const host = parsed.hostname.toLowerCase();
  if (!allowedHosts.some(h => typeof h === "string" && h.toLowerCase() === host)) return { safe: false, reason: `Host "${host}" isn't in allowedHosts` };
  return { safe: true };
}

// ---------------------------------------------------------------------------------------------------------------
// Checker
// ---------------------------------------------------------------------------------------------------------------

interface Ctx {
  /** Where the block lives, for messages: "person.overview" or "table people.directory". */
  where: string;
  entityType: EntityType | null;
  roots: Set<string>;
  /** Edit screens: inputs go straight into the native form (shorthand allowed). */
  edit: boolean;
  inForm: boolean;
  /** `row` is a different record than the entity (a per-row slot listed in SLOT_ROOTS), so `row.x` isn't checked as `<entity>.x`. */
  foreignRow?: boolean;
}

class Checker {
  readonly errors: ValidationIssue[] = [];
  readonly warnings: ValidationIssue[] = [];
  readonly fields = new Map<EntityType, Map<string, CustomFieldDefinition>>();
  allowedHosts: string[] = [];
  /** Current block nesting and blocks seen so far, so a hostile manifest can't exhaust the stack or the CPU. */
  blockDepth = 0;
  totalBlocks = 0;

  error(path: string, message: string) {
    this.errors.push({ path: path || "manifest", message, severity: "error" });
  }

  warn(path: string, message: string) {
    this.warnings.push({ path: path || "manifest", message, severity: "warning" });
  }

  /** Must be a plain object whose keys are all in `allowed`. Returns whether it was an object. */
  obj(path: string, value: unknown, allowed?: string[]): value is Record<string, unknown> {
    if (!isPlainObject(value)) {
      this.error(path, "must be an object");
      return false;
    }
    if (allowed) {
      for (const key of Object.keys(value)) {
        if (!allowed.includes(key)) this.error(pathKey(path, key), `unknown field "${key}".${suggest(key, allowed) || ` Allowed: ${allowed.join(", ")}.`}`);
      }
    }
    return true;
  }

  arr(path: string, value: unknown, nonEmpty = false): value is unknown[] {
    if (!Array.isArray(value)) {
      this.error(path, "must be an array");
      return false;
    }
    if (nonEmpty && value.length === 0) this.error(path, "must not be empty");
    return true;
  }

  str(path: string, value: unknown, required = false) {
    if (value === undefined) {
      if (required) this.error(path, "is required");
      return;
    }
    if (typeof value !== "string") this.error(path, "must be a string");
    else if (required && !value.trim()) this.error(path, "must not be empty");
  }

  bool(path: string, value: unknown) {
    if (value !== undefined && typeof value !== "boolean") this.error(path, "must be true or false");
  }

  num(path: string, value: unknown, opts: { min?: number; integer?: boolean } = {}) {
    if (value === undefined) return;
    if (typeof value !== "number" || !Number.isFinite(value)) return this.error(path, "must be a number");
    if (opts.integer && !Number.isInteger(value)) this.error(path, "must be a whole number");
    if (opts.min !== undefined && value < opts.min) this.error(path, `must be at least ${opts.min}`);
  }

  oneOf(path: string, value: unknown, options: readonly string[], label = "value") {
    if (value === undefined) return;
    if (typeof value !== "string" || !options.includes(value)) {
      this.error(path, `unknown ${label} "${String(value)}".${suggest(String(value), options)} Use one of: ${options.join(", ")}.`);
    }
  }

  permissions(path: string, value: unknown) {
    if (value === undefined) return;
    if (!this.arr(path, value)) return;
    value.forEach((p, i) => this.permission(pathIndex(path, i), p));
  }

  permission(path: string, value: unknown) {
    if (value === undefined) return;
    if (typeof value !== "string" || !PERMISSION_PATTERN.test(value)) return this.error(path, "must be a permission like \"MembershipApi.People.Edit\" (<Api>.<ContentType>.<Action>)");
    if (Object.prototype.hasOwnProperty.call(DEPRECATED_PERMISSIONS, value)) return this.warn(path, `"${value}" never appears in a signed-in user's permissions, so this would always be hidden. ${DEPRECATED_PERMISSIONS[value]}.`);
    if (!KNOWN_PERMISSIONS.includes(value)) this.warn(path, `"${value}" isn't a known ChurchApps permission, so no user would have it.${suggest(value, KNOWN_PERMISSIONS)}`);
  }

  icon(path: string, value: unknown) {
    if (value === undefined) return;
    if (typeof value !== "string" || !ALLOWED_ICONS.includes(value)) this.error(path, `unknown icon "${String(value)}".${suggest(String(value), ALLOWED_ICONS)} See ALLOWED_ICONS for the supported MUI icon names.`);
  }

  grid(path: string, value: unknown) {
    if (value === undefined) return;
    if (!this.obj(path, value, ["xs", "sm", "md", "lg"])) return;
    for (const [k, v] of Object.entries(value)) {
      if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > 12) this.error(pathKey(path, k), "must be a whole number from 1 to 12");
    }
  }

  colorMap(path: string, value: unknown) {
    if (value === undefined) return;
    if (!this.obj(path, value)) return;
    for (const [k, v] of Object.entries(value)) this.oneOf(pathKey(path, k), v, BLOCK_COLORS, "color");
  }

  declared(entityType: EntityType | null, key: string): CustomFieldDefinition | undefined {
    return entityType ? this.fields.get(entityType)?.get(key) : undefined;
  }

  /** A `custom.<key>` read: warn when this manifest doesn't declare the key. */
  customRef(path: string, ctx: Ctx, key: string | undefined) {
    if (!key) return this.error(path, "\"custom\" must be followed by a field key, e.g. custom.bg_check_status");
    if (!ctx.entityType) return this.error(path, `"custom.${key}" can't be used on ${ctx.where}; it has no record`);
    if (FORBIDDEN_KEYS.has(key)) return this.error(path, `"${key}" isn't a valid field key`);
    if (!this.declared(ctx.entityType, key)) {
      this.warn(path, `custom.${key} isn't declared in objects.${ctx.entityType}.fields (fine if another pack declares it)`);
    }
  }

  /** A native `<entity>.path` read: warn when it isn't a known field (or a parent object of one). */
  nativeRef(path: string, ctx: Ctx, ref: string) {
    if (!ctx.entityType) return;
    const native = OBJECT_TYPES[ctx.entityType].nativeFields;
    const known = native.some(f => f.path === ref || f.path.startsWith(`${ref}.`) || ref.startsWith(`${f.path}.`));
    if (!known) this.warn(path, `"${ref}" isn't a known ${ctx.entityType} field.${suggest(ref, native.map(f => f.path))}`);
  }

  /** The display widget a bound value gets by default (DEFAULT_DISPLAY_FOR_FIELD_TYPE), when the field is known. */
  inferDisplay(bind: unknown, ctx: Ctx): string | undefined {
    if (typeof bind !== "string") return undefined;
    const ref = this.refPath(ctx, bind);
    const [root, key] = ref.split(".");
    let type: CustomFieldType | undefined;
    if (root === "custom") type = key ? this.declared(ctx.entityType, key)?.type : undefined;
    else if (ctx.entityType && root === ctx.entityType) type = OBJECT_TYPES[ctx.entityType].nativeFields.find(f => f.path === ref)?.type;
    return type ? DEFAULT_DISPLAY_FOR_FIELD_TYPE[type] : undefined;
  }

  /** Normalize `row.x` (tables) to `<entity>.x` so native checks apply. */
  refPath(ctx: Ctx, ref: string): string {
    return ref.startsWith("row.") && ctx.entityType && !ctx.foreignRow ? `${ctx.entityType}.${ref.slice(4)}` : ref;
  }

  expr(path: string, value: unknown, ctx: Ctx) {
    if (typeof value !== "string") return this.error(path, "must be an expression string");
    try {
      parseExpr(value);
    } catch (e) {
      return this.error(path, (e as Error).message);
    }
    for (const root of exprRoots(value)) {
      if (!ctx.roots.has(root)) this.error(path, `unknown name "${root}".${suggest(root, ctx.roots)} Available here: ${[...ctx.roots].join(", ")}.`);
    }
    for (const fn of exprCalls(value)) {
      if (!Object.prototype.hasOwnProperty.call(BUILTIN_FUNCTIONS, fn)) this.error(path, `Unknown function "${fn}".${suggest(fn, Object.keys(BUILTIN_FUNCTIONS))}`);
    }
    for (const raw of exprPaths(value)) {
      const ref = this.refPath(ctx, raw);
      const [root, second] = ref.split(".");
      if (root === "custom" && ref !== "custom") this.customRef(path, ctx, second);
      else if (root === ctx.entityType && ref.includes(".")) this.nativeRef(path, ctx, ref);
    }
  }

  template(path: string, value: unknown, ctx: Ctx) {
    if (typeof value !== "string") return this.error(path, "must be a string");
    let exprs: string[];
    try {
      exprs = templateExprs(value);
    } catch (e) {
      return this.error(path, (e as Error).message);
    }
    for (const e of exprs) this.expr(path, e, ctx);
  }

  /** openUrl / link URL template: a literal safe prefix, literal host, and host in allowedHosts. */
  urlTemplate(path: string, value: unknown, ctx: Ctx) {
    if (typeof value !== "string" || !value.trim()) return this.error(path, "must be a URL string");
    this.template(path, value, ctx);
    const brace = value.indexOf("{");
    const literal = brace === -1 ? value : value.slice(0, brace);
    if (!literal) return this.error(path, "must start with a literal https://, mailto:, tel: or / (not an expression), so the destination can be checked");
    if (literal.includes("\\")) return this.error(path, "URLs can't contain a backslash (browsers read it as \"/\")");
    const lower = literal.toLowerCase();
    if (lower.startsWith("https://")) {
      const authorityEnd = literal.slice(8).search(/[/?#]/);
      if (authorityEnd === -1 && brace !== -1) return this.error(path, "the host must be written literally, e.g. https://app.example.com/{custom.id}");
      const authority = authorityEnd === -1 ? literal.slice(8) : literal.slice(8, 8 + authorityEnd);
      if (!authority) return this.error(path, "the host must be written literally, e.g. https://app.example.com/{custom.id}");
      if (authority.includes("@")) return this.error(path, "URLs can't contain a user name or password");
      const host = authority.replace(/:\d+$/, "").toLowerCase();
      if (!HOST_PATTERN.test(host)) return this.error(path, `"${host}" isn't a valid host name`);
      if (!this.allowedHosts.includes(host)) this.error(path, `host "${host}" isn't in allowedHosts; add "${host}" to the manifest's "allowedHosts"`);
      return;
    }
    if (lower.startsWith("mailto:") || lower.startsWith("tel:")) return;
    if (literal.startsWith("/")) {
      if (literal.startsWith("//")) this.error(path, "protocol-relative URLs (\"//host\") aren't allowed; use https:// or an in-app /path");
      return;
    }
    if (lower.startsWith("http://")) return this.error(path, "http:// isn't allowed; use https://");
    const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(literal)?.[1]?.toLowerCase();
    if (scheme) return this.error(path, `"${scheme}:" URLs aren't allowed; use https://, mailto:, tel: or an in-app /path`);
    this.error(path, "must start with https://, mailto:, tel: or /");
  }

  /** navigate target: an in-app path template. */
  pathTemplate(path: string, value: unknown, ctx: Ctx) {
    if (typeof value !== "string" || !value.trim()) return this.error(path, "must be an in-app path string like \"/people/{person.id}\"");
    if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return this.error(path, "must be an in-app path starting with a single \"/\" (use an openUrl action for other sites)");
    this.template(path, value, ctx);
  }

  /** A value path. `write` binds must be custom.* or an editable native field of the record. */
  bind(path: string, value: unknown, ctx: Ctx, write: boolean): { custom?: CustomFieldDefinition; native?: NativeFieldMeta } {
    if (typeof value !== "string" || !BIND_PATTERN.test(value)) {
      this.error(path, "must be a dotted value path like \"custom.bg_check_status\" or \"person.contactInfo.email\"");
      return {};
    }
    const segments = value.split(".");
    const bad = segments.find(s => FORBIDDEN_KEYS.has(s));
    if (bad) {
      this.error(path, `"${bad}" can't appear in a path`);
      return {};
    }
    const ref = this.refPath(ctx, value);
    const [root, second] = ref.split(".");
    if (!ctx.roots.has(segments[0])) {
      this.error(path, `unknown name "${segments[0]}".${suggest(segments[0], ctx.roots)} Available here: ${[...ctx.roots].join(", ")}.`);
      return {};
    }
    if (root === "custom") {
      this.customRef(path, ctx, second);
      if (segments.length > 2 && write) this.error(path, "custom field binds are custom.<key>, one level deep");
      return { custom: second ? this.declared(ctx.entityType, second) : undefined };
    }
    if (root === ctx.entityType && ctx.entityType) {
      const native = OBJECT_TYPES[ctx.entityType].nativeFields.find(f => f.path === ref);
      if (write) {
        if (!native) this.error(path, `"${ref}" isn't an editable ${ctx.entityType} field.${suggest(ref, OBJECT_TYPES[ctx.entityType].nativeFields.filter(f => !f.readOnly).map(f => f.path))}`);
        else if (native.readOnly) this.error(path, `"${ref}" is read-only`);
      } else if (ref.includes(".")) this.nativeRef(path, ctx, ref);
      return { native };
    }
    if (write) this.error(path, `only custom.* and ${ctx.entityType ? `${ctx.entityType}.*` : "record"} values can be edited`);
    return {};
  }

  choices(path: string, value: unknown) {
    if (value === undefined) return;
    if (!this.arr(path, value, true)) return;
    const seen = new Set<string>();
    value.forEach((c, i) => {
      const at = pathIndex(path, i);
      let v: string | undefined;
      if (typeof c === "string") {
        if (!c.trim()) this.error(at, "must not be empty");
        v = c;
      } else if (this.obj(at, c, ["value", "label", "text", "color"])) {
        this.str(pathKey(at, "value"), c.value, true);
        this.str(pathKey(at, "label"), c.label);
        this.str(pathKey(at, "text"), c.text);
        this.oneOf(pathKey(at, "color"), c.color, BLOCK_COLORS, "color");
        v = typeof c.value === "string" ? c.value : undefined;
      }
      if (v !== undefined) {
        if (seen.has(v)) this.error(at, `duplicate choice "${v}"`);
        seen.add(v);
      }
    });
  }

  validation(path: string, value: unknown) {
    if (value === undefined) return;
    if (!this.obj(path, value, VALIDATION_KEYS)) return;
    this.num(pathKey(path, "min"), value.min);
    this.num(pathKey(path, "max"), value.max);
    this.num(pathKey(path, "minLength"), value.minLength, { min: 0, integer: true });
    this.num(pathKey(path, "maxLength"), value.maxLength, { min: 0, integer: true });
    if (typeof value.min === "number" && typeof value.max === "number" && value.min > value.max) this.error(path, "min can't be greater than max");
    if (typeof value.minLength === "number" && typeof value.maxLength === "number" && value.minLength > value.maxLength) this.error(path, "minLength can't be greater than maxLength");
    if (value.pattern !== undefined) {
      if (typeof value.pattern !== "string") this.error(pathKey(path, "pattern"), "must be a string");
      else if (value.pattern.length > MAX_PATTERN_LENGTH) this.error(pathKey(path, "pattern"), `must be at most ${MAX_PATTERN_LENGTH} characters`);
      else {
        try {
          new RegExp(value.pattern);
          const risk = regexBacktrackRisk(value.pattern);
          if (risk) this.error(pathKey(path, "pattern"), `could take exponentially long to check some values: ${risk}. Rewrite it so each repeat is separated by a required character, e.g. ^\\w+(\\s\\w+)*$ instead of ^(\\w+\\s?)+$`);
        } catch (e) {
          this.error(pathKey(path, "pattern"), `isn't a valid regular expression: ${(e as Error).message}`);
        }
      }
    }
    this.str(pathKey(path, "message"), value.message);
  }

  // -------------------------------------------------------------------------------------------------------------
  // Blocks
  // -------------------------------------------------------------------------------------------------------------

  common(path: string, b: Record<string, unknown>, ctx: Ctx) {
    if (b.id !== undefined && (typeof b.id !== "string" || !BLOCK_ID_PATTERN.test(b.id))) this.error(pathKey(path, "id"), "must be letters, digits, dashes or underscores");
    if (b.showIf !== undefined) this.expr(pathKey(path, "showIf"), b.showIf, ctx);
    this.permissions(pathKey(path, "permissions"), b.permissions);
    this.grid(pathKey(path, "grid"), b.grid);
  }

  blocks(path: string, value: unknown, ctx: Ctx, nonEmpty = false) {
    if (!this.arr(path, value, nonEmpty)) return;
    value.forEach((b, i) => this.block(pathIndex(path, i), b, ctx));
  }

  /** Count one block toward MAX_TOTAL_BLOCKS; false once the manifest is over the limit. */
  countBlock(path: string): boolean {
    if (++this.totalBlocks === MAX_TOTAL_BLOCKS + 1) this.error(path, `a manifest can have at most ${MAX_TOTAL_BLOCKS} blocks; split it into several packs`);
    return this.totalBlocks <= MAX_TOTAL_BLOCKS;
  }

  block(path: string, b: unknown, ctx: Ctx) {
    if (!this.countBlock(path)) return;
    if (this.blockDepth >= MAX_BLOCK_DEPTH) return this.error(path, `blocks are nested more than ${MAX_BLOCK_DEPTH} levels deep`);
    this.blockDepth++;
    try {
      this.blockBody(path, b, ctx);
    } finally {
      this.blockDepth--;
    }
  }

  blockBody(path: string, b: unknown, ctx: Ctx) {
    if (!isPlainObject(b)) return this.error(path, "must be a block object");
    const type = b.type;
    if (type === undefined || type === "input") {
      if (!ctx.edit && !ctx.inForm) {
        if (type === undefined) return this.error(path, `missing "type". Use one of: ${ALL_BLOCK_TYPES.join(", ")}. (Inputs written without "type" only work on edit screens or inside a form block's "fields".)`);
        return this.error(path, "input blocks only work on edit screens or inside a { \"type\": \"form\" } block's \"fields\"");
      }
      return this.input(path, b, ctx);
    }
    if (typeof type !== "string") return this.error(pathKey(path, "type"), "must be a string");
    if ((DISPLAY_WIDGET_TYPES as readonly string[]).includes(type)) return this.display(path, b, ctx);
    if (ctx.inForm) return this.error(pathKey(path, "type"), `a form's fields can only be inputs; "${type}" blocks go outside the form`);
    if (type === "action") return this.action(path, b, ctx);
    const allowed = BLOCK_KEYS[type];
    if (!allowed) return this.error(pathKey(path, "type"), `unknown block type "${type}".${suggest(type, ALL_BLOCK_TYPES)} Use one of: ${ALL_BLOCK_TYPES.join(", ")}.`);
    this.obj(path, b, allowed);
    this.common(path, b, ctx);
    switch (type) {
      case "card":
        if (b.title !== undefined) this.template(pathKey(path, "title"), b.title, ctx);
        if (b.subtitle !== undefined) this.template(pathKey(path, "subtitle"), b.subtitle, ctx);
        this.icon(pathKey(path, "icon"), b.icon);
        this.blocks(pathKey(path, "children"), b.children, ctx, true);
        break;
      case "grid":
      case "stack":
        this.num(pathKey(path, "spacing"), b.spacing, { min: 0 });
        if (type === "stack") this.oneOf(pathKey(path, "direction"), b.direction, ["row", "column"], "direction");
        this.blocks(pathKey(path, "children"), b.children, ctx, true);
        break;
      case "keyValueGrid":
        this.num(pathKey(path, "columns"), b.columns, { min: 1, integer: true });
        if (typeof b.columns === "number" && b.columns > 4) this.error(pathKey(path, "columns"), "must be 1 to 4");
        if (this.arr(pathKey(path, "items"), b.items, true)) {
          b.items.forEach((item, i) => {
            const at = pathIndex(pathKey(path, "items"), i);
            if (!this.countBlock(at)) return;
            if (!isPlainObject(item) || !(DISPLAY_WIDGET_TYPES as readonly string[]).includes(item.type as string)) return this.error(at, `keyValueGrid items must be display widgets (${DISPLAY_WIDGET_TYPES.join(", ")})`);
            this.display(at, item, ctx);
            if (item.label === undefined) this.warn(pathKey(at, "label"), "keyValueGrid items should have a label (it's the key)");
          });
        }
        break;
      case "stat":
        this.str(pathKey(path, "label"), b.label, true);
        this.valueSource(path, b, ctx, false);
        this.oneOf(pathKey(path, "display"), b.display, DISPLAY_WIDGET_TYPES, "display widget");
        this.icon(pathKey(path, "icon"), b.icon);
        this.oneOf(pathKey(path, "color"), b.color, BLOCK_COLORS, "color");
        if (b.helperText !== undefined) this.template(pathKey(path, "helperText"), b.helperText, ctx);
        break;
      case "alert":
        this.oneOf(pathKey(path, "severity"), b.severity, ["success", "info", "warning", "error"], "severity");
        if (b.severity === undefined) this.error(pathKey(path, "severity"), "is required (success, info, warning or error)");
        if (b.title !== undefined) this.template(pathKey(path, "title"), b.title, ctx);
        if (b.text === undefined) this.error(pathKey(path, "text"), "is required");
        else this.template(pathKey(path, "text"), b.text, ctx);
        break;
      case "divider":
        this.str(pathKey(path, "label"), b.label);
        break;
      case "actionGroup":
        this.str(pathKey(path, "label"), b.label);
        this.oneOf(pathKey(path, "variant"), b.variant, ["buttons", "menu"], "variant");
        this.icon(pathKey(path, "icon"), b.icon);
        if (this.arr(pathKey(path, "actions"), b.actions, true)) {
          b.actions.forEach((a, i) => {
            const at = pathIndex(pathKey(path, "actions"), i);
            if (!this.countBlock(at)) return;
            if (!isPlainObject(a) || a.type !== "action") return this.error(pathKey(at, "type"), "actionGroup actions must be { \"type\": \"action\", ... } blocks");
            this.action(at, a, ctx);
          });
        }
        break;
      case "form":
        if (ctx.edit) this.error(path, "edit screens already have a form; put inputs directly in the slot instead of a form block");
        if (b.title !== undefined) this.template(pathKey(path, "title"), b.title, ctx);
        this.str(pathKey(path, "submitLabel"), b.submitLabel);
        if (this.arr(pathKey(path, "fields"), b.fields, true)) {
          const inner = { ...ctx, inForm: true };
          b.fields.forEach((field, i) => {
            const at = pathIndex(pathKey(path, "fields"), i);
            if (!this.countBlock(at)) return;
            if (!isPlainObject(field)) return this.error(at, "must be an input object");
            if (field.type !== undefined && field.type !== "input") return this.error(pathKey(at, "type"), `a form's fields can only be inputs; "${String(field.type)}" blocks go outside the form`);
            this.input(at, field, inner);
          });
        }
        break;
      case "inlineEdit": {
        const target = this.bind(pathKey(path, "bind"), b.bind, ctx, true);
        if (b.bind === undefined) break;
        this.oneOf(pathKey(path, "input"), b.input, INPUT_TYPES.filter(t => !STATIC_INPUT_TYPES.includes(t)), "input");
        this.str(pathKey(path, "label"), b.label);
        this.oneOf(pathKey(path, "display"), b.display, DISPLAY_WIDGET_TYPES, "display widget");
        this.choices(pathKey(path, "choices"), b.choices);
        this.validation(pathKey(path, "validation"), b.validation);
        this.colorMap(pathKey(path, "colorMap"), b.colorMap);
        this.oneOf(pathKey(path, "defaultColor"), b.defaultColor, BLOCK_COLORS, "color");
        this.str(pathKey(path, "emptyText"), b.emptyText);
        const input = (b.input as string | undefined) ?? (target.custom ? undefined : target.native?.type);
        if (input && CHOICE_INPUT_TYPES.includes(input as never) && !b.choices && !target.custom?.choices && !target.native?.choices) this.error(pathKey(path, "choices"), `"${input}" needs choices`);
        break;
      }
    }
  }

  /** stat / display: exactly one of bind or expr. */
  valueSource(path: string, b: Record<string, unknown>, ctx: Ctx, allowUrlOnly: boolean) {
    const hasBind = b.bind !== undefined;
    const hasExpr = b.expr !== undefined;
    if (hasBind && hasExpr) this.error(path, "use either \"bind\" or \"expr\", not both");
    else if (!hasBind && !hasExpr && !(allowUrlOnly && b.url !== undefined)) this.error(path, "needs \"bind\" (a value path) or \"expr\" (an expression)");
    if (hasBind) this.bind(pathKey(path, "bind"), b.bind, ctx, false);
    if (hasExpr) this.expr(pathKey(path, "expr"), b.expr, ctx);
  }

  display(path: string, b: Record<string, unknown>, ctx: Ctx) {
    this.obj(path, b, DISPLAY_KEYS);
    this.common(path, b, ctx);
    const type = b.type as string;
    this.valueSource(path, b, ctx, type === "link" || type === "image");
    this.str(pathKey(path, "label"), b.label);
    this.str(pathKey(path, "emptyText"), b.emptyText);
    this.bool(pathKey(path, "copyable"), b.copyable);
    if (b.variant !== undefined) {
      if (type === "text") this.oneOf(pathKey(path, "variant"), b.variant, ["plain", "bold", "muted", "monospace"], "text variant");
      else if (type === "badge" || type === "tagList") this.oneOf(pathKey(path, "variant"), b.variant, ["filled", "outlined"], "badge variant");
      else this.error(pathKey(path, "variant"), `"variant" only applies to text, badge and tagList widgets`);
    }
    if ((b.colorMap !== undefined || b.defaultColor !== undefined) && type !== "badge" && type !== "tagList") this.error(path, "colorMap/defaultColor only apply to badge and tagList widgets");
    this.colorMap(pathKey(path, "colorMap"), b.colorMap);
    this.oneOf(pathKey(path, "defaultColor"), b.defaultColor, BLOCK_COLORS, "color");
    if ((b.trueLabel !== undefined || b.falseLabel !== undefined) && type !== "boolean") this.error(path, "trueLabel/falseLabel only apply to boolean widgets");
    this.str(pathKey(path, "trueLabel"), b.trueLabel);
    this.str(pathKey(path, "falseLabel"), b.falseLabel);
    if (b.url !== undefined) {
      if (type !== "link" && type !== "image") this.error(pathKey(path, "url"), "\"url\" only applies to link and image widgets");
      else this.urlTemplate(pathKey(path, "url"), b.url, ctx);
    } else if ((type === "link" || type === "image") && typeof b.expr === "string") this.urlExpr(pathKey(path, "expr"), b.expr, type);
    this.oneOf(pathKey(path, "target"), b.target, ["_blank", "_self"], "target");
    if (b.max !== undefined) {
      if (type !== "rating" && type !== "progress") this.error(pathKey(path, "max"), "\"max\" only applies to rating and progress widgets");
      else this.num(pathKey(path, "max"), b.max, { min: 1 });
    }
    if (type === "entityLink" && b.entityType === undefined) this.error(pathKey(path, "entityType"), "is required for entityLink (which kind of record the id points to)");
    if (b.entityType !== undefined) {
      if (type !== "entityLink") this.error(pathKey(path, "entityType"), "\"entityType\" only applies to entityLink widgets");
      else this.oneOf(pathKey(path, "entityType"), b.entityType, ENTITY_TYPES, "entity type");
    }
  }

  /**
   * A link/image whose address comes from an expression: a literal address is checked like a URL template now;
   * anything else is checked by the renderer with isSafeActionUrl, so an image only loads from allowedHosts.
   */
  urlExpr(path: string, expr: string, type: string) {
    let node: ReturnType<typeof parseExpr>;
    try {
      node = parseExpr(expr);
    } catch {
      return; // expr() already reported the syntax error
    }
    if (node.t === "lit" && typeof node.v === "string") {
      const check = isSafeActionUrl(node.v, this.allowedHosts);
      if (!check.safe) this.error(path, `${check.reason}${/allowedHosts/.test(check.reason ?? "") ? "; add the host to the manifest's \"allowedHosts\"" : ""}`);
    } else if (type === "image" && this.allowedHosts.length === 0) {
      this.warn(path, "image addresses from an expression only load from in-app /paths or https:// hosts listed in \"allowedHosts\"; add the image host there (or use \"url\")");
    }
  }

  input(path: string, b: Record<string, unknown>, ctx: Ctx) {
    this.obj(path, b, INPUT_KEYS);
    if (b.input !== undefined) this.oneOf(pathKey(path, "input"), b.input, INPUT_TYPES, "input");
    else if (b.bind === undefined) return this.error(pathKey(path, "input"), `is required. Use one of: ${INPUT_TYPES.join(", ")}.`);
    const explicit = typeof b.input === "string" ? b.input : undefined;
    if (b.showIf !== undefined) this.expr(pathKey(path, "showIf"), b.showIf, ctx);
    this.permissions(pathKey(path, "permissions"), b.permissions);
    this.grid(pathKey(path, "grid"), b.grid);
    this.str(pathKey(path, "label"), b.label);
    this.str(pathKey(path, "placeholder"), b.placeholder);
    this.str(pathKey(path, "helperText"), b.helperText);
    this.bool(pathKey(path, "required"), b.required);
    this.bool(pathKey(path, "readOnly"), b.readOnly);
    this.choices(pathKey(path, "choices"), b.choices);
    this.validation(pathKey(path, "validation"), b.validation);
    this.num(pathKey(path, "min"), b.min);
    this.num(pathKey(path, "max"), b.max);
    this.num(pathKey(path, "step"), b.step);
    if (explicit !== undefined && (STATIC_INPUT_TYPES as readonly string[]).includes(explicit)) {
      if (b.bind !== undefined) this.error(pathKey(path, "bind"), `"${explicit}" doesn't hold a value; remove "bind"`);
      if (explicit !== "divider") {
        if (b.text === undefined) this.error(pathKey(path, "text"), `is required for "${explicit}"`);
        else this.template(pathKey(path, "text"), b.text, ctx);
      }
      return;
    }
    if (b.text !== undefined) {
      // consentCheckbox: the full consent wording, separate from the short label.
      if (explicit !== "consentCheckbox") this.error(pathKey(path, "text"), "\"text\" only applies to heading, infoText and consentCheckbox inputs");
      else this.template(pathKey(path, "text"), b.text, ctx);
    }
    if (b.bind === undefined) return this.error(pathKey(path, "bind"), "is required: the value path this input edits, e.g. \"custom.bg_check_status\"");
    const errorsBefore = this.errors.length;
    const target = this.bind(pathKey(path, "bind"), b.bind, ctx, true);
    const fieldType = target.custom?.type ?? target.native?.type;
    let input = explicit;
    if (input === undefined) {
      // Inferred from the bound field, the same way B1Admin renders it (DEFAULT_INPUT_FOR_FIELD_TYPE).
      if (!fieldType) {
        if (this.errors.length === errorsBefore) this.error(pathKey(path, "input"), `is required here: "${String(b.bind)}" isn't a custom field declared in this pack or a known native field, so the input type can't be inferred. Use one of: ${INPUT_TYPES.join(", ")}.`);
        return;
      }
      input = DEFAULT_INPUT_FOR_FIELD_TYPE[fieldType];
    }
    if (CHOICE_INPUT_TYPES.includes(input as never) && !b.choices) {
      const custom = typeof b.bind === "string" && b.bind.startsWith("custom.");
      const hasChoices = custom ? !!target.custom?.choices?.length || !target.custom : !!target.native?.choices?.length;
      if (!hasChoices) this.error(pathKey(path, "choices"), `"${input}" needs choices (or bind a select field that declares them)`);
    }
    const compatible = fieldType ? INPUTS_FOR_FIELD_TYPE[fieldType] : undefined;
    if (compatible && INPUT_TYPES.includes(input as never) && !compatible.includes(input)) {
      this.warn(pathKey(path, "input"), `"${input}" doesn't suit a ${fieldType} field; use ${compatible.join(", ")}`);
    }
  }

  action(path: string, a: Record<string, unknown>, ctx: Ctx) {
    this.obj(path, a, ACTION_KEYS);
    this.common(path, a, ctx);
    this.str(pathKey(path, "label"), a.label, true);
    if (a.action === undefined) return this.error(pathKey(path, "action"), `is required. Use one of: ${ACTION_TYPES.join(", ")}.`);
    this.oneOf(pathKey(path, "action"), a.action, ACTION_TYPES, "action");
    this.icon(pathKey(path, "icon"), a.icon);
    this.oneOf(pathKey(path, "variant"), a.variant, ["contained", "outlined", "text", "link", "icon"], "variant");
    if (a.variant === "icon" && a.icon === undefined) this.error(pathKey(path, "icon"), "is required when variant is \"icon\"");
    this.oneOf(pathKey(path, "color"), a.color, ["primary", "secondary", "success", "warning", "error", "info", "inherit"], "color");
    const only = (key: string, actions: string[]) => {
      if (a[key] !== undefined && !actions.includes(a.action as string)) this.error(pathKey(path, key), `"${key}" only applies to ${actions.join("/")} actions`);
    };
    only("url", ["openUrl"]);
    only("target", ["openUrl"]);
    only("to", ["navigate"]);
    only("text", ["copyToClipboard"]);
    only("modal", ["openModal"]);
    only("workflowId", ["startWorkflow"]);
    only("webhookKey", ["triggerWebhook"]);
    switch (a.action) {
      case "openUrl":
        if (a.url === undefined) this.error(pathKey(path, "url"), "is required for openUrl");
        else this.urlTemplate(pathKey(path, "url"), a.url, ctx);
        this.oneOf(pathKey(path, "target"), a.target, ["_blank", "_self"], "target");
        break;
      case "navigate":
        if (a.to === undefined) this.error(pathKey(path, "to"), "is required for navigate");
        else this.pathTemplate(pathKey(path, "to"), a.to, ctx);
        break;
      case "copyToClipboard":
        if (a.text === undefined) this.error(pathKey(path, "text"), "is required for copyToClipboard");
        else this.template(pathKey(path, "text"), a.text, ctx);
        break;
      case "openModal": {
        const m = a.modal;
        if (m === undefined) {
          this.error(pathKey(path, "modal"), "is required for openModal");
          break;
        }
        const at = pathKey(path, "modal");
        if (!this.obj(at, m, ["title", "maxWidth", "blocks"])) break;
        if (m.title === undefined) this.error(pathKey(at, "title"), "is required");
        else this.template(pathKey(at, "title"), m.title, ctx);
        this.oneOf(pathKey(at, "maxWidth"), m.maxWidth, ["xs", "sm", "md", "lg"], "maxWidth");
        this.blocks(pathKey(at, "blocks"), m.blocks, { ...ctx, edit: false, inForm: false }, true);
        break;
      }
      case "startWorkflow":
        this.str(pathKey(path, "workflowId"), a.workflowId, true);
        if (ctx.entityType !== "person") this.error(pathKey(path, "action"), "startWorkflow enrolls the current person, so it only works on person screens and tables");
        break;
      case "triggerWebhook":
        if (typeof a.webhookKey !== "string" || !WEBHOOK_KEY_PATTERN.test(a.webhookKey)) this.error(pathKey(path, "webhookKey"), "must be the id or name of a webhook in Settings → Developer → Webhooks (letters, digits, dashes, underscores)");
        if (!ctx.entityType) this.error(pathKey(path, "action"), `triggerWebhook sends the current record to the webhook, so it only works on screens and tables with a record; ${ctx.where} has none`);
        break;
    }
    if (a.confirm !== undefined) {
      const at = pathKey(path, "confirm");
      if (this.obj(at, a.confirm, ["title", "message", "confirmLabel"])) {
        this.str(pathKey(at, "title"), a.confirm.title, true);
        if (a.confirm.message === undefined) this.error(pathKey(at, "message"), "is required");
        else this.template(pathKey(at, "message"), a.confirm.message, ctx);
        this.str(pathKey(at, "confirmLabel"), a.confirm.confirmLabel);
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Sections of the manifest
// ---------------------------------------------------------------------------------------------------------------

/**
 * Slots that render once per row get the row in scope on top of the screen's roots ("screen#slot" → names).
 * None today: per-row buttons are table rowActions (e.g. tables["person.donations"].rowActions).
 */
const SLOT_ROOTS: Record<string, string[]> = {};

function screenRoots(meta: ScreenMeta): Set<string> {
  return new Set([...(meta.entityType ? [meta.entityType, "custom"] : []), ...GLOBAL_ROOTS]);
}

function checkObjects(c: Checker, objects: unknown) {
  if (objects === undefined) return;
  if (!c.obj("objects", objects)) return;
  for (const [entity, value] of Object.entries(objects)) {
    const at = pathKey("objects", entity);
    if (!(ENTITY_TYPES as readonly string[]).includes(entity)) {
      c.error(at, `unknown object type "${entity}".${suggest(entity, ENTITY_TYPES)} Use one of: ${ENTITY_TYPES.join(", ")}.`);
      continue;
    }
    const declared = new Map<string, CustomFieldDefinition>();
    c.fields.set(entity as EntityType, declared);
    if (!c.obj(at, value, ["fields"])) continue;
    if (value.fields === undefined) continue;
    if (!c.arr(pathKey(at, "fields"), value.fields)) continue;
    value.fields.forEach((field, i) => {
      const fat = pathIndex(pathKey(at, "fields"), i);
      if (!c.obj(fat, field, FIELD_KEYS)) return;
      const key = field.key;
      if (typeof key !== "string" || !FIELD_KEY_PATTERN.test(key)) c.error(pathKey(fat, "key"), "must start with a lowercase letter and contain only lowercase letters, digits and underscores (e.g. \"bg_check_status\")");
      else if (FORBIDDEN_KEYS.has(key)) c.error(pathKey(fat, "key"), `"${key}" is reserved`);
      else if (declared.has(key)) c.error(pathKey(fat, "key"), `duplicate field key "${key}" on ${entity}`);
      else declared.set(key, field as unknown as CustomFieldDefinition);
      c.str(pathKey(fat, "label"), field.label, true);
      if (field.type === undefined) c.error(pathKey(fat, "type"), `is required. Use one of: ${CUSTOM_FIELD_TYPES.join(", ")}.`);
      c.oneOf(pathKey(fat, "type"), field.type, CUSTOM_FIELD_TYPES, "field type");
      const isChoice = field.type === "select" || field.type === "multiSelect";
      if (isChoice && field.choices === undefined) c.error(pathKey(fat, "choices"), `is required for ${String(field.type)} fields`);
      if (!isChoice && field.choices !== undefined) c.error(pathKey(fat, "choices"), "only applies to select and multiSelect fields");
      c.choices(pathKey(fat, "choices"), field.choices);
      c.str(pathKey(fat, "placeholder"), field.placeholder);
      c.str(pathKey(fat, "helperText"), field.helperText);
      c.bool(pathKey(fat, "required"), field.required);
      c.validation(pathKey(fat, "validation"), field.validation);
      if (field.permissions !== undefined && c.obj(pathKey(fat, "permissions"), field.permissions, ["view", "edit"])) {
        c.permission(pathKey(pathKey(fat, "permissions"), "view"), field.permissions.view);
        c.permission(pathKey(pathKey(fat, "permissions"), "edit"), field.permissions.edit);
      }
      if (field.memberApp !== undefined) {
        const mat = pathKey(fat, "memberApp");
        c.oneOf(mat, field.memberApp, MEMBER_APP_MODES, "member app mode");
        if (entity !== "person") c.error(mat, "only applies to person fields");
        if (MEMBER_APP_UNSUPPORTED_TYPES.includes(field.type as string)) c.error(mat, `${String(field.type)} fields can't be shown in the member app`);
      }
      c.num(pathKey(fat, "sort"), field.sort);
      if (field.defaultValue !== undefined) {
        const dv = field.defaultValue;
        const dat = pathKey(fat, "defaultValue");
        if (field.type === "boolean" && typeof dv !== "boolean") c.error(dat, "must be true or false for a boolean field");
        else if (["number", "decimal", "currency", "rating"].includes(field.type as string) && typeof dv !== "number") c.error(dat, "must be a number");
        else if (field.type === "multiSelect" && !Array.isArray(dv)) c.error(dat, "must be an array of choice values");
        else if (field.type === "select" && Array.isArray(field.choices)) {
          const values = field.choices.map(ch => (typeof ch === "string" ? ch : (ch as { value?: string })?.value));
          if (!values.includes(dv as string)) c.error(dat, "must be one of the field's choices");
        }
      }
    });
  }
}

function checkScreens(c: Checker, screens: unknown) {
  if (screens === undefined) return;
  if (!c.obj("screens", screens)) return;
  for (const [screenId, screen] of Object.entries(screens)) {
    const at = pathKey("screens", screenId);
    const meta = SCREEN_REGISTRY[screenId];
    if (!meta || !Object.prototype.hasOwnProperty.call(SCREEN_REGISTRY, screenId)) {
      c.error(at, `unknown screen "${screenId}".${suggest(screenId, Object.keys(SCREEN_REGISTRY))} Screens: ${Object.keys(SCREEN_REGISTRY).join(", ")}.`);
      continue;
    }
    if (!c.obj(at, screen, SCREEN_KEYS)) continue;
    const ctx: Ctx = { where: screenId, entityType: meta.entityType, roots: screenRoots(meta), edit: meta.isEditScreen, inForm: false };

    const sectionIds = new Set<string>();
    const blockIds = new Set<string>();
    if (screen.slots !== undefined && c.obj(pathKey(at, "slots"), screen.slots)) {
      for (const [slot, blocks] of Object.entries(screen.slots)) {
        const sat = pathKey(pathKey(at, "slots"), slot);
        if (!Object.prototype.hasOwnProperty.call(meta.slots, slot)) {
          c.error(sat, `unknown slot "${slot}" on ${screenId}.${suggest(slot, Object.keys(meta.slots))} Slots: ${Object.keys(meta.slots).join(", ")}.`);
          continue;
        }
        const extraRoots = SLOT_ROOTS[`${screenId}#${slot}`];
        c.blocks(sat, blocks, extraRoots ? { ...ctx, roots: new Set([...ctx.roots, ...extraRoots]), foreignRow: true } : ctx);
        if (!Array.isArray(blocks)) continue;
        if (slot === meta.sectionSlot) {
          for (const b of blocks) if (isPlainObject(b) && typeof b.id === "string") sectionIds.add(`custom:${b.id}`);
        }
        blocks.forEach((top, i) => walkBlocks([top], b => {
          const id = (b as { id?: unknown }).id;
          if (typeof id !== "string") return;
          if (blockIds.has(id)) c.error(pathKey(pathIndex(sat, i), "id"), `duplicate block id "${id}" on ${screenId}`);
          blockIds.add(id);
        }));
      }
    }

    if (screen.customViews !== undefined) {
      const vat = pathKey(at, "customViews");
      if (!meta.customViews) c.error(vat, `${screenId} doesn't support custom views`);
      else if (c.arr(vat, screen.customViews)) {
        const viewIds = new Set<string>();
        screen.customViews.forEach((view, i) => {
          const at2 = pathIndex(vat, i);
          if (!c.obj(at2, view, VIEW_KEYS)) return;
          if (typeof view.id !== "string" || !ID_PATTERN.test(view.id)) c.error(pathKey(at2, "id"), "must be lowercase letters, digits and dashes");
          else if (viewIds.has(view.id)) c.error(pathKey(at2, "id"), `duplicate custom view id "${view.id}"`);
          else viewIds.add(view.id);
          c.str(pathKey(at2, "label"), view.label, true);
          c.icon(pathKey(at2, "icon"), view.icon);
          c.permissions(pathKey(at2, "permissions"), view.permissions);
          c.blocks(pathKey(at2, "blocks"), view.blocks, { ...ctx, edit: false }, true);
        });
      }
    }

    if (screen.sections !== undefined) {
      const sat = pathKey(at, "sections");
      if (meta.sections.length === 0 && !meta.sectionSlot) c.error(sat, `${screenId} has no sections to reorder or hide`);
      else if (c.obj(sat, screen.sections, SECTION_KEYS)) {
        const known = [...meta.sections];
        const checkId = (p: string, id: unknown) => {
          if (typeof id !== "string") return c.error(p, "must be a section id string");
          if (id.startsWith("custom:")) {
            if (!meta.sectionSlot) c.error(p, `${screenId} has no custom sections`);
            else if (!sectionIds.has(id)) c.warn(p, `no card with id "${id.slice(7)}" in slots['${meta.sectionSlot}'] of this pack (fine if another pack adds it)`);
          } else if (!known.includes(id)) {
            c.error(p, `unknown section "${id}" on ${screenId}.${suggest(id, known)} Sections: ${known.join(", ") || "(none)"}; custom cards are "custom:<id>".`);
          }
        };
        for (const list of ["order", "hidden"] as const) {
          const value = screen.sections[list];
          if (value === undefined) continue;
          if (!c.arr(pathKey(sat, list), value)) continue;
          const seen = new Set<string>();
          value.forEach((id, i) => {
            checkId(pathIndex(pathKey(sat, list), i), id);
            if (typeof id === "string") {
              if (seen.has(id)) c.error(pathIndex(pathKey(sat, list), i), `"${id}" is listed twice`);
              seen.add(id);
            }
          });
        }
        if (screen.sections.labels !== undefined && c.obj(pathKey(sat, "labels"), screen.sections.labels)) {
          for (const [id, label] of Object.entries(screen.sections.labels)) {
            checkId(pathKey(pathKey(sat, "labels"), id), id);
            c.str(pathKey(pathKey(sat, "labels"), id), label, true);
          }
        }
      }
    }

    if (screen.fieldOverrides !== undefined) {
      const fat = pathKey(at, "fieldOverrides");
      const editScreen = Object.keys(SCREEN_REGISTRY).find(id => SCREEN_REGISTRY[id].isEditScreen && SCREEN_REGISTRY[id].entityType === meta.entityType);
      if (!meta.entityType) c.error(fat, `${screenId} has no record fields to override`);
      else if (!meta.isEditScreen) c.error(fat, `fieldOverrides only change the native form on edit screens, so they'd do nothing on ${screenId}.${editScreen ? ` Put them on "${editScreen}".` : ""}`);
      else if (c.obj(fat, screen.fieldOverrides)) {
        const native = OBJECT_TYPES[meta.entityType].nativeFields;
        for (const [field, override] of Object.entries(screen.fieldOverrides)) {
          const oat = pathKey(fat, field);
          if (field.startsWith("custom.")) c.customRef(oat, ctx, field.split(".")[1]);
          else if (!native.some(f => f.path === field)) {
            c.error(oat, `unknown field "${field}"; use a ${meta.entityType} field path or custom.<key>.${suggest(field, native.map(f => f.path))}`);
          }
          if (!c.obj(oat, override, OVERRIDE_KEYS)) continue;
          for (const k of ["hidden", "required", "readOnly"]) c.bool(pathKey(oat, k), override[k]);
          for (const k of ["label", "placeholder", "helperText"]) c.str(pathKey(oat, k), override[k]);
          if (override.showIf !== undefined) c.expr(pathKey(oat, "showIf"), override.showIf, ctx);
          if (override.hidden === true && override.required === true) c.error(oat, "a field can't be both hidden and required");
        }
      }
    }
  }
}

function checkTables(c: Checker, tables: unknown) {
  if (tables === undefined) return;
  if (!c.obj("tables", tables)) return;
  for (const [tableId, table] of Object.entries(tables)) {
    const at = pathKey("tables", tableId);
    const meta = TABLE_REGISTRY[tableId];
    if (!meta || !Object.prototype.hasOwnProperty.call(TABLE_REGISTRY, tableId)) {
      c.error(at, `unknown table "${tableId}".${suggest(tableId, Object.keys(TABLE_REGISTRY))} Tables: ${Object.keys(TABLE_REGISTRY).join(", ")}.`);
      continue;
    }
    if (!c.obj(at, table, TABLE_KEYS)) continue;
    const ctx: Ctx = { where: `table ${tableId}`, entityType: meta.entityType, roots: new Set(["row", meta.entityType, "custom", ...GLOBAL_ROOTS]), edit: false, inForm: false };
    c.oneOf(pathKey(at, "mode"), table.mode, ["patch", "replace"], "mode");
    const replace = table.mode === "replace";
    const builtIn = new Set(meta.builtInColumns.map(col => col.id));
    const ids = new Set<string>(builtIn);
    const listed = new Set<string>();

    const columns = table.columns === undefined ? [] : c.arr(pathKey(at, "columns"), table.columns) ? table.columns : [];
    if (replace && columns.length === 0) c.error(pathKey(at, "columns"), "replace mode needs at least one column");
    for (const col of columns) if (isPlainObject(col) && typeof col.id === "string") ids.add(col.id);
    columns.forEach((col, i) => {
      const cat = pathIndex(pathKey(at, "columns"), i);
      if (!c.obj(cat, col, COLUMN_KEYS)) return;
      const id = col.id;
      if (typeof id !== "string" || !COLUMN_ID_PATTERN.test(id)) c.error(pathKey(cat, "id"), "must start with a letter and contain only letters, digits, dashes or underscores");
      else if (listed.has(id)) c.error(pathKey(cat, "id"), `duplicate column id "${id}"`);
      if (typeof id === "string") listed.add(id);
      const isBuiltIn = typeof id === "string" && builtIn.has(id);
      if (col.bind !== undefined && col.expr !== undefined) c.error(cat, "use either \"bind\" or \"expr\", not both");
      else if (!isBuiltIn && col.bind === undefined && col.expr === undefined && col.url === undefined) {
        c.error(cat, `"${String(id)}" isn't a built-in column of ${tableId}, so it needs "bind" or "expr".${typeof id === "string" ? suggest(id, builtIn) : ""} Built-in columns: ${[...builtIn].join(", ")}.`);
      }
      if (!isBuiltIn && !replace && col.label === undefined && col.hidden !== true) c.warn(pathKey(cat, "label"), "new columns should have a label");
      if (col.bind !== undefined) c.bind(pathKey(cat, "bind"), col.bind, ctx, false);
      if (col.expr !== undefined) c.expr(pathKey(cat, "expr"), col.expr, ctx);
      c.str(pathKey(cat, "label"), col.label);
      c.oneOf(pathKey(cat, "display"), col.display, DISPLAY_WIDGET_TYPES, "display widget");
      const builtInBind = isBuiltIn ? meta.builtInColumns.find(b => b.id === id)?.bind : undefined;
      const display = typeof col.display === "string" ? col.display : c.inferDisplay(col.bind ?? builtInBind, ctx);
      if ((col.colorMap !== undefined || col.defaultColor !== undefined) && display !== "badge" && display !== "tagList") c.error(cat, "colorMap/defaultColor need \"display\": \"badge\" or \"tagList\" (or a bound select/multiSelect field)");
      c.colorMap(pathKey(cat, "colorMap"), col.colorMap);
      c.oneOf(pathKey(cat, "defaultColor"), col.defaultColor, BLOCK_COLORS, "color");
      if (col.url !== undefined) {
        if (col.display !== undefined && col.display !== "link" && col.display !== "image") c.error(pathKey(cat, "url"), "\"url\" needs \"display\": \"link\" (or image)");
        c.urlTemplate(pathKey(cat, "url"), col.url, ctx);
      }
      c.oneOf(pathKey(cat, "target"), col.target, ["_blank", "_self"], "target");
      if ((col.trueLabel !== undefined || col.falseLabel !== undefined) && display !== "boolean") c.error(cat, "trueLabel/falseLabel need \"display\": \"boolean\" (or a bound boolean field)");
      if (col.max !== undefined) {
        if (display !== "rating" && display !== "progress") c.error(pathKey(cat, "max"), "\"max\" only applies to rating and progress columns");
        else c.num(pathKey(cat, "max"), col.max, { min: 1 });
      }
      if (col.entityType !== undefined) {
        if (display !== "entityLink") c.error(pathKey(cat, "entityType"), "\"entityType\" only applies to entityLink columns");
        else c.oneOf(pathKey(cat, "entityType"), col.entityType, ENTITY_TYPES, "entity type");
      }
      c.str(pathKey(cat, "trueLabel"), col.trueLabel);
      c.str(pathKey(cat, "falseLabel"), col.falseLabel);
      if (col.width !== undefined && !(typeof col.width === "number" && col.width > 0) && !(typeof col.width === "string" && /^\d+(\.\d+)?(px|%|rem|em|ch)$/.test(col.width))) {
        c.error(pathKey(cat, "width"), "must be a positive number of pixels or a CSS length like \"120px\" or \"15%\"");
      }
      c.oneOf(pathKey(cat, "align"), col.align, ["left", "center", "right"], "align");
      for (const k of ["sortable", "hidden", "defaultVisible", "exportable"]) c.bool(pathKey(cat, k), col[k]);
      c.permissions(pathKey(cat, "permissions"), col.permissions);
      if (col.before !== undefined && col.after !== undefined) c.error(cat, "use either \"before\" or \"after\", not both");
      for (const k of ["before", "after"] as const) {
        const anchor = col[k];
        if (anchor === undefined) continue;
        if (replace) c.warn(pathKey(cat, k), "is ignored in replace mode; columns appear in the order listed");
        if (typeof anchor !== "string" || !ids.has(anchor)) c.error(pathKey(cat, k), `no column "${String(anchor)}" in ${tableId}.${suggest(String(anchor), ids)}`);
        else if (anchor === id) c.error(pathKey(cat, k), "a column can't be positioned relative to itself");
      }
      if (isBuiltIn && col.bind !== undefined && SYSTEM_COLUMNS.has(id as string)) c.error(pathKey(cat, "bind"), `"${String(id)}" is a system column; add a new column instead`);
    });

    if (table.defaultSort !== undefined) {
      const sat = pathKey(at, "defaultSort");
      if (c.obj(sat, table.defaultSort, ["column", "direction"])) {
        const column = table.defaultSort.column;
        if (typeof column !== "string" || !(replace ? listed.has(column) : ids.has(column))) c.error(pathKey(sat, "column"), `no column "${String(column)}" in ${tableId}.${suggest(String(column), ids)}`);
        if (table.defaultSort.direction === undefined) c.error(pathKey(sat, "direction"), "is required (asc or desc)");
        c.oneOf(pathKey(sat, "direction"), table.defaultSort.direction, ["asc", "desc"], "direction");
      }
    }

    if (table.rowActions !== undefined && c.arr(pathKey(at, "rowActions"), table.rowActions)) {
      table.rowActions.forEach((a, i) => {
        const rat = pathIndex(pathKey(at, "rowActions"), i);
        if (!c.countBlock(rat)) return;
        if (!isPlainObject(a) || a.type !== "action") return c.error(pathKey(rat, "type"), "row actions must be { \"type\": \"action\", ... } blocks");
        c.action(rat, a, ctx);
      });
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------------------------------------------

/**
 * Validate a manifest's shape, every expression and template, every URL, and every reference to a screen, slot,
 * section, table, column, field and icon. Never throws. Errors block publishing; warnings are advisory.
 */
export function validateCustomizationManifest(input: unknown): ValidationResult {
  const c = new Checker();
  if (!c.obj("", input, TOP_KEYS)) return { valid: false, errors: c.errors, warnings: c.warnings };
  const m = input;

  if (m.engine === undefined) c.error("engine", `is required; use ${CUSTOMIZATION_ENGINE_VERSION}`);
  else if (typeof m.engine !== "number") c.error("engine", "must be a number");
  else if (m.engine > CUSTOMIZATION_ENGINE_VERSION) c.error("engine", `needs engine ${m.engine}; this build supports ${CUSTOMIZATION_ENGINE_VERSION}`);
  else if (m.engine !== CUSTOMIZATION_ENGINE_VERSION) c.error("engine", `must be ${CUSTOMIZATION_ENGINE_VERSION}`);
  if (typeof m.id !== "string" || !ID_PATTERN.test(m.id)) c.error("id", "must be lowercase letters, digits and dashes, starting with a letter or digit (e.g. \"grace-church-core\")");
  c.str("name", m.name, true);
  c.str("description", m.description);
  c.str("version", m.version);
  c.str("$schema", m.$schema);

  if (m.allowedHosts !== undefined && c.arr("allowedHosts", m.allowedHosts)) {
    const seen = new Set<string>();
    m.allowedHosts.forEach((h, i) => {
      const at = pathIndex("allowedHosts", i);
      if (typeof h !== "string") return c.error(at, "must be a host name string");
      if (h.includes("://")) return c.error(at, `must be a bare host name without a protocol (use "${h.replace(/^[a-z]+:\/\//i, "").split("/")[0]}")`);
      if (h.includes("*")) return c.error(at, "wildcards aren't allowed; list each host");
      if (h.includes("/")) return c.error(at, "must be a bare host name without a path");
      if (!HOST_PATTERN.test(h)) return c.error(at, `"${h}" isn't a valid host name`);
      const lower = h.toLowerCase();
      if (seen.has(lower)) c.warn(at, `"${h}" is listed twice`);
      seen.add(lower);
    });
    c.allowedHosts = [...seen];
  }

  checkObjects(c, m.objects);
  checkScreens(c, m.screens);
  checkTables(c, m.tables);

  return { valid: c.errors.length === 0, errors: c.errors, warnings: c.warnings };
}

function fieldMap(m: CustomizationManifest | null | undefined): Map<string, { entity: EntityType; def: CustomFieldDefinition }> {
  const out = new Map<string, { entity: EntityType; def: CustomFieldDefinition }>();
  if (!m || !isPlainObject(m.objects)) return out;
  for (const [entity, obj] of Object.entries(m.objects)) {
    if (!obj || !Array.isArray(obj.fields)) continue;
    for (const def of obj.fields) if (def && typeof def.key === "string") out.set(`${entity}.${def.key}`, { entity: entity as EntityType, def });
  }
  return out;
}

function countActions(m: CustomizationManifest): number {
  let n = 0;
  const count = (blocks: unknown) => walkBlocks(blocks, b => { if (b.type === "action") n++; });
  for (const screen of Object.values(isPlainObject(m.screens) ? m.screens : {})) {
    if (!screen) continue;
    for (const blocks of Object.values(isPlainObject(screen.slots) ? screen.slots : {})) count(blocks);
    if (Array.isArray(screen.customViews)) for (const v of screen.customViews) count(v?.blocks);
  }
  for (const table of Object.values(isPlainObject(m.tables) ? m.tables : {})) count(table?.rowActions);
  return n;
}

const objLabel = (entity: EntityType) => OBJECT_TYPES[entity]?.label ?? entity;

/**
 * Describe what publishing `manifest` changes, compared with `previous` (the currently published version of the
 * same pack, if any). The summary lines are written for a church admin, e.g. "+3 custom fields on Person".
 */
export function summarizeManifestImpact(manifest: CustomizationManifest, previous?: CustomizationManifest | null): ManifestImpactSummary {
  const now = fieldMap(manifest);
  const before = fieldMap(previous);
  const fieldsAdded = [...now.keys()].filter(k => !before.has(k));
  const fieldsRemoved = [...before.keys()].filter(k => !now.has(k));
  const fieldsUpdated = [...now.keys()].filter(k => before.has(k) && stableStringify(now.get(k)!.def) !== stableStringify(before.get(k)!.def));

  const changedKeys = (cur: unknown, prev: unknown): string[] => {
    const a = isPlainObject(cur) ? cur : {};
    const b = isPlainObject(prev) ? prev : {};
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    return previous ? keys.filter(k => stableStringify(a[k]) !== stableStringify(b[k])) : Object.keys(a);
  };
  const screensModified = changedKeys(manifest?.screens, previous?.screens);
  const tablesModified = changedKeys(manifest?.tables, previous?.tables);
  const actionsCount = manifest ? countActions(manifest) : 0;

  const lines: string[] = [];
  const byEntity = (keys: string[], map: typeof now) => {
    const counts = new Map<EntityType, number>();
    for (const k of keys) {
      const e = map.get(k)!.entity;
      counts.set(e, (counts.get(e) || 0) + 1);
    }
    return counts;
  };
  for (const [e, n] of byEntity(fieldsAdded, now)) lines.push(`+${plural(n, "custom field")} on ${objLabel(e)}`);
  for (const [e, n] of byEntity(fieldsUpdated, now)) lines.push(`${plural(n, "custom field")} changed on ${objLabel(e)}`);
  for (const [e, n] of byEntity(fieldsRemoved, before)) lines.push(`-${plural(n, "custom field")} removed from ${objLabel(e)} (existing values are kept)`);

  for (const id of screensModified) {
    const screen = manifest?.screens?.[id];
    const label = SCREEN_REGISTRY[id]?.label ?? id;
    if (!screen) {
      lines.push(`Removes customizations from ${label}`);
      continue;
    }
    let blocks = 0;
    const slots = isPlainObject(screen.slots) ? Object.values(screen.slots) : [];
    for (const list of slots) walkBlocks(list, () => blocks++);
    const parts: string[] = [];
    if (slots.length) parts.push(`${plural(blocks, "block")} in ${plural(slots.length, "slot")}`);
    const overrides = isPlainObject(screen.fieldOverrides) ? Object.keys(screen.fieldOverrides).length : 0;
    if (overrides) parts.push(plural(overrides, "field override"));
    if (screen.sections) parts.push("section layout");
    if (Array.isArray(screen.customViews) && screen.customViews.length) parts.push(plural(screen.customViews.length, "custom view"));
    lines.push(`Customizes ${label}${parts.length ? ` (${parts.join(", ")})` : ""}`);
  }

  for (const id of tablesModified) {
    const table = manifest?.tables?.[id];
    const meta = TABLE_REGISTRY[id];
    const label = meta?.label ?? id;
    if (!table) {
      lines.push(`Removes customizations from the ${label} table`);
      continue;
    }
    const cols = Array.isArray(table.columns) ? table.columns : [];
    const builtIn = new Set((meta?.builtInColumns ?? []).map(col => col.id));
    const parts: string[] = [];
    if (table.mode === "replace") parts.push(`replaced with ${plural(cols.length, "column")}`);
    else {
      const added = cols.filter(col => col && !builtIn.has(col.id)).length;
      const changed = cols.length - added;
      if (added) parts.push(`+${plural(added, "column")}`);
      if (changed) parts.push(`${plural(changed, "built-in column")} changed`);
    }
    if (table.defaultSort) parts.push("default sort");
    if (Array.isArray(table.rowActions) && table.rowActions.length) parts.push(plural(table.rowActions.length, "row action"));
    lines.push(`${label} table: ${parts.join(", ") || "no changes"}`);
  }

  if (actionsCount) lines.push(`${plural(actionsCount, "link/button")} in total`);

  return { fieldsAdded, fieldsUpdated, fieldsRemoved, screensModified, tablesModified, actionsCount, summaryLines: lines };
}
