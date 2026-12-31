/**
 * Types for church customization manifests (engine 1).
 *
 * A manifest is plain JSON a church admin (or an AI) writes and stores in B1Admin. It declares custom fields on
 * ChurchApps objects, adds blocks to named slots on B1Admin screens, overrides native sections and fields, and
 * patches B1Admin tables. Nothing in a manifest is code: every dynamic value is a sandboxed expression string
 * (see expression.ts) evaluated against plain data.
 */

export const CUSTOMIZATION_ENGINE_VERSION = 1;

// ---------------------------------------------------------------------------------------------------------------
// Objects & custom fields
// ---------------------------------------------------------------------------------------------------------------

export type EntityType =
  | "person"
  | "household"
  | "group"
  | "groupMember"
  | "fund"
  | "donation"
  | "donationBatch"
  | "campaign"
  | "event"
  | "plan"
  | "task"
  | "song"
  | "campus";

export type CustomFieldType =
  | "text"
  | "textarea"
  | "number"
  | "decimal"
  | "currency"
  | "boolean"
  | "date"
  | "dateTime"
  | "select"
  | "multiSelect"
  | "email"
  | "phone"
  | "url"
  | "rating"
  | "personRef"
  | "groupRef"
  | "fundRef"
  | "file";

/** A choice is a bare string, or an object whose `value` is stored and whose `label` (or legacy `text`) is shown. */
export type CustomFieldChoice = string | { value: string; label?: string; text?: string; color?: string };

export interface CustomFieldValidation {
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  /** A JavaScript regular expression source (no slashes or flags), max 200 characters. */
  pattern?: string;
  /** Shown when validation fails. */
  message?: string;
}

/** Permission strings use the ChurchApps "<Api>.<ContentType>.<Action>" form, e.g. "MembershipApi.People.Edit". */
export interface CustomFieldPermissions {
  view?: string;
  edit?: string;
}

export interface CustomFieldDefinition {
  /** Stable slug, /^[a-z][a-z0-9_]*$/. Values are stored by key, so never rename a key once data exists. */
  key: string;
  label: string;
  type: CustomFieldType;
  choices?: CustomFieldChoice[];
  placeholder?: string;
  helperText?: string;
  defaultValue?: unknown;
  required?: boolean;
  validation?: CustomFieldValidation;
  permissions?: CustomFieldPermissions;
  /** Person fields only: puts the field on the member's own profile in the member app, view-only or editable. Absent means not shown. */
  memberApp?: "view" | "edit";
  sort?: number;
}

export interface ObjectCustomization {
  fields?: CustomFieldDefinition[];
}

// ---------------------------------------------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------------------------------------------

export interface FieldOverride {
  hidden?: boolean;
  required?: boolean;
  readOnly?: boolean;
  label?: string;
  placeholder?: string;
  helperText?: string;
  defaultValue?: unknown;
  /** Expression; the field only shows when it is truthy. */
  showIf?: string;
}

export interface CustomViewDefinition {
  /** Slug; the view opens at `?view=custom:<id>`. */
  id: string;
  label: string;
  icon?: string;
  permissions?: string[];
  blocks: SlotBlock[];
}

export interface ScreenSectionOverrides {
  /** Built-in section ids and `custom:<id>` card ids, in the order they should appear. Unlisted sections keep their relative order after the listed ones. */
  order?: string[];
  hidden?: string[];
  labels?: Record<string, string>;
}

export interface ScreenCustomization {
  sections?: ScreenSectionOverrides;
  /** Keyed by native field path (e.g. "person.membershipStatus") or "custom.<key>". */
  fieldOverrides?: Record<string, FieldOverride>;
  /** Keyed by slot name from SCREEN_REGISTRY. */
  slots?: Record<string, SlotBlock[]>;
  customViews?: CustomViewDefinition[];
}

// ---------------------------------------------------------------------------------------------------------------
// Blocks
// ---------------------------------------------------------------------------------------------------------------

/** MUI Grid breakpoints, 1-12. */
export interface GridSpan {
  xs?: number;
  sm?: number;
  md?: number;
  lg?: number;
}

export type InputType =
  | "text"
  | "textarea"
  | "number"
  | "decimal"
  | "currency"
  | "email"
  | "phone"
  | "url"
  | "markdown"
  | "select"
  | "multiSelect"
  | "radio"
  | "checkbox"
  | "switch"
  | "yesNo"
  | "consentCheckbox"
  | "date"
  | "dateTime"
  | "rating"
  | "slider"
  | "color"
  | "file"
  | "campusSelect"
  | "personLookup"
  | "groupLookup"
  | "fundLookup"
  | "heading"
  | "divider"
  | "infoText";

/**
 * An input control. Inside `form.fields` and in edit-screen slots it may be written without `type`
 * (shorthand); anywhere else in a slot it is written as `{ "type": "input", ... }`.
 */
export interface FormFieldBlock {
  type?: "input";
  /** Value path the input reads and writes: "custom.<key>" or a native path such as "person.contactInfo.email". Not used by heading/divider/infoText. */
  bind?: string;
  /**
   * The control. May be omitted when `bind` names a custom field declared in the pack or a known native field: it
   * is then DEFAULT_INPUT_FOR_FIELD_TYPE[field type]. Required for heading/divider/infoText and undeclared fields.
   */
  input?: InputType;
  label?: string;
  placeholder?: string;
  helperText?: string;
  required?: boolean;
  readOnly?: boolean;
  defaultValue?: unknown;
  choices?: CustomFieldChoice[];
  validation?: CustomFieldValidation;
  showIf?: string;
  permissions?: string[];
  grid?: GridSpan;
  /** Text for heading / infoText, or the full consent wording of a consentCheckbox (a {expr} template). */
  text?: string;
  min?: number;
  max?: number;
  step?: number;
}

export type InputBlock = FormFieldBlock & { type: "input" };

export type DisplayWidgetType =
  | "text"
  | "badge"
  | "date"
  | "relativeDate"
  | "age"
  | "currency"
  | "number"
  | "percent"
  | "boolean"
  | "email"
  | "phone"
  | "link"
  | "tagList"
  | "rating"
  | "progress"
  | "image"
  | "markdown"
  | "entityLink";

export type BlockColor = "default" | "primary" | "secondary" | "success" | "warning" | "error" | "info";

export interface BlockCommon {
  /** Optional id; required on cards placed in section slots so `sections.order` can reference `custom:<id>`. */
  id?: string;
  showIf?: string;
  /** Every listed permission is required to see the block. */
  permissions?: string[];
  grid?: GridSpan;
}

/** Read-only value display. Exactly one of `bind` or `expr` supplies the value (except `link`, which may use only `url`). */
export interface DisplayBlock extends BlockCommon {
  type: DisplayWidgetType;
  bind?: string;
  expr?: string;
  label?: string;
  emptyText?: string;
  copyable?: boolean;
  /** text: plain | bold | muted | monospace; badge: filled | outlined. */
  variant?: "plain" | "bold" | "muted" | "monospace" | "filled" | "outlined";
  /** badge / tagList: value → color. */
  colorMap?: Record<string, string>;
  defaultColor?: string;
  trueLabel?: string;
  falseLabel?: string;
  /** link: URL template ({expr} parts are URL-encoded). */
  url?: string;
  target?: "_blank" | "_self";
  /** rating / progress maximum. */
  max?: number;
  /** entityLink: which record type the value's id points to. */
  entityType?: EntityType;
}

export interface CardBlock extends BlockCommon {
  type: "card";
  title?: string;
  subtitle?: string;
  icon?: string;
  children: SlotBlock[];
}

export interface GridBlock extends BlockCommon {
  type: "grid";
  spacing?: number;
  children: SlotBlock[];
}

export interface StackBlock extends BlockCommon {
  type: "stack";
  direction?: "row" | "column";
  spacing?: number;
  children: SlotBlock[];
}

export interface KeyValueGridBlock extends BlockCommon {
  type: "keyValueGrid";
  /** Columns per row at md and up (1-4). */
  columns?: number;
  /** Display blocks; each one's `label` is the key. */
  items: DisplayBlock[];
}

export interface StatBlock extends BlockCommon {
  type: "stat";
  label: string;
  bind?: string;
  expr?: string;
  display?: DisplayWidgetType;
  icon?: string;
  color?: BlockColor;
  helperText?: string;
}

export interface AlertBlock extends BlockCommon {
  type: "alert";
  severity: "success" | "info" | "warning" | "error";
  title?: string;
  /** {expr} template. */
  text: string;
}

export interface DividerBlock extends BlockCommon {
  type: "divider";
  label?: string;
}

export type ActionType = "openUrl" | "navigate" | "copyToClipboard" | "openModal" | "startWorkflow" | "triggerWebhook";

export interface ActionBlock {
  type: "action";
  id?: string;
  label: string;
  icon?: string;
  variant?: "contained" | "outlined" | "text" | "link" | "icon";
  color?: "primary" | "secondary" | "success" | "warning" | "error" | "info" | "inherit";
  action: ActionType;
  /** openUrl: https://, mailto:, tel: or /path template. Every {expr} is URL-encoded. */
  url?: string;
  target?: "_blank" | "_self";
  /** navigate: in-app path template starting with "/". */
  to?: string;
  /** copyToClipboard: {expr} template. */
  text?: string;
  modal?: { title: string; maxWidth?: "xs" | "sm" | "md" | "lg"; blocks: SlotBlock[] };
  workflowId?: string;
  webhookKey?: string;
  confirm?: { title: string; message: string; confirmLabel?: string };
  showIf?: string;
  permissions?: string[];
  grid?: GridSpan;
}

export interface ActionGroupBlock extends BlockCommon {
  type: "actionGroup";
  label?: string;
  /** buttons: a row of buttons; menu: one button opening a menu. */
  variant?: "buttons" | "menu";
  icon?: string;
  actions: ActionBlock[];
}

/** An inline editable form card that saves the bound values of the current record. */
export interface FormBlock extends BlockCommon {
  type: "form";
  title?: string;
  submitLabel?: string;
  fields: FormFieldBlock[];
}

/** One value shown read-only with a pencil to edit it in place. */
export interface InlineEditBlock extends BlockCommon {
  type: "inlineEdit";
  bind: string;
  input?: InputType;
  label?: string;
  display?: DisplayWidgetType;
  choices?: CustomFieldChoice[];
  validation?: CustomFieldValidation;
  colorMap?: Record<string, string>;
  defaultColor?: string;
  emptyText?: string;
}

export type LayoutBlock = CardBlock | GridBlock | StackBlock | KeyValueGridBlock | StatBlock | AlertBlock | DividerBlock;
export type InteractiveBlock = ActionBlock | ActionGroupBlock | FormBlock | InlineEditBlock;

export type SlotBlock = DisplayBlock | LayoutBlock | InteractiveBlock | InputBlock | FormFieldBlock;

// ---------------------------------------------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------------------------------------------

export interface TableColumnCustomization {
  /** A built-in column key (to override, hide or move it) or a new id (to add a column). */
  id: string;
  label?: string;
  bind?: string;
  expr?: string;
  /** Defaults to the bound field's DEFAULT_DISPLAY_FOR_FIELD_TYPE, so colorMap etc. work without it on a bound select. */
  display?: DisplayWidgetType;
  /** entityLink: which record type the value's id points to. */
  entityType?: EntityType;
  /** rating / progress maximum. */
  max?: number;
  colorMap?: Record<string, string>;
  defaultColor?: string;
  url?: string;
  target?: "_blank" | "_self";
  trueLabel?: string;
  falseLabel?: string;
  width?: number | string;
  align?: "left" | "center" | "right";
  sortable?: boolean;
  hidden?: boolean;
  defaultVisible?: boolean;
  /** Place this column immediately before / after the column with this id. */
  before?: string;
  after?: string;
  permissions?: string[];
  exportable?: boolean;
}

export interface TableCustomization {
  /** patch (default): change built-in columns and add new ones. replace: show exactly the listed columns. */
  mode?: "patch" | "replace";
  columns?: TableColumnCustomization[];
  defaultSort?: { column: string; direction: "asc" | "desc" };
  rowActions?: ActionBlock[];
}

// ---------------------------------------------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------------------------------------------

export interface CustomizationManifest {
  /** Optional JSON Schema reference for editors; ignored by the engine. */
  $schema?: string;
  engine: 1;
  /** Pack id, /^[a-z0-9][a-z0-9-]*$/. */
  id: string;
  name: string;
  description?: string;
  version?: string;
  /** Bare host names external https:// links may open, e.g. ["app.protectmyministry.com"]. */
  allowedHosts?: string[];
  objects?: Partial<Record<EntityType, ObjectCustomization>>;
  screens?: Record<string, ScreenCustomization>;
  tables?: Record<string, TableCustomization>;
}

// ---------------------------------------------------------------------------------------------------------------
// Validation results
// ---------------------------------------------------------------------------------------------------------------

export interface ValidationIssue {
  /** JSON path of the problem, e.g. "screens['person.overview'].slots['identity.actions'][0].url". */
  path: string;
  message: string;
  severity: "error" | "warning";
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export interface ManifestImpactSummary {
  /** "person.bg_check_status" style. */
  fieldsAdded: string[];
  fieldsUpdated: string[];
  fieldsRemoved: string[];
  screensModified: string[];
  tablesModified: string[];
  actionsCount: number;
  summaryLines: string[];
}
