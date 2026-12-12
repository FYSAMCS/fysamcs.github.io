# Campus Desk review

Local evaluation against the 45-page FYSAMCS audit. The application baseline is 9a711f5. The branch starts at 798e79e to include the official frontend skill. The last application changes are at 64d960c. No migration, library update, production write, merge or deployment is part of this change.

## Change map

Each row identifies the corresponding pairs in the separate evidence archive. Compare matching filenames under `before/` and `review/`. For the exact files use `git show --stat <commit>`.

| Stage                           | Change and principal files                                                                         | Views and checks                                                                               |
| ------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| T01 · 74d0e48                   | Baseline and controls in DEVELOPMENT_PROGRESS.md                                                   | 120 views plus six legacy frames per build                                                     |
| T02 · c79a44a                   | app/_layout, app-shell, routes and theme-picker                                                    | guest, guest-zh, history, skip and localized browser title                                     |
| T03 · d565f8a                   | screen-frame, workspace.css, sign-in                                                               | guest, register and recover, shared operator line and compact phone layout                     |
| T04 · 87a2ace                   | field-problem, ui, register, recover and sign-in                                                   | local validation, email paste, resume without another password, no auth calls on invalid input |
| T05 · 550d4f5                   | features/home/actions and tests/home-actions                                                       | stress, task 21, exclude closed or unrelated work before clipping                              |
| T06 · db554d0                   | features/home/today and tabs/index                                                                 | home, staff, pending, suspended, stress, all/big/mine/specific group, Back and preview caps    |
| T07 · de97342                   | work-navigation, app-shell and resources                                                           | resources, more, direct URLs, compact menu, favorites and file access                          |
| T08 · bea6f59                   | announcements, events, calendar, groups, members and attendance                                    | matching list views, scoped day and notice navigation, check-in, exemption and refresh         |
| T09 · 3378801                   | more, settings, administration and editors                                                         | review, more, settings, decision focus, batch review and pagination                            |
| T10 · 886f09f                   | tokens, ui-styles, motion and layouts                                                              | light/dark, motion preferences, press feedback, widths and keyboard                            |
| T11 · 667287f and subsequent QA | calendar labels, account icon, web link names, compact navigation, focus colors and browser checks | final re-capture, axe, zoom, route and rollback evidence                                       |

## Test boundaries

- Node 24.22.3 with the project lockfile and local Pages exports. Use the preview environment in `.github/workflows/ci.yml`. Default flags plus a separate `EXPO_PUBLIC_HOME_V2=1` pair for ClubOverview. No secrets, real accounts or hosted database changes.
- Chromium used synthetic HTTP identity and an isolated PGlite fixture. Browser clock set to 2030-10-01 in Asia/Kuala_Lumpur. PGlite uses its own time, so relative attendance and due labels vary between builds. Staff captures exercise the role presentation. The DB tests separately verify attendance exemptions and authorization.
- Paired 320, 360, 390, 768, 1024, 1440 and 1920 widths at height 844 plus 844 × 390 landscape. English and Simplified Chinese entry, both themes. Additional journeys at 360 and 1440. No document overflow across 120 final frames. Six supplemental legacy views use 390 and 1024. Screenshots capture the viewport, not entire scroll regions.
- Chromium at 200% zoom, keyboard focus and both locales. Local axe-core 4.14.1 scans on 84 rendered states using WCAG 2 A/AA, 2.1 A/AA and 2.2 AA tags reported zero violations after corrections. This does not establish complete accessibility conformance.
- Firefox 159 and WebKit 27.2 desktop smoke tested locale changes, registration resume, recovery entry, sign-in, refresh, exact download bytes, check-in and sign-out. The full phone journey and static rollback ran at 667287f. Desktop and affected home states were repeated after the loading refinements.
- Root and /MicroHub subpath journeys, including 26 guest destinations, 21 signed-in cases, revoked permissions, session persistence, password recovery and account switching. The subpath run used the preceding iteration at 320, 390, 768 and 1280 in both themes. The root rollback exercise swapped the local static files to 9a711f5 on the same origin. The retired receipt link stripped old parameters, continued to Resources and preserved the history seeded only in the isolated database. Allowed file bytes matched, outsider denied.
- `npm run check` passed, including 123 Jest tests, five web tests and 48 isolated DB tests. Expo built Android and iOS bundles. After refining the browser tests, lint and formatting were rechecked on the touched scripts.

## Outstanding release checks

1. School owner to verify the bilingual operator line and sign off the proposed wording. The current implementation assumes the single society in the product matrix.
2. Product and QA to verify real Android/iOS keyboards, rotation, large text, native links, NVDA/Firefox, VoiceOver/Safari, live email delivery and the full set of editor failure and unsaved-exit flows. Automated evidence only covers the paths above.
3. Backend owner to consider a scoped earliest-personal-task endpoint if a global ordering guarantee is needed. The authorized board returns 20 items plus one lookahead, ordered by descending due date. Today sorts eligible work in that response. The paginated board remains the complete source.
4. No production Web Vitals or successful hosted workflow claim. Obtain approval before merge or deployment. After approval check the exact commit, Pages assets, direct links and sign-in from a fresh session. Keep 9a711f5 available for rollback.

## Lab comparison

The evidence archive includes individual samples. Run `VISUAL_PAGES_BASE_PATH='' CHROMIUM_PATH=/path/to/chromium node scripts/performance-browser.cjs BASE CANDIDATE register` for an account page. The last argument can also be `sign-in` or `recover`. Use separate local root exports. Five cold contexts per version, then a warm reload per context, with build order alternated. Chromium, 390 × 844, reduced motion, 4× CPU slowdown, 150 ms latency, 200,000 B/s down and 93,750 B/s up. Gzip with static asset caching. Local machine contention varied. Home uses the same observers with a synthetic persisted member, one task, no active attendance and isolated 150 ms data responses. These results cannot predict real-user percentiles.

Each pair shows baseline → candidate medians. Account tests compare 9a711f5 against 667287f. Home compares 9a711f5 against 64d960c.

| Route              | Cache | FCP (ms)    | LCP (ms)    | Layout shift    | JS transfer (bytes) | Long tasks |
| ------------------ | ----- | ----------- | ----------- | --------------- | ------------------- | ---------- |
| Sign in            | cold  | 916 → 920   | 916 → 920   | 0.0000 → 0.0000 | 482750 → 486982     | 6 → 6      |
| Sign in            | warm  | 492 → 528   | 492 → 528   | 0.0000 → 0.0000 | 0 → 0               | 5 → 4      |
| Register           | cold  | 804 → 860   | 804 → 860   | 0.0000 → 0.0000 | 483335 → 487439     | 6 → 4      |
| Register           | warm  | 328 → 400   | 328 → 400   | 0.0000 → 0.0000 | 0 → 0               | 5 → 3      |
| Register repeat    | cold  | 436 → 504   | 436 → 504   | 0.0000 → 0.0000 | 483335 → 487439     | 3 → 3      |
| Register repeat    | warm  | 284 → 316   | 284 → 316   | 0.0000 → 0.0000 | 0 → 0               | 2 → 2      |
| Register quiet run | cold  | 416 → 404   | 416 → 404   | 0.0000 → 0.0000 | 483335 → 487439     | 3 → 2      |
| Register quiet run | warm  | 260 → 284   | 260 → 284   | 0.0000 → 0.0000 | 0 → 0               | 1 → 2      |
| Recover            | cold  | 3524 → 3668 | 3524 → 3668 | 0.0000 → 0.0000 | 483831 → 487872     | 3 → 3      |
| Recover            | warm  | 612 → 632   | 612 → 632   | 0.0000 → 0.0000 | 0 → 0               | 1 → 1      |
| Home               | cold  | 3352 → 3372 | 4024 → 4188 | 0.2198 → 0.0025 | 487156 → 492159     | 4 → 4      |
| Home               | warm  | 508 → 488   | 612 → 920   | 0.2198 → 0.0025 | 0 → 0               | 3 → 1      |

### Investigation of changes above 10%

- Registration warm paint initially rose 328 → 400 ms. The repeat rose 284 → 316 ms and the quiet run rose 260 → 284 ms. The new workspace stylesheet cost 819 transferred bytes cold, requested alongside the existing stylesheet. Both were served from cache on warm reload. The repeat cold increase did not recur in the quiet run. Warm long tasks varied between one and five. The quiet run increased from one to two. Keep monitoring on representative hardware.
- Initial Home measurements showed shifts as the 61 px header appeared and data regions changed height. The final layout reserves the header during restoration and reduces duplicate loading blocks. Median shift is now 0.0025. Trace inspection identified the old greeting as the largest element and the new task due line as the largest element after data resolves. Warm LCP is 308 ms later. The task was visible by the warm readiness sample at 1256 ms versus 1377 ms for baseline. Client-side calendar work dropped from two event requests to one. Preserve the task and authorization gate. Recheck with school devices before release.
- The recovery screen waits for the JavaScript bundle. Cold lab LCP exceeded 2.5 s on both builds. The field thresholds for LCP, INP and CLS remain unverified. No production latency or backend attribution is inferred.
