# @churchapps/customizations

The engine behind B1Admin's **Settings → Customizations**. A church describes its customizations in one JSON manifest (a "pack"): custom fields on any ChurchApps object, blocks in named slots on B1Admin screens, section and field overrides, and table columns. Both the Api and B1Admin use this package to validate, merge and evaluate those manifests.

The package has zero runtime dependencies and is browser-safe (the CLI is a separate Node-only entry). It never uses `eval` or `new Function`.

```bash
npm install @churchapps/customizations
```

```ts
import { validateCustomizationManifest, mergeCustomizationManifests, resolveScreen, resolveTable, evalExprSafe, fillUrlTemplate, isSafeActionUrl } from "@churchapps/customizations";

const result = validateCustomizationManifest(json); // { valid, errors: [{ path, message }], warnings }
const merged = mergeCustomizationManifests(enabledPacks);
const screen = resolveScreen(merged, "person.overview");
const table = resolveTable(merged, "funds.list");

const scope = { person, custom, user, church };
if (evalExprSafe(block.showIf ?? "true", scope)) {
  const url = fillUrlTemplate(block.url, scope);      // every {expr} is URL-encoded
  if (isSafeActionUrl(url, merged.allowedHosts).safe) window.open(url, "_blank", "noopener,noreferrer");
}
```

- **[CUSTOMIZATIONS.md](./CUSTOMIZATIONS.md)**: the manual authoring guide (linked from B1Admin's Settings → Customizations), with complete example packs and catalogs of every object, screen, slot, table, widget, input, action, icon and function. Fields a pack defines never appear automatically; the pack places each one. You can also give this file to an AI assistant to write a pack.
- **`CUSTOMIZATIONS_GUIDE`**: the rules and catalogs as one compact string.
- **`STARTER_PACKS`**: `background-checks`, `accounting-gl-codes`, `small-group-details`, `pastoral-care`, `kids-medical`, `guest-follow-up`, `volunteer-onboarding`, `membership-leadership`, `giving-statements`, `batch-deposits`, `service-plan-production` and `task-event-tracking`. Also exported from `@churchapps/customizations/starters`, so an app can load them only in a lazily loaded editor; the package is `"sideEffects": false`.
- **`schema/customization.v1.schema.json`**: JSON Schema (draft 2020-12) for editor autocompletion.
- **CLI**: `npx churchapps-customizations validate pack.json [--strict] [--json]`.

## Development

```bash
yarn build        # tsup → dist (ESM + CJS + .d.ts, plus dist/cli.cjs)
yarn test         # node:test via tsx
yarn lint:check
yarn schema       # regenerate the JSON Schema after editing src/registry.ts
```
