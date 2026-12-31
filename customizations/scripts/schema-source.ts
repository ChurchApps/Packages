import {
  ACTION_TYPES,
  ALLOWED_ICONS,
  BLOCK_COLORS,
  CUSTOM_FIELD_TYPES,
  DISPLAY_WIDGET_TYPES,
  ENTITY_TYPES,
  INPUT_TYPES,
  SCREEN_REGISTRY,
  TABLE_REGISTRY
} from "../src/registry";

type Schema = Record<string, unknown>;

const ref = (name: string): Schema => ({ $ref: `#/$defs/${name}` });
const str = (description?: string): Schema => ({ type: "string", ...(description ? { description } : {}) });
const bool: Schema = { type: "boolean" };
const num: Schema = { type: "number" };
const strEnum = (values: readonly string[], description?: string): Schema => ({ type: "string", enum: [...values], ...(description ? { description } : {}) });
const arrayOf = (items: Schema, minItems?: number): Schema => ({ type: "array", items, ...(minItems ? { minItems } : {}) });
const obj = (properties: Record<string, Schema>, required: string[] = [], extra: Schema = {}): Schema => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
  additionalProperties: false,
  ...extra
});

const common = {
  id: { type: "string", pattern: "^[A-Za-z0-9][\\w-]*$" },
  showIf: ref("expression"),
  permissions: ref("permissionList"),
  grid: ref("gridSpan")
};

export function buildSchema(): Schema {
  const screens: Record<string, Schema> = {};
  for (const [id, meta] of Object.entries(SCREEN_REGISTRY)) {
    const slotNames = Object.keys(meta.slots);
    screens[id] = {
      description: `${meta.label}${meta.entityType ? ` (record: ${meta.entityType})` : ""}${meta.isEditScreen ? "; edit screen" : ""}`,
      allOf: [ref("screenCustomization")],
      properties: {
        slots: { type: "object", propertyNames: { enum: slotNames }, additionalProperties: arrayOf(ref("slotBlock")) },
        ...(meta.sections.length || meta.sectionSlot
          ? {
            sections: {
              type: "object",
              properties: {
                order: arrayOf({ anyOf: [{ enum: meta.sections }, { type: "string", pattern: "^custom:" }] }),
                hidden: arrayOf({ anyOf: [{ enum: meta.sections }, { type: "string", pattern: "^custom:" }] })
              }
            }
          }
          : {})
      }
    };
  }
  const tables: Record<string, Schema> = {};
  for (const [id, meta] of Object.entries(TABLE_REGISTRY)) {
    tables[id] = { description: `${meta.label} (rows: ${meta.entityType}); built-in columns: ${meta.builtInColumns.map(c => c.id).join(", ")}`, ...ref("tableCustomization") };
  }
  const objects: Record<string, Schema> = {};
  for (const e of ENTITY_TYPES) objects[e] = ref("objectCustomization");

  const displayProps = {
    type: strEnum(DISPLAY_WIDGET_TYPES),
    ...common,
    bind: ref("bindPath"),
    expr: ref("expression"),
    label: str(),
    emptyText: str(),
    copyable: bool,
    variant: strEnum(["plain", "bold", "muted", "monospace", "filled", "outlined"]),
    colorMap: ref("colorMap"),
    defaultColor: ref("color"),
    trueLabel: str(),
    falseLabel: str(),
    url: ref("urlTemplate"),
    target: ref("target"),
    max: { type: "number", minimum: 1 },
    entityType: ref("entityType")
  };

  const inputProps = {
    type: { const: "input" },
    bind: ref("bindPath"),
    input: ref("inputType"),
    label: str(),
    placeholder: str(),
    helperText: str(),
    required: bool,
    readOnly: bool,
    defaultValue: {},
    choices: arrayOf(ref("choice"), 1),
    validation: ref("fieldValidation"),
    showIf: ref("expression"),
    permissions: ref("permissionList"),
    grid: ref("gridSpan"),
    text: ref("template"),
    min: num,
    max: num,
    step: num
  };

  const children = arrayOf(ref("slotBlock"), 1);

  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://unpkg.com/@churchapps/customizations/schema/customization.v1.schema.json",
    title: "ChurchApps B1Admin customization manifest (engine 1)",
    description: "Shape of a customization pack. validateCustomizationManifest() from @churchapps/customizations additionally checks expressions, URLs, allowedHosts, field references and cross-references; always run it before publishing.",
    type: "object",
    required: ["engine", "id", "name"],
    additionalProperties: false,
    properties: {
      $schema: { type: "string" },
      engine: { const: 1 },
      id: { type: "string", pattern: "^[a-z0-9][a-z0-9-]*$" },
      name: { type: "string", minLength: 1 },
      description: str(),
      version: str(),
      allowedHosts: arrayOf({ type: "string", pattern: "^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$", description: "Bare host name, no protocol, path or wildcard" }),
      objects: { type: "object", properties: objects, additionalProperties: false },
      screens: { type: "object", properties: screens, additionalProperties: false },
      tables: { type: "object", properties: tables, additionalProperties: false }
    },
    $defs: {
      entityType: strEnum(ENTITY_TYPES),
      customFieldType: strEnum(CUSTOM_FIELD_TYPES),
      inputType: strEnum(INPUT_TYPES),
      displayWidgetType: strEnum(DISPLAY_WIDGET_TYPES),
      actionType: strEnum(ACTION_TYPES),
      color: strEnum(BLOCK_COLORS),
      icon: strEnum(ALLOWED_ICONS, "MUI icon name"),
      target: strEnum(["_blank", "_self"]),
      expression: str("Sandboxed expression, e.g. \"custom.bg_check_status == 'Cleared'\". Use == and !=, never === or !=="),
      template: str("Text with {expression} parts"),
      urlTemplate: { type: "string", pattern: "^(https://[^{/?#]+|mailto:|tel:|/(?![/\\\\]))", description: "https://<literal host>, mailto:, tel: or an in-app /path; {expression} parts are URL-encoded" },
      bindPath: { type: "string", pattern: "^[A-Za-z_$][\\w$]*(\\.[A-Za-z0-9_$]+)*$", description: "Value path, e.g. custom.bg_check_status or person.contactInfo.email" },
      permission: { type: "string", pattern: "^[A-Za-z]+Api\\.[A-Za-z][A-Za-z ]*\\.[A-Za-z][A-Za-z ]*$", description: "<Api>.<ContentType>.<Action>, e.g. MembershipApi.People.Edit" },
      permissionList: arrayOf(ref("permission")),
      gridSpan: obj(Object.fromEntries(["xs", "sm", "md", "lg"].map(k => [k, { type: "integer", minimum: 1, maximum: 12 }]))),
      colorMap: { type: "object", additionalProperties: ref("color") },
      choice: {
        oneOf: [
          { type: "string", minLength: 1 },
          obj({ value: { type: "string", minLength: 1 }, label: str(), text: str(), color: ref("color") }, ["value"])
        ]
      },
      fieldValidation: obj({
        min: num,
        max: num,
        minLength: { type: "integer", minimum: 0 },
        maxLength: { type: "integer", minimum: 0 },
        pattern: { type: "string", maxLength: 200 },
        message: str()
      }),
      customFieldDefinition: obj(
        {
          key: { type: "string", pattern: "^[a-z][a-z0-9_]*$", description: "Stable slug; never rename once data exists" },
          label: { type: "string", minLength: 1 },
          type: ref("customFieldType"),
          choices: arrayOf(ref("choice"), 1),
          placeholder: str(),
          helperText: str(),
          defaultValue: {},
          required: bool,
          validation: ref("fieldValidation"),
          permissions: obj({ view: ref("permission"), edit: ref("permission") }),
          memberApp: strEnum(["view", "edit"], "Person fields only: show the field on the member's own profile in the member app, view-only or editable"),
          sort: num
        },
        ["key", "label", "type"],
        { if: { properties: { type: { enum: ["select", "multiSelect"] } } }, then: { required: ["choices"] }, else: { not: { required: ["choices"] } } }
      ),
      objectCustomization: obj({ fields: arrayOf(ref("customFieldDefinition")) }),
      fieldOverride: obj({ hidden: bool, required: bool, readOnly: bool, label: str(), placeholder: str(), helperText: str(), defaultValue: {}, showIf: ref("expression") }),
      customView: obj({ id: { type: "string", pattern: "^[a-z0-9][a-z0-9-]*$" }, label: { type: "string", minLength: 1 }, icon: ref("icon"), permissions: ref("permissionList"), blocks: children }, ["id", "label", "blocks"]),
      screenCustomization: {
        type: "object",
        properties: {
          sections: obj({ order: arrayOf(str()), hidden: arrayOf(str()), labels: { type: "object", additionalProperties: str() } }),
          fieldOverrides: { type: "object", additionalProperties: ref("fieldOverride") },
          slots: { type: "object", additionalProperties: arrayOf(ref("slotBlock")) },
          customViews: arrayOf(ref("customView"))
        },
        additionalProperties: false
      },
      displayBlock: obj(displayProps, ["type"]),
      // "input" may be omitted when "bind" names a declared or native field (it's inferred from the field type).
      formField: obj(inputProps, [], { anyOf: [{ required: ["input"] }, { required: ["bind"] }] }),
      inputBlock: obj(inputProps, ["type"], { anyOf: [{ required: ["input"] }, { required: ["bind"] }] }),
      cardBlock: obj({ type: { const: "card" }, ...common, title: ref("template"), subtitle: ref("template"), icon: ref("icon"), children }, ["type", "children"]),
      gridBlock: obj({ type: { const: "grid" }, ...common, spacing: { type: "number", minimum: 0 }, children }, ["type", "children"]),
      stackBlock: obj({ type: { const: "stack" }, ...common, direction: strEnum(["row", "column"]), spacing: { type: "number", minimum: 0 }, children }, ["type", "children"]),
      keyValueGridBlock: obj({ type: { const: "keyValueGrid" }, ...common, columns: { type: "integer", minimum: 1, maximum: 4 }, items: arrayOf(ref("displayBlock"), 1) }, ["type", "items"]),
      statBlock: obj({ type: { const: "stat" }, ...common, label: str(), bind: ref("bindPath"), expr: ref("expression"), display: ref("displayWidgetType"), icon: ref("icon"), color: ref("color"), helperText: ref("template") }, ["type", "label"]),
      alertBlock: obj({ type: { const: "alert" }, ...common, severity: strEnum(["success", "info", "warning", "error"]), title: ref("template"), text: ref("template") }, ["type", "severity", "text"]),
      dividerBlock: obj({ type: { const: "divider" }, ...common, label: str() }, ["type"]),
      actionBlock: obj(
        {
          type: { const: "action" },
          ...common,
          label: { type: "string", minLength: 1 },
          icon: ref("icon"),
          variant: strEnum(["contained", "outlined", "text", "link", "icon"]),
          color: strEnum(["primary", "secondary", "success", "warning", "error", "info", "inherit"]),
          action: ref("actionType"),
          url: ref("urlTemplate"),
          target: ref("target"),
          to: { type: "string", pattern: "^/(?![/\\\\])" },
          text: ref("template"),
          modal: obj({ title: ref("template"), maxWidth: strEnum(["xs", "sm", "md", "lg"]), blocks: children }, ["title", "blocks"]),
          workflowId: str(),
          webhookKey: { type: "string", pattern: "^[A-Za-z0-9][\\w-]*$" },
          confirm: obj({ title: str(), message: ref("template"), confirmLabel: str() }, ["title", "message"])
        },
        ["type", "label", "action"]
      ),
      actionGroupBlock: obj({ type: { const: "actionGroup" }, ...common, label: str(), variant: strEnum(["buttons", "menu"]), icon: ref("icon"), actions: arrayOf(ref("actionBlock"), 1) }, ["type", "actions"]),
      formBlock: obj({ type: { const: "form" }, ...common, title: ref("template"), submitLabel: str(), fields: arrayOf(ref("formField"), 1) }, ["type", "fields"]),
      inlineEditBlock: obj(
        {
          type: { const: "inlineEdit" },
          ...common,
          bind: ref("bindPath"),
          input: ref("inputType"),
          label: str(),
          display: ref("displayWidgetType"),
          choices: arrayOf(ref("choice"), 1),
          validation: ref("fieldValidation"),
          colorMap: ref("colorMap"),
          defaultColor: ref("color"),
          emptyText: str()
        },
        ["type", "bind"]
      ),
      slotBlock: {
        oneOf: [
          ref("displayBlock"),
          ref("cardBlock"),
          ref("gridBlock"),
          ref("stackBlock"),
          ref("keyValueGridBlock"),
          ref("statBlock"),
          ref("alertBlock"),
          ref("dividerBlock"),
          ref("actionBlock"),
          ref("actionGroupBlock"),
          ref("formBlock"),
          ref("inlineEditBlock"),
          ref("formField")
        ]
      },
      tableColumn: obj(
        {
          id: { type: "string", pattern: "^[A-Za-z][\\w-]*$" },
          label: str(),
          bind: ref("bindPath"),
          expr: ref("expression"),
          display: ref("displayWidgetType"),
          colorMap: ref("colorMap"),
          defaultColor: ref("color"),
          url: ref("urlTemplate"),
          target: ref("target"),
          trueLabel: str(),
          falseLabel: str(),
          max: { type: "number", minimum: 1 },
          entityType: ref("entityType"),
          width: { oneOf: [{ type: "number", exclusiveMinimum: 0 }, { type: "string", pattern: "^\\d+(\\.\\d+)?(px|%|rem|em|ch)$" }] },
          align: strEnum(["left", "center", "right"]),
          sortable: bool,
          hidden: bool,
          defaultVisible: bool,
          before: str(),
          after: str(),
          permissions: ref("permissionList"),
          exportable: bool
        },
        ["id"]
      ),
      tableCustomization: obj({
        mode: strEnum(["patch", "replace"]),
        columns: arrayOf(ref("tableColumn")),
        defaultSort: obj({ column: str(), direction: strEnum(["asc", "desc"]) }, ["column", "direction"]),
        rowActions: arrayOf(ref("actionBlock"))
      })
    }
  };
}
