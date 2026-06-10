# RN Quality Routing and Guardrails

Use `rn-quality-full-app-review` for broad reviews. Use a specific `rn-quality-*` skill when the user names a concrete concern, tool, API, package, or platform requirement.

## Core Workflow

Follow this loop for every quality change:

1. Audit the target area and capture concrete evidence.
2. Apply the smallest targeted fix.
3. Re-verify with the same evidence source (test run, screen reader pass, grep, store console).
4. Keep the before/after evidence.

Do not treat code shape or lint counts as primary evidence. They are signals that need failing tests, device behavior, crash rates, or store console output as proof.

## Problem Map

| Problem | Start with |
|---|---|
| No or unreliable tests | `rn-quality-unit-testing` -> `rn-quality-e2e-testing` |
| Critical flows break in production | `rn-quality-e2e-testing` |
| App unusable with VoiceOver/TalkBack | `rn-quality-accessibility` |
| Tokens in AsyncStorage, secrets in the bundle | `rn-quality-security` |
| Crashes with no reports or unreadable stacks | `rn-quality-error-handling` |
| Shipping JS fixes requires a store release | `rn-quality-ota-updates` |
| Links open the browser instead of the app | `rn-quality-deep-linking` |
| Pre-launch or store-readiness review | `rn-quality-full-app-review` |

Performance symptoms (jank, slow startup, memory, app size) route to the sibling rn-perf plugin and its `rn-perf-full-app-test` orchestrator when installed.

## Review Guardrails

- Check library versions before API-specific advice. Detox majors, react-navigation majors, expo-updates runtime version policies, and Sentry SDK majors all change behavior.
- Never put secrets in the JS bundle, `.env` files compiled into the app, or AsyncStorage/MMKV; credentials belong in Keychain/Keystore.
- Treat every deep link URL, push payload, and WebView document as untrusted input.
- OTA updates may only change JS and assets; native changes require a store build and a runtime version bump.
- Error reports must symbolicate: source map upload is part of the crash-reporting definition of done.
- Review shell commands before running them, prefer pinned tooling in docs/CI, and do not pipe remote install scripts directly into a shell.
- Treat new packages, native SDKs, and OTA channels as supply-chain changes that need provenance review.

## Maintenance Checklist

Re-check these before publishing a new plugin version:

- Detox New Architecture support status and current major.
- Maestro CLI and cloud workflow changes.
- expo-updates / EAS Update runtime version policies and code signing.
- Apple App Review Guideline 3.3.2 and Google Play policy on interpreted code.
- iOS Universal Links (AASA) and Android App Links verification tooling.
- Sentry React Native SDK source-map upload toolchain (Hermes compose, Expo plugin).
- eslint-plugin-react-native-a11y rule coverage.
- OWASP MASVS/MASTG revisions.
