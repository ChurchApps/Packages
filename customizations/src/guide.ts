import { BUILTIN_FUNCTIONS } from "./expression";
import {
  ACTION_TYPES,
  ALLOWED_ICONS,
  BLOCK_COLORS,
  CUSTOM_FIELD_TYPES,
  DISPLAY_WIDGET_TYPES,
  ENTITY_TYPES,
  INPUT_TYPES,
  KNOWN_PERMISSIONS,
  OBJECT_TYPES,
  SCREEN_REGISTRY,
  TABLE_REGISTRY
} from "./registry";
import { STARTER_PACKS } from "./starters";

/**
 * The authoring rules and catalogs as one compact string (no fs), for tools that hand the spec to an AI assistant.
 * The catalogs are generated from the registries, so they always match what the validator accepts.
 * The long-form manual authoring guide, with complete examples, is https://support.churchapps.org/docs/b1-admin/settings/customizations
 */

const FUNCTION_DOCS: Record<string, string> = {
  daysSince: "daysSince(date) → whole days from date until today (null if empty)",
  daysUntil: "daysUntil(date) → whole days from today until date",
  age: "age(date) → whole years since date, e.g. age(person.birthDate) (null if empty, invalid or in the future)",
  yearsSince: "yearsSince(date) → whole years elapsed since date, e.g. yearsSince(custom.baptism_date) (null if empty; negative for future dates)",
  today: "today() → today's local date as 'YYYY-MM-DD'",
  formatDate: "formatDate(date, format?) → text; format: 'short' (default), 'long', 'iso', 'monthDay', 'monthYear', 'dateTime'",
  formatCurrency: "formatCurrency(amount, currencyCode?) → '$1,234.50' (default USD)",
  formatNumber: "formatNumber(n, decimals?) → '1,234'",
  lower: "lower(s)",
  upper: "upper(s)",
  trim: "trim(s)",
  concat: "concat(a, b, ...) → joined text, or one array when the first argument is an array",
  coalesce: "coalesce(a, b, ...) → first value that isn't null, missing or ''",
  includes: "includes(listOrText, value)",
  len: "len(listOrText)",
  map: "map(list, x => ...)",
  filter: "filter(list, x => ...)",
  find: "find(list, x => ...) → first match or null",
  join: "join(list, separator?) (default ', ')",
  split: "split(text, separator?) (default ','; parts are trimmed)",
  replace: "replace(text, search, replacement) → replaces every occurrence (plain text, not regex)",
  startsWith: "startsWith(text, prefix)",
  endsWith: "endsWith(text, suffix)",
  abs: "abs(n)",
  round: "round(n, decimals?)",
  min: "min(a, b, ...) or min(list)",
  max: "max(a, b, ...) or max(list)",
  toNumber: "toNumber(v) → number or null",
  toString: "toString(v) → text ('' for null)",
  urlEncode: "urlEncode(v) (URL templates already encode every {expr})",
  isEmpty: "isEmpty(v) → true for null, missing, '', whitespace, [] and {}",
  isNotEmpty: "isNotEmpty(v)"
};

const bullet = (items: string[]) => items.map(i => `- ${i}`).join("\n");

function objectsCatalog(): string {
  return ENTITY_TYPES.map(e => {
    const meta = OBJECT_TYPES[e];
    const fields = meta.nativeFields.map(f => `${f.path}${f.readOnly ? " (read-only)" : ""}`).join(", ");
    return `- ${e} (${meta.label}; view ${meta.defaultPermissions.view}, edit ${meta.defaultPermissions.edit}): ${fields}`;
  }).join("\n");
}

function screensCatalog(): string {
  return Object.entries(SCREEN_REGISTRY).map(([id, s]) => {
    const slots = Object.entries(s.slots).map(([slot, d]) => `    - ${slot}: ${d}`).join("\n");
    const extras = [
      s.isEditScreen ? "edit screen: slot inputs save with the native form; shorthand inputs allowed" : "",
      s.sections.length ? `sections: ${s.sections.join(", ")}` : "",
      s.sectionSlot ? `custom sections come from cards with an id in "${s.sectionSlot}"` : "",
      s.customViews ? "supports customViews" : ""
    ].filter(Boolean).join("; ");
    return `- ${id} — ${s.label}; record: ${s.entityType ?? "none"}${extras ? `; ${extras}` : ""}\n${slots}`;
  }).join("\n");
}

function tablesCatalog(): string {
  return Object.entries(TABLE_REGISTRY).map(([id, t]) => `- ${id} — ${t.label}; rows: ${t.entityType}; built-in columns: ${t.builtInColumns.map(c => c.id).join(", ")}`).join("\n");
}

/** Built on first import; marked pure so bundlers drop it (and the starter packs it embeds) when unused. */
export const CUSTOMIZATIONS_GUIDE: string = /* @__PURE__ */ buildGuide();

function buildGuide(): string {
  return `# B1Admin Church Customizations — AI Authoring Guide (engine 1)

You write ONE JSON manifest ("pack") that customizes B1Admin for one church. It is data, not code: no JavaScript,
no HTML, no CSS. B1Admin validates it with @churchapps/customizations and refuses to publish it if any error remains,
reporting each problem with its exact JSON path. Fix every error and warning before you answer.

## Critical rules
0. Fields never appear automatically. Declaring a field under objects.<objectType>.fields only creates its storage. Place it explicitly everywhere it should show or be edited: overview slots (screens.<id>.slots), edit/create forms (person.edit, group.edit, fund.edit... slots, or an inline "form" card or openModal on an overview screen) and table columns (tables.<id>). A field you don't place is stored but invisible.
1. Top level: { "engine": 1, "id": "<slug>", "name": "...", "description"?, "version"?, "allowedHosts"?, "objects"?, "screens"?, "tables"? }. Unknown keys anywhere are errors.
2. "id" is lowercase letters, digits and dashes (e.g. "grace-church-core"). Custom field "key"s match /^[a-z][a-z0-9_]*$/ (e.g. "bg_check_status") and must NEVER be renamed once data exists (values are stored by key).
3. Declare every custom field you use under objects.<objectType>.fields. Read it anywhere as custom.<key>. Using an undeclared custom.<key> is a warning (fine only if another pack declares it).
4. Only use screen ids, slot names, section ids, table ids, built-in column ids, icons, widget/input/action types and functions from the catalogs below. Anything else is an error.
5. Expressions (showIf, expr) and {expr} parts of templates use a sandboxed language: paths (person.name.first, custom.key, row.id), literals, ! - + * / % < > <= >= == != && || ?? ?:, arrays, objects and lambdas (x => ...). Use == and != (=== and !== are syntax errors). == treats null and missing as equal. < > <= >= are false when either side is empty (null, missing or ''), so "age(person.birthDate) < 18" is false for a person without a birth date. No method calls: write lower(s), not s.toLowerCase(); map(list, x => x.id), not list.map(...). Only the functions listed below exist. Each evaluation has a budget (10,000 steps, 200 levels of nesting, 50,000-character text, 5,000-item lists); a block whose expression exceeds it is hidden.
6. Names in scope: on a screen with a record, "<objectType>" (e.g. person) and "custom" plus "user" and "church"; in tables "row", "<objectType>" (same as row), "custom", "user", "church". Dashboard has only user and church.
7. URLs: openUrl actions and link/image "url" templates must start with a literal "https://<host>", "mailto:", "tel:" or "/" (in-app). http://, javascript:, data:, vbscript: and "//host" are rejected. Every external host must be listed in "allowedHosts" as a bare host name (no protocol, path or wildcard). Every {expr} in a URL is URL-encoded automatically. A link widget that binds a url custom field (no "url" template) may open any https:// address the field holds.
8. Blocks always have "type". The exception is inputs: inside a form block's "fields", and directly in edit-screen slots, an input may be written as { "bind": "custom.key", "input": "select" }. "input" may be omitted when "bind" names a field declared in the pack or a native field (it defaults by field type: boolean → switch, select → select, personRef → personLookup, ...). Elsewhere inputs must sit inside { "type": "form", "fields": [...] }. Never put a form block on an edit screen.
9. select / multiSelect fields need "choices". select, multiSelect and radio inputs need choices unless they bind a select field that declares them.
10. Cards placed in a section slot (e.g. person.overview "summary.sections") need an "id"; reference them in sections.order as "custom:<id>".
11. Permissions are "<Api>.<ContentType>.<Action>" strings from the catalog below, e.g. "MembershipApi.People.Edit". A block with "permissions" shows only to users holding all of them. "MembershipApi.Domain.Admin" never appears in a user's permissions; use a specific one.
12. Tables default to "mode": "patch": list a built-in column id to relabel/hide/move it, or a new id with "bind" or "expr" to add one; place columns with "before"/"after". "replace" shows exactly the listed columns.
13. fieldOverrides only work on edit screens (person.edit, group.edit, ...); on overview screens they are errors. sections only work on screens that list sections below.
14. triggerWebhook posts a "customization.action" event with the current record to the webhook whose id or name is "webhookKey" (Settings → Developer → Webhooks). It needs a record, so it isn't allowed on the dashboard.
15. Display widgets: "percent" shows percentage points (42 → 42%); "file" fields show as a link to the uploaded file; "age" shows whole years since a date.
16. "memberApp" on a person field puts it on the member's own profile in the member app: "view" shows it, "edit" also lets the member change it (through the church's approval group when it has one). Leave it out for staff-only fields; a member with a marked field sees it whatever the field's "permissions" say. It can't be set on personRef, groupRef, fundRef or file fields, or on other objects.

## Shapes
- Custom field: { key, label, type, choices?, placeholder?, helperText?, defaultValue?, required?, validation?: { min?, max?, minLength?, maxLength?, pattern? (regex source, ≤200 chars, no nested repeats like (a+)+), message? }, permissions?: { view?, edit? }, memberApp?: "view"|"edit" (person fields only), sort? }
- Choice: "Text" or { value, label?, color? }
- Screen: { sections?: { order?, hidden?, labels? }, fieldOverrides?: { "<objectType>.<path>" | "custom.<key>": { hidden?, required?, readOnly?, label?, placeholder?, helperText?, defaultValue?, showIf? } }, slots?: { "<slot>": [blocks] }, customViews?: [{ id, label, icon?, permissions?, blocks }] }
- Common block keys: id?, showIf?, permissions?, grid?: { xs?, sm?, md?, lg? } (1-12)
- Display widget: { type: <widget>, bind | expr, label?, emptyText?, copyable?, variant? (text: plain|bold|muted|monospace; badge/tagList: filled|outlined), colorMap? + defaultColor? (badge/tagList), trueLabel?/falseLabel? (boolean), url? + target? (link/image), max? (rating/progress), entityType? (entityLink, required) }
- card { title?, subtitle?, icon?, children } · grid { spacing?, children } · stack { direction?: row|column, spacing?, children } · keyValueGrid { columns? (1-4), items: [display widgets with labels] } · stat { label, bind | expr, display?, icon?, color?, helperText? } · alert { severity: success|info|warning|error, title?, text } · divider { label? }
- action { type: "action", label, action, icon?, variant?: contained|outlined|text|link|icon, color?, url? + target? (openUrl), to? (navigate, "/path"), text? (copyToClipboard), modal?: { title, maxWidth?, blocks } (openModal), workflowId? (startWorkflow, person only), webhookKey? (triggerWebhook), confirm?: { title, message, confirmLabel? }, showIf?, permissions? }
- actionGroup { label?, variant?: buttons|menu, icon?, actions: [action] } · form { title?, submitLabel?, fields: [inputs] } · inlineEdit { bind, input?, label?, display?, choices?, validation?, colorMap?, defaultColor?, emptyText? }
- input { type?: "input", input? (inferred from the bound field when omitted), bind (except heading/divider/infoText), label?, placeholder?, helperText?, required?, readOnly?, defaultValue?, choices?, validation?, showIf?, permissions?, grid?, text? (heading/infoText text, or a consentCheckbox's full consent wording), min?, max?, step? }. Labels and choices default to the bound field's.
- Table: { mode?: patch|replace, columns?: [{ id, label?, bind?, expr?, display? (defaults by the bound field's type), colorMap?, defaultColor?, url?, target?, trueLabel?, falseLabel?, max? (rating/progress), entityType? (entityLink), width?, align?: left|center|right, sortable?, hidden?, defaultVisible?, before?, after?, permissions?, exportable? }], defaultSort?: { column, direction: asc|desc }, rowActions?: [action] }
- Templates (alert text/title, card title/subtitle, heading/infoText text, copy text, modal title, confirm message, helperText, URLs) embed {expressions}: "Cleared on {formatDate(custom.bg_check_date)}".

## Catalogs
Object types: ${ENTITY_TYPES.join(", ")}
Custom field types: ${CUSTOM_FIELD_TYPES.join(", ")}
Display widgets: ${DISPLAY_WIDGET_TYPES.join(", ")}
Layout blocks: card, grid, stack, keyValueGrid, stat, alert, divider
Interactive blocks: action, actionGroup, form, inlineEdit (and input)
Input types: ${INPUT_TYPES.join(", ")}
Action types: ${ACTION_TYPES.join(", ")}
Permissions: ${KNOWN_PERMISSIONS.join(", ")}
Colors: ${BLOCK_COLORS.join(", ")}
Icons (MUI names): ${ALLOWED_ICONS.join(", ")}

### Functions
${bullet(Object.keys(BUILTIN_FUNCTIONS).map(name => FUNCTION_DOCS[name] || name))}

### Native fields by object (read as <path>; read-only ones can't be bound by inputs)
${objectsCatalog()}

### Screens and slots
${screensCatalog()}

### Tables
${tablesCatalog()}

## Complete example
${JSON.stringify(STARTER_PACKS[0], null, 2)}
`;
}
