import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { isSafeActionUrl, summarizeManifestImpact, validateCustomizationManifest } from "../src/validate";
import type { CustomizationManifest, ValidationResult } from "../src/types";

const base = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({ engine: 1, id: "test-pack", name: "Test", ...extra });

const personFields = {
  person: {
    fields: [
      { key: "bg_check_status", label: "BG", type: "select", choices: ["Pending", "Cleared"] },
      { key: "bg_check_date", label: "BG Date", type: "date" },
      { key: "pmm_id", label: "PMM", type: "text" },
      { key: "vip", label: "VIP", type: "boolean" }
    ]
  }
};

const overview = (slots: Record<string, unknown[]>, extra: Record<string, unknown> = {}) => base({ objects: personFields, screens: { "person.overview": { slots } }, ...extra });

/** Errors (or warnings) whose path equals `path` and whose message matches `re`. */
function has(result: ValidationResult, path: string, re: RegExp, kind: "errors" | "warnings" = "errors") {
  const hit = result[kind].some(i => i.path === path && re.test(i.message));
  assert.ok(hit, `expected ${kind} at ${path} matching ${re}; got:\n${JSON.stringify(result, null, 2)}`);
}

const clean = (r: ValidationResult) => assert.deepEqual({ errors: r.errors, warnings: r.warnings }, { errors: [], warnings: [] });

describe("top level", () => {
  test("a minimal manifest is valid", () => {
    const r = validateCustomizationManifest(base());
    assert.equal(r.valid, true);
    clean(r);
  });

  test("non-objects are rejected without throwing", () => {
    for (const v of [null, 1, "x", []]) assert.equal(validateCustomizationManifest(v).valid, false);
  });

  test("engine, id and name", () => {
    has(validateCustomizationManifest(base({ engine: 2 })), "engine", /needs engine 2; this build supports 1/);
    has(validateCustomizationManifest(base({ engine: "1" })), "engine", /must be a number/);
    has(validateCustomizationManifest({ id: "x", name: "y" }), "engine", /required/);
    has(validateCustomizationManifest(base({ id: "Bad_ID" })), "id", /lowercase/);
    has(validateCustomizationManifest(base({ id: "-x" })), "id", /lowercase/);
    has(validateCustomizationManifest(base({ name: "" })), "name", /empty/);
  });

  test("unknown keys are errors with suggestions", () => {
    const r = validateCustomizationManifest(base({ screnes: {} }));
    has(r, "screnes", /unknown field "screnes".*Did you mean "screens"/);
  });

  test("$schema is allowed for editors", () => {
    clean(validateCustomizationManifest(base({ $schema: "https://unpkg.com/@churchapps/customizations/schema/customization.v1.schema.json" })));
  });

  test("allowedHosts must be bare host names", () => {
    const r = validateCustomizationManifest(base({ allowedHosts: ["https://a.com", "a.com/path", "*.a.com", "nodot", 5, "ok.example.org", "OK.example.org"] }));
    has(r, "allowedHosts[0]", /without a protocol \(use "a.com"\)/);
    has(r, "allowedHosts[1]", /without a path/);
    has(r, "allowedHosts[2]", /wildcards/);
    has(r, "allowedHosts[3]", /isn't a valid host/);
    has(r, "allowedHosts[4]", /string/);
    has(r, "allowedHosts[6]", /listed twice/, "warnings");
  });
});

describe("objects", () => {
  test("unknown object types", () => {
    has(validateCustomizationManifest(base({ objects: { persons: { fields: [] } } })), "objects.persons", /unknown object type "persons".*Did you mean "person"/);
  });

  test("field keys, uniqueness, types and choices", () => {
    const r = validateCustomizationManifest(base({
      objects: {
        person: {
          fields: [
            { key: "Bad-Key", label: "x", type: "text" },
            { key: "dup", label: "x", type: "text" },
            { key: "dup", label: "y", type: "text" },
            { key: "sel", label: "x", type: "select" },
            { key: "txt", label: "x", type: "text", choices: ["a"] },
            { key: "typ", label: "x", type: "dropdown" },
            { key: "constructor", label: "x", type: "text" },
            { key: "ch", label: "x", type: "multiSelect", choices: ["a", "a", { value: "b", colour: "red" }] },
            { key: "nolabel", type: "text" },
            { key: "extra", label: "x", type: "text", hint: "?" }
          ]
        }
      }
    }));
    has(r, "objects.person.fields[0].key", /lowercase letter/);
    has(r, "objects.person.fields[2].key", /duplicate field key "dup"/);
    has(r, "objects.person.fields[3].choices", /required for select/);
    has(r, "objects.person.fields[4].choices", /only applies to select/);
    has(r, "objects.person.fields[5].type", /unknown field type "dropdown"/);
    has(r, "objects.person.fields[6].key", /reserved/);
    has(r, "objects.person.fields[7].choices[1]", /duplicate choice "a"/);
    has(r, "objects.person.fields[7].choices[2].colour", /unknown field "colour"/);
    has(r, "objects.person.fields[8].label", /required/);
    has(r, "objects.person.fields[9].hint", /unknown field "hint"/);
  });

  test("validation patterns must compile and be short", () => {
    const r = validateCustomizationManifest(base({
      objects: {
        fund: {
          fields: [
            { key: "a", label: "a", type: "text", validation: { pattern: "([" } },
            { key: "b", label: "b", type: "text", validation: { pattern: "a".repeat(201) } },
            { key: "c", label: "c", type: "number", validation: { min: 5, max: 1 } },
            { key: "d", label: "d", type: "text", validation: { pattern: "^[0-9]+$", message: "Digits" } }
          ]
        }
      }
    }));
    has(r, "objects.fund.fields[0].validation.pattern", /valid regular expression/);
    has(r, "objects.fund.fields[1].validation.pattern", /at most 200/);
    has(r, "objects.fund.fields[2].validation", /min can't be greater than max/);
    assert.equal(r.errors.filter(e => e.path.startsWith("objects.fund.fields[3]")).length, 0);
  });

  test("permissions and defaults", () => {
    const r = validateCustomizationManifest(base({
      objects: {
        person: {
          fields: [
            { key: "a", label: "a", type: "text", permissions: { view: "People.View" } },
            { key: "b", label: "b", type: "boolean", defaultValue: "yes" },
            { key: "c", label: "c", type: "select", choices: ["x"], defaultValue: "y" }
          ]
        }
      }
    }));
    has(r, "objects.person.fields[0].permissions.view", /<Api>.<ContentType>.<Action>/);
    has(r, "objects.person.fields[1].defaultValue", /true or false/);
    has(r, "objects.person.fields[2].defaultValue", /one of the field's choices/);
  });
});

describe("screens", () => {
  test("unknown screens and slots are errors with suggestions", () => {
    const r = validateCustomizationManifest(base({ screens: { "person.overveiw": {}, "person.overview": { slots: { "identity.badge": [] } } } }));
    has(r, "screens['person.overveiw']", /unknown screen.*Did you mean "person.overview"/);
    has(r, "screens['person.overview'].slots['identity.badge']", /unknown slot "identity.badge".*Did you mean "identity.badges"/);
  });

  test("blocks need a type outside forms and edit screens", () => {
    const r = validateCustomizationManifest(overview({ "summary.top": [{ bind: "custom.pmm_id", input: "text" }, { type: "input", bind: "custom.pmm_id", input: "text" }, { type: "widget" }] }));
    has(r, "screens['person.overview'].slots['summary.top'][0]", /missing "type"/);
    has(r, "screens['person.overview'].slots['summary.top'][1]", /only work on edit screens/);
    has(r, "screens['person.overview'].slots['summary.top'][2].type", /unknown block type "widget"/);
  });

  test("shorthand inputs work on edit screens; forms don't", () => {
    const ok = validateCustomizationManifest(base({
      objects: personFields,
      screens: { "person.edit": { slots: { "after.demographics": [{ bind: "custom.bg_check_date", input: "date" }, { type: "input", bind: "person.employer", input: "text" }] } } }
    }));
    clean(ok);
    const bad = validateCustomizationManifest(base({
      objects: personFields,
      screens: { "person.edit": { slots: { "after.demographics": [{ type: "form", fields: [{ bind: "custom.pmm_id", input: "text" }] }] } } }
    }));
    has(bad, "screens['person.edit'].slots['after.demographics'][0]", /already have a form/);
  });

  test("unknown keys on blocks", () => {
    const r = validateCustomizationManifest(overview({ "identity.badges": [{ type: "badge", bind: "custom.bg_check_status", colour: "red" }] }));
    has(r, "screens['person.overview'].slots['identity.badges'][0].colour", /unknown field "colour"/);
  });

  test("display widgets need exactly one value source", () => {
    const r = validateCustomizationManifest(overview({ "identity.details": [{ type: "text" }, { type: "text", bind: "custom.pmm_id", expr: "1" }] }));
    has(r, "screens['person.overview'].slots['identity.details'][0]", /needs "bind"/);
    has(r, "screens['person.overview'].slots['identity.details'][1]", /not both/);
  });

  test("per-donation buttons are person.donations rowActions (row in scope), not a person.giving slot", () => {
    const action = { type: "action", label: "Receipt", action: "openUrl", url: "https://a.example.com/r/{row.id}", showIf: "donation.amount > 100 && row.amount > 0" };
    clean(validateCustomizationManifest(base({ allowedHosts: ["a.example.com"], tables: { "person.donations": { rowActions: [action] } } })));
    has(validateCustomizationManifest(base({ allowedHosts: ["a.example.com"], screens: { "person.giving": { slots: { "row.actions": [action] } } } })), "screens['person.giving'].slots['row.actions']", /unknown slot "row.actions"/);
    const r = validateCustomizationManifest(base({ allowedHosts: ["a.example.com"], screens: { "person.giving": { slots: { "header.actions": [action] } } } }));
    has(r, "screens['person.giving'].slots['header.actions'][0].url", /unknown name "row"/);
    has(r, "screens['person.giving'].slots['header.actions'][0].showIf", /unknown name "donation"/);
  });

  test("expressions: syntax, names and functions", () => {
    const r = validateCustomizationManifest(overview({
      "summary.top": [
        { type: "alert", severity: "info", text: "x", showIf: "custom.bg_check_status === 'Cleared'" },
        { type: "alert", severity: "info", text: "x", showIf: "persn.id != null" },
        { type: "alert", severity: "info", text: "x", showIf: "dayzSince(custom.bg_check_date) > 1" },
        { type: "alert", severity: "info", text: "Hi {person.name.first" },
        { type: "alert", severity: "info", text: "Hi {window.location}" }
      ]
    }));
    const at = (i: number) => `screens['person.overview'].slots['summary.top'][${i}]`;
    has(r, `${at(0)}.showIf`, /"===" isn't supported/);
    has(r, `${at(1)}.showIf`, /unknown name "persn".*Did you mean "person"/);
    has(r, `${at(2)}.showIf`, /Unknown function "dayzSince".*Did you mean "daysSince"/);
    has(r, `${at(3)}.text`, /Unclosed/);
    has(r, `${at(4)}.text`, /unknown name "window"/);
  });

  test("undeclared custom keys warn; native typos warn", () => {
    const r = validateCustomizationManifest(overview({
      "identity.details": [
        { type: "text", bind: "custom.from_settings" },
        { type: "text", expr: "custom.other_pack + ''" },
        { type: "text", bind: "person.contactInfo.emial" }
      ]
    }));
    assert.equal(r.valid, true);
    has(r, "screens['person.overview'].slots['identity.details'][0].bind", /custom.from_settings isn't declared in objects.person.fields/, "warnings");
    has(r, "screens['person.overview'].slots['identity.details'][1].expr", /custom.other_pack isn't declared/, "warnings");
    has(r, "screens['person.overview'].slots['identity.details'][2].bind", /isn't a known person field.*person.contactInfo.email/, "warnings");
  });

  test("custom.* on the dashboard is an error (no record)", () => {
    const r = validateCustomizationManifest(base({ screens: { dashboard: { slots: { top: [{ type: "text", bind: "custom.x" }, { type: "text", expr: "user.firstName" }] } } } }));
    has(r, "screens.dashboard.slots.top[0].bind", /unknown name "custom"/);
    assert.equal(r.errors.length, 1);
  });

  test("openUrl and link URLs: protocols", () => {
    const urls = ["javascript:alert(1)", "data:text/html,x", "vbscript:x", "http://a.example.com/x", "//evil.com/x", "{custom.pmm_id}", "ftp://a.example.com", "JavaScript:alert(1)"];
    const r = validateCustomizationManifest(overview({ "identity.actions": urls.map(url => ({ type: "action", label: "Go", action: "openUrl", url })) }, { allowedHosts: ["a.example.com"] }));
    const at = (i: number) => `screens['person.overview'].slots['identity.actions'][${i}].url`;
    has(r, at(0), /"javascript:" URLs aren't allowed/);
    has(r, at(1), /"data:" URLs aren't allowed/);
    has(r, at(2), /"vbscript:" URLs aren't allowed/);
    has(r, at(3), /http:\/\/ isn't allowed/);
    has(r, at(4), /protocol-relative/);
    has(r, at(5), /literal https:/);
    has(r, at(6), /"ftp:" URLs aren't allowed/);
    has(r, at(7), /"javascript:" URLs aren't allowed/);
  });

  test("openUrl hosts must be in allowedHosts and literal", () => {
    const r = validateCustomizationManifest(overview({
      "identity.actions": [
        { type: "action", label: "Ok", action: "openUrl", url: "https://app.example.com/a/{custom.pmm_id}" },
        { type: "action", label: "Bad", action: "openUrl", url: "https://evil.example.net/a" },
        { type: "action", label: "Dyn", action: "openUrl", url: "https://{custom.pmm_id}.example.com/" },
        { type: "action", label: "Mail", action: "openUrl", url: "mailto:{person.contactInfo.email}" },
        { type: "action", label: "Tel", action: "openUrl", url: "tel:{person.contactInfo.mobilePhone}" },
        { type: "action", label: "In app", action: "openUrl", url: "/people/{person.id}" },
        { type: "action", label: "Creds", action: "openUrl", url: "https://user:pw@app.example.com/" }
      ]
    }, { allowedHosts: ["app.example.com"] }));
    const at = (i: number) => `screens['person.overview'].slots['identity.actions'][${i}].url`;
    has(r, at(1), /host "evil.example.net" isn't in allowedHosts/);
    has(r, at(2), /host must be written literally/);
    has(r, at(6), /user name or password/);
    assert.equal(r.errors.filter(e => [0, 3, 4, 5].some(i => e.path.startsWith(at(i)))).length, 0, JSON.stringify(r.errors));
  });

  test("link widget url templates are checked; bound links aren't host-checked", () => {
    const r = validateCustomizationManifest(overview({
      "identity.details": [
        { type: "link", label: "x", url: "https://nope.example.com/{person.id}" },
        { type: "link", label: "y", bind: "custom.pmm_id" }
      ]
    }));
    has(r, "screens['person.overview'].slots['identity.details'][0].url", /isn't in allowedHosts/);
    assert.equal(r.errors.length, 1);
  });

  test("action-specific requirements", () => {
    const r = validateCustomizationManifest(overview({
      "identity.actions": [
        { type: "action", label: "A", action: "openUrl" },
        { type: "action", label: "B", action: "navigate", to: "https://x.com" },
        { type: "action", label: "C", action: "copyToClipboard", url: "/x", text: "x" },
        { type: "action", label: "D", action: "openModal", modal: { title: "M", blocks: [{ type: "form", fields: [{ bind: "custom.pmm_id", input: "text" }] }] } },
        { type: "action", label: "E", action: "teleport" },
        { type: "action", label: "F", action: "navigate", to: "/people/{person.id}", icon: "Unicorn" },
        { type: "action", label: "G", action: "triggerWebhook", webhookKey: "bad key" },
        { type: "action", label: "H", action: "openUrl", url: "/x", variant: "icon" }
      ]
    }));
    const at = (i: number) => `screens['person.overview'].slots['identity.actions'][${i}]`;
    has(r, `${at(0)}.url`, /required for openUrl/);
    has(r, `${at(1)}.to`, /in-app path/);
    has(r, `${at(2)}.url`, /only applies to openUrl/);
    has(r, `${at(4)}.action`, /unknown action "teleport"/);
    has(r, `${at(5)}.icon`, /unknown icon "Unicorn"/);
    has(r, `${at(6)}.webhookKey`, /webhook/);
    has(r, `${at(7)}.icon`, /required when variant is "icon"/);
    assert.equal(r.errors.filter(e => e.path.startsWith(at(3))).length, 0, JSON.stringify(r.errors));
  });

  test("modal blocks and form fields are validated recursively", () => {
    const r = validateCustomizationManifest(overview({
      "identity.actions": [
        {
          type: "action",
          label: "Edit",
          action: "openModal",
          modal: {
            title: "Edit {person.name.first}",
            blocks: [
              { type: "alert", severity: "loud", text: "x" },
              { type: "form", fields: [{ bind: "custom.pmm_id", input: "txt" }, { bind: "person.name.display", input: "text" }, { type: "badge", bind: "x" }, { input: "select", bind: "custom.pmm_id" }] }
            ]
          }
        }
      ]
    }));
    const at = "screens['person.overview'].slots['identity.actions'][0].modal.blocks";
    has(r, `${at}[0].severity`, /unknown severity "loud"/);
    has(r, `${at}[1].fields[0].input`, /unknown input "txt"/);
    has(r, `${at}[1].fields[1].bind`, /read-only/);
    has(r, `${at}[1].fields[2].type`, /can only be inputs/);
    has(r, `${at}[1].fields[3].choices`, /needs choices/);
  });

  test("inputs: writable binds, static inputs and type fit", () => {
    const r = validateCustomizationManifest(base({
      objects: personFields,
      screens: {
        "person.edit": {
          slots: {
            "custom.sections": [
              { bind: "user.id", input: "text" },
              { input: "heading" },
              { input: "divider", bind: "custom.pmm_id" },
              { bind: "custom.vip", input: "date" },
              { bind: "custom.bg_check_status", input: "select" },
              { input: "text" }
            ]
          }
        }
      }
    }));
    const at = (i: number) => `screens['person.edit'].slots['custom.sections'][${i}]`;
    has(r, `${at(0)}.bind`, /only custom\.\* and person\.\* values can be edited/);
    has(r, `${at(1)}.text`, /required/);
    has(r, `${at(2)}.bind`, /doesn't hold a value/);
    has(r, `${at(3)}.input`, /doesn't suit a boolean field/, "warnings");
    has(r, `${at(5)}.bind`, /required/);
    assert.equal(r.errors.filter(e => e.path.startsWith(at(4))).length, 0);
  });

  test("sections: known ids, custom cards and duplicates", () => {
    const r = validateCustomizationManifest(base({
      objects: personFields,
      screens: {
        "person.overview": {
          sections: { order: ["giving", "giving", "atendance", "custom:safety", "custom:other"], hidden: ["notes"], labels: { giving: "Donations" } },
          slots: { "summary.sections": [{ id: "safety", type: "card", title: "Safety", children: [{ type: "text", bind: "custom.pmm_id" }] }] }
        },
        "fund.edit": { sections: { order: ["x"] } }
      }
    }));
    has(r, "screens['person.overview'].sections.order[1]", /listed twice/);
    has(r, "screens['person.overview'].sections.order[2]", /unknown section "atendance".*Did you mean "attendance"/);
    has(r, "screens['person.overview'].sections.order[4]", /no card with id "other"/, "warnings");
    has(r, "screens['fund.edit'].sections", /no sections/);
    assert.ok(!r.errors.some(e => e.path === "screens['person.overview'].sections.order[3]"));
  });

  test("fieldOverrides", () => {
    const r = validateCustomizationManifest(base({
      objects: personFields,
      screens: {
        "person.edit": {
          fieldOverrides: {
            "person.membershipStatus": { required: true },
            "person.membershipStatsu": { hidden: true },
            "custom.pmm_id": { label: "Applicant", showIf: "custom.bg_check_status == 'Pending'" },
            "person.gender": { hidden: true, required: true, colour: "x" }
          }
        },
        "dashboard": { fieldOverrides: {} }
      }
    }));
    has(r, "screens['person.edit'].fieldOverrides['person.membershipStatsu']", /unknown field.*Did you mean "person.membershipStatus"/);
    has(r, "screens['person.edit'].fieldOverrides['person.gender']", /both hidden and required/);
    has(r, "screens['person.edit'].fieldOverrides['person.gender'].colour", /unknown field/);
    has(r, "screens.dashboard.fieldOverrides", /no record fields/);
    assert.ok(!r.errors.some(e => e.path.includes("membershipStatus'") || e.path.includes("custom.pmm_id")));
  });

  test("customViews and duplicate block ids", () => {
    const r = validateCustomizationManifest(base({
      objects: personFields,
      screens: {
        "person.overview": {
          customViews: [{ id: "safety", label: "Safety", blocks: [{ type: "text", bind: "custom.pmm_id" }] }, { id: "safety", label: "Again", blocks: [] }],
          slots: { "summary.top": [{ id: "x", type: "divider" }, { id: "x", type: "divider" }] }
        },
        "fund.overview": { customViews: [] }
      }
    }));
    has(r, "screens['person.overview'].customViews[1].id", /duplicate custom view/);
    has(r, "screens['person.overview'].customViews[1].blocks", /must not be empty/);
    has(r, "screens['person.overview'].slots['summary.top'][1].id", /duplicate block id "x"/);
    has(r, "screens['fund.overview'].customViews", /doesn't support custom views/);
  });

  test("grid, colorMap and permissions on blocks", () => {
    const r = validateCustomizationManifest(overview({
      "identity.badges": [{ type: "badge", bind: "custom.bg_check_status", colorMap: { Cleared: "green" }, grid: { xs: 13 }, permissions: ["admin"] }]
    }));
    const at = "screens['person.overview'].slots['identity.badges'][0]";
    has(r, `${at}.colorMap.Cleared`, /unknown color "green"/);
    has(r, `${at}.grid.xs`, /1 to 12/);
    has(r, `${at}.permissions[0]`, /permission like/);
  });
});

describe("tables", () => {
  test("unknown tables, modes and columns", () => {
    const r = validateCustomizationManifest(base({
      objects: { fund: { fields: [{ key: "gl", label: "GL", type: "text" }] } },
      tables: {
        "fund.list": {},
        "funds.list": {
          mode: "merge",
          columns: [
            { id: "glCode", label: "GL", bind: "custom.gl", after: "nmae" },
            { id: "glCode", label: "dup", bind: "custom.gl" },
            { id: "newCol", label: "New" },
            { id: "name", label: "Fund" },
            { id: "computed", label: "C", expr: "upper(row.name) + custom.gl" },
            { id: "both", label: "B", bind: "custom.gl", expr: "1" },
            { id: "b2", label: "B2", bind: "custom.gl", before: "name", after: "name" },
            { id: "badExpr", label: "E", expr: "row.name === 'x'" },
            { id: "w", label: "W", bind: "custom.gl", width: "wide" }
          ],
          defaultSort: { column: "nope", direction: "up" },
          rowActions: [{ type: "action", label: "Open", action: "openUrl", url: "https://unlisted.example.com/{row.id}" }]
        }
      }
    }));
    has(r, "tables['fund.list']", /unknown table.*Did you mean "funds.list"/);
    has(r, "tables['funds.list'].mode", /unknown mode "merge"/);
    has(r, "tables['funds.list'].columns[0].after", /no column "nmae".*Did you mean "name"/);
    has(r, "tables['funds.list'].columns[1].id", /duplicate column id/);
    has(r, "tables['funds.list'].columns[2]", /needs "bind" or "expr"/);
    has(r, "tables['funds.list'].columns[5]", /not both/);
    has(r, "tables['funds.list'].columns[6]", /either "before" or "after"/);
    has(r, "tables['funds.list'].columns[7].expr", /"===" isn't supported/);
    has(r, "tables['funds.list'].columns[8].width", /CSS length/);
    has(r, "tables['funds.list'].defaultSort.column", /no column "nope"/);
    has(r, "tables['funds.list'].defaultSort.direction", /unknown direction "up"/);
    has(r, "tables['funds.list'].rowActions[0].url", /isn't in allowedHosts/);
    assert.ok(!r.errors.some(e => e.path.startsWith("tables['funds.list'].columns[3]") || e.path.startsWith("tables['funds.list'].columns[4]")));
  });

  test("replace mode", () => {
    const empty = validateCustomizationManifest(base({ tables: { "funds.list": { mode: "replace", columns: [] } } }));
    has(empty, "tables['funds.list'].columns", /at least one column/);
    const ok = validateCustomizationManifest(base({ tables: { "funds.list": { mode: "replace", columns: [{ id: "name" }, { id: "desc", label: "Description", bind: "fund.description" }], defaultSort: { column: "desc", direction: "asc" } } } }));
    clean(ok);
  });

  test("row and entity names are in scope; custom keys warn", () => {
    const r = validateCustomizationManifest(base({ tables: { "people.directory": { columns: [{ id: "x", label: "X", expr: "row.name.first + person.name.last + custom.undeclared" }] } } }));
    assert.equal(r.valid, true);
    has(r, "tables['people.directory'].columns[0].expr", /custom.undeclared isn't declared/, "warnings");
  });
});

describe("isSafeActionUrl", () => {
  test("safe URLs", () => {
    for (const u of ["/people/1", "/x?y=1", "mailto:a@b.com", "tel:+15551234", "MAILTO:a@b.com"]) assert.deepEqual(isSafeActionUrl(u), { safe: true }, u);
    assert.equal(isSafeActionUrl("https://a.example.com/x", ["a.example.com"]).safe, true);
    assert.equal(isSafeActionUrl("https://A.Example.com/x", ["a.example.com"]).safe, true);
    assert.equal(isSafeActionUrl("https://any.example.com/x").safe, true);
  });

  test("unsafe URLs", () => {
    const cases: [string, RegExp][] = [
      ["javascript:alert(1)", /"javascript:"/],
      ["JaVaScRiPt:alert(1)", /"javascript:"/],
      [" javascript:alert(1)", /"javascript:"/],
      ["java\tscript:alert(1)", /whitespace or control/],
      ["data:text/html;base64,xx", /"data:"/],
      ["vbscript:msgbox", /"vbscript:"/],
      ["file:///etc/passwd", /"file:"/],
      ["http://a.example.com", /http:\/\/ isn't allowed/],
      ["//evil.com", /Protocol-relative/],
      ["/\\evil.com", /backslash/],
      ["/foo\\bar", /backslash/],
      ["  /\\evil.com  ", /backslash/],
      ["   ", /empty/],
      ["https:\\\\evil.com", /backslash/],
      ["https:evil.com", /must start with "https:\/\/"/],
      ["https://u:p@a.example.com", /user name or password/],
      ["evil.com", /must start with/],
      ["", /empty/]
    ];
    for (const [u, re] of cases) {
      const r = isSafeActionUrl(u, ["a.example.com"]);
      assert.equal(r.safe, false, u);
      assert.match(r.reason || "", re, u);
    }
    assert.match(isSafeActionUrl("https://b.example.com/", ["a.example.com"]).reason || "", /isn't in allowedHosts/);
    assert.equal(isSafeActionUrl("https://a.example.com.evil.com/", ["a.example.com"]).safe, false);
  });
});

describe("summarizeManifestImpact", () => {
  const v1: CustomizationManifest = {
    engine: 1,
    id: "p",
    name: "P",
    objects: { person: { fields: [{ key: "a", label: "A", type: "text" }, { key: "b", label: "B", type: "text" }] } },
    screens: { "person.overview": { slots: { "identity.actions": [{ type: "action", label: "x", action: "navigate", to: "/x" }] } } }
  };
  const v2: CustomizationManifest = {
    engine: 1,
    id: "p",
    name: "P",
    objects: {
      person: { fields: [{ key: "a", label: "A renamed", type: "text" }, { key: "c", label: "C", type: "date" }] },
      fund: { fields: [{ key: "gl", label: "GL", type: "text" }] }
    },
    screens: {
      "person.overview": { slots: { "identity.actions": [{ type: "action", label: "x", action: "navigate", to: "/x" }] } },
      "fund.overview": {
        fieldOverrides: { "fund.description": { hidden: true } },
        slots: { "header.actions": [{ type: "actionGroup", actions: [{ type: "action", label: "y", action: "navigate", to: "/y" }, { type: "action", label: "z", action: "navigate", to: "/z" }] }] }
      }
    },
    tables: {
      "funds.list": { columns: [{ id: "gl", label: "GL", bind: "custom.gl" }, { id: "name", label: "Fund" }], rowActions: [{ type: "action", label: "r", action: "navigate", to: "/r" }] },
      "plans.list": { mode: "replace", columns: [{ id: "name" }] }
    }
  };

  test("first publish lists everything", () => {
    const s = summarizeManifestImpact(v2);
    assert.deepEqual(s.fieldsAdded, ["person.a", "person.c", "fund.gl"]);
    assert.deepEqual(s.fieldsUpdated, []);
    assert.deepEqual(s.fieldsRemoved, []);
    assert.deepEqual(s.screensModified, ["person.overview", "fund.overview"]);
    assert.deepEqual(s.tablesModified, ["funds.list", "plans.list"]);
    assert.equal(s.actionsCount, 4);
    assert.ok(s.summaryLines.includes("+2 custom fields on Person"));
    assert.ok(s.summaryLines.includes("+1 custom field on Fund"));
    assert.ok(s.summaryLines.includes("Funds table: +1 column, 1 built-in column changed, 1 row action"));
    assert.ok(s.summaryLines.includes("Service plans table: replaced with 1 column"));
    assert.ok(s.summaryLines.includes("Customizes Fund record (3 blocks in 1 slot, 1 field override)"));
    assert.ok(s.summaryLines.includes("4 link/buttons in total"));
  });

  test("diff against the previous version", () => {
    const s = summarizeManifestImpact(v2, v1);
    assert.deepEqual(s.fieldsAdded, ["person.c", "fund.gl"]);
    assert.deepEqual(s.fieldsUpdated, ["person.a"]);
    assert.deepEqual(s.fieldsRemoved, ["person.b"]);
    assert.deepEqual(s.screensModified, ["fund.overview"]);
    assert.ok(s.summaryLines.includes("-1 custom field removed from Person (existing values are kept)"));
    assert.ok(s.summaryLines.includes("1 custom field changed on Person"));
    const back = summarizeManifestImpact(v1, v2);
    assert.ok(back.summaryLines.includes("Removes customizations from Fund record"));
    assert.ok(back.summaryLines.includes("Removes customizations from the Funds table"));
  });

  test("key order doesn't count as a change", () => {
    const reordered = JSON.parse(JSON.stringify(v1));
    reordered.objects.person.fields[0] = { type: "text", label: "A", key: "a" };
    assert.deepEqual(summarizeManifestImpact(reordered, v1).fieldsUpdated, []);
  });
});

describe("memberApp", () => {
  const withField = (field: Record<string, unknown>, entity = "person") => validateCustomizationManifest(base({ objects: { [entity]: { fields: [{ key: "f", label: "F", type: "text", ...field }] } } }));
  const at = (entity = "person") => `objects.${entity}.fields[0].memberApp`;

  test("accepts view and edit on a person field", () => {
    clean(withField({ memberApp: "view" }));
    clean(withField({ memberApp: "edit" }));
    clean(withField({ type: "multiSelect", choices: ["A", "B"], memberApp: "edit" }));
  });

  test("rejects any other value", () => {
    has(withField({ memberApp: "hidden" }), at(), /view/);
    has(withField({ memberApp: true }), at(), /view/);
  });

  test("rejects it on other objects", () => {
    has(withField({ memberApp: "view" }, "group"), at("group"), /person fields/);
    has(withField({ memberApp: "edit" }, "task"), at("task"), /person fields/);
  });

  test("rejects types the member app can't show", () => {
    for (const type of ["personRef", "groupRef", "fundRef", "file"]) has(withField({ type, memberApp: "view" }), at(), new RegExp(type));
  });
});
