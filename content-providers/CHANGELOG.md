# @churchapps/content-providers

## 0.18.4

### Patch Changes

- 832d9d9: Add an unlisted Brite provider manifest (a copy of Awana with Brite branding). It is not in index.json, so it is not loaded by default.

## 0.18.3

### Patch Changes

- 4bf1a88: The hosted provider index moves to https://admin.freeplay.church/providers/v1/index.json (GitHub Pages was never published)

## 0.18.2

### Patch Changes

- a3aaa08: Awana signs in as a public Keycloak client, so no client secret is sent

## 0.18.1

### Patch Changes

- f3b1425: Fix B1.Church passthrough for customized Lessons.church sections, mixed-provider plans, playlist-only custom providers, and legacy venue plans

## 0.18.0

### Minor Changes

- de32768: All providers (including B1.Church and FreeShow) are now pure JSON config manifests run by fixed shared code (`ManifestProvider`, `OAuthHelper`, `DeviceFlowHelper`, `FormLoginHelper`, `TokenHelper`, `NetworkDiscoveryHelper`, `PlanHelper`, and the shared transformation library), dynamically bundled from `src/manifests/index.json` (with `awana.json` kept available in `src/manifests/providers/` to enable in the index when ready). Adds offline-first launch sync (`syncProviders`, `hydrateCachedProviders`, `clearProviderCache`, `createMemoryStorage`, `onProvidersChanged`, `DEFAULT_MANIFEST_INDEX_URL`) with ETag and SHA-256 incremental updates so new providers appear automatically without republishing apps while continuing to work offline. Also adds `fetchProviderConfig`, `loadProviderFromUrl`, `registerProviderFromConfig`, `unregisterProvider`, `loadProviderIndex`, `setMdnsScanner`, `resolveMdnsServices`, declarative `networkDiscovery`, `form_login`, JSON token exchange, per-instance manifest `state`, structured manifest `functions`, inline/remote `datasets`, `yarn export:manifests`, and `CUSTOM_PROVIDERS.md`.

## 0.17.0

### Minor Changes

- e07ef27: Add the Awana (Brite) provider: device-flow sign-in, courses → units → lessons, media as the playlist and documents as downloads. Defaults to Awana's dev environment; call `setEnvironment("staging" | "prod")` once those endpoints are live.

### Patch Changes

- c30c061: Rename the GO! Curriculum provider to match the partner's branding.

## 0.16.1

### Patch Changes

- 54f7a0f: Go Curriculum: age groups now open only for members whose memberships include them. A Preschool-only member no longer sees Elementary at the root, by path, or in getCatalog (which returns an empty catalog for that group), and a login with no recognized membership sees nothing.

## 0.16.0

### Minor Changes

- 25ef909: Go Curriculum: playlist items tagged with `tiers` only show for users whose /oauth/me `active_memberships` include a matching tier for that age group. Untagged items stay open to every signed-in user.
  Memberships are matched by Go's MemberPress product id (Preschool/Elementary Basic and Premium, Basic and Premium Bundles, Platinum, plus Topher Time Plus → preschool videoPlus and JTS Plus → elementary videoPlus), with the "GROUP [TIER]" title as the fallback for unknown ids.

## 0.15.2

### Patch Changes

- 145de08: Switch the Dropbox provider to the new Dropbox app key.

## 0.15.1

### Patch Changes

- e540b53: Update the GO! Curriculum logo

## 0.15.0

### Minor Changes

- 3650653: Go Curriculum: lesson instructions now carry the Large Group leader guide (sections and say/do/play/note actions), and each collection gets a "Small Group Guides" folder with the Small Group guide for every lesson.

## 0.14.0

### Minor Changes

- 8ce66d7: Go Curriculum: feed URLs are no longer in the package. Server hosts pass them with `setProviderSecret("gocurriculumFeeds", json)`; device hosts call `GoCurriculumProvider.setCatalogLoader` to fetch through their server, which serves `getCatalog`.

## 0.13.1

### Patch Changes

- 80fa803: GoCurriculum: drop the bundled data.json fallback; the catalog now comes only from Go's hosted feeds, and a failed fetch retries on the next request instead of waiting an hour.

## 0.13.0

### Minor Changes

- a5e31c6: Add OneDrive content provider (Microsoft Graph, OAuth PKCE)

## 0.12.0

### Minor Changes

- 4f2cf2e: FreeShow provider talks to real FreeShow machines over the REST API (projects, shows, local images via get_thumbnail) and exports `freeShowServicesToInstances` to turn `_freeshow._udp` mDNS results into connectable machines; the mock show and `MOCK_FREESHOW_INSTANCE` are removed.
- 55b6f5c: Go Curriculum browses Elementary and Preschool feeds from Go's live Dropbox exports; paths gain an age-group segment.

## 0.11.0

### Minor Changes

- Add a FreeShow content provider that discovers LAN instances (mockable) and plays a mocked announcements show as a looping playlist

## 0.10.0

### Minor Changes

- 6049db2: Add `downloads` to `Instructions` (new `ContentDownload` interface) so providers can supply printable/leader files alongside the playlist. Lessons.church maps venue feed download bundles (skipping playlist media) and Go Curriculum maps lesson resources. Adds `FeedDownloadInterface`/`FeedVenueInterface.downloads` and an `isPlaylistMedia` util.

## 0.9.4

### Patch Changes

- 76eeee2: Refresh tokens with a proportional expiry buffer and single-flight so short-lived JWTs and concurrent refreshes don't drop the session.

## 0.9.3

### Patch Changes

- ed08fe9: Preserve planTypeId across token refresh so FreePlay pairing survives weekly OAuth expiry.

## 0.9.2

### Patch Changes

- 6518399: List Google Drive audio files and extension-matched media (e.g. octet-stream .mp4 uploads) when browsing plans content, and add "audio" as a media type (ChurchAppsSupport #944).
- fb9920b: Fix Google Drive browsing returning an empty list: the file query no longer combines `includeItemsFromAllDrives` with a `root` parent lookup, which Google rejected, and failed API requests now log the response body (ChurchAppsSupport #944).
- 7ff86a8: Fix SignPresenter playlists showing no media: playlist contents now come from the documented `/v2/playlists/:id` player endpoint, mapping image, video, stream, and media-file web slides to playable files (with message thumbnail, slide seconds, and loop), instead of `/content/playlists/:id/messages`, which only covers templates 1 and 3 and usually returned empty urls. The content-messages endpoint remains as a fallback, now also accepting a message's thumbnail or image when the url is empty.

## 0.9.1

### Patch Changes

- 1ed7b84: Fill in the Google Drive OAuth client id (was shipped empty in 0.9.0 pending creation of the Google Cloud client).

## 0.9.0

### Minor Changes

- bf5094b: content-providers: add Google Drive provider (#944). New `GoogleDriveProvider` alongside Dropbox in the service-order picker: OAuth PKCE against accounts.google.com with `access_type=offline&prompt=consent` so a refresh_token is issued, token exchange/refresh through oauth2.googleapis.com via the generic `OAuthHelper`/`TokenHelper` (Google requires a client_secret even for PKCE — injected server-side via `setProviderSecret("googledrive", ...)`), and browse/playlist/instructions over the Drive v3 files API with shared-drive support. Paths are Drive folder ids; media is filtered by mimeType; leaf folders are detected with a single batched `in parents` query. Note: the OAuth `clientId` ships empty pending creation of the Google Cloud client — fill it before consuming this release.

## 0.8.0

### Minor Changes

- 6b080bb: Pass the approver's plan-type binding through the OAuth device flow. When the B1Admin approval page binds a screen to a plan type, the token endpoint returns `plan_type_id`; `DeviceFlowHelper.pollDeviceFlowToken` now surfaces it as `planTypeId` on the success result so TV apps can enable their "Today's Plan" view immediately after connecting.

### Patch Changes

- 14638b6: content-providers: two Lessons.church playback/labeling fixes. `collectFilesFromNode` now only emits leaf nodes (itemType `"file"` or childless), so B1 plan lessons no longer play each video/slide 2-4 times on FreePlay — the same `downloadUrl` legitimately appears on section, action, and file levels of the plan tree (#963). `convertAddOnToFile` falls back to the fetched add-on detail for `title` and `thumbnail`, so add-ons resolved by bare id (`getPlaylist`, `getInstructions`, `getAddOnFiles`) keep their real name instead of showing "Action" (#974).

  apphelper: registering a new church no longer re-enables the Save button while church selection is still in flight — the button stays disabled until navigation, closing the window where a second click created a duplicate church (#957). `LoginPage.selectChurch` now awaits `continueLoginProcess`, and `SelectChurchRegister`'s `selectChurch` prop accepts an async handler.

## 0.7.3

### Patch Changes

- 1f8fbca: Fix B1Church plan browsing showing "No content available" in timezones behind UTC. The plan-type folder filtered plans with `new Date(serviceDate)`, which parses the date-only serviceDate as UTC midnight and shifts it to the previous local day — dropping yesterday's plan (e.g. Sunday's service when browsing on Monday) even though the filter's one-day grace period was meant to keep it. Plans are now filtered by comparing calendar-date strings, which is timezone-independent.

## 0.7.2

### Patch Changes

- 289b504: Dropbox provider now sorts folder contents by name numeric-aware, so lesson media with 01/02/03-style prefixes list and import in order ("2 Song" before "10 Closer") instead of Dropbox's arbitrary order.
- 3888a0a: GoCurriculum provider now fetches its catalog from Go's hosted data.json (Dropbox) at runtime with a 1-hour cache, so catalog updates appear without republishing the package. The bundled data.json remains as the fallback when the fetch fails.

## 0.7.1

### Patch Changes

- GoCurriculum: ship the real pilot catalog in data.json — GO! Elementary Lessons, 6 lessons (11.2–12.5) with Dropbox-hosted playlists (fixed a stray apostrophe in Go's export that broke JSON parsing). Verified in-app on FreePlay: QR OAuth login, catalog browse, and streaming.

## 0.7.0

### Minor Changes

- 86645c1: GoCurriculum: data.json now uses Go Curriculum's own catalog export format verbatim (`catalog`/`thumbnail`/`playlist` with `duration`, file ids slugified from filenames) instead of the hand-rolled `collections`/`files` schema — new exports from Go drop in unmodified. Lesson `resources` (PDF/docx leader material) are carried in the data but not surfaced.
- 030b4d9: content-providers: remove the hardcoded GoCurriculum OAuth clientSecret from the published bundle; hosts now inject it at startup via the new `setProviderSecret("gocurriculum", secret)` export (FreePlay uses EXPO_PUBLIC_GOCURRICULUM_CLIENT_SECRET, Api uses GOCURRICULUM_CLIENT_SECRET). helpers: UserHelper.selectChurch now propagates context.setUser/setPerson after a church switch, adds a userChurches guard; FileHelper.postPresignedFile drops the duplicate "key" form field (matches the live upload flows; no existing callers). apphelper: delete the 8 shadow-duplicated local helper files and route internal components (GalleryModal, SiteHeader, ChurchList) through @churchapps/helpers — note dist/helpers/\* deep-import paths for those files no longer exist.

### Patch Changes

- 40aa620: Unify TypeScript to 6.0.3 across the workspace (tsconfig TS6 fixes: apihelper rootDir, ignoreDeprecations in tsup packages, texting node types); add unit test suites to helpers and apihelper via tsx --test; fix lint errors in apphelper calendar/markdown components

## 0.6.1

### Patch Changes

- 970f04f: Fix `B1ChurchProvider.getCurrentPlan` for external-provider daily lessons (e.g. Dropbox). It resolved the plan's content by calling the inner provider directly with `null` auth, so any provider needing a token (Dropbox, etc.) returned no instructions and the current plan came back `null` — the lesson never appeared in FreePlay regardless of its scheduled date. It now resolves external content through the server-side `providerProxy` (which holds the church's provider token), passing the caller's auth through, mirroring the `browse`/`getInstructions` paths.

## 0.6.0

### Minor Changes

- 0bf1f64: Standardize the PKCE auth surface so consumers never need provider-specific classes.

  Added:

  - `IProvider.buildAuthUrlFromChallenge?(codeChallenge, redirectUri, state)` — the pre-computed-challenge variant for environments without Web Crypto (React Native). Previously this existed only on `DropboxProvider`, forcing FreePlay to cast every OAuth provider to `DropboxProvider`. Now implemented by all four oauth_pkce providers (dropbox, signpresenter, b1church, aplay), with `OAuthHelper.buildAuthUrlFromChallenge()` as the shared generic builder. A test asserts `buildAuthUrl(verifier)` and `buildAuthUrlFromChallenge(challenge)` produce identical URLs for every oauth_pkce provider.
  - APlay now implements the full PKCE method set (`generateCodeVerifier` / `buildAuthUrl` / `buildAuthUrlFromChallenge` / `exchangeCodeForTokens`). It declared `authTypes: ["oauth_pkce"]` but had no auth methods at all — linking it would have crashed any consumer.
  - B1Church now implements `generateCodeVerifier` (was missing despite declaring oauth_pkce).
  - A registry-wide conformance test: every declared authType and capability must have its matching methods implemented (oauth_pkce → the 4 PKCE methods, device_flow → initiate/poll, form_login → performLogin, playlist/instructions/mediaLicensing → their getters).

  Changed (breaking):

  - `B1ChurchProvider.exchangeCodeForTokensWithPKCE(code, redirectUri, codeVerifier)` is renamed to the standard `IProvider.exchangeCodeForTokens(code, codeVerifier, redirectUri)` (note the interface argument order). Only the package playground called the old name.
  - `PlanningCenterProvider.authTypes` is now `[]` (was `["oauth_pkce"]`). It has no client-side auth flow — no PKCE methods and an empty clientId — so declaring oauth_pkce made consumers offer a connect flow that could never work. `requiresAuth` stays `true`; tokens must be supplied externally.

### Patch Changes

- 2deab25: B1Church plan playback fixes for provider (Dropbox) content:

  - getPlaylist: resolve provider items placed at the top level of the service order (previously only children of sections were scanned, so plans made of bare Dropbox items returned no content).
  - Skip the lessons.church venue-feed fetch when the plan's content belongs to another provider, removing a failing request on every playlist load.
  - Media-type classification: trust an instruction item's declared mediaType, and fall back to sniffing the label (original filename) — extension-less URLs like Dropbox temporary links were classified as images, so videos rendered in the image pipeline and failed with "Video failed to load". Applied in instructionsToPlaylist and the paired-plan file collector (which previously omitted fileType entirely).

## 0.5.1

### Patch Changes

- 96e5726: Clean up package source for stricter linting and TypeScript builds, including unused import removal, simplified helper comments, and minor internal typing/formatting updates across app helpers, content providers, SDK clients, environment helpers, and texting exports.

## 0.5.0

### Minor Changes

- df16287: Simplify the provider implementations around shared reusable functions (~900 lines removed, no behavior change except one capability-flag fix).

  Added:

  - `BaseProvider` abstract class (exported): identity metadata declarations, a protected `apiRequest()` fetch wrapper, and a config-driven `supportsDeviceFlow()`. All 11 built-in providers now extend it. Auth-flow methods (`initiateDeviceFlow`, `buildAuthUrl`, ...) deliberately stay on the individual providers because consumers feature-detect them with `"method" in provider`.
  - `filesToInstructions()` / `fileToActionItem()` in utils (internal): the section → play-action → file Instructions tree that was hand-built near-identically in eight providers (aPlay, cbn, dropbox, bibleProject, jesusFilm, lifeChurch, signPresenter, and planningCenter's dead copy) is now one function. Instruction file items now consistently carry `mediaType` (and real `seconds` where the provider knows them) — previously only some providers included these.
  - `toAuthData()` (exported): the OAuth token-response → `ContentProviderAuthData` mapping that was copy-pasted in seven places (OAuthHelper, TokenHelper, DeviceFlowHelper, B1ChurchAuth ×3, DropboxProvider).
  - Re-exported `OAuthHelper` and `DeviceFlowHelper` from the package root. 0.4.0 removed them as unused, but FreePlay drives device flow via `new DeviceFlowHelper()` + `provider.config`, so upgrading FreePlay past 0.3.x would have broken its import.

  Changed:

  - `ContentProviderConfig.endpoints` is now optional and deprecated. The endpoints map was pure ceremony — used only inside the package, and every single access needed a cast (`config.endpoints.foo as (id: string) => string`). URL templates now live inline in each provider.
  - Providers resolve each path once: `browse` (at leaf), `getPlaylist`, and `getInstructions` share a single private resolve step instead of re-fetching/re-walking the same path three times (bibleProject went from ~100 lines of duplicated tree-building to ~20).
  - PlanningCenter capabilities now report `playlist: false, instructions: false`. It never implemented either method — the old flags made UIs offer options that silently returned nothing.
  - B1Church: token assembly and PKCE challenge generation now use the shared helpers; the B1ChurchApi fetch functions all route through its `authFetch`.
  - Byte-identical outputs verified for bibleproject / highvoltagekids / lifechurch / lessonschurch across browse/getPlaylist/getInstructions/getCurrentPlan at every depth (only diff: the additive `mediaType`/`thumbnail` fields noted above).

  Removed (dead code, nothing outside the package referenced any of it):

  - `PlanningCenterConverters` (~90% was leftovers of the removed `getPresentations` contract; `formatDate` moved into the provider).
  - lessonsChurch `convertVenueToPlan` / `convertAddOnCategoryToPlan`; b1Church `sectionToFolder`, `planItemToPresentation`, `venueFeedToDefaultPlanItems`, `processVenueInstructionItem`, `fetchArrangementKey`, `fetchVenuePlanItems`, and its duplicate `getEmbedUrl`/`generateCodeChallenge`/itemType normalization (now imported from the shared/lessonsChurch versions).
  - README doc rot: the custom-provider example referenced a `ContentProvider` base class that never existed; it now documents `BaseProvider`.

  Known follow-up (not addressed here): Api/APINew's `ProviderProxyController` still calls `provider.getPresentations()` / `getExpandedInstructions()`, which only exist in the 0.3.x package it is pinned to. When Api upgrades, that controller needs updating; B1Church's proxy-side `"getPresentations"` request is kept because the deployed 0.3.1 server still serves it.

## 0.4.1

### Patch Changes

- 0132787: Fix the dev playground (`npm run dev`) showing no providers after the 0.4.0 slim-down. Two load-time crashes aborted the playground's module graph before any provider rendered:

  - `VERSION` referenced the bare `__PACKAGE_VERSION__` token, which Vite's `define` only substitutes during `vite build` — `vite:define` is a no-op for client modules in dev, so the unresolved identifier threw a `ReferenceError` on load. Guarded with `typeof` so it degrades to `"dev"` (the tsup build still injects the real version).
  - The playground imported `OAuthHelper`/`DeviceFlowHelper` from the package root, but 0.4.0 dropped them from the public barrel; under native-ESM dev the missing named export is a hard `SyntaxError`. The playground now deep-imports them from `src/helpers`.

  No published API change — the fixes are confined to dev tooling and the `VERSION` constant is unchanged for consumers.

## 0.4.0

### Minor Changes

- ddd001f: Slim down the content-providers surface to what the apps actually use.

  Breaking:

  - Removed `FormatResolver` and the `FormatConverters` namespace (plus the `ResolvedFormatMeta` and `FormatResolverOptions` types). No shipping consumer used them — apps call `provider.getPlaylist()` / `provider.getInstructions()` directly. The cross-format derivation that `FormatResolver` provided lives on only in the dev playground.
  - Removed the unused `presentations` field from `ProviderCapabilities` and retired the never-implemented "presentations" format (dead `getPresentations` stubs, `convertFilesToPresentations`). Capabilities are now `browse` / `playlist` / `instructions` / `mediaLicensing`.

  Added:

  - Export `LifeChurchProvider` from the package root (it was registered but not exported).

  Internal (no API change):

  - `instructionsToPlaylist` moved into `utils` (it's a general converter, used by B1Church and the playground).
  - B1Church device-flow now delegates to the shared `DeviceFlowHelper` instead of a duplicate copy.
  - Provider registration is a single list instead of constructing and registering each provider twice.

- 39e47d3: Trim the content-providers utility surface to what consumers actually use.

  Breaking:

  - Removed the duration-estimation module (`estimateDuration`, `estimateImageDuration`, `estimateTextDuration`, `countWords`, `DEFAULT_DURATION_CONFIG`, `DurationEstimationConfig`). The never-used text-estimation code is gone; image duration is now a single internal `IMAGE_DURATION_SECONDS = 15` constant.
  - Removed the path helpers `buildPath`, `appendToPath`, and `generatePath` — no consumer or internal caller used them.
  - Stopped exporting internal-only utilities from the package root: `detectMediaType`, `isMediaFile`, `createFolder`, `createFile`, `parsePath`, `getSegment`, and the `OAuthHelper` / `DeviceFlowHelper` / `ApiHelper` classes. They're still used internally — just no longer part of the public API. `TokenHelper` and `navigateToPath` remain exported.

## 0.3.1

### Patch Changes

- afebf7e: The exported `VERSION` constant is now injected from package.json at build time instead of being hardcoded (it had drifted several releases behind).
