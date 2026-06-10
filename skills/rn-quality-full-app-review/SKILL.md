---
name: rn-quality-full-app-review
description: Use when the user asks "review my RN app", "is my app production-ready", "pre-launch checklist", "quality audit", "app store readiness", "release readiness", or any holistic React Native quality review covering testing, accessibility, security, crash reporting, OTA updates, and deep linking. Orchestrates the full quality checklist, scans the codebase for evidence, and dispatches each finding to the rn-quality-* topic skill that owns the fix, producing a prioritized punch list.
---

# Full React Native Quality Review (Orchestrator)

## When to use
The user has a React Native app and wants to know whether it is production-ready: "review my RN app", "is my app production-ready", "pre-launch checklist", "quality audit", "app store readiness", "are we safe to launch", "what's missing before we ship". This is the **entry point** for a holistic quality review — you walk the checklist across testing, accessibility, security, reliability, and delivery, scan the codebase for evidence, then hand each finding to the specialized `rn-quality-*` skill that owns the fix.

Performance auditing is **not** in scope here — it is owned by the separate `rn-perf` plugin; if installed, recommend `rn-perf-full-app-test` for the perf half of a launch review.

## What this skill does (single responsibility)
**Orchestrates** a full-codebase quality audit and **dispatches** to the 7 specialized topic skills. Detects gaps, gathers evidence, and prioritizes findings; does **not** apply fixes itself. Each fix is delegated:

- No meaningful test suite → invoke [[rn-quality-unit-testing]].
- Tokens stored in AsyncStorage → invoke [[rn-quality-security]].
- No crash reporting wired for production → invoke [[rn-quality-error-handling]].
- And so on.

The output is a prioritized punch list: priority, area, evidence, and the next skill to invoke. This skill deliberately does **not** write tests, rotate secrets, or change config — those belong to the per-topic skills.

## Workflow

### Phase 0 — Intake (≈2 minutes)
Before scanning, confirm with the user:

1. **Platforms shipped**: iOS, Android, or both? (gates AASA vs assetlinks checks, Keychain vs Keystore advice)
2. **Expo or bare RN?** `grep -E '"expo"' package.json` and look for `app.json`/`app.config.*` — gates OTA mechanism and secure-storage options.
3. **Store status**: pre-launch vs already shipped? Shipped apps make active security exposures P0; pre-launch makes missing crash reporting a blocker before release, not after.
4. **CI in place?** `ls .github/workflows .gitlab-ci.yml bitrise.yml 2>/dev/null` — tests that don't run in CI don't count.
5. **Critical user flows** (auth, checkout, onboarding): the 2–3 flows where a regression costs money — they anchor what "zero tests on critical flow" means.

### Phase 1 — Testing audit → [[rn-quality-unit-testing]], [[rn-quality-e2e-testing]]

| # | Check | Detection |
|---|---|---|
| 1 | Jest + React Native Testing Library present | `grep -E '"jest"\|"@testing-library/react-native"' package.json` |
| 2 | Tests exist and are meaningful | `find src app -name '*.test.tsx' -o -name '*.test.ts' \| wc -l`; spot-read 2–3: do they assert behavior (`getByRole`, `fireEvent`, `findBy*`) or just snapshot everything? |
| 3 | Critical flows covered | Cross-reference test file paths against the Phase 0 critical flows |
| 4 | E2E suite for critical flows | `grep -E '"detox"\|"maestro"\|"appium"\|"@wdio' package.json; ls .maestro e2e 2>/dev/null` |
| 5 | Tests run in CI | grep workflow files for `jest`, `detox test`, `maestro test` |

Snapshot-only suites and zero E2E on auth/payment flows are findings, not passes.

### Phase 2 — Accessibility audit → [[rn-quality-accessibility]]

| # | Check | Detection |
|---|---|---|
| 6 | Label density vs touchables | compare `grep -rc accessibilityLabel src/` against `grep -rcE '<(Touchable\w+\|Pressable)' src/` — a large gap means unlabeled controls |
| 7 | Roles/states used at all | `grep -rnE 'accessibilityRole\|accessibilityState\|"role="' src/ \| wc -l` |
| 8 | Font scaling disabled | `grep -rn 'allowFontScaling={false}' src/` — each hit is a finding |
| 9 | A11y linting | `grep -E 'eslint-plugin-react-native-a11y' package.json .eslintrc* eslint.config.*` |

### Phase 3 — Security audit → [[rn-quality-security]], [[rn-quality-deep-linking]]

| # | Check | Detection |
|---|---|---|
| 10 | Secrets in source / .env shipped to bundle | `grep -rnE '(api[_-]?key\|secret\|password\|BEGIN (RSA\|EC) PRIVATE)' --include='*.ts*' src/ .env* 2>/dev/null`; remember `EXPO_PUBLIC_*`/`.env` values embed in the JS bundle |
| 11 | Tokens in AsyncStorage | `grep -rnE 'AsyncStorage.setItem\([^)]*(token\|jwt\|session\|password)' src/` vs presence of `expo-secure-store`/`react-native-keychain` |
| 12 | Cleartext traffic | `grep -rn 'cleartextTrafficPermitted\|usesCleartextTraffic' android/ 2>/dev/null`; `grep -rn NSAllowsArbitraryLoads ios/ 2>/dev/null` |
| 13 | WebView usage | `grep -rnE 'react-native-webview\|<WebView' src/ package.json` — check `originWhitelist`, `injectedJavaScript`, arbitrary-URL loading |
| 14 | Unvalidated deep links | `grep -rnE 'Linking.addEventListener\|getInitialURL\|useURL' src/` — is the URL/params validated before navigation or auth actions? |

### Phase 4 — Reliability audit → [[rn-quality-error-handling]]

| # | Check | Detection |
|---|---|---|
| 15 | Error boundaries present | `grep -rnE 'componentDidCatch\|ErrorBoundary\|react-error-boundary' src/ package.json` |
| 16 | Crash reporting installed | `grep -E '@sentry/react-native\|@react-native-firebase/crashlytics\|bugsnag' package.json` |
| 17 | Source-map upload wired | grep CI/build files for `sentry-cli\|sentry upload\|crashlytics:uploadSymbols\|bugsnag.*source-?maps` |
| 18 | Global JS handler + promise rejections | `grep -rnE 'setGlobalHandler\|ErrorUtils\|onunhandledrejection\|setUnhandledPromiseRejectionTracker' src/` (Sentry covers this if installed and configured) |

### Phase 5 — Delivery audit → [[rn-quality-ota-updates]], [[rn-quality-deep-linking]]

| # | Check | Detection |
|---|---|---|
| 19 | OTA updates configured safely | `grep -E 'expo-updates\|hot-updater\|react-native-code-push' package.json` — flag CodePush (retired March 2025); check `runtimeVersion` policy in app config and a rollback story |
| 20 | runtimeVersion policy sane | `grep -n runtimeVersion app.json app.config.* 2>/dev/null` — `fingerprint` preferred; missing policy with OTA enabled is a crashed-update risk |
| 21 | Universal/App Links configured | `grep -rn 'applinks:' ios/ 2>/dev/null`; `grep -rn 'autoVerify' android/app/src/main/AndroidManifest.xml 2>/dev/null`; verify hosted AASA / assetlinks.json actually exist |
| 22 | Linking config matches routes | compare `linking` config / `expo-router` routes against scheme + intent filters |

### Phase 6 — Output a prioritized punch list

| Priority | Area | Finding | Evidence | Fix skill |
|---|---|---|---|---|
| P0 | Security | Auth tokens in AsyncStorage | 4 hits of `AsyncStorage.setItem('token'…)` in `src/auth/` | [[rn-quality-security]] |
| P0 | Reliability | No crash reporting in prod | no Sentry/Crashlytics in `package.json` | [[rn-quality-error-handling]] |
| P1 | Testing | Zero tests on checkout flow | 0 test files under `src/checkout/`, no E2E suite | [[rn-quality-e2e-testing]] |
| P1 | Delivery | Universal links broken | `applinks:` entitlement present but AASA 404s | [[rn-quality-deep-linking]] |
| P2 | Accessibility | 140 touchables, 12 labels | grep counts from Phase 2 | [[rn-quality-accessibility]] |
| P3 | Delivery | OTA rollout always 100% | no `--rollout-percentage` usage in release docs/CI | [[rn-quality-ota-updates]] |

**Priority heuristic** (the user can override):
- **P0** — shipping blocker or active security exposure: tokens in AsyncStorage, secrets in the bundle, cleartext traffic in prod, no crash reporting in a shipped app.
- **P1** — high-leverage gap: zero tests on a critical flow, broken universal links, OTA without runtimeVersion gating, unvalidated deep links into auth screens.
- **P2** — structural: low a11y coverage, snapshot-only tests, no error boundaries, no source-map upload.
- **P3** — polish: a11y lint plugin, rollout percentages, test-coverage thresholds.

**Don't dump all findings** — surface the **top 3–5 by impact** and hand the top P0 off to its skill first; let the user pull more on demand.

## Code patterns

Run this read-only audit script from the repo root to gather most Phase 1–5 signals at once:

```bash
#!/usr/bin/env bash
# rn-quality-audit.sh — read-only scan, run from the app package root

echo "=== Phase 0 — environment ==="
grep -E '"react-native"|"expo"' package.json
ls .github/workflows 2>/dev/null || echo "(no GitHub CI)"

echo "=== Phase 1 — testing ==="
grep -E '"jest"|"@testing-library/react-native"|"detox"|"maestro"' package.json
find src app -name '*.test.ts*' 2>/dev/null | wc -l
ls e2e .maestro 2>/dev/null

echo "=== Phase 2 — accessibility ==="
echo "touchables: $(grep -rE '<(TouchableOpacity|TouchableHighlight|Pressable)' src/ 2>/dev/null | wc -l)"
echo "labels:     $(grep -r 'accessibilityLabel' src/ 2>/dev/null | wc -l)"
grep -rn 'allowFontScaling={false}' src/ 2>/dev/null | head -5
grep -E 'react-native-a11y' package.json || echo "a11y lint: NOT installed"

echo "=== Phase 3 — security ==="
grep -rnE 'AsyncStorage.setItem\([^)]*(token|jwt|session|password)' src/ 2>/dev/null | head -10
grep -E 'expo-secure-store|react-native-keychain' package.json || echo "secure storage: NOT installed"
grep -rn 'cleartextTrafficPermitted="true"|usesCleartextTraffic="true"' android/ 2>/dev/null
grep -rn 'NSAllowsArbitraryLoads' ios/ 2>/dev/null
grep -rnE 'api[_-]?key\s*[:=]\s*["'"'"'][A-Za-z0-9_\-]{16,}' --include='*.ts*' src/ 2>/dev/null | head -5
grep -rnE 'getInitialURL|Linking.addEventListener' src/ 2>/dev/null | head -5

echo "=== Phase 4 — reliability ==="
grep -E '@sentry/react-native|crashlytics|bugsnag' package.json || echo "crash reporting: NOT installed"
grep -rnE 'ErrorBoundary|componentDidCatch' src/ 2>/dev/null | head -5
grep -rn 'sentry-cli\|uploadSymbols' .github android ios 2>/dev/null | head -5

echo "=== Phase 5 — delivery ==="
grep -E 'expo-updates|react-native-code-push|hot-updater' package.json || echo "OTA: not configured"
grep -n 'runtimeVersion' app.json app.config.* 2>/dev/null
grep -rn 'applinks:' ios/ 2>/dev/null | head -3
grep -rn 'android:autoVerify' android/app/src/main/AndroidManifest.xml 2>/dev/null
```

Feed each section's output into the corresponding phase table, then build the punch list.

## Verification
The review is complete when:
1. **All 22 checks have a status** — `OK`, `Skip (out of scope)`, or `Fix → <skill-name>`.
2. **Punch list exists** with evidence (file:line or grep counts) for every finding, or an explicit "no findings above P2".
3. **Top finding is handed off** — the conversation pivots to invoking the named skill (e.g., `/rn-quality-security`).
4. **Perf is explicitly routed**: if the user also wants speed/size review, point them to `rn-perf-full-app-test` from the rn-perf plugin.

## Edge cases & gotchas
- **Grep is a signal, not a verdict** — an `AsyncStorage.setItem('token'…)` hit might store a non-sensitive feature flag; read the file before flagging P0.
- **Expo managed apps** have no `android/`/`ios/` directories — check `app.json`/`app.config.*` (`intentFilters`, `associatedDomains`, plugins) instead of native manifests.
- **Monorepos**: run the audit from the app package, not the workspace root, or counts get polluted by packages the app doesn't ship.
- **CI evidence beats package.json** — a `detox` devDependency with no CI job and no recent test runs is still a P1 gap.
- **Shipped vs pre-launch changes priorities**: secrets already in a shipped bundle mean rotation (not just removal) — escalate within [[rn-quality-security]].
- **AASA/assetlinks live on the server**, not in the repo — repo config can look perfect while the hosted files 404; verify with `curl` when possible.
- **CodePush remnants**: `react-native-code-push` still in package.json after March 2025 means OTA is silently dead — that's a delivery finding even if "OTA is set up".
- **Don't audit performance here**: jank, TTI, bundle size belong to the rn-perf plugin; mixing them dilutes the punch list.

## References
- https://reactnative.dev/docs/testing-overview
- https://callstack.github.io/react-native-testing-library/
- https://reactnative.dev/docs/accessibility
- https://mas.owasp.org/ (OWASP Mobile Application Security)
- https://docs.expo.dev/eas-update/introduction/
- https://developer.apple.com/documentation/xcode/supporting-associated-domains
- https://developer.android.com/training/app-links/verify-android-applinks
- https://docs.sentry.io/platforms/react-native/

## Related skills

**Phase 1 — Testing**
- [[rn-quality-unit-testing]] - Jest + RNTL component/hook tests that assert behavior
- [[rn-quality-e2e-testing]] - Detox/Maestro suites for critical flows

**Phase 2 — Accessibility**
- [[rn-quality-accessibility]] - labels, roles, font scaling, screen-reader verification

**Phase 3 — Security**
- [[rn-quality-security]] - secret handling, secure storage, transport, WebView hardening
- [[rn-quality-deep-linking]] - link validation plus AASA/assetlinks configuration

**Phase 4 — Reliability**
- [[rn-quality-error-handling]] - error boundaries, crash reporting, source maps, global handlers

**Phase 5 — Delivery**
- [[rn-quality-ota-updates]] - safe OTA with runtimeVersion gating, rollouts, rollback
- [[rn-quality-deep-linking]] - universal/app links verified end-to-end before launch
