import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { getStarterPack, STARTER_PACKS } from "../src/starters";
import { summarizeManifestImpact, validateCustomizationManifest } from "../src/validate";
import { mergeCustomizationManifests, resolveSectionLayout, resolveTable } from "../src/merge";
import { CUSTOMIZATIONS_GUIDE } from "../src/guide";
import { walkBlocks } from "../src/blocks";
import type { CustomizationManifest } from "../src/types";
import { BUILTIN_FUNCTIONS } from "../src/expression";
import { ALLOWED_ICONS, ENTITY_TYPES, INPUT_TYPES, OBJECT_TYPES, SCREEN_REGISTRY, TABLE_REGISTRY } from "../src/registry";
import { buildSchema } from "../scripts/schema-source";

const root = fileURLToPath(new URL("..", import.meta.url));

/**
 * Fields never render on their own, so every declared field must be placed somewhere it can be edited (an input
 * on an edit screen, or a form / inlineEdit / openModal form on an overview screen) and somewhere it is read.
 */
function fieldPlacement(manifest: CustomizationManifest) {
  const edited = new Set<string>();
  const read = new Set<string>();
  const keysIn = (v: unknown) => [...JSON.stringify(v ?? null).matchAll(/custom\.([a-z][a-z0-9_]*)/g)].map(m => m[1]);
  for (const screen of Object.values(manifest.screens ?? {})) {
    const blockLists = [...Object.values(screen?.slots ?? {}), ...(screen?.customViews ?? []).map(v => v.blocks)];
    for (const blocks of blockLists) {
      walkBlocks(blocks, b => {
        const block = b as unknown as Record<string, unknown>;
        const bind = typeof block.bind === "string" && block.bind.startsWith("custom.") ? block.bind.slice(7) : null;
        if (bind && ("input" in block || block.type === "inlineEdit")) edited.add(bind);
        else keysIn({ ...block, children: undefined, items: undefined, actions: undefined, fields: undefined, modal: undefined }).forEach(k => read.add(k));
      });
    }
  }
  for (const table of Object.values(manifest.tables ?? {})) keysIn(table).forEach(k => read.add(k));
  return { edited, read };
}

describe("starter packs", () => {
  test("there are twelve with the expected ids", () => {
    assert.deepEqual(STARTER_PACKS.map(p => p.id), [
      "background-checks",
      "accounting-gl-codes",
      "small-group-details",
      "pastoral-care",
      "kids-medical",
      "guest-follow-up",
      "volunteer-onboarding",
      "membership-leadership",
      "giving-statements",
      "batch-deposits",
      "service-plan-production",
      "task-event-tracking"
    ]);
  });

  test("field keys and table column ids don't collide across packs", () => {
    const fields = new Set<string>();
    const columns = new Set<string>();
    for (const pack of STARTER_PACKS) {
      for (const [objectType, def] of Object.entries(pack.objects ?? {})) {
        for (const field of def?.fields ?? []) {
          const key = `${objectType}.${field.key}`;
          assert.ok(!fields.has(key), `${pack.id} redeclares ${key}`);
          fields.add(key);
        }
      }
      for (const [tableId, table] of Object.entries(pack.tables ?? {})) {
        for (const col of table?.columns ?? []) {
          const key = `${tableId}.${col.id}`;
          assert.ok(!columns.has(key), `${pack.id} reuses column ${key}`);
          columns.add(key);
        }
      }
    }
  });

  for (const pack of STARTER_PACKS) {
    test(`${pack.id} validates with 0 errors and 0 warnings`, () => {
      const r = validateCustomizationManifest(pack);
      assert.deepEqual({ errors: r.errors, warnings: r.warnings }, { errors: [], warnings: [] });
      assert.equal(r.valid, true);
      assert.ok(summarizeManifestImpact(pack).summaryLines.length > 0);
    });
  }

  for (const pack of STARTER_PACKS) {
    test(`${pack.id} places every field it declares where it is edited and where it is shown`, () => {
      const { edited, read } = fieldPlacement(pack);
      for (const [objectType, def] of Object.entries(pack.objects ?? {})) {
        for (const field of def?.fields ?? []) {
          assert.ok(edited.has(field.key), `${objectType}.${field.key} has no input placement`);
          assert.ok(read.has(field.key), `${objectType}.${field.key} is never displayed`);
        }
      }
    });
  }

  test("all twelve together merge cleanly", () => {
    const merged = mergeCustomizationManifests([...STARTER_PACKS]);
    assert.deepEqual(merged.objects.person!.fields.map(f => f.key), [
      "bg_check_status", "bg_check_date", "pmm_applicant_id",
      "baptism_date", "salvation_date", "care_priority", "pastoral_shepherd",
      "allergies", "medical_notes", "emergency_contact_name", "emergency_contact_relationship", "emergency_contact_phone",
      "first_visit_date", "how_heard", "invited_by", "inviter_relationship", "follow_up_status", "last_contact_date", "next_steps",
      "volunteer_skills", "serving_frequency", "unavailable_until", "shirt_size", "volunteer_orientation_date", "volunteer_agreement_signed",
      "membership_class_date", "membership_date", "joined_by", "previous_church", "membership_certificate_url", "leadership_role", "leadership_term_start", "leadership_term_end",
      "statement_delivery", "statement_email", "statement_addressee"
    ]);
    const cards = merged.screens["person.overview"].slots!["summary.sections"];
    assert.deepEqual(cards.map(b => (b as { id?: string }).id), ["safety", "pastoral-care", "medical-emergency", "guest-follow-up", "volunteer", "membership-journey"]);
    const funds = resolveTable(merged, "funds.list");
    assert.deepEqual(funds.columns.map(c => c.id), ["name", "glCode", "department", "restricted", "taxDeductible", "edit"]);
    const people = resolveTable(merged, "people.directory");
    assert.deepEqual(people.columns.map(c => c.id), [
      "photo", "displayName", "lastName", "firstName", "middleName", "address", "city", "state", "zip", "email", "phone", "volunteerSkills", "shirtSize",
      "birthDate", "birthDay", "age", "gender", "grade", "school", "membershipStatus", "bgStatus", "bgDate", "donorNumber", "statementDelivery",
      "memberSince", "leadershipRole", "campus", "maritalStatus", "anniversary", "nametagNotes", "allergies", "emergencyPhone", "dateAdded",
      "firstVisit", "followUpStatus", "deleteOption"
    ]);
    assert.deepEqual(resolveTable(merged, "donations.batches").columns.map(c => c.id), [
      "name", "batchDate", "donationCount", "totalAmount", "countedTotal", "difference", "status", "depositDate", "depositSlip", "reconciled", "edit"
    ]);
    assert.deepEqual(resolveTable(merged, "tasks.list").columns.map(c => c.id), ["title", "priority", "category", "associatedWith", "assignedTo", "acknowledged", "opened", "status"]);
    assert.deepEqual(resolveTable(merged, "plans.list").columns.map(c => c.id), ["name", "serviceDate", "sermonTitle", "sermonSeries", "stageSetup", "serviceOrder", "actions"]);
    assert.deepEqual(resolveSectionLayout(merged, "dashboard", SCREEN_REGISTRY.dashboard.sections).map(s => s.id), ["plans", "tasks", "groups", "custom:counting-checklist"]);
    assert.deepEqual(resolveSectionLayout(merged, "person.overview", SCREEN_REGISTRY["person.overview"].sections).map(s => s.id).slice(0, 4), ["attendance", "giving", "groups", "custom:safety"]);
  });

  test("getStarterPack returns an independent copy", () => {
    const copy = getStarterPack("background-checks")!;
    copy.name = "changed";
    assert.equal(STARTER_PACKS[0].name, "Child Safety & Background Checks");
    assert.equal(getStarterPack("nope"), undefined);
  });
});

describe("registries", () => {
  test("every entity, screen and table is internally consistent", () => {
    assert.equal(ENTITY_TYPES.length, 13);
    for (const e of ENTITY_TYPES) {
      const meta = OBJECT_TYPES[e];
      assert.ok(meta.nativeFields.length > 0, e);
      for (const f of meta.nativeFields) assert.ok(f.path.startsWith(`${e}.`), f.path);
    }
    assert.equal(Object.keys(SCREEN_REGISTRY).length, 18);
    for (const [id, s] of Object.entries(SCREEN_REGISTRY)) {
      if (s.sectionSlot) assert.ok(s.sectionSlot in s.slots, id);
      assert.ok(Object.keys(s.slots).length > 0, id);
    }
    assert.equal(Object.keys(TABLE_REGISTRY).length, 12);
    for (const [id, t] of Object.entries(TABLE_REGISTRY)) {
      assert.equal(new Set(t.builtInColumns.map(c => c.id)).size, t.builtInColumns.length, id);
      for (const c of t.builtInColumns) if (c.bind) assert.ok(OBJECT_TYPES[t.entityType].nativeFields.some(f => f.path === c.bind), `${id}.${c.id} → ${c.bind}`);
    }
    assert.ok(ALLOWED_ICONS.length >= 60);
    assert.equal(new Set(ALLOWED_ICONS).size, ALLOWED_ICONS.length);
  });
});

describe("guide", () => {
  test("covers every catalog", () => {
    for (const id of [...Object.keys(SCREEN_REGISTRY), ...Object.keys(TABLE_REGISTRY), ...Object.keys(BUILTIN_FUNCTIONS), ...INPUT_TYPES]) assert.ok(CUSTOMIZATIONS_GUIDE.includes(id), id);
    for (const s of Object.values(SCREEN_REGISTRY)) for (const slot of Object.keys(s.slots)) assert.ok(CUSTOMIZATIONS_GUIDE.includes(slot), slot);
    assert.ok(CUSTOMIZATIONS_GUIDE.includes("=== and !=="));
  });

  test("states up front that fields never appear automatically", () => {
    assert.match(CUSTOMIZATIONS_GUIDE, /Fields never appear automatically/);
  });
});

describe("JSON schema", () => {
  const committed = JSON.parse(readFileSync(`${root}schema/customization.v1.schema.json`, "utf8"));

  test("committed schema is up to date (run `yarn schema`)", () => {
    assert.deepEqual(committed, JSON.parse(JSON.stringify(buildSchema())));
  });

  test("is draft 2020-12 and every $ref resolves", () => {
    assert.equal(committed.$schema, "https://json-schema.org/draft/2020-12/schema");
    const refs: string[] = [];
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (k === "$ref" ? refs.push(x as string) : walk(x));
    };
    walk(committed);
    assert.ok(refs.length > 50);
    for (const r of refs) {
      assert.match(r, /^#\/\$defs\/\w+$/);
      assert.ok(committed.$defs[r.slice(8)], r);
    }
  });

  test("lists every screen, table and entity", () => {
    assert.deepEqual(Object.keys(committed.properties.screens.properties), Object.keys(SCREEN_REGISTRY));
    assert.deepEqual(Object.keys(committed.properties.tables.properties), Object.keys(TABLE_REGISTRY));
    assert.deepEqual(Object.keys(committed.properties.objects.properties), [...ENTITY_TYPES]);
    assert.deepEqual(committed.$defs.icon.enum, [...ALLOWED_ICONS]);
  });
});

describe("CLI", () => {
  const run = (args: string[]) => {
    try {
      return { code: 0, out: execFileSync(process.execPath, ["--import", "tsx", `${root}src/cli.ts`, ...args], { encoding: "utf8", stdio: "pipe" }) };
    } catch (e) {
      const err = e as { status: number; stdout: string };
      return { code: err.status, out: err.stdout };
    }
  };

  test("validates files and reports errors with paths", async () => {
    const { mkdtempSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(`${tmpdir()}/customizations-`);
    writeFileSync(`${dir}/good.json`, JSON.stringify(STARTER_PACKS[0]));
    writeFileSync(`${dir}/bad.json`, JSON.stringify({ engine: 1, id: "x", name: "x", screens: { "person.overveiw": {} } }));
    const good = run(["validate", `${dir}/good.json`]);
    assert.equal(good.code, 0, good.out);
    assert.match(good.out, /0 error\(s\), 0 warning\(s\)/);
    const bad = run(["validate", `${dir}/bad.json`]);
    assert.equal(bad.code, 1);
    assert.match(bad.out, /screens\['person.overveiw'\]: unknown screen/);
    const json = run(["validate", `${dir}/good.json`, "--json"]);
    assert.equal(JSON.parse(json.out).valid, true);
    assert.equal(run(["nope"]).code, 2);
  });
});

describe("CUSTOMIZATIONS.md", () => {
  const doc = readFileSync(`${root}CUSTOMIZATIONS.md`, "utf8");
  const manifests = [...doc.matchAll(/```json\n([\s\S]*?)```/g)].map(m => m[1]).filter(src => src.trimStart().startsWith("{\n  \"engine\""));

  test("has complete example manifests", () => {
    assert.ok(manifests.length >= 3);
  });

  test("leads with the placement rule and covers writing packs with an AI assistant", () => {
    const intro = doc.slice(0, doc.indexOf("## Example 1"));
    assert.match(intro, /Fields defined in JSON never appear automatically/);
    assert.match(doc, /AI assistant/);
  });

  manifests.forEach((src, i) => {
    test(`example manifest ${i + 1} places every field it declares`, () => {
      const manifest = JSON.parse(src) as CustomizationManifest;
      const { edited, read } = fieldPlacement(manifest);
      for (const def of Object.values(manifest.objects ?? {})) {
        for (const field of def?.fields ?? []) assert.ok(edited.has(field.key) && read.has(field.key), field.key);
      }
    });
  });

  manifests.forEach((src, i) => {
    test(`example manifest ${i + 1} validates with 0 errors and 0 warnings`, () => {
      const r = validateCustomizationManifest(JSON.parse(src));
      assert.deepEqual({ errors: r.errors, warnings: r.warnings }, { errors: [], warnings: [] });
    });
  });

  test("catalogs list every screen and table", () => {
    for (const id of [...Object.keys(SCREEN_REGISTRY), ...Object.keys(TABLE_REGISTRY)]) assert.ok(doc.includes(`\`${id}\``), id);
  });
});

describe("packaging", () => {
  const pkg = JSON.parse(readFileSync(`${root}package.json`, "utf8"));

  test("is tree-shakeable and publishes starters as their own entry", () => {
    assert.equal(pkg.sideEffects, false);
    assert.deepEqual(pkg.exports["./starters"], { types: "./dist/starters.d.ts", import: "./dist/starters.js", require: "./dist/starters.cjs" });
    assert.match(readFileSync(`${root}tsup.config.ts`, "utf8"), /starters: "src\/starters.ts"/);
  });

  test("the pastoral-care pack uses yearsSince and the dashboard order only names real sections", () => {
    assert.match(JSON.stringify(getStarterPack("pastoral-care")), /yearsSince\(custom\.baptism_date\)/);
    const order = getStarterPack("batch-deposits")!.screens!.dashboard.sections!.order!;
    for (const id of order) assert.ok(id.startsWith("custom:") || SCREEN_REGISTRY.dashboard.sections.includes(id), id);
  });
});
