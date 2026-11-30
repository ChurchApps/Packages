import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { isSafeActionUrl, summarizeManifestImpact, validateCustomizationManifest } from "../src/validate";
import { regexBacktrackRisk } from "../src/regex";
import { walkBlocks } from "../src/blocks";
import { MAX_BLOCK_DEPTH, MAX_TOTAL_BLOCKS, stableStringify } from "../src/util";
import { KNOWN_PERMISSIONS, OBJECT_TYPES, SCREEN_REGISTRY, TABLE_REGISTRY } from "../src/registry";
import type { ValidationResult } from "../src/types";

const base = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({ engine: 1, id: "test-pack", name: "Test", ...extra });
const personFields = {
  person: {
    fields: [
      { key: "status", label: "Status", type: "select", choices: ["Pending", "Cleared"] },
      { key: "vip", label: "VIP", type: "boolean" },
      { key: "shepherd", label: "Shepherd", type: "personRef" },
      { key: "score", label: "Score", type: "rating" },
      { key: "consent", label: "Consent", type: "boolean" }
    ]
  }
};

function has(result: ValidationResult, path: string, re: RegExp, kind: "errors" | "warnings" = "errors") {
  const hit = result[kind].some(i => i.path === path && re.test(i.message));
  assert.ok(hit, `expected ${kind} at ${path} matching ${re}; got:\n${JSON.stringify(result, null, 2)}`);
}
const clean = (r: ValidationResult) => assert.deepEqual({ errors: r.errors, warnings: r.warnings }, { errors: [], warnings: [] });

/** A card nested `depth` levels deep (the innermost holds a text widget). */
function nestedCards(depth: number): Record<string, unknown> {
  let block: Record<string, unknown> = { type: "text", expr: "'x'" };
  for (let i = 0; i < depth; i++) block = { type: "card", children: [block] };
  return block;
}

describe("unbounded recursion", () => {
  test(`blocks nested deeper than ${MAX_BLOCK_DEPTH} levels are a clean validation error`, () => {
    clean(validateCustomizationManifest(base({ screens: { dashboard: { slots: { top: [nestedCards(MAX_BLOCK_DEPTH - 1)] } } } })));
    const r = validateCustomizationManifest(base({ screens: { dashboard: { slots: { top: [nestedCards(MAX_BLOCK_DEPTH + 5)] } } } }));
    assert.equal(r.valid, false);
    assert.ok(r.errors.some(e => /nested more than 20 levels/.test(e.message)), JSON.stringify(r.errors));
  });

  test("a hostile 50,000-level manifest doesn't throw", () => {
    const manifest = base({ screens: { dashboard: { slots: { top: [nestedCards(50_000)] } } } });
    let r: ValidationResult | undefined;
    assert.doesNotThrow(() => { r = validateCustomizationManifest(manifest); });
    assert.equal(r!.valid, false);
    assert.doesNotThrow(() => summarizeManifestImpact(manifest as never, manifest as never));
    let visited = 0;
    walkBlocks([nestedCards(50_000)], () => visited++);
    assert.equal(visited, MAX_BLOCK_DEPTH);
  });

  test("modal and actionGroup nesting counts too", () => {
    let block: Record<string, unknown> = { type: "text", expr: "'x'" };
    for (let i = 0; i < 30; i++) block = { type: "actionGroup", actions: [{ type: "action", label: "a", action: "openModal", modal: { title: "m", blocks: [block] } }] };
    const r = validateCustomizationManifest(base({ screens: { dashboard: { slots: { top: [block] } } } }));
    assert.ok(r.errors.some(e => /nested more than/.test(e.message)));
  });

  test(`more than ${MAX_TOTAL_BLOCKS} blocks is one clean error`, () => {
    const many = Array.from({ length: MAX_TOTAL_BLOCKS + 50 }, () => ({ type: "text", expr: "'x'" }));
    const r = validateCustomizationManifest(base({ screens: { dashboard: { slots: { top: many } } } }));
    assert.equal(r.errors.filter(e => /at most 1000 blocks/.test(e.message)).length, 1);
    let visited = 0;
    walkBlocks(many, () => visited++);
    assert.equal(visited, MAX_TOTAL_BLOCKS);
  });

  test("stableStringify stops at a safe depth", () => {
    let deep: unknown = 1;
    for (let i = 0; i < 100_000; i++) deep = [deep];
    assert.doesNotThrow(() => stableStringify(deep));
    assert.match(stableStringify(deep), /too deep/);
    assert.equal(stableStringify({ b: 1, a: [2] }), "{\"a\":[2],\"b\":1}");
  });
});

describe("ReDoS guard", () => {
  const field = (pattern: string) => base({ objects: { person: { fields: [{ key: "code", label: "Code", type: "text", validation: { pattern } }] } } });
  const at = "objects.person.fields[0].validation.pattern";

  for (const pattern of ["(a+)+", "(a*)*", "([a-z]+)*", "(a|a)+", "^(\\w+\\s?)+$", "(a|ab)*", "(a?)*", "^[^@]+@[^@]+(\\.[^@]+)+$", "x(?:y(a+)+)z"]) {
    test(`rejects ${pattern}`, () => {
      assert.ok(regexBacktrackRisk(pattern));
      has(validateCustomizationManifest(field(pattern)), at, /exponentially long/);
    });
  }

  for (const pattern of ["^\\w+(\\s\\w+)*$", "^[a-z]+(-[a-z]+)*$", "(\\d{1,3}\\.)+", "^\\d{5}(-\\d{4})?$", "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", "^(Mr|Mrs|Dr)\\.?$", "^https://", "(?=.*\\d)\\w{8,}"]) {
    test(`accepts ${pattern}`, () => {
      assert.equal(regexBacktrackRisk(pattern), null);
      clean(validateCustomizationManifest(field(pattern)));
    });
  }
});

describe("URL hardening", () => {
  test("isSafeActionUrl trims and rejects backslashes anywhere", () => {
    for (const u of ["/\\evil.com", "/foo\\bar", " /\\evil.com", "/a/b\\c", "\\\\evil.com"]) {
      assert.deepEqual(isSafeActionUrl(u), { safe: false, reason: "URL contains a backslash" }, u);
    }
    assert.equal(isSafeActionUrl("  /people/1  ").safe, true);
    assert.equal(isSafeActionUrl("/people/1\u0000").safe, false);
    assert.equal(isSafeActionUrl("//evil.com").safe, false);
    assert.equal(isSafeActionUrl("https://user@a.example.com", ["a.example.com"]).safe, false);
    assert.equal(isSafeActionUrl("https://b.example.com", ["a.example.com"]).safe, false);
    assert.equal(isSafeActionUrl("data:text/html,x").safe, false);
  });

  test("URL templates reject backslashes", () => {
    const r = validateCustomizationManifest(base({ screens: { dashboard: { slots: { top: [
      { type: "action", label: "a", action: "openUrl", url: "/foo\\bar" },
      { type: "action", label: "b", action: "openUrl", url: "/\\evil.com/{user.id}" }
    ] } } } }));
    has(r, "screens.dashboard.slots.top[0].url", /backslash/);
    has(r, "screens.dashboard.slots.top[1].url", /backslash/);
  });

  test("image url templates must use allowedHosts", () => {
    const img = (url: string) => ({ type: "image", url });
    has(validateCustomizationManifest(base({ screens: { dashboard: { slots: { top: [img("https://cdn.example.com/a.png")] } } } })), "screens.dashboard.slots.top[0].url", /isn't in allowedHosts/);
    clean(validateCustomizationManifest(base({ allowedHosts: ["cdn.example.com"], screens: { dashboard: { slots: { top: [img("https://cdn.example.com/{user.id}.png")] } } } })));
    has(validateCustomizationManifest(base({ screens: { dashboard: { slots: { top: [img("javascript:alert(1)")] } } } })), "screens.dashboard.slots.top[0].url", /"javascript:"/);
    has(validateCustomizationManifest(base({ screens: { dashboard: { slots: { top: [img("data:image/png;base64,xx")] } } } })), "screens.dashboard.slots.top[0].url", /"data:"/);
  });

  test("link/image expr: literal addresses are checked; computed image addresses need allowedHosts", () => {
    const slots = (b: Record<string, unknown>) => ({ screens: { dashboard: { slots: { top: [b] } } } });
    has(validateCustomizationManifest(base(slots({ type: "image", expr: "'javascript:alert(1)'" }))), "screens.dashboard.slots.top[0].expr", /"javascript:"/);
    has(validateCustomizationManifest(base(slots({ type: "link", expr: "'http://x.example.com'" }))), "screens.dashboard.slots.top[0].expr", /http:\/\//);
    has(validateCustomizationManifest(base(slots({ type: "image", expr: "'https://x.example.com/a.png'" }))), "screens.dashboard.slots.top[0].expr", /allowedHosts/);
    clean(validateCustomizationManifest(base({ allowedHosts: ["x.example.com"], ...slots({ type: "image", expr: "'https://x.example.com/a.png'" }) })));
    clean(validateCustomizationManifest(base(slots({ type: "image", expr: "'/images/logo.png'" }))));
    has(validateCustomizationManifest(base(slots({ type: "image", expr: "concat('https://x.example.com/', user.id)" }))), "screens.dashboard.slots.top[0].expr", /allowedHosts/, "warnings");
    clean(validateCustomizationManifest(base({ allowedHosts: ["x.example.com"], ...slots({ type: "image", expr: "concat('https://x.example.com/', user.id)" }) })));
    clean(validateCustomizationManifest(base({ objects: personFields, screens: { "person.overview": { slots: { "identity.header": [{ type: "image", bind: "person.photo" }] } } } })));
  });
});

describe("authoring ergonomics", () => {
  const edit = (blocks: unknown[]) => base({ objects: personFields, screens: { "person.edit": { slots: { "after.demographics": blocks } } } });
  const at = "screens['person.edit'].slots['after.demographics'][0]";

  test("input can be omitted when bind names a declared or native field", () => {
    clean(validateCustomizationManifest(edit([
      { bind: "custom.status" },
      { bind: "custom.vip", label: "VIP" },
      { bind: "custom.shepherd" },
      { bind: "person.membershipStatus" },
      { bind: "person.birthDate" }
    ])));
    clean(validateCustomizationManifest(base({ objects: personFields, screens: { "person.overview": { slots: { "summary.top": [{ type: "form", fields: [{ bind: "custom.status" }, { type: "input", bind: "custom.score" }] }] } } } })));
  });

  test("input is still required for undeclared fields and static inputs", () => {
    const r = validateCustomizationManifest(edit([{ bind: "custom.undeclared" }]));
    has(r, `${at}.input`, /can't be inferred/);
    has(validateCustomizationManifest(edit([{ text: "Heading" }])), `${at}.input`, /is required/);
    // A bad bind reports once, not twice.
    const bad = validateCustomizationManifest(edit([{ bind: "person.notAField" }]));
    assert.equal(bad.errors.filter(e => e.path.startsWith(at)).length, 1, JSON.stringify(bad.errors));
  });

  test("consentCheckbox accepts the full consent wording as text", () => {
    clean(validateCustomizationManifest(edit([{ bind: "custom.consent", input: "consentCheckbox", label: "Photo consent", text: "I agree that {person.name.first}'s photo may appear in church media." }])));
    has(validateCustomizationManifest(edit([{ bind: "custom.consent", input: "switch", text: "x" }])), `${at}.text`, /heading, infoText and consentCheckbox/);
    has(validateCustomizationManifest(edit([{ bind: "custom.consent", input: "consentCheckbox", text: "{nope}" }])), `${at}.text`, /unknown name "nope"/);
  });

  test("table colorMap and trueLabel follow the bound field's default display", () => {
    const table = (columns: unknown[]) => base({ objects: personFields, tables: { "people.directory": { columns } } });
    clean(validateCustomizationManifest(table([
      { id: "st", label: "Status", bind: "custom.status", colorMap: { Cleared: "success" }, defaultColor: "default" },
      { id: "vip", label: "VIP", bind: "custom.vip", trueLabel: "VIP", falseLabel: "" },
      { id: "membershipStatus", colorMap: { Member: "primary" } }
    ])));
    const r = validateCustomizationManifest(table([
      { id: "a", label: "A", bind: "custom.vip", colorMap: { x: "success" } },
      { id: "b", label: "B", bind: "custom.status", trueLabel: "Yes" },
      { id: "c", label: "C", bind: "custom.status", display: "text", colorMap: { x: "info" } }
    ]));
    has(r, "tables['people.directory'].columns[0]", /colorMap\/defaultColor need/);
    has(r, "tables['people.directory'].columns[1]", /trueLabel\/falseLabel need/);
    has(r, "tables['people.directory'].columns[2]", /colorMap\/defaultColor need/);
  });

  test("table columns accept entityType and max", () => {
    const table = (columns: unknown[]) => base({ objects: personFields, tables: { "people.directory": { columns } } });
    clean(validateCustomizationManifest(table([
      { id: "shep", label: "Shepherd", bind: "custom.shepherd", entityType: "person" },
      { id: "shep2", label: "Shepherd", bind: "custom.shepherd", display: "entityLink", entityType: "person" },
      { id: "score", label: "Score", bind: "custom.score", max: 10 },
      { id: "pct", label: "Progress", expr: "50", display: "progress", max: 200 }
    ])));
    const r = validateCustomizationManifest(table([
      { id: "a", label: "A", bind: "custom.status", entityType: "person" },
      { id: "b", label: "B", bind: "custom.shepherd", entityType: "pastor" },
      { id: "c", label: "C", bind: "custom.status", max: 5 },
      { id: "d", label: "D", bind: "custom.score", max: 0 }
    ]));
    has(r, "tables['people.directory'].columns[0].entityType", /only applies to entityLink/);
    has(r, "tables['people.directory'].columns[1].entityType", /unknown entity type "pastor"/);
    has(r, "tables['people.directory'].columns[2].max", /only applies to rating and progress/);
    has(r, "tables['people.directory'].columns[3].max", /at least 1/);
  });

  test("fieldOverrides only work on edit screens", () => {
    const r = validateCustomizationManifest(base({ screens: {
      "person.overview": { fieldOverrides: { "person.gender": { hidden: true } } },
      "group.overview": { fieldOverrides: {} },
      "dashboard": { fieldOverrides: {} }
    } }));
    has(r, "screens['person.overview'].fieldOverrides", /only change the native form on edit screens.*"person.edit"/);
    has(r, "screens['group.overview'].fieldOverrides", /"group.edit"/);
    has(r, "screens.dashboard.fieldOverrides", /no record fields/);
    clean(validateCustomizationManifest(base({ screens: { "person.edit": { fieldOverrides: { "person.gender": { hidden: true } } } } })));
  });

  test("triggerWebhook needs a record", () => {
    const hook = { type: "action", label: "Notify", action: "triggerWebhook", webhookKey: "notify-team" };
    has(validateCustomizationManifest(base({ screens: { dashboard: { slots: { top: [hook] } } } })), "screens.dashboard.slots.top[0].action", /only works on screens and tables with a record/);
    clean(validateCustomizationManifest(base({ screens: { "person.overview": { slots: { "identity.actions": [hook] } } } })));
    clean(validateCustomizationManifest(base({ tables: { "funds.list": { rowActions: [hook] } } })));
    has(validateCustomizationManifest(base({ screens: { "person.overview": { slots: { "identity.actions": [{ ...hook, webhookKey: "bad key" }] } } } })), "screens['person.overview'].slots['identity.actions'][0].webhookKey", /Settings → Developer → Webhooks/);
  });

  test("permissions are checked against the ChurchApps catalog", () => {
    const block = (permissions: unknown) => base({ screens: { dashboard: { slots: { top: [{ type: "text", expr: "'x'", permissions }] } } } });
    clean(validateCustomizationManifest(block(["MembershipApi.People.Edit", "GivingApi.Donations.View", "DoingApi.Tasks.Edit", "MembershipApi.Plans.Edit"])));
    has(validateCustomizationManifest(block(["MembershipApi.Domain.Admin"])), "screens.dashboard.slots.top[0].permissions[0]", /never appears.*Domain admin/, "warnings");
    has(validateCustomizationManifest(block(["MembershipApi.People.Edti"])), "screens.dashboard.slots.top[0].permissions[0]", /isn't a known ChurchApps permission.*Did you mean "MembershipApi.People.Edit"/, "warnings");
    has(validateCustomizationManifest(block(["People.Edit"])), "screens.dashboard.slots.top[0].permissions[0]", /must be a permission like/);
    has(validateCustomizationManifest(base({ objects: { person: { fields: [{ key: "x", label: "X", type: "text", permissions: { view: "MembershipApi.Domain.Admin" } }] } } })), "objects.person.fields[0].permissions.view", /never appears/, "warnings");
    for (const e of Object.values(OBJECT_TYPES)) {
      assert.ok(KNOWN_PERMISSIONS.includes(e.defaultPermissions.view), e.defaultPermissions.view);
      assert.ok(KNOWN_PERMISSIONS.includes(e.defaultPermissions.edit), e.defaultPermissions.edit);
    }
  });

  test("the custom-field warning no longer points at the retired Settings → Custom Fields page", () => {
    const r = validateCustomizationManifest(base({ screens: { "person.overview": { slots: { "summary.top": [{ type: "text", bind: "custom.nope" }] } } } }));
    has(r, "screens['person.overview'].slots['summary.top'][0].bind", /another pack/, "warnings");
    assert.ok(!JSON.stringify(r).includes("Settings → Custom Fields"));
  });
});

describe("registry alignment", () => {
  test("only screens that render sections accept sections", () => {
    const withSections = Object.entries(SCREEN_REGISTRY).filter(([, m]) => m.sections.length || m.sectionSlot).map(([id]) => id);
    assert.deepEqual(withSections.sort(), ["dashboard", "group.overview", "person.overview"]);
    assert.deepEqual(SCREEN_REGISTRY.dashboard.sections, ["plans", "tasks", "groups"]);
    for (const id of ["person.edit", "person.giving", "group.edit", "fund.overview", "donationBatch.overview", "campaign.overview", "plan.overview"]) {
      has(validateCustomizationManifest(base({ screens: { [id]: { sections: { hidden: ["x"] } } } })), `screens['${id}'].sections`, /has no sections/);
    }
    has(validateCustomizationManifest(base({ screens: { dashboard: { sections: { order: ["giving"] } } } })), "screens.dashboard.sections.order[0]", /unknown section "giving"/);
  });

  test("tables and native fields match B1Admin", () => {
    assert.ok(!("row.actions" in SCREEN_REGISTRY["person.giving"].slots));
    assert.ok(!TABLE_REGISTRY["person.donations"].builtInColumns.some(c => c.id === "edit"));
    assert.equal(TABLE_REGISTRY["donations.batchItems"].builtInColumns.find(c => c.id === "memo")?.bind, "donation.memo");
    assert.deepEqual(OBJECT_TYPES.donation.nativeFields.find(f => f.path === "donation.method")?.choices, ["Check", "Cash", "Card", "In-Kind", "ACH", "Other"]);
    for (const id of ["task.edit", "event.overview", "registrations.overview"]) assert.ok(SCREEN_REGISTRY[id], id);
    assert.ok(TABLE_REGISTRY["registrations.list"]);
  });
});
