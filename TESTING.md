# English Flow testing

## iPhone 17 Pro Max and interrupted touch (2026-11-30)

The published HTML must include one viewport declaration with viewport-fit=cover, including on a cache-controlled reload. The shared phone check runs at 440 × 956 portrait and 956 × 440 landscape with DPR 3, touch and simulated safe area insets. It checks the weekly dashboard, exact word lookup and return on a reduced-height viewport, and coordinate taps on landscape word rating, sentence recall, and playback. Tap targets must be at least 44 pixels and hit-test inside the usable viewport. The default browser suite and the official production PWA check run both Chromium and WebKit. This covers emulated geometry and touch, not physical hardware or iOS speech output.

Use real DOM selection and synthetic touch sequences to check that selection and a second finger outside the card cannot turn it. A plain single-finger swipe must still work. Damaged v1 import tests reject incompatible sentence ranges, missing saved cards or ratings, and inconsistent quiz feedback before the replacement dialog. Existing exported backups and restorable legacy positions still pass.

## Restoring interrupted lessons (2026-11-22)

Import a v1 backup whose cards are [1, 1, 2, 3], rated for ID 1, and currently showing ID 2. Confirm the real file restore, check ID 2 is still on screen, mark it difficult, and reload on ID 3 with both ratings intact. Run the word and sentence versions in Chromium and WebKit against the build and the published site. Unit cases also cover legacy patterns, duplicate quiz slots, saved drafts, feedback, and repeated normalization.

Reveal a long recall answer at 320 × 568 CSS pixels and 200% text size. Use a DOM Range and hit testing to verify its first English character is on screen. Replaying the answer or closing a dialog must not undo the learner’s manual scrolling.

From free study and legacy test results, retry the missed words. With automatic NGSL speech enabled, verify the first attempt starts while the result button is still in the document, then complete exactly three utterances without rating the card. Check disabled automatic speech and scene practice stay silent. These are speech API observations, not device audio tests.

In an isolated worker-controlled Chromium profile, simulate a retained preflight cache entry from an older worker, go offline and reopen the saved update URL in a new document. Check the installed application and current lesson both load. Ordinary URLs, online probes and other applications keep their previous behavior.

## Search without losing a paused course (2026-11-22)

Pause a sentence lesson after a rating, open a search result from a different length, and bookmark it. The local and live Chromium/WebKit checks compare the original session, preferences and rotation before lookup and after resuming. Bilingual checks finish and explicitly rate the lookup; recall checks reload mid-lookup and verify the original Chinese prompt returns without its English answer. A standalone lookup can still be restored when there was no other course. The offline verifier also checks a cached lookup and recovery of the original lesson in a different document, with two sentence packs unavailable.

Exercise fast transitions with a controlled clock: the first rating in a new lookup, retry, or resumed course must count immediately. In the same course a second tap at 349 ms must be ignored and a tap at 350 ms must count. Cover both words and sentences.

An exact normalized English word must be the first result even when many higher-frequency words contain it; all other matches retain their order. The local and live browser checks open the first result for full-width HI and return to the same search. For a punctuation-only sentence query, verify that neither unrelated sentence rows nor a missing-pack warning appear. A real keyword and the saved and needs-work lists still search across all lengths.

## Backup calendar, ambiguous ratings and vocabulary in context (2026-11-22)

The backup export tests fix the clock on opposite sides of New Year in Shanghai and Los Angeles. Inspect the actual shared File or browser download: its name follows the local learning day while the v1 JSON retains the original UTC instant and all 19 fields. Import tests distinguish contradictory ratings for two spellings of the same numeric card ID from compatible older representations. Use disposable profiles only.

The vocabulary checks open separate, excuse and graduate through search and inspect the actual rendered cards. The offline verifier revisits all three in a new document with a controlling worker and no network. The live PWA verifier also checks lookup and an actual Shanghai-time download. Browser clock control and simulated speech do not verify device audio or a physical phone's share sheet.

The workflow reports npm installation, system packages and browser downloads separately. Each setup step has its own limit and prints its output as it runs. If a runner stops during installation, report which step stopped; do not treat unexecuted browser assertions as a passing or failing product test.

## Backup file reads and navigation (2026-11-18)

`browser-backup-navigation.mjs` uses the real file input with a controlled delay or failure in `File.text()` in new local Chromium/WebKit profiles. Leaving Record Settings invalidates the read immediately: an old successful read cannot interrupt a new word lesson, returning permits a new file selection immediately, and an old failure cannot clear its status or replace its confirmation. Cancellation keeps all 19 stored fields intact.

A native storage event from a second tab rating a word also invalidates the old read. The sync dialog can immediately export the first tab's valid v1 backup or load the winning records. The test checks a real browser download, the old read completing after export without hiding its status, and the winning records after reload. The backup parser, explicit restore confirmation, and storage transaction are unchanged. `BROWSER_ENGINES=chromium` runs the new suite locally when WebKit dependencies are unavailable; the default still covers both engines. File latency/failure is injected and this is not a physical iPhone file-picker or sharing test.

## Large sentence histories and accurate pagination (2026-11-17)

`sentence-large-history.test.mjs` runs the actual sentence-filter callback over all 3,000 display-corrected sentences. It protects global English/Chinese/full-width searches, source order, overlapping and duplicate saved/needs-work IDs, incomplete packs, empty histories and ordinary band/scene selection without mutating records. Display fixtures use the production loaders and validators with canonical local responses; browser tests still load the actual built packs.

`browser-large-history.mjs`, included in the full browser command, checks 3,000 saved or needs-work IDs, global search with a different selected practice range, unchanged preferences/history, and 31/60/61-result pagination through actual clicks. The last load-more button states the number actually remaining, and the displayed-result count is a polite status announcement. Both Chromium and WebKit run by default; timings are not pass/fail gates.

For a diagnostic computation benchmark, save the baseline page source separately (`git show BASELINE:app/page.tsx > /tmp/english-flow-before.tsx`) and run `BASELINE_PAGE=/tmp/english-flow-before.tsx node scripts/benchmark-sentence-browser.mjs`. This compares the actual filtering and setup-count code, including Set construction, on the same display-corrected data with alternating warm samples. It is not end-to-end loading, physical-device or real-user performance evidence, and it deliberately has no flaky CI timing threshold. Filtering uses indexed membership while preserving the same records and result order.

## Fixed browser runner platform

The two CI jobs use Ubuntu 24.04 with the existing Node 22.13.0 and Playwright 1.56.1. The moving `ubuntu-latest` image advanced to Ubuntu 26.04 and caused Playwright browser dependency installation to fail before any browser scenario could run. Pinning the supported OS retains the locked application dependencies, browser versions and every test; it does not skip unsupported engines or weaken assertions.

## Backup course relationships and readable controls (2026-11-05)

`browser-backup-relationships.mjs` exports actual version-1 backups in disposable Chromium/WebKit profiles and imports files with out-of-range course positions, ratings from another course, or an out-of-range quiz position through the real file input. It requires refusal before the restore confirmation, exact retention of all 19 saved record fields and unchanged Home progress. The original exported file must still reach confirmation and cancel without changing records. Unit regressions retain optional old fields, expired courses, duplicate legacy IDs, final cards and final quiz feedback. Damaged files are deliberate fixtures, not observed corruption of user records.

`browser-polish.mjs` uses DOM Range and direct hit testing at 320 CSS pixels with ordinary and 200% root font size to ensure the sentence slow-play label fits its button and does not overlap bookmarking. Actual slow-play taps retain exact learning records; recall keeps English hidden and playback disabled before reveal. The same suite checks the Home entries, distinct word/sentence accents, large-text record tools and reset cancellation. Speech is instrumented and larger text is emulated; physical audio and device accessibility settings remain separate acceptance.

Both scripts are included in `npm run test:browser` with Chromium and WebKit by default. `BROWSER_ENGINES=chromium` can run only these two additions for local diagnosis; CI does not set it and still runs both engines. All older browser scenarios remain in the standard command. Native speech failure notices now describe a recovery action in the attempted language while the diagnostic section retains the underlying code.

## Offline reopening and recovery after storage access changes

`scripts/verify-live-offline.mjs` runs against the built local production site in the browser CI job, then against the actual Render commit after a main-branch deployment. Each scenario uses a new disposable Chromium profile and checks both the full HTML identity and a loaded client module containing the expected full commit. With the actual worker activated, it switches the context fully offline, closes the original page and opens new root and index documents. Navigation must come from the Service Worker; saved word/sentence courses, an additional offline rating and subsequent online reopening must preserve the exact learning records.

Worker readiness requires a bounded, genuinely awaited `navigator.serviceWorker.ready` promise and a synchronous controller-state predicate. An async `waitForFunction` predicate returns a truthy Promise before its Boolean result is available, so it cannot establish readiness. Document and executing-worker identity assertions still run after the real controller is activated. The existing smoke offline case also awaits actual registration activation and an activated controller before disconnecting.

Separate disposable scenarios remove one cached core pack, request an uncached sentence band and model a previous content revision using real validated cached responses. They require clear errors, recovery in the same document, no replacement of paused courses, no promotion of old fallback data to the current revision, and byte-for-byte retention of the other revision. Pack eviction and the previous revision are injected fixtures; current-worker navigation and native Cache Storage are real browser operations. Speech is instrumented only to permit text and record acceptance. These checks do not verify physical sound, a physical installed PWA cold start or WebKit offline cold navigation.

`tests/storage-external-update-runtime.test.mjs` executes the actual page storage-event effect, including a localStorage getter that starts refusing access after hydration. `scripts/browser-storage-read.mjs` additionally creates a real second page that rates a word and emits native storage events while the first page's getter is blocked. The first page must stop saving, expose synchronization and storage warnings without uncaught errors, retain all 19 in-memory backup fields, and leave the winning page's records untouched. Unrelated keys and identifiable sessionStorage events remain ignored.

The word layout checks cover all combinations of speech, cache and network notices at 200% root text size, ordinary text, narrow portrait and short landscape, plus sentence bilingual/recall cards. `scripts/verify-live-notices.mjs` repeats the shared twelve scenarios in Chromium and WebKit against the actual Render release with full served/client identities. Speech and cache errors are injected, and layout contexts block Service Workers for isolation; the separate live offline verifier uses the actual worker. Multiple notices use the same scrollable document flow as storage warnings so the text, close controls and actions remain reachable. Single notices and ordinary immersive cards retain their existing placement. This is emulated large text and viewport acceptance, not a claim of a physical device or browser pinch-zoom test.

`tests/content-context-regressions.test.mjs` checks the actual word/sentence display loaders for example-context pronunciation, translation direction/time endpoints and the approved whole-sentence scenes. `scripts/browser-content-context.mjs` runs in production CI: Chromium and WebKit inspect the seven word cards, start actual food/shopping courses, and resume isolated 45-day-old bilingual/recall shopping snapshots by their unchanged IDs after the display categories change. Full snapshots, ratings and preferences survive exit, start and reload; recall answers and English playback stay hidden until reveal. Canonical source packages, answer targets, IDs and author attribution remain protected; these tests do not establish that the entire vocabulary and sentence library has been manually reviewed.

The production browser job runs the offline and content additions before the complete standard browser suite for early failure feedback. All existing suites and assertions still run. Sentence coordinate checks scroll normally before locating controls only when multiple notices use static document flow; ordinary immersive cards retain the original first-viewport requirements.

## Comprehensive edge-case audit

Within the standard browser command, maintenance, learning-boundary and speech scenarios run first for early failure feedback. Every existing browser suite still runs once; no check is skipped or duplicated.

`browser-learning-boundaries.mjs` uses isolated records with all 2,809 word IDs or a complete 1,000-item sentence band. It checks continuous snapshots older than 30 days, final-card corrections and completion, wrapping to unrated cards, difficult-only retry and pause/resume, recall answer protection, final review/bookmark undo, and legacy final-exam retries. Keyboard repetition checks distinguish a held key from separate intentional activations.

`lookup-return-focus-runtime.test.mjs` executes the actual navigation effect. The shared `lookup-return-checks.mjs` browser scenarios use visible return controls and delay the return frame, covering normal focus restoration, newly entered input, real wheel scrolling and cancellation by later navigation. A user's later action takes precedence over an old return callback, with unchanged learning records. This frame scheduling is simulated and does not verify a physical iPhone keyboard.

The content-loader multiversion runtime scenarios model independent old/new pages sharing origin Cache Storage, using the real loader and response snapshots. Delayed old writes, an old page recreating an evicted cache, and delayed corrupt reads must never delete another page's newly saved valid content. Only the current revision is written; invalid cached responses are ignored and can be replaced by validated network content. Content fingerprints have no release ordering, so page-level cleanup no longer deletes other revisions. Unchanged content fingerprints reuse the same namespace across code releases; changed fingerprints retain their separate caches until browser eviction.

Speech API exception regressions explicitly inject constructor and cancellation failures. Diagnostics keep the attempted language and failure status, and a failed native stop does not claim that the engine is idle. Normal three-repeat and three-English/one-Chinese behavior remains separately covered; these scenarios do not verify physical sound.

Actual-worker lifecycle regressions interleave one release's activation with the next release's installation, then check offline navigation. Activation cleanup leaves another worker's staging namespace intact. A missing stage refuses cleanup/claim; promotion copies resources before publishing the document, so a copy failure cannot expose a partial new shell. Failure preserves the previous complete shell and an existing same-revision document. The build-artifact and real browser offline-shell checks remain part of full CI.

The backup action regression injects persistent write refusal that also blocks rollback. It verifies that every original in-memory record remains exportable in a valid 19-field version-1 rescue backup, and that even dismissing a warning cannot permit a version reload to lose those records. A platform that refuses rollback cannot guarantee atomic disk restoration; the failed-restore message explicitly directs the user to export the retained page records first.

Legacy-cache recovery additionally isolates stalled namespace enumeration, a stalled newer revision and a stalled versioned candidate from other valid offline copies. All revision/candidate reads share the original two-second budget; old-shell lookup starts independently. A validated available fallback remains usable without network requests, promotion or cache deletion. Healthy immediate reads retain the existing most-recent-created-revision preference; under differing disk delays, a faster valid compatible fallback can win.

The formal-site maintenance verifier repeats the shared delayed lookup-return and native held-key checks in fresh profiles, checking the served and executing release identity. The learning-only browser fixtures remain restricted to local origins. Native mouse-wheel scenarios use the same 390×650 viewport and touch capability with mobile emulation disabled: Playwright mobile WebKit cannot dispatch mouse wheels. All other live maintenance scenarios retain mobile emulation. These wheel cases still require actual native scrolling, preserved focus/viewport/list position and unchanged records; no injected scrolling or skipped assertions are used.

## Third-perspective daily-use audit

Sentence lookups now carry an optional session kind, so the normal start button can distinguish a looked-up sentence from a paused course. Existing untagged snapshots retain their previous resume behavior, including single-item legacy practice. Behavior regressions cover the normal start after lookup, explicit resume, reload and backup compatibility, with unchanged storage keys and format version.

The live sentence verifier repeats lookup, reload and normal start in fresh production profiles, checks the full served/client release identity and requires a continuous course after lookup. These profiles contain no user's existing records.

The unit/type/lint and browser CI jobs run independently so each reports failures without waiting for the other. Both jobs must succeed for the full release validation to pass; the existing target-commit Render checks remain in the main-branch job.

The new-learner review empty state describes rating individual words, matching the existing immediate review scheduling in continuous practice. The existing review availability regression retains its coverage of empty, future-due and resumed queues.

Voice-check alternate playback uses the language shown in its diagnostic, including after returning Home and remounting the settings screen. Native Chinese sample failures retain their language in the global warning. Runtime checks and real-button Chromium/WebKit scenarios cover completed, stopped and failed samples, alternate voice selection and unchanged learning records. Speech callbacks remain simulated; these checks do not verify physical audio.

Offline-shell resource installation includes the response body within the existing network deadline. Actual-worker tests use stalled readable streams for application resources and verify that installation rejects while the previous complete shell remains available. Ordinary runtime responses keep their existing streaming/cache behavior; the simulated stream faults do not replace installed-iPhone cold-start acceptance.

## Explicit update completeness and canceled voice checks

Explicit update preflight requires one matching full build identity and a runnable same-origin application entry. `version-utils.test.mjs` covers malformed identity and script forms; `browser-version.mjs` rejects matching but incomplete future HTML, retains a real paused word position and all saved records, and accepts a retry using the actual built shell. Future releases and response faults are explicitly simulated.

Stopping or closing a voice check clears waiting, playing and recovery diagnostics while preserving completed/error feedback and language/voice metadata. `speech-recovery-runtime.test.mjs` checks canceled callbacks, recovery and unavailable alternate samples; `speech-recovery-checks.mjs` uses visible controls to close/reopen, stop/remount and retry. Its speech engine is injected: these checks do not verify physical iPhone or headphone sound.

Run the repository's locked dependencies and standard checks:

```sh
npm ci
npm test
npm run typecheck
npm run lint
npm run build:render
```

## Browser regression checks

The validation workflow builds the existing app and tests it in real headless Chromium and WebKit engines, with isolated synthetic local learning records. No user records or production storage are accessed. The browser runner refuses non-local test origins.

The browser tools are deliberately installed outside the application's dependency graph. To run the same suite on a development machine:

```sh
npm install --prefix /tmp/english-flow-browser --no-save --package-lock=false playwright@1.56.1 axe-core@4.10.3
node /tmp/english-flow-browser/node_modules/playwright/cli.js install chromium webkit
RENDER_EXTERNAL_URL=http://127.0.0.1:4173 npm run build:render
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist/client
```

In another terminal:

```sh
PLAYWRIGHT_MODULE=/tmp/english-flow-browser/node_modules/playwright/index.mjs AXE_SOURCE=/tmp/english-flow-browser/node_modules/axe-core/axe.min.js npm run test:browser
```

The suite exercises the three main tabs and the review/record subpages at 320, 375, 390, 480 and 1280 CSS pixels; word and legacy quiz resume; sentence speaking and legacy pattern substitution; valid and damaged backups (including retained reading history); review undo; blocked storage; stale-window protection; and synthetic single-/multi-finger gestures. No browser check counts simulated audio as a successful physical speaker test. Screenshots on failure go to the temporary `english-flow-evidence` folder (override with `BROWSER_EVIDENCE_DIR`).

### Coverage limits

Full offline document reload is verified in Chromium with an activated Service Worker and a newly created document. WebKit verifies already-loaded content while offline, not offline reload: Playwright's WebKit offline-navigation simulation reports an internal browser error and its Service Worker automation is not supported like Chromium (https://playwright.dev/docs/service-workers). A physical iPhone/Safari installed-PWA cold start, OS voice playback, sharing sheet, pinch zoom and keyboard remain manual acceptance checks. Passing a headless WebKit test is not a claim of physical iPhone verification.

No storage keys, learning IDs or backup format were changed by the touch/layout maintenance. Regression tests continue to exercise existing backups and save/restore paths.

## Partial network and cache faults

The browser command also runs `scripts/browser-network.mjs` in Chromium and WebKit. These isolated local-only scenarios hold unrelated sentence requests open and verify that already loaded search results remain usable, the selected loaded pack can start and resume, each newly returned pack appears before slower packs finish, and unfinished empty searches do not falsely claim no matches. Service Workers are blocked only in these request-interception tests; the existing offline-shell suite remains separate and unchanged.

Cache fault tests isolate failures in enumeration, opening a cache, reading one key and cleaning damaged JSON. Offline recovery must continue to other valid copies, while online learning remains usable if all cache storage fails. No learning records, IDs, backup keys or dependency versions are changed.

The standard validation job now also runs an explicit TypeScript check (`npm run typecheck`) without emitting files or relying on the production bundler to detect type errors.


## Failed requests and in-page recovery

`test:browser` also runs `scripts/browser-recovery.mjs` in Chromium and WebKit. Local request interception rejects missing sentence packs and verifies that search, favorites and reinforcement lists do not claim definitive absence; partial result counts disclose their coverage; retry preserves the document, query and learning records; and already loaded practice still resumes after reload. Complete genuinely empty searches and returning to a loaded selection remain covered. Recovery controls are checked at 320 CSS pixels. The full-document reload action remains available for cached dynamic-import failures. These tests use synthetic records, never the production site's storage. No learning identifiers, local-storage keys, backup format or locked dependency versions change.


## Core-content recovery and accessibility

The browser command injects a transient failure into one NGSL data pack in Chromium and WebKit. It verifies that the loading screen can retry inside the same document, preserve local records, reuse the packs already cached successfully and still retain full-page reload as a fallback. The suite also checks reduced-motion behavior and runs axe-core WCAG A/AA rules on the three main screens and two review/record subpages after their lazy content is ready. Critical or serious violations fail CI. The audit dependency remains isolated from the application dependency graph and does not change the lock file or production bundle.


## Daily-use stability and stalled storage

`test:browser` also runs `scripts/browser-daily.mjs` in isolated Chromium and WebKit contexts. Scenarios cover legacy IME confirmation (`keyCode: 229`), repeated Enter, a separate intentional submit/advance, stalled cache reads/writes, 36 consecutive tab switches with delayed content, a complete ten-word learning/exam session with a paused draft and wrong-word-only retry, and a backup round-trip containing 2,000 word records and a year of study days.

The cache-stall runtime tests bound current-cache lookup, legacy lookup, offline write and old-copy cleanup separately. Successful ordinary writes remain awaited; a stalled write allows validated content for the current visit with an unconfirmed-offline-save warning. A housekeeping timeout never reports a saved pack as lost. Cache deadlines touch only public learning content, not localStorage records, backup formats or learning IDs. An older copy remains fallback-only.

`tests/sw-cache-stall-runtime.test.mjs` separately exercises the actual Service Worker fetch handler with stalled cache open, match, enumeration and write callbacks. Runtime reads and writes have independent two-second limits; a healthy network response remains usable, late completions do not repeat downloads, and late rejections remain handled. Once the network response is obtained, its network timer no longer aborts the stream while an optional cache write waits. Complete staged-shell installation and activation requirements remain unchanged. These VM callback scenarios simulate disk stalls; they do not claim that a real Safari disk fault or installed iPhone was reproduced.

IME and held-key cases inject browser keyboard events; they do not claim that a physical iPhone or OS input method was exercised. The new request/storage tests block Service Workers for isolation; the separate existing real-worker offline checks still run. Production dependency versions and Render configuration remain unchanged.


## NGSL automatic example playback

NGSL grouped word cards (10 or 20 words, free study or study-plus-quiz) now play the full example three times on entry and actual card changes. First playback starts in the click/touch handler for iOS speech activation; the commit effect avoids canceling that queue. Each complete utterance's end event starts the next, not a duration estimate. Quiz, scene groups and single-word lookups do not auto-play. A visit-local toggle and an explicit three-repeat replay are available without adding storage keys or modifying backup formats. Restored pages without user activation wait for input. All existing manual audio, navigation, hidden-page and pagehide cancellation applies to pending repetitions.

`tests/speech-repeat-runtime.test.mjs` checks queue length, full text, cancellation, stale events, startup errors and ordinary speech compatibility. `scripts/browser-autoplay.mjs` exercises first-card activation, next/previous/rated cards, manual interruption, toggling, modal/quiz/navigation exits, visibility and restoration in Chromium and WebKit. Browser speech is instrumented to inspect exact utterances and callbacks, not to pretend that physical speakers or Bluetooth audio have been tested. Existing browser suites continue to run. The separate one-earbud clipping report remains outside this change.


## Installed-user NGSL autoplay and release identity

### Lost speech queues and unavailable system voices

`tests/speech-recovery-runtime.test.mjs` and `scripts/speech-recovery-checks.mjs` explicitly simulate a late native cancel removing freshly queued speech, delayed start callbacks, an unavailable selected voice, and offline/network-dependent voice selection. The browser checks are part of `test:browser` through `browser-autoplay.mjs`, and of the Render live checks through `verify-live-sentences.mjs`. Both Chromium and WebKit use fresh disposable profiles and actual button clicks; the live checks also verify the served full commit identity.

An already empty native queue is not canceled before starting. The first speak remains synchronous in the input handler. An unstarted utterance whose native queue disappeared, whose selected voice failed, or whose eight-second startup deadline expired gets at most one recovery. Healthy preparation before that deadline and actually started/paused queues are never restarted. WebKit can report `speaking=true` before its platform's start callback, so this flag does not suppress the deadline recovery. A stalled native queue is canceled before its replacement, and late callbacks cannot skip a repetition. An unavailable selected voice is excluded for this visit. Apple browsers initially let the platform resolve en-US/zh-CN; a failed or stalled route can try the other route once, and a confirmed start retains that route for this visit only. Only completed utterances advance the three English/one Mandarin sequence. Exit, hidden-page cancellation and stale callbacks cancel recovery as well as the original queue. Permission errors still surface rather than triggering automatic retries. No storage, data IDs, voice-wakeup audio, dependency or deployment settings change.

The late-cancel fault corresponds to a documented WebKit issue (https://webkit.org/blog/18325/webkit-features-for-safari-27-0/). Injecting it does not claim reproduction on the user's OS version. Speech faults and voice callbacks are simulated, not physical iPhone/speaker/headset acceptance.

The additional startup cases model WebKit's actual distinction between `speaking()` and native `didStartSpeaking`, documented in https://github.com/WebKit/WebKit/blob/main/Source/WebCore/Modules/speech/SpeechSynthesis.cpp. Apple platform voice-by-language resolution is implemented in https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/cocoa/PlatformSpeechSynthesizerCocoa.mm. These sources establish the code paths; they do not identify the user's device failure without its native feedback.

Home → Record/settings → the folded Speech check exposes English/Mandarin sample buttons, actual requested/start/end/error feedback, and an explicit alternative voice route. A start/end callback is labeled as the system's report, never as proof of audible sound. Trying voices does not mark learning activity or change any stored record; closing the disclosure, stopping or navigating away cancels playback. The browser checks use real buttons and isolated mocked native voices in both rendering engines, including a permission error, a queue stuck with `speaking=true`, unchanged snapshots, and subsequent word/sentence card playback. Native iPhone sound, device output routing and installed voice health remain manual acceptance. This entrance allows a learner to report the actual failing stage instead of an undifferentiated warning.

The running bundle and its HTML carry the same full build commit, independently of fetched build-info.json. NGSL auto-example controls show a short release ID; their final placement is below the primary actions (see mobile word-card layout below). Ten-word legacy saved groups lacking the optional kind field are covered, as are synchronous first-input resumes from Home and the learning navigation tab. Existing end-event-based three-repeat playback, manual interruption and quiz exclusion remain in force.

A version notice checks uncached server metadata on visible startup and periodically/on return to the app. It does not replace an already-open document automatically or force a waiting worker to control old pages. Updates require explicit action from Progress, successful read-only comparison of all in-memory learning records with persisted data, and a matching fresh HTML commit. Failed/offline/stale probes and unsaved/concurrent records keep the current document. Learning IDs, local storage keys, backup format and locked dependencies are unchanged.

Browser version checks cover current/new/failed probes, unchanged running documents, active learning, concurrent storage and stale HTML preflight in Chromium and WebKit. A separate migration audit builds the actual pre-autoplay release, installs its real Chromium Service Worker, publishes the repaired build at the same local origin, reproduces a waiting worker with the old UI, then verifies explicit same-origin reload preserves the ten-word session and supports exactly three complete example utterances. Speech callbacks are instrumented; this is not physical iPhone or Bluetooth audio acceptance.


## Actual static-host manifest delivery

The production .webmanifest was observed with binary/octet-stream, which the old shell installer rejected even though all HTTP checks passed. The worker repairs that header only for the exact same-origin application manifest after parsing and validating its app identity, scope, launch path and icon origins. HTML, malformed JSON, wrong app manifests, scripts and styles are not relaxed. Unit coverage reproduces the original binary-header failure and verifies install/activation and invalid-content preservation.

The production verifier now also opens fresh, isolated Chromium and WebKit contexts against the real served files, waits for actual Service Worker activation/control, verifies the cached manifest, and checks first/next/known/difficult NGSL actions with exactly three full example utterances. No existing browser storage is accessed. Speech is instrumented and is not a physical iPhone/headset listening test. Local rehearsal serves .webmanifest with the exact observed production MIME instead of the development server's favorable MIME. A still-open legacy chatgpt.site install is a different origin and cannot be upgraded by changing this Render repository.


## Mobile word-card layout: learning before audio settings

Autoplay, replay, help and the release label follow the word card and both primary action rows in DOM order. On portrait-sized mobile viewports the two action rows share one bottom-sticky toolbar above the existing navigation and safe area. The toolbar remains in document flow, without hiding or truncating the example or locking page scrolling. Short landscape viewports and desktop retain normal flow. Only word-card layout and spacing change; the speech handlers, recording rules, IDs, backups, dependency lockfile and deployment settings are unchanged.

`browser-word-layout.mjs` uses Chromium and WebKit at 320x568, 375x667, 390x650, 390x844 and 430x932, plus large-text/simulated-safe-area and desktop/landscape cases. It verifies actual button rectangles and hit targets before direct coordinate taps (no Playwright auto-scroll), repeated card changes with three complete instrumented utterances, footer access, long text, and no horizontal overflow. The reported viewport tests do not claim physical iPhone listening verification.


## Top-of-page group starts

The word, daily-sentence and core-pattern setup each render exactly one start button immediately after the page header, before the options and content preview/browser. The reactive selection summary sits below the button and is connected with aria-describedby. All three setup buttons use a scoped normal-flow override, retaining their selection, loading, same-settings resume and replacement-confirmation guards. No storage, learning ID, backup or dependency changes.

`scripts/browser-setup-start.mjs` verifies first-screen position and actual coordinate taps (no locator auto-scroll), all three modules at small/standard/large phone sizes, browser-height constraints, larger text and desktop. It also verifies saved word choices, sentence mode/length/count, pending sentence-pack disablement/recovery, pattern scenes and the existing paused-session replacement confirmations. Local synthetic records only. Main production verification additionally measures the top starts against the real Render page and starts sentence/pattern groups in isolated profiles. The tests do not claim physical iPhone or audio-device acceptance.


## Sentence daily listening and same-session resumption

Returning from sentence cards to unchanged setup and pressing Start resumes the saved IDs, ratings and position without a discard dialog or new practice rotation. Deliberate replacement of a progressed session still requires confirmation; an untouched first card does not. A separate new-group action remains explicit. Storage keys, snapshot formats, English word playback and the currency-converter files are unchanged.

Bilingual sentence cards show their Chinese translation directly. Every actual card transition starts three full English utterances and one Mandarin utterance, in order, using the shared cancellation token and end callbacks. Chinese gets zh-CN and a matching voice or the platform language default, never the English voice. Speaking-first mode still hides the English answer and never auto-reads it. Settings are visit-local and below navigation/rating controls. Native speech is instrumented in tests, not a claim of physical iPhone/headset listening.

## Daily-use maintenance across modules

`browser-maintenance.mjs` checks reading position when leaving and returning to the same article during a visit, intentional top-of-page navigation for a new or reopened article, and reading-list focus. This position is visit-local; reload still restores the existing article record without adding a storage key or changing backups.

Sentence favorites, reinforcement lists and nonempty full-library searches span all loaded bands and scenes without changing the next practice group's choices. Empty searches return to the selected practice range. Runtime and isolated Chromium/WebKit checks cover preference persistence, single-card return, search and starting the original group.

Word groups with a visited later card retain their position when exit confirmation is canceled; an untouched first card can still exit directly. `browser-word-layout.mjs` and `browser-sentence-daily.mjs` check direct coordinate taps with speech, cache and offline notices, including large text and safe-area layouts. Notice positioning follows the actual sticky toolbar bounds during scrolling for both word and sentence cards. Accessibility checks now include active cards, recalled answers, quiz feedback/results and confirmation dialogs in addition to the three main screens and two review/record subpages.

Reset stores zero practice rotation in the same rollback-protected transaction as clearing progress. The version regression checks that a completed reset passes the saved-record guard while still rejecting stale update HTML. Its new-version response is simulated; it is not a claim that the test deployed a release.

The live PWA verifier also calls `verify-live-maintenance.mjs` against the official Render site. Fresh disposable profiles verify full HTML/client commit identity and the repaired sentence, word-exit, reading, notice and reset interactions. The future-version/stale-HTML safety check and speech error are explicitly simulated; the current site identity and UI actions are real. Physical audio and real-worker installation retain their separate acceptance boundaries.

## Storage reads, pattern continuity and result navigation

Startup reads all existing learning-storage keys before applying defaults, normalization or save effects. If access to localStorage or any read throws, the app keeps the loading/recovery screen and leaves all original values untouched. Retry rereads the same records in the same document; genuinely missing optional keys and existing valid old backups still use their compatible defaults. `storage-read-recovery-runtime.test.mjs` executes the actual hydration effect with a fault at every existing key. `browser-storage-read.mjs` checks transient and persistent getter/read failures, zero writes while blocked and restoration of synthetic paused sessions in Chromium and WebKit. These injected failures do not claim reproduction of a real Safari disk fault.

Pattern practice now follows the sentence group's same-settings resume behavior: normal Start retains IDs, index, substitution, ratings and practice rotation without a discard dialog. Explicit new groups, changed scenes and reinforcement protect progressed sessions. An untouched first substitution can still be replaced directly; completion and difficult-only retry retain their existing behavior. `browser-pattern-maintenance.mjs` exercises these paths, including reload, Home resume and hidden English answers. Speech remains instrumented.

Word and sentence result lists return to the first item when effective search/filter criteria change. Showing more, receiving a delayed content pack and returning from a lookup preserve position. Equivalent normalized searches also preserve position. The actual query effects have runtime regressions, with corresponding scenarios in `browser-maintenance.mjs`.

## PWA update retries and document identity

Each explicit HTML update preflight has a unique URL so an older installed cache-first worker cannot pin retries to its first stale response. The current worker always fetches these probes from the network, without adding them to the offline shell or substituting cached HTML on failure. Existing full-title/commit and saved-record guards still decide whether the current document may navigate.

Shell installation additionally verifies the English app title, a single full build identity matching the installing worker, and a same-origin JavaScript entry before accepting the complete asset graph. A 200 maintenance page, missing entry or mismatched deployment cannot replace the previous complete offline shell. Normal navigation accepts a valid newer release and falls back to the usable old shell when a wrong document arrives. Runtime and stamping tests cover these faults, inline hydration entries and body-read deadlines. Version browser tests verify distinct retry URLs and unchanged learning records; simulated future/stale responses are safety tests, not evidence that a future release was deployed.

The Render build clears only generated `dist` before bundling, so reused workspaces cannot publish obsolete hashed chunks from an earlier build. Source/public files and learner records are unaffected. The actual-built-worker runtime regression continues to require every published JavaScript/CSS asset to be available offline, without weakening the assertion for stale files. Production verification checks matching full commits in HTML, build-info and the stamped worker; live UI checks separately verify the executing client.


## Reachable pattern and quiz controls, review correction and backup rescue

Pattern substitution navigation and the final rating share the existing mobile card toolbar above the navigation/safe area. Revealing still requires an explicit learner action; returning to a substitution hides its full answer again. `browser-pattern-layout.mjs` checks direct coordinate taps across small/standard/large phones, larger text with a simulated safe area, long answers, warning stacks, desktop and landscape. Content stays scrollable and manual speech retains its existing cancellation behavior.

The quiz submit/next and unknown-answer actions share a mobile bottom toolbar. The input or complete feedback scrolls into the unobscured area only when needed, after ordinary navigation restores the page position. Warning stacks reserve scroll space and participate in visibility checks. `quiz-feedback-layout-runtime.test.mjs` executes the actual effects for correct/wrong/restored feedback, focus, resize, visibility, dialogs and cleanup. `browser-quiz-layout.mjs` verifies real rectangles and hit targets, including empty-answer reveal, feedback under stacked warnings, held Enter, long answers, larger text, resumed feedback and resized available height. Viewport/font/resize/IME scenarios are simulations, not physical phone keyboard or pinch-zoom acceptance.

Review undo cancels its previous action timer before restoring the exact record. An immediate intentional correction is accepted while duplicate ratings remain guarded, and an older timer cannot unlock a newer rating. `review-undo-lock-runtime.test.mjs` uses the actual handlers and controlled timers; `browser-review-undo.mjs` uses three real pointer clicks within the original 350ms window in both due review and the wordbook, then verifies unrelated records and reload persistence.

The stale-window dialog offers a read-only export of that page's in-memory records before explicit reload, including changes that failed to save. It does not merge or overwrite the other window's records. Export/reload stay disabled during export, and its success/error appears inside the dialog; cancellation cannot reuse an earlier success message. `sync-backup-runtime.test.mjs` renders the real dialog and export handler. `browser-data-protection.mjs` uses two real pages with isolated records, a simulated single-page save failure and simulated share/fallback outcomes to check downloads, cancellation, retry and pending-export protection. The existing 19 keys and backup format remain unchanged. Native iPhone sharing remains manual.

The existing live maintenance verifier also checks the small-phone pattern/quiz flows, immediate review correction and a two-page backup export against the full expected production commit. Production profiles are disposable; local fault injection and physical acceptance boundaries remain separate.

## Simpler practice setup

Word setup keeps the top start, two practice modes and group count visible. Learning range and the full word browser are native disclosures. Sentence setup shows listening cards, speaking-first practice and core patterns at one level; range, search/favorites and pattern previews open on demand. All setup headings match the primary navigation. Disclosure state is visit-local and adds no storage or backup fields.

`browser-setup-start.mjs` now checks the folded defaults, keyboard and visible disclosure controls, all three sentence methods, query retention and reachability of search, favorites, scenes, previews and source attribution at 320/390 CSS pixels and larger text. It also progresses both sentence and pattern sessions, switches methods, verifies the original saved snapshots, protects a real replacement, and resumes both without revealing recall answers. Choosing another practice method after a lookup returns to the top of setup without restoring the unrelated result position; ordinary single-card returns still preserve their origin. Expanded word, sentence and pattern tools also receive WCAG contrast audits in both engines, including sentence translations and result counts. Existing query/scroll/focus, network-recovery, playback, backup and accessibility checks use the visible disclosure controls before their original assertions. The actual Render verifier additionally checks the simplified entry and search in fresh Chromium/WebKit profiles. Physical iPhone layout and audio remain manual acceptance.


## Three destinations and continuous practice

The everyday navigation is Home, Words and Sentences. Home combines the weekly study-day calendar, simple word/sentence progress, due review and the wordbook. Record tools, backups and explicit updates remain under the visible Home entry. Browser navigation helpers use these learner-facing controls; they never force hidden DOM state.

Reading was withdrawn at the user's request on 2026-10-02. This supersedes earlier reading-screen journeys in this document. Legacy reading records, validators, IDs and backup fields remain compatible. `reading-removal-checks.mjs` checks real navigation taps, absence of an empty fourth column, two dashboard progress rows and unchanged reading history in isolated Chromium/WebKit profiles, locally and on the official site. Local maintenance also checks reload retention; smoke checks export, explicit reset and restore of all three legacy reading fields. Offline checks cover the remaining modules; legacy data/runtime checks remain.

New word sessions are free continuous practice over the selected range; new sentence sessions use the full selected band/scene in either bilingual-card or recall mode. No count picker or new quiz/pattern entry is exposed in normal setup. Existing synthetic version-1 quiz, pattern and grouped snapshots still exercise their original recall, feedback, layout, pause/resume and backup behavior through stored sessions and record-management entries. The compatibility checks do not erase records or replace them with empty data.

`continuous-sessions.test.mjs` verifies full-range ordering, ID bounds, long-lived restoration and version-1 backup round trips. The dashboard renderer runtime verifies deduplicated studied counts, NGSL-only totals, old schedule-only records, completion percentage boundaries and review routing. Setup and word-layout browser checks verify three navigation choices, two sentence methods, continuous word/sentence exit and reload, genuine replacement confirmations, and the immersive word-card controls without a header/progress/settings/navigation bar. Automatic three-repeat examples and three-English/one-Chinese sentence callbacks retain their existing independent acceptance limits.

## Sentence setup and immersive cards

Sentence setup has one top start and two folded tools: practice range (both practice methods, band and scene together) and search/favorites. It has no current-choice strip, paused-progress card or save footnote. The top start still restores the same saved session; after changing choices and canceling replacement, the range disclosure offers an explicit original-session resume without progress metadata. Attribution remains under the setup source disclosure.

Both sentence modes use the immersive layout, without a module title, range, progress, category tag, audio-settings row, source text or main navigation. Exit, slow play, bookmark, replay/reveal, sentence content and navigation/rating remain available. Long content scrolls inside the card above the action toolbar; a different sentence resets this scroll, while replaying the same answer preserves it. Short screens with stacked recovery alerts use document flow so those controls remain accessible.

`browser-setup-start.mjs` verifies the folded methods and selected preferences through visible disclosures, plus resume and genuine-replacement protection. `browser-sentence-daily.mjs` checks the compact cards, replay/exit cancellation, unchanged records, long sentences at 320x568/390x844/844x390, large-text recall without early answer/audio, scroll restoration and direct coordinate taps. The production sentence verifier checks the same two modes, simplified setup, full commit identity, unchanged pause/start snapshots and exact three-English/one-Chinese callbacks against the actual Render site. All records and speech instrumentation are isolated; physical iPhone audio, native sharing and installed offline cold starts remain manual acceptance.

The actual sentence-browser callback is also exercised with delayed animation frames: once a learner focuses the search input or another control, pending presentation must preserve that focus and viewport. The runtime regression executes the extracted handler; the browser regression delays only the first frame scheduled by the return-to-search click, then types through the real input/keyboard before releasing it. Both reproduce the old focus theft without arbitrary retries or weakened assertions. Animation scheduling is simulated, not a physical iPhone keyboard test.

### Compact bilingual sentence cards and thumb controls

Sentence text keeps its natural height inside one centered content panel. Replay sits between previous/next in the bottom toolbar; reveal uses the same toolbar in recall mode, and English playback stays disabled until reveal. Bookmark/slow play remain top utility controls. The existing repeat, cancellation, progress and backup formats are unchanged.

`sentence-card-geometry.mjs` measures actual text with DOM Range, so an expanding empty paragraph cannot falsely pass the proximity check. `browser-sentence-daily.mjs` covers 320x568, 390x844 and 430x932, requiring an 8–64 CSS pixel gap between language text, a centered replay target of at least 44 pixels in the lower viewport, and direct coordinate taps without scrolling or record changes. Recall checks cover the disabled replay, no early answer/audio, bottom reveal and subsequent manual English. Large-text reading uses a wheel gesture inside the card and waits for the native `scrollend` event before comparing the reading position across a replay tap; WebKit's ongoing wheel animation otherwise changes that position even without playback. The exact position must remain unchanged, and next resets recall and scroll. The production sentence verifier repeats the geometry and bottom replay checks in fresh Chromium/WebKit profiles against the actual Render commit. This does not replace physical iPhone or headphone acceptance.
