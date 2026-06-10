---
name: rn-quality-e2e-testing
description: Use when a React Native app needs end-to-end tests or has flaky device tests around Maestro (`maestro test`, YAML flows, `tapOn`, `inputText`, `assertVisible`, `runFlow`, Maestro Cloud) or Detox (`.detoxrc.js`, `detox build`/`detox test`, `by.id`, `waitFor`, `device.launchApp`, synchronization timeouts), choosing Maestro vs Detox, permission dialogs, deep-link launches, sleeps causing flakes, or running E2E on CI simulators/emulators. Picks the right E2E tool, authors deterministic critical-journey flows, and wires them into CI with failure artifacts.
---

# End-to-End Testing (Maestro / Detox)

## When to use
Adding E2E coverage for critical journeys (auth, checkout, core flow); choosing between Maestro and Detox; flaky E2E suites full of `sleep`/`waitFor` timeouts; permission dialogs breaking runs; E2E jobs missing from CI or producing no diagnostics on failure; Detox failing after a New Architecture or RN upgrade.

## What this skill does (single responsibility)
Covers black-box/gray-box on-device flow testing: tool selection, Maestro YAML flows, Detox configs and matchers, flake control, and CI execution with artifacts. Out of scope: component/hook/unit tests with Jest and RNTL ([[rn-quality-unit-testing]]) and configuring the app's deep-link/universal-link routing itself ([[rn-quality-deep-linking]]).

## Workflow
1. **Check the stack and versions.** From `package.json` and native folders: RN version, New Architecture enabled (`newArchEnabled` in `gradle.properties` / `Podfile.properties.json`), Expo vs bare, existing `detox` or `.maestro/` artifacts. If Detox is installed, verify the installed Detox major officially supports the app's RN version and New Architecture status in the Detox docs before debugging anything else.
2. **Choose the tool.** Default to Maestro: YAML flows, black-box, runs against any real build (including release), easiest to adopt and maintain, runs in CI and Maestro Cloud. Choose Detox when you need gray-box control: automatic synchronization with the app's async work (network, timers, animations), JS test code, mocking at build time. Do not adopt both for the same journeys.
3. **Scope the suite to a handful of critical user journeys** — auth, checkout/payment, the core value flow. Everything conditional, branchy, or component-level belongs in [[rn-quality-unit-testing]], not here.
4. **Make runs deterministic.** Dedicated test accounts and seeded/staging backend (or mock server), fixed locale/timezone on the device, deep-link launches to skip navigation preamble, pre-granted permissions.
5. **Author flows.** Maestro: one YAML per journey, shared steps in `runFlow` subflows, parameterize with `env`. Detox: `by.id`/`by.text` matchers, `waitFor(...).toBeVisible().withTimeout(...)`, build configs in `.detoxrc.js`.
6. **Eliminate sleeps.** Replace fixed waits with visibility assertions (Maestro `assertVisible`/`extendedWaitUntil`; Detox relies on synchronization plus `waitFor`). A sleep in a flow is a flake waiting to happen.
7. **Wire into CI.** macOS runner with iOS simulator + Linux runner with hardware-accelerated Android emulator; record screenshots/video on failure and upload as artifacts; give the suite a small retry budget and quarantine persistently flaky flows out of the blocking lane.

## Code patterns

Maestro flow with deep link launch and permissions:

```yaml
# .maestro/checkout.yaml
appId: com.example.shop
---
- launchApp:
    clearState: true
    permissions: { notifications: allow, camera: deny }
- openLink: exampleshop://product/sku-123   # skip browse/navigation preamble
- runFlow:
    file: subflows/login.yaml
    env:
      EMAIL: e2e-checkout@example.com
- tapOn: "Add to cart"
- tapOn:
    id: "cart-button"
- assertVisible: "1 item"
- tapOn: "Checkout"
- inputText: "4242 4242 4242 4242"
- extendedWaitUntil:
    visible: "Order confirmed"
    timeout: 15000
```

Run locally and in CI:

```bash
maestro test .maestro/checkout.yaml
maestro test --format junit --output report.xml .maestro/  # CI: whole suite
```

Detox config and test:

```js
// .detoxrc.js
module.exports = {
  testRunner: { args: { config: 'e2e/jest.config.js' } },
  apps: {
    'ios.release': {
      type: 'ios.app',
      binaryPath: 'ios/build/Build/Products/Release-iphonesimulator/Shop.app',
      build: 'xcodebuild -workspace ios/Shop.xcworkspace -scheme Shop -configuration Release -sdk iphonesimulator -derivedDataPath ios/build',
    },
  },
  devices: { simulator: { type: 'ios.simulator', device: { type: 'iPhone 16' } } },
  configurations: { 'ios.sim.release': { device: 'simulator', app: 'ios.release' } },
};
```

```js
// e2e/checkout.test.js
beforeAll(async () => {
  await device.launchApp({
    permissions: { notifications: 'YES' },
    newInstance: true,
    url: 'exampleshop://product/sku-123',
  });
});

it('completes checkout', async () => {
  await element(by.id('add-to-cart')).tap();
  await element(by.text('Checkout')).tap();
  await waitFor(element(by.text('Order confirmed')))
    .toBeVisible()
    .withTimeout(15000);
});
```

CI artifacts on failure (GitHub Actions sketch):

```yaml
- run: maestro test --debug-output maestro-logs .maestro/
- uses: actions/upload-artifact@v4
  if: failure()
  with: { name: maestro-artifacts, path: maestro-logs/ }
```

## Verification
- The suite covers each critical journey exactly once and finishes in minutes, not hours.
- Ten consecutive local runs pass without retries (`for i in $(seq 10); do maestro test ...; done`).
- No `sleep`/fixed waits remain; every wait is an assertion with a timeout.
- Permission dialogs never appear mid-flow (pre-granted via `launchApp` permissions).
- CI uploads screenshots/video/logs on failure, and a failed E2E lane links straight to them.
- Detox only: tests run against a release build, and the installed Detox major is documented as supporting the app's RN/New Architecture combination.

## Edge cases & gotchas
- Detox synchronization hangs on apps with infinite animations or polling timers (Lottie loops, long `setInterval`); use `device.disableSynchronization()` around the offending screen or fix the timer, otherwise every action times out.
- Maestro is black-box: it cannot wait on app-internal async work, so slow backends need `extendedWaitUntil` with generous timeouts rather than plain `assertVisible`.
- `clearState: true` (Maestro) / `delete: true` install (Detox) is required for repeatable auth flows; leftover keychain/AsyncStorage state is a top flake source.
- Deep-link launch requires the scheme to actually be registered; if `openLink` lands on the home screen, fix routing first ([[rn-quality-deep-linking]]).
- Android emulators on CI need KVM/hardware acceleration (e.g. `reactivecircus/android-emulator-runner`); software-rendered emulators flake on timing and GPU-dependent UI.
- System dialogs (iOS push permission, Android 13+ notifications) are outside the app hierarchy: Maestro can tap them, Detox cannot — pre-grant via launch args instead.
- Test IDs must be stable in release builds; some teams strip or randomize `testID`/accessibility props in production bundles, breaking both tools.
- Retries hide regressions if unbounded: budget at most one retry, and move persistent flakes to a non-blocking quarantine lane with an owner.

## References
- Maestro docs: https://docs.maestro.dev/
- Maestro command reference: https://docs.maestro.dev/api-reference/commands
- Detox docs: https://wix.github.io/Detox/
- Detox environment setup: https://wix.github.io/Detox/docs/introduction/environment-setup
- RN E2E guidance: https://reactnative.dev/docs/testing-overview#end-to-end-tests
- Android emulator on CI: https://github.com/ReactiveCircus/android-emulator-runner

## Related skills
- [[rn-quality-unit-testing]] - everything below the critical-journey bar belongs in Jest/RNTL
- [[rn-quality-deep-linking]] - the deep links E2E flows launch through must be configured and tested
- [[rn-quality-full-app-review]] - E2E coverage and flake rate as part of a whole-app quality audit
