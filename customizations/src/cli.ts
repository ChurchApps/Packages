import { readFileSync } from "node:fs";
import { summarizeManifestImpact, validateCustomizationManifest } from "./validate";
import type { CustomizationManifest, ValidationIssue } from "./types";

declare const __PACKAGE_VERSION__: string | undefined;
const VERSION = typeof __PACKAGE_VERSION__ !== "undefined" ? __PACKAGE_VERSION__ : "dev";

const USAGE = `churchapps-customizations ${VERSION}

Usage:
  churchapps-customizations validate <file.json> [more.json ...] [--json] [--strict]

  --json     Print the full result as JSON
  --strict   Exit non-zero on warnings as well as errors
`;

const line = (i: ValidationIssue) => `  ${i.severity === "error" ? "✖" : "⚠"} ${i.path}: ${i.message}`;

function validateFile(file: string, asJson: boolean, strict: boolean): boolean {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    const message = `Can't read ${file}: ${(e as Error).message}`;
    if (asJson) console.log(JSON.stringify({ file, valid: false, errors: [{ path: "manifest", message, severity: "error" }], warnings: [] }, null, 2));
    else console.error(`✖ ${message}`);
    return false;
  }
  const result = validateCustomizationManifest(data);
  const ok = result.valid && (!strict || result.warnings.length === 0);
  if (asJson) {
    const impact = result.valid ? summarizeManifestImpact(data as CustomizationManifest) : undefined;
    console.log(JSON.stringify({ file, ...result, impact }, null, 2));
    return ok;
  }
  console.log(`${ok ? "✔" : "✖"} ${file}: ${result.errors.length} error(s), ${result.warnings.length} warning(s)`);
  for (const i of [...result.errors, ...result.warnings]) console.log(line(i));
  if (result.valid) for (const l of summarizeManifestImpact(data as CustomizationManifest).summaryLines) console.log(`  • ${l}`);
  return ok;
}

export function main(argv: string[]): number {
  const args = argv.filter(a => !a.startsWith("--"));
  const flags = new Set(argv.filter(a => a.startsWith("--")));
  if (flags.has("--version")) {
    console.log(VERSION);
    return 0;
  }
  if (args[0] !== "validate" || args.length < 2 || flags.has("--help")) {
    console.log(USAGE);
    return args[0] === "validate" || flags.has("--help") ? (flags.has("--help") ? 0 : 2) : 2;
  }
  let ok = true;
  for (const file of args.slice(1)) ok = validateFile(file, flags.has("--json"), flags.has("--strict")) && ok;
  return ok ? 0 : 1;
}

process.exitCode = main(process.argv.slice(2));
