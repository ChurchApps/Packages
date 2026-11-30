/**
 * Generates schema/customization.v1.schema.json (JSON Schema draft 2020-12) from the registries, so editors and AI
 * tools get the same catalogs the validator enforces. Run `yarn schema` after changing registry.ts; the test suite
 * fails if the committed schema is stale. The schema checks shape only; validateCustomizationManifest also checks
 * expressions, URLs, hosts, field references and cross-references.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSchema } from "./schema-source";

const out = fileURLToPath(new URL("../schema/customization.v1.schema.json", import.meta.url));
writeFileSync(out, JSON.stringify(buildSchema(), null, 2) + "\n");
console.log(`Wrote ${out}`);
