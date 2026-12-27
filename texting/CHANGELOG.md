# @churchapps/texting

## 0.7.0

### Minor Changes

- e8906ff: Add WhatsApp as a bring-your-own texting provider (Meta Cloud API with approved message templates), including registering the number with Meta.

## 0.6.1

### Patch Changes

- e0f526c: Requests to Twilio, Clearstream, Nalo and Text In Church give up after a time limit instead of waiting forever.

## 0.6.0

### Minor Changes

- 1bf77b0: Add Twilio as a bring-your-own texting provider (Account SID, Auth Token, From Number or Messaging Service SID).

## 0.5.0

### Minor Changes

- 2e24f34: Add Nalo Solutions (Ghana) SMS provider

## 0.4.0

### Minor Changes

- ef7025e: TextInChurch: implement addSubscriber via POST contact.php (lookup-first so existing contacts are never duplicated), and normalize phones to TIC's documented 10-digit format for lookups

## 0.3.1

### Patch Changes

- 191a850: TextInChurch: surface lookup HTTP errors instead of reporting "no contact found", and match contacts across phone formats (as stored, digits-only, with/without leading 1)

## 0.3.0

### Minor Changes

- 33943af: Add MinistryStuff provider: flat-rate credit texting via MinistryStuffApi (X-Service-Key server-to-server auth, /sms/send, /sms/sendBulk, /check/credits with insufficient_credits surfaced per recipient); add tsx --test suite to the package

### Patch Changes

- 40aa620: Unify TypeScript to 6.0.3 across the workspace (tsconfig TS6 fixes: apihelper rootDir, ignoreDeprecations in tsup packages, texting node types); add unit test suites to helpers and apihelper via tsx --test; fix lint errors in apphelper calendar/markdown components

## 0.2.2

### Patch Changes

- 96e5726: Clean up package source for stricter linting and TypeScript builds, including unused import removal, simplified helper comments, and minor internal typing/formatting updates across app helpers, content providers, SDK clients, environment helpers, and texting exports.

## 0.2.1

### Patch Changes

- afebf7e: The exported `VERSION` constant is now injected from package.json at build time instead of being hardcoded (it had drifted several releases behind).
