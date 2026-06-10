---
name: rn-quality-ota-updates
description: Use when a React Native app needs over-the-air JS updates — EAS Update, expo-updates, CodePush migration (App Center retired March 2025), hot-updater, runtimeVersion, fingerprint policy, channels, branches, eas update, rollouts, rollback, republish, Updates.checkForUpdateAsync, reloadAsync, checkAutomatically, Apple 3.3.2 compliance, or crashed/mismatched OTA updates. Sets up safe OTA delivery with runtime-version gating, a user-respectful apply policy, monitored rollouts, and a tested rollback path.
---

# Safe Over-the-Air (OTA) Updates

## When to use
The team wants to ship JS/asset fixes without a store release, is migrating off Microsoft CodePush (App Center retired March 2025), is choosing between EAS Update and self-hosted alternatives, or is debugging OTA failures: updates that never arrive, updates that crash on launch, runtimeVersion mismatches, or store-review concerns about pushing code. Also use when reviewing an existing `expo-updates` setup for channel/branch hygiene, rollout strategy, and rollback readiness.

## What this skill does (single responsibility)
Designs and verifies a safe OTA pipeline: picks the delivery mechanism (EAS Update / expo-updates for Expo *and* bare RN; self-hosted via the Expo Updates protocol or `hot-updater` when EAS is off the table), gates updates with `runtimeVersion`, maps builds to channels/branches, defines a user-respectful check-and-apply policy, and wires rollouts, rollback, and per-update monitoring. Crash-reporting and source-map wiring is owned by [[rn-quality-error-handling]]; update code-signing threat analysis by [[rn-quality-security]].

## Workflow
1. **Pick the mechanism.**
   - Default: **EAS Update + expo-updates** — works for bare RN apps too (`npx install-expo-modules`, then `expo-updates`). CodePush is gone; `react-native-code-push` against App Center stopped working March 2025.
   - Can't use EAS (compliance, air-gapped, cost): self-host a server implementing the **Expo Updates protocol**, or use **hot-updater** (self-hosted, Supabase/S3/Cloudflare backends).
2. **Gate with `runtimeVersion`.** In `app.json`/`app.config.js` set a policy:
   - `"runtimeVersion": { "policy": "fingerprint" }` — hashes native deps/config; safest, recommended.
   - `"policy": "appVersion"` — simple, but forces a new runtime every store release.
   - A mismatched runtimeVersion is the #1 cause of OTA-crashed apps: the binary loads JS that calls native modules it doesn't have. The fingerprint policy makes this structurally hard.
3. **Map channels to branches.** Builds carry a channel (`eas.json` build profiles: `production`, `staging`); `eas channel:edit` points a channel at a branch. Publish with `eas update --branch production --message "fix crash in checkout"`.
4. **Define the check/apply policy.** Configure `updates.checkAutomatically` (`ON_LOAD` default) and decide: check on cold launch + on foreground via `AppState`; download silently; **apply on next cold start** by default. Reserve `Updates.reloadAsync()` mid-session for critical fixes only, behind a user prompt.
5. **Roll out gradually.** `eas update --branch production --rollout-percentage 10`, then `eas update:edit` to ramp. Monitor crash-free rate per update ID before 100%.
6. **Prepare rollback before you need it.** `eas update:republish` (or `eas update:rollback`) re-publishes a known-good update; rehearse it once in staging. Verify the team knows OTA rollback cannot fix a bad *binary*.
7. **Wire release hygiene.** Upload source maps per update, tag crash reports with `Updates.updateId`, and add update adoption + crash-free dashboards ([[rn-quality-error-handling]]). Enable EAS code signing (`eas code-signing` / `--private-key-path`) so clients verify update signatures ([[rn-quality-security]]).

## Code patterns

`app.json` — runtime version + update behavior:

```json
{
  "expo": {
    "runtimeVersion": { "policy": "fingerprint" },
    "updates": {
      "url": "https://u.expo.dev/<project-id>",
      "checkAutomatically": "ON_LOAD",
      "fallbackToCacheTimeout": 0,
      "codeSigningCertificate": "./certs/certificate.pem",
      "codeSigningMetadata": { "keyid": "main", "alg": "rsa-v1_5-sha256" }
    }
  }
}
```

`eas.json` — channels per build profile:

```json
{
  "build": {
    "staging":    { "channel": "staging", "distribution": "internal" },
    "production": { "channel": "production" }
  }
}
```

User-respectful foreground check (download now, apply on next cold start):

```tsx
import * as Updates from 'expo-updates';
import { AppState } from 'react-native';
import { useEffect } from 'react';

export function useOtaUpdates() {
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active' || __DEV__) return;
      try {
        const check = await Updates.checkForUpdateAsync();
        if (check.isAvailable) {
          await Updates.fetchUpdateAsync(); // applied automatically on next cold start
        }
      } catch (e) {
        // never crash the app over an update check; log to crash reporting
      }
    });
    return () => sub.remove();
  }, []);
}
```

Critical-fix path (explicit, user-prompted reload):

```tsx
const { isUpdatePending } = Updates.useUpdates();
// Show a non-blocking banner; only on user confirmation:
await Updates.reloadAsync();
```

Publish / rollout / rollback:

```bash
eas update --branch production --message "checkout crash fix"
eas update --branch production --rollout-percentage 10
eas update:republish --branch production --group <known-good-group-id>  # rollback
npx expo-updates fingerprint:generate   # inspect what the fingerprint hashes
```

## Verification
1. Build a staging binary, publish an update to the staging branch, cold-start twice: first launch downloads, second launch runs the new JS (`Updates.updateId` changes).
2. Bump a native dependency, regenerate the fingerprint, and confirm the *old* binary no longer receives the new update (runtimeVersion gate works).
3. Trigger a deliberate JS crash in a staging update, confirm the crash report symbolicates against the per-update source map and shows the update ID.
4. Rehearse rollback: republish the previous update, confirm clients pick it up on next launch.
5. With code signing enabled, tamper with a hosted manifest in a test server setup and confirm the client rejects it.

## Edge cases & gotchas
- **OTA can only change JS and assets.** Any new native module, permission, plugin, or `app.json` native config change requires a store build. The fingerprint policy will (correctly) fence these off; `appVersion` policy will not catch a native dep bump without a version bump.
- **Apple App Store Guideline 3.3.2 / Developer Agreement**: interpreted code may be downloaded only if it doesn't change the app's primary purpose, create a store, or bypass review. Bug fixes and tweaks are fine; shipping whole new feature surfaces or review-time feature-gating tricks risks rejection or removal.
- **Google Play** is more permissive for JS bundles but the same "don't change what was reviewed" spirit applies (Device and Network Abuse policy).
- **`fallbackToCacheTimeout > 0`** blocks launch waiting for an update — TTI hit and a spinner on flaky networks; prefer `0` (embedded/cached bundle launches, update applies next start).
- **Forced `reloadAsync` mid-flow** loses user state (cart, form input). Gate it on navigation idle or user consent.
- **Dev builds and Expo Go don't exercise the real update flow** — always verify with a release-channel binary.
- **Monorepos/CI**: run `eas update` from the app package with the same lockfile as the build, or the fingerprint won't match the binary.
- **Self-hosted servers** must implement the protocol's signing and `runtimeVersion` filtering — skipping either reintroduces the crashed-update and tampering classes of failure.

## References
- https://docs.expo.dev/eas-update/introduction/
- https://docs.expo.dev/eas-update/runtime-versions/
- https://docs.expo.dev/eas-update/rollouts/
- https://docs.expo.dev/eas-update/rollbacks/
- https://docs.expo.dev/eas-update/code-signing/
- https://docs.expo.dev/technical-specs/expo-updates-1/
- https://docs.expo.dev/bare/installing-updates/
- https://github.com/gronxb/hot-updater
- https://learn.microsoft.com/en-us/appcenter/retirement (App Center / CodePush retirement)
- https://developer.apple.com/app-store/review/guidelines/ (3.3.2 context)

## Related skills
- [[rn-quality-error-handling]] - source maps, crash reporting, and per-update crash-free monitoring that make rollouts observable
- [[rn-quality-security]] - update code-signing, transport integrity, and supply-chain review of the update pipeline
- [[rn-quality-full-app-review]] - the orchestrator that audits OTA setup as part of the delivery phase
