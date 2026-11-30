import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  extractCustomFieldKeysFromBlocks,
  extractCustomFieldKeysFromTable,
  getNestedValue,
  mergeCustomizationManifests,
  resolveObjectFields,
  resolveScreen,
  resolveSectionLayout,
  resolveTable,
  setNestedValue
} from "../src/merge";
import type { CustomizationManifest, SlotBlock } from "../src/types";

const pack = (id: string, extra: Partial<CustomizationManifest>): CustomizationManifest => ({ engine: 1, id, name: id, ...extra });

describe("mergeCustomizationManifests", () => {
  const a = pack("a", {
    allowedHosts: ["one.example.com"],
    objects: { person: { fields: [{ key: "x", label: "X", type: "text", sort: 2 }, { key: "y", label: "Y", type: "text", sort: 1 }] } },
    screens: {
      "person.overview": {
        sections: { order: ["giving"], hidden: ["notes"], labels: { giving: "Gifts" } },
        fieldOverrides: { "person.gender": { hidden: true, label: "Sex" } },
        slots: { "identity.badges": [{ type: "badge", bind: "custom.x" }] },
        customViews: [{ id: "v", label: "V1", blocks: [{ type: "divider" }] }]
      }
    },
    tables: {
      "funds.list": { columns: [{ id: "gl", label: "GL", bind: "custom.gl", after: "name" }], rowActions: [{ type: "action", id: "open", label: "Open", action: "navigate", to: "/a" }] }
    }
  });
  const b = pack("b", {
    allowedHosts: ["ONE.example.com", "two.example.com"],
    objects: { person: { fields: [{ key: "x", label: "X2", type: "number" }, { key: "z", label: "Z", type: "date" }] }, fund: { fields: [{ key: "gl", label: "GL", type: "text" }] } },
    screens: {
      "person.overview": {
        sections: { hidden: ["tasks"], labels: { groups: "Small Groups" } },
        fieldOverrides: { "person.gender": { hidden: false } },
        slots: { "identity.badges": [{ type: "badge", bind: "custom.z" }], "summary.top": [{ type: "divider" }] },
        customViews: [{ id: "v", label: "V2", blocks: [{ type: "divider" }] }, { id: "w", label: "W", blocks: [{ type: "divider" }] }]
      }
    },
    tables: {
      "funds.list": { columns: [{ id: "gl", before: "name" }, { id: "name", label: "Fund" }], defaultSort: { column: "gl", direction: "desc" }, rowActions: [{ type: "action", id: "open", label: "Open B", action: "navigate", to: "/b" }] }
    }
  });

  const m = mergeCustomizationManifests([a, b, null]);

  test("pack ids and allowedHosts union", () => {
    assert.deepEqual(m.packIds, ["a", "b"]);
    assert.deepEqual(m.allowedHosts, ["one.example.com", "two.example.com"]);
  });

  test("fields merge by key, later pack wins, position kept", () => {
    assert.deepEqual(m.objects.person!.fields.map(f => [f.key, f.label]), [["x", "X2"], ["y", "Y"], ["z", "Z"]]);
    assert.equal(m.objects.fund!.fields.length, 1);
  });

  test("screens: slots concatenate, overrides merge, sections compose", () => {
    const s = m.screens["person.overview"];
    assert.deepEqual(s.slots!["identity.badges"].map(x => (x as { bind?: string }).bind), ["custom.x", "custom.z"]);
    assert.equal(s.slots!["summary.top"].length, 1);
    assert.deepEqual(s.fieldOverrides!["person.gender"], { hidden: false, label: "Sex" });
    assert.deepEqual(s.sections, { order: ["giving"], hidden: ["notes", "tasks"], labels: { giving: "Gifts", groups: "Small Groups" } });
    assert.deepEqual(s.customViews!.map(v => v.label), ["V2", "W"]);
  });

  test("tables: column patches compose, later sort wins, row actions replace by id", () => {
    const t = m.tables["funds.list"];
    assert.deepEqual(t.columns, [{ id: "gl", label: "GL", bind: "custom.gl", before: "name" }, { id: "name", label: "Fund" }]);
    assert.deepEqual(t.defaultSort, { column: "gl", direction: "desc" });
    assert.deepEqual(t.rowActions!.map(x => x.label), ["Open B"]);
  });

  test("a later replace-mode table discards earlier columns", () => {
    const r = mergeCustomizationManifests([a, pack("c", { tables: { "funds.list": { mode: "replace", columns: [{ id: "name" }] } } })]);
    assert.deepEqual(r.tables["funds.list"], { mode: "replace", columns: [{ id: "name" }], rowActions: [] });
  });

  test("merging never mutates the input packs", () => {
    const before = JSON.stringify([a, b]);
    const merged = mergeCustomizationManifests([a, b]);
    merged.screens["person.overview"].slots!["identity.badges"].push({ type: "divider" });
    merged.objects.person!.fields[0].label = "changed";
    assert.equal(JSON.stringify([a, b]), before);
  });

  test("hostile keys are skipped", () => {
    const evil = JSON.parse("{\"engine\":1,\"id\":\"e\",\"name\":\"e\",\"screens\":{\"__proto__\":{\"slots\":{}}},\"tables\":{\"__proto__\":{}},\"objects\":{\"__proto__\":{\"fields\":[]}}}");
    const r = mergeCustomizationManifests([evil]);
    assert.equal(Object.keys(r.screens).length, 0);
    assert.equal(({} as Record<string, unknown>).slots, undefined);
  });
});

describe("resolvers", () => {
  const m = mergeCustomizationManifests([
    pack("a", {
      objects: { person: { fields: [{ key: "late", label: "L", type: "text" }, { key: "second", label: "S", type: "text", sort: 2 }, { key: "first", label: "F", type: "text", sort: 1 }] } },
      screens: {
        "person.overview": {
          sections: { order: ["custom:safety", "groups", "nope"], hidden: ["notes"], labels: { "custom:safety": "Safety" } },
          slots: { "summary.sections": [{ id: "safety", type: "card", children: [{ type: "divider" }] }, { id: "care", type: "card", children: [{ type: "divider" }] }] }
        }
      }
    })
  ]);

  test("resolveScreen fills defaults", () => {
    const empty = resolveScreen(m, "fund.overview");
    assert.deepEqual({ ...empty, meta: undefined }, { screenId: "fund.overview", meta: undefined, sections: { order: [], hidden: [], labels: {} }, fieldOverrides: {}, slots: {}, customViews: [] });
    assert.equal(empty.meta?.entityType, "fund");
    assert.equal(resolveScreen(null, "person.overview").slots && Object.keys(resolveScreen(null, "person.overview").slots).length, 0);
  });

  test("resolveSectionLayout orders, hides, labels and interleaves custom cards", () => {
    const layout = resolveSectionLayout(m, "person.overview", ["attendance", "giving", "groups", "notes"]);
    assert.deepEqual(layout.map(s => s.id), ["custom:safety", "groups", "attendance", "giving", "custom:care"]);
    assert.equal(layout[0].label, "Safety");
    assert.equal(layout[0].custom, true);
    assert.equal((layout[0].block as { id: string }).id, "safety");
    assert.equal(layout[1].custom, false);
  });

  test("resolveObjectFields sorts by sort, unsorted last in declaration order", () => {
    assert.deepEqual(resolveObjectFields(m, "person").map(f => f.key), ["first", "second", "late"]);
    assert.deepEqual(resolveObjectFields(m, "fund"), []);
  });
});

describe("resolveTable", () => {
  const builtIns = [{ id: "name", label: "Name" }, { id: "taxDeductible", label: "Tax" }, { id: "edit", label: "" }];
  const tableFor = (t: CustomizationManifest["tables"]) => mergeCustomizationManifests([pack("t", { tables: t })]);

  test("no customization returns the built-ins", () => {
    const r = resolveTable(null, "funds.list");
    assert.deepEqual(r.columns.map(c => c.id), ["name", "taxDeductible", "edit"]);
    assert.equal(r.mode, "patch");
    assert.ok(r.columns.every(c => c.builtIn && c.defaultVisible));
  });

  test("patch: add, override, hide, before/after, system columns stay last", () => {
    const r = resolveTable(tableFor({
      "funds.list": {
        columns: [
          { id: "gl", label: "GL", bind: "custom.gl", after: "name" },
          { id: "dept", label: "Dept", bind: "custom.dept", before: "gl" },
          { id: "tail", label: "Tail", bind: "custom.t" },
          { id: "name", label: "Fund Name", sortable: true },
          { id: "taxDeductible", hidden: true },
          { id: "secret", label: "S", bind: "custom.s", defaultVisible: false }
        ],
        defaultSort: { column: "gl", direction: "asc" }
      }
    }), "funds.list", builtIns);
    assert.deepEqual(r.columns.map(c => c.id), ["name", "dept", "gl", "tail", "secret", "edit"]);
    assert.equal(r.columns[0].label, "Fund Name");
    assert.equal(r.columns[0].builtIn, true);
    assert.equal(r.columns[0].sortable, true);
    assert.equal(r.columns.find(c => c.id === "gl")!.builtIn, false);
    assert.equal(r.columns.find(c => c.id === "secret")!.defaultVisible, false);
    assert.deepEqual(r.hiddenColumnIds, ["taxDeductible"]);
    assert.deepEqual(r.defaultSort, { column: "gl", direction: "asc" });
  });

  test("patch: moving a built-in column and anchors that come later in the list", () => {
    const r = resolveTable(tableFor({ "funds.list": { columns: [{ id: "edit", before: "name" }, { id: "a", label: "A", bind: "custom.a", after: "b" }, { id: "b", label: "B", bind: "custom.b" }] } }), "funds.list", builtIns);
    assert.deepEqual(r.columns.map(c => c.id), ["edit", "name", "taxDeductible", "b", "a"]);
  });

  test("replace: exactly the listed columns, built-ins keep their metadata", () => {
    const r = resolveTable(tableFor({ "funds.list": { mode: "replace", columns: [{ id: "gl", label: "GL", bind: "custom.gl", after: "name" }, { id: "name" }, { id: "gone", label: "x", bind: "custom.x", hidden: true }], defaultSort: { column: "gone", direction: "asc" } } }), "funds.list", builtIns);
    assert.equal(r.mode, "replace");
    assert.deepEqual(r.columns.map(c => [c.id, c.label, c.builtIn]), [["gl", "GL", false], ["name", "Name", true]]);
    assert.equal(r.columns[0].after, undefined);
    assert.deepEqual(r.hiddenColumnIds, ["gone"]);
    assert.equal(r.defaultSort, undefined);
  });

  test("built-ins can be given as ids and default to the registry", () => {
    const r = resolveTable(tableFor({ "funds.list": { columns: [{ id: "x", label: "X", bind: "custom.x" }] } }), "funds.list", ["name", "custom1"]);
    assert.deepEqual(r.columns.map(c => [c.id, c.label]), [["name", "Name"], ["custom1", "custom1"], ["x", "X"]]);
    const fromRegistry = resolveTable(null, "people.directory");
    assert.equal(fromRegistry.columns[1].id, "displayName");
    assert.equal(fromRegistry.columns[1].bind, "person.name.display");
  });

  test("custom field keys used by a table", () => {
    const r = resolveTable(tableFor({
      "people.directory": {
        columns: [
          { id: "a", label: "A", bind: "custom.bg_check_status" },
          { id: "b", label: "B", expr: "daysSince(custom.bg_check_date) > 1 ? 'old' : row.name.first" },
          { id: "c", label: "C", display: "link", url: "https://x.example.com/{custom.pmm_id}" }
        ],
        rowActions: [{ type: "action", label: "Go", action: "navigate", to: "/people/{row.id}", showIf: "custom.vip == true" }]
      }
    }), "people.directory");
    assert.deepEqual(extractCustomFieldKeysFromTable(r.columns, r.rowActions).sort(), ["bg_check_date", "bg_check_status", "pmm_id", "vip"]);
  });
});

describe("extractCustomFieldKeysFromBlocks", () => {
  test("walks every nesting and every expression/template property", () => {
    const blocks: SlotBlock[] = [
      { type: "badge", bind: "custom.a", showIf: "custom.b != null" },
      {
        type: "card",
        title: "For {custom.c}",
        children: [
          { type: "keyValueGrid", items: [{ type: "text", bind: "custom.d" }] },
          { type: "form", fields: [{ bind: "custom.e", input: "text" }, { input: "infoText", text: "{custom.f}" }] },
          { type: "actionGroup", actions: [{ type: "action", label: "x", action: "openModal", modal: { title: "{custom.g}", blocks: [{ type: "text", expr: "custom.h" }] } }] },
          { type: "action", label: "y", action: "copyToClipboard", text: "{custom.i}", confirm: { title: "t", message: "{custom.j}" } }
        ]
      },
      { type: "text", bind: "person.name.first" },
      { type: "text", expr: "broken ===" }
    ];
    assert.deepEqual(extractCustomFieldKeysFromBlocks(blocks).sort(), ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"]);
  });
});

describe("nested values", () => {
  test("getNestedValue follows own properties only", () => {
    const o = { a: { b: { c: 1 } }, list: [10, 20] };
    assert.equal(getNestedValue(o, "a.b.c"), 1);
    assert.equal(getNestedValue(o, ["a", "b"]), o.a.b);
    assert.equal(getNestedValue(o, "list.1"), 20);
    assert.equal(getNestedValue(o, "a.x.y"), undefined);
    assert.equal(getNestedValue(o, "a.toString"), undefined);
    assert.equal(getNestedValue(o, "__proto__"), undefined);
    assert.equal(getNestedValue(o, "a.constructor.prototype"), undefined);
    assert.equal(getNestedValue(null, "a"), undefined);
    assert.equal(getNestedValue("str", "length"), undefined);
  });

  test("setNestedValue creates objects and refuses prototype pollution", () => {
    const o: Record<string, unknown> = { a: 1 };
    setNestedValue(o, "custom.bg_check_status", "Cleared");
    setNestedValue(o, "a.b", 2);
    assert.deepEqual(o, { a: { b: 2 }, custom: { bg_check_status: "Cleared" } });
    for (const p of ["__proto__.polluted", "constructor.prototype.polluted", "a.__proto__", "prototype"]) {
      assert.throws(() => setNestedValue(o, p, true), /can't appear in a path/, p);
    }
    assert.throws(() => setNestedValue(o, "", 1), /empty/);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
  });
});

describe("sections.labels prototype pollution", () => {
  test("forbidden keys are dropped when merging and never read through the prototype", () => {
    const hostile = JSON.parse("{\"engine\":1,\"id\":\"evil\",\"name\":\"evil\",\"screens\":{\"person.overview\":{\"sections\":{\"labels\":{\"__proto__\":{\"polluted\":\"yes\"},\"constructor\":\"x\",\"prototype\":\"y\",\"giving\":\"Donations\",\"notes\":42}}}}}");
    const merged = mergeCustomizationManifests([hostile]);
    const labels = merged.screens["person.overview"].sections!.labels!;
    assert.deepEqual(Object.keys(labels), ["giving"]);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
    assert.equal(Object.getPrototypeOf(labels), Object.prototype);
    const layout = resolveSectionLayout(merged, "person.overview", ["giving", "notes", "constructor", "toString", "__proto__"]);
    assert.deepEqual(layout.map(s => s.label ?? null), ["Donations", null, null, null, null]);
  });

  test("an inherited label is never used", () => {
    const merged = mergeCustomizationManifests([]);
    merged.screens["person.overview"] = { sections: { labels: Object.create({ giving: "Inherited" }) } };
    assert.equal(resolveSectionLayout(merged, "person.overview", ["giving"])[0].label, undefined);
  });
});
