# @churchapps/helpers

## 2.18.3

### Patch Changes

- f3f5ff3: Load credentials only for the church selected during sign-in, safely refresh deferred church memberships, and preserve church picker logos and ordering.

## 2.18.2

### Patch Changes

- 243d29a: Trim unused and replaceable dependencies (apphelper drops unused runtime deps @mui/lab, axios, date-fns, flexsearch, jwt-decode, react-dnd-html5-backend, react-google-charts, react-to-print; build scripts no longer use rimraf, npm-run-all2 or copyfiles)

## 2.18.1

### Patch Changes

- 7ee9615: Require Node 24 (`engines.node >=24.0.0`)

## 2.18.0

### Minor Changes

- 9c912dd: Conditional form questions: `QuestionInterface.showIf` (`{ questionId, value }`) shows a question only when an earlier question is answered, or answered with that choice. The form renderer hides questions whose condition is not met, skips them when checking required answers and taking payment, and leaves their answers out of the submission. `QuestionVisibility` exposes the same check. Checkbox questions now reflect the saved answer when they reappear.

## 2.17.0

### Minor Changes

- 0d793de: Funds can carry an optional `description` (`FundInterface.description`). The giving form and fund giving links show it as plain text under the selected fund.

### Patch Changes

- 5cfaeb2: SermonInterface: add `audioUrl`, the sermon's podcast audio file that the Api already returns and the church podcast feed uses as the episode enclosure.

## 2.16.1

### Patch Changes

- a0a763f: DonationInterface: add `memo`, the donor-facing text printed on giving statements and receipts, kept separate from the internal `notes`.

## 2.16.0

### Minor Changes

- d59e15b: Remove the unreleased HymnInterface and HymnVerseInterface; the Hymns feature was dropped.

## 2.15.2

### Patch Changes

- 1a61ed2: Types match what the Api sends: FormSubmissionInterface has submissionDate, revisionDate and revisedBy; QuestionInterface.choices and PersonInterface.formSubmissions are arrays (not one-element tuples); PlanItemInterface and website ElementInterface parentId allow null

## 2.15.1

### Patch Changes

- 3d1ca8e: formatCurrencyWithLocale puts a leading currency sign right against the amount ("$2.00", not "$ 2.00")

## 2.15.0

### Minor Changes

- 91c1b3e: Church currency falls back to the church's "currency" setting when no giving provider exists; PHP added to the Stripe currency list and symbol table; unknown currencies show their ISO code instead of "$"

## 2.14.1

### Patch Changes

- 846b73f: The display name now includes the person's title (name.prefix) when one is entered, e.g. "Rev Michael Carter".

## 2.14.0

### Minor Changes

- 25e8c57: Calendars colour each event by its group. EventHelper.groupColor gives every group a stable colour from a fixed palette, and the curated and group month views use it.

## 2.13.1

### Patch Changes

- 332c7d7: DonationInterface carries enteredBy, the person id the Api stamps on a hand-entered gift.

## 2.13.0

### Minor Changes

- 243be2d: Prevent duplicate password-reset token submissions and add shared Hymns interfaces for consuming apps.

## 2.12.0

### Minor Changes

- ded8314: Login page asks for an authenticator or backup code when the account has two-factor sign-in turned on

## 2.11.2

### Patch Changes

- 3081aa0: Add `dateAdded` to `PersonInterface` and `joinDate` to `GroupMemberInterface`.

## 2.11.1

### Patch Changes

- f7c8d3a: Workflow triggers carry an `allowRepeatAfterClose` flag: with "Only once per person" on, a person can get a new card once their old one on the board is closed.

## 2.11.0

### Minor Changes

- aa906a5: Social Icons element links WhatsApp, and the website Form element shows a form's header photo above its questions.

## 2.10.0

### Minor Changes

- 076df01: Permissions.givingApi.donations.enter for the Api's "Enter Donations" permission (Donations / Enter), and status/closedDate/closedBy on DonationBatchInterface for closed batches.

## 2.9.0

### Minor Changes

- d1c6c53: Permissions.membershipApi.people.viewNames for the Api's "View People Names Only" permission (People / View Names).

## 2.8.0

### Minor Changes

- d8fe745: EventHelper.hasTag matches an event's comma-separated tags against one tag (trimmed, case-insensitive; empty tag matches everything). Calendar element answersSchema gains an optional `tag`.

## 2.7.1

### Patch Changes

- eab2cc6: EventInterface has a photoUrl for the event photo shown on event pages and upcoming-event tiles.

## 2.7.0

### Minor Changes

- dfe5543: `ServiceTimeInterface` gains an optional check-in schedule (`dayOfWeek`, `startTime`, `endTime`, `checkinOpenMinutes`, `checkinCloseMinutes`) and the computed `checkinOpen` flag returned by `GET /attendance/servicetimes`.

## 2.6.0

### Minor Changes

- 2e18c90: DateHelper follows a per-church region (`DateHelper.setLocale("en-GB")`) for prettyDate, prettyDateTime, prettyTime and getShortDate via Intl. Unset or en-US keeps the existing output. Website sermon, podcast and stream dates use the same region.

## 2.5.2

### Patch Changes

- 35baae5: Add optional `positionId` to `PlanItemTimeInterface` so a plan item can override its position per service time.

## 2.5.1

### Patch Changes

- ca212fa: Add optional checkinTime to AttendanceRecordInterface so clients can display the actual check-in instant separately from visitDate.

## 2.5.0

### Minor Changes

- 664e7ef: Add a Podcast website element that renders episodes from an external podcast RSS feed (title, date, description, audio player), separate from the Sermons element.

## 2.4.0

### Minor Changes

- 588d81e: Add `discussionsEnabled` and `announcementsEnabled` to `GroupInterface` (per-group chat feed toggles).

## 2.3.0

### Minor Changes

- 779cf95: Commons: `ContentLicense` adds `CC-BY-NC` and `CC-BY-NC-SA` so the six WorshipCommons catalog licenses (PD, WC, CC-BY, CC-BY-SA, CC-BY-NC, CC-BY-NC-SA) can be stored on assets. Song uploads may now choose `CC-BY` alongside `WC` and `PD`; the NC and SA variants stay harvest-only.

## 2.2.3

### Patch Changes

- b5bb735: Allow passing exchange rates into convertDonation, convertDonationTotals, and convertAmount. Add optional currency on subscriptions.

## 2.2.2

### Patch Changes

- 998eb1a: Add a Podcast link to the Social Icons element

## 2.2.1

### Patch Changes

- c385cb9: Add NGN, GHS, ZAR, KES and XOF currency symbols for Paystack

## 2.2.0

### Minor Changes

- 4e6f9b4: Add the content-commons contract: `CommonsAssetInterface`, `CommonsSubmissionInterface`, `CommonsFileInterface`, `CommonsReportInterface`, `CommonsHistoryEntryInterface`, `CommonsRatingInterface`, the `ASSET_TYPES` registry (song, freeshow/\*, lesson, b1/website-template), `FILE_ROLE_ALIASES`, `fileRole()` and `conventionalFileName()`.

## 2.1.3

### Patch Changes

- ca94ba1: Add optional positionId to PlanItemInterface so order-of-service items can link to a plan position.

## 2.1.2

### Patch Changes

- 2a8dab3: Rebuild weekly RRules from the event start date and match exception dates by calendar day.

## 2.1.1

### Patch Changes

- 4393391: Constrain S3 uploads: the server pins Content-Type and a content-length-range on presigned POSTs and chooses the ACL itself (a client-supplied ACL is ignored). Only allowlisted media types get `public-read`; every other type uploads to a private object rather than being rejected.

## 2.1.0

### Minor Changes

- 719a2ef: Bring-Your-Own-Storage support. `PresignedPostData` gains optional `method`, `headers`, `rawBody`, `chunkSize` and `externalIdField` so storage providers can presign raw-body PUT/POST and chunked-session uploads (Google Drive, Dropbox, OneDrive, S3-compatible), and `IStorageProvider` gains optional `getDownloadUrl` for minting short-lived download links. New `FileHelper.uploadPresignedFile` handles every presign shape client-side (legacy form-POST unchanged, raw-body, chunked) and returns the provider file id; `FileInterface` carries `provider`/`externalId`. `FileUpload` now sends `size`/`mimeType` with postUrl requests (fixes provider presigns), registers the returned `externalId`, and surfaces `storage_quota_exceeded` errors. All changes are additive and backward compatible.

## 2.0.0

### Major Changes

- 289b504: CurrencyHelper now caches exchange rates in memory. Call `initializeExchangeRates()` once at app start; `convertDonation`, `convertDonationTotals`, `convertAmount`, and `convertAmountWithLocale` then read the cached rates and no longer take a `rates` argument (breaking). Also: the localStorage rate cache is keyed per base currency, `convertDonation` gains an optional `withCurrencyLabel` flag, conversions round to 2 decimals, and `convertAmountWithLocale` is now synchronous.

## 1.11.1

### Patch Changes

- 030b4d9: content-providers: remove the hardcoded GoCurriculum OAuth clientSecret from the published bundle; hosts now inject it at startup via the new `setProviderSecret("gocurriculum", secret)` export (FreePlay uses EXPO_PUBLIC_GOCURRICULUM_CLIENT_SECRET, Api uses GOCURRICULUM_CLIENT_SECRET). helpers: UserHelper.selectChurch now propagates context.setUser/setPerson after a church switch, adds a userChurches guard; FileHelper.postPresignedFile drops the duplicate "key" form field (matches the live upload flows; no existing callers). apphelper: delete the 8 shadow-duplicated local helper files and route internal components (GalleryModal, SiteHeader, ChurchList) through @churchapps/helpers — note dist/helpers/\* deep-import paths for those files no longer exist.
- 40aa620: Unify TypeScript to 6.0.3 across the workspace (tsconfig TS6 fixes: apihelper rootDir, ignoreDeprecations in tsup packages, texting node types); add unit test suites to helpers and apihelper via tsx --test; fix lint errors in apphelper calendar/markdown components

## 1.11.0

### Minor Changes

- b89a2c7: Enable full TypeScript strict mode across helpers, apihelper, and apphelper (tech-debt audit item 3). All three packages now extend a shared `tsconfig.base.json` that ships in the helpers package, so consuming apps can opt in via `"extends": "@churchapps/helpers/tsconfig.base.json"`. Fixes are type-level and behavior-preserving; notable declaration changes: `ApiHelper.onRequest`/`onError` are now optional, and several component props/state types widened to `| null` to reflect actual runtime values.

## 1.10.1

### Patch Changes

- 96e5726: Clean up package source for stricter linting and TypeScript builds, including unused import removal, simplified helper comments, and minor internal typing/formatting updates across app helpers, content providers, SDK clients, environment helpers, and texting exports.

## 1.10.0

### Minor Changes

- b663fad: Phase 4 member features: add `EventRsvpInterface` and `EventInterface.rsvpDisabled` (GR-1 event RSVP), `GroupInterface.confidential` (confidential groups), `MessageInterface.reactions` + `MessageReactionSummaryInterface`, and the `"reaction"` socket action on `SocketPayloadAction` (chat reactions realtime protocol).
- b663fad: Add Phase 2 paid-registration interfaces: RegistrationType, RegistrationSelection, RegistrationSelectionChoice, RegistrationPayment, and RegistrationCoupon, plus new fields on RegistrationInterface (totalAmount, amountPaid, couponId, waitlistNotifiedDate, selectionChoices, payments), RegistrationMemberInterface (registrationTypeId), and EventInterface (waitlistEnabled).

## 1.9.2

### Patch Changes

- 8c026c9: Add age/grade fields to membership interfaces: `grade`/`school` on `PersonInterface` and `minAgeMonths`/`maxAgeMonths`/`minGrade`/`maxGrade` on `GroupInterface`.

## 1.9.0

### Minor Changes

- 337a092: Add three church-data website-builder element types (contract + public renderers): `campaignProgress` (fund total vs. goal with animated progress bar, GivingApi), `staffGrid` (public group roster as photo/name/role cards, MembershipApi), and `serviceTimes` (schedule grouped by service with best-effort schema.org Event JSON-LD, AttendanceApi). All fetch in effects (SSR-safe), render nothing on public pages when empty and an editor-only hint when editing. Add two site-wide widget components with parse helpers: `AnnouncementBanner` (sticky dismissible bar with a date window, `parseAnnouncementConfig`) and `Launcher` (Nucleus-style floating action hub, `parseLauncherConfig`).
- 337a092: Add conversational (one-question-at-a-time) form mode. When a form's `displayMode` is `"conversational"`, `FormSubmissionEdit` renders questions one at a time with a progress indicator, Continue/Back navigation, Enter-to-advance, per-step required validation, and reduced-motion-aware transitions, instead of the full stacked form. Standard/absent `displayMode` is unchanged. Adds `displayMode` to `FormInterface` in `@churchapps/helpers`.
- 337a092: Add layout options to the `sermons` website element (`layout`: browse/grid/list/featuredLatest, plus `playlistId`, `itemCount`, `showTitles`, `showDates`) — the empty-answers default stays the legacy playlist browser. Add a shared `SectionDivider` component (SVG shape dividers: wave, waves, slant, curve, triangle, peaks) with a `parseDividerConfig` helper for wiring section top/bottom dividers.
- 337a092: Add six website-builder element types (contract + public renderers): `iconFeature` (icon + heading + text), `gallery` (photo grid/masonry with lightbox), `testimonial` (blockquote with optional auto-rotate), `socialIcons` (follow-link row with brand icons), `countdown` (fixed-date or weekly countdown timer, SSR-safe), and `stats` (count-up number row animated on scroll into view).

## 1.8.4

### Patch Changes

- c49defa: Add pause/resume support for recurring donations, localize the recurrence editor, and extend a few interfaces.

  - New `pauseRecurring` provider capability (Stripe: true; Kingdom Funding and PayPal: false). `RecurringDonations` shows pause/resume buttons and a "Paused" badge for capable providers, calling the new GivingApi `/subscriptions/:id/pause` and `/subscriptions/:id/resume` endpoints, with new `donation.recurring.*` locale strings in all 28 languages.
  - `RRuleEditor` labels and aria text are now localized under `eventCalendar.recurring.*` (previously hard-coded English), and the never/count/until option handling uses `undefined` instead of `null as any`.
  - `FormSubmissionEdit` passes the saved submission to `updatedFunction` (parameter is optional, so existing callers are unaffected).
  - `@churchapps/helpers`: optional `FundInterface.visible` and `GroupInterface.archived` fields.

## 1.8.2

### Patch Changes

- 99f0fa9: Remove the unused `prayerRequest` member from the `SocketPayloadAction` union — a leftover of the removed live-stream "Request Prayer" chat feature. Nothing emitted or handled it, so there is no runtime impact.

## 1.8.1

### Patch Changes

- 39e47d3: Image craft + responsive image performance for the website builder.

  apphelper:

  - New pluggable image-optimizer seam (`setImageOptimizer` / `responsiveImgProps` / `optimizedBackgroundImage`). Default is identity, so non-Next hosts (the Vite editor) render plain `<img>` unchanged; B1App registers a Next.js `getImageProps`-backed optimizer to emit `srcset`/`sizes` and WebP/AVIF backgrounds.
  - Content images (`image`, `card`, `textWithPhoto`, `logo`) now route their `src` through the seam; `logo` also gains the missing `loading="lazy" decoding="async"`.
  - `BoxElement` image backgrounds get optimized loading, a `focalPoint` (`background-position`), and an opt-in tint overlay (`.boxBG:before`, driven by `--overlay-color` / `--overlay-opacity`, default off).

  helpers:

  - Documented the new `box` answer keys (`focalPoint`, `overlayColor`, `backgroundOpacity`) in `ElementTypes`.

## 1.8.0

### Minor Changes

- e24f75b: Add pledge campaign interfaces (CampaignInterface, PledgeInterface, PledgeStatus, PledgeProgressRowInterface, CampaignProgressInterface, MyPledgeInterface) for the GivingApi pledge campaigns feature.
- e24f75b: Add attendanceReminders flag to GroupInterface (per-group leader attendance-reminder emails, roadmap 3.6).

## 1.7.1

### Patch Changes

- 5e77858: Website builder element fixes.

  - apphelper: the Groups Browser element's "show search" / "show category" toggles now honor the string `"false"` the editor has always stored, instead of only the never-stored boolean — the toggles were previously inert.
  - apphelper: map element coerces `mapZoom` to a number before passing it to Google Maps (string values threw `setZoom: not a number`).
  - helpers: card element's default `titleAlignment` is now `center`, matching the renderer's long-standing fallback for cards saved without an explicit value.

## 1.7.0

### Minor Changes

- e8cb38b: Website builder element-type contract and renderer registry.

  - helpers: new `ElementTypes` catalog (canonical answers schemas, defaults, categories, and schemaVersion for all element types) and `validateElementAnswers()` for type-level server/client validation of answersJSON.
  - apphelper: new `ElementRegistry` (`registerElementRenderer`/`getElementRenderer`) replacing the hardcoded switch in `Element.tsx`; apps can override or add element renderers without forking the dispatch. Unknown element types now show a visible notice in edit mode instead of rendering an empty div.
  - apphelper: content images (`image`, `card`, `textWithPhoto` elements) now render with `loading="lazy"` and `decoding="async"`.

## 1.6.1

### Patch Changes

- 50cd16c: ApiHelper is properly typed as ApiHelperClass again — the singleton accessor's missing return annotation made the published declaration `ApiHelper: any`, which broke contextual typing of response callbacks in consumers.

## 1.6.0

### Minor Changes

- afebf7e: Canonical `FileUpload` component in apphelper and `FileInterface` in helpers, replacing the per-app copies that had drifted across B1Admin, B1App, B1Mobile, and LessonsApp.
