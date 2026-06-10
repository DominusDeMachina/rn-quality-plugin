---
name: rn-quality-error-handling
description: Use when a React Native app crashes without reports, shows white/blank screens, swallows errors, or needs `@sentry/react-native`, `@react-native-firebase/crashlytics`, `react-error-boundary`, `ErrorBoundary`, `ErrorUtils.setGlobalHandler`, unhandled promise rejection tracking, `Sentry.wrap`, source map upload, `sentry-cli`, release health, crash-free sessions, or fallback/retry UI. Sets up layered crash reporting and error boundaries so one screen crashing never kills the app and every production error is captured and symbolicated.
---

# React Native Error Handling & Crash Reporting

## When to use
The user reports production crashes with no stack traces or unsymbolicated minified frames, a blank white screen after an exception, errors disappearing into empty `catch` blocks, missing unhandled-rejection visibility, or asks to set up Sentry/Crashlytics, error boundaries, fallback UIs with retry, or crash-free-session release gates.

## What this skill does (single responsibility)
Builds a layered error-handling stack: React error boundaries per navigator/screen, a global JS handler, unhandled promise rejection tracking, native crash reporting with symbolicated source maps, PII scrubbing, release health, and user-facing fallback/retry behavior. Out of scope: writing the test suites that exercise error paths ([[rn-quality-unit-testing]]), shipping the JS hotfix once a crash is found ([[rn-quality-ota-updates]]), and broader data-protection hardening ([[rn-quality-security]]).

## Workflow
1. **Check versions and toolchain.** Confirm `react-native` version, Hermes enabled (default since 0.70), and Expo vs bare from `package.json`/`app.json` — source map upload differs per toolchain. Check for existing `@sentry/react-native` (needs RN >= 0.65; use `@sentry/react-native` >= 5 for RN 0.69+, >= 6 for RN 0.77+ / New Architecture) or `@react-native-firebase/crashlytics`.
2. **Map the layers.** Error boundaries catch render-phase errors; `ErrorUtils.setGlobalHandler` catches uncaught JS errors including event handlers; rejection tracking catches unawaited promises; the native SDK catches Java/Kotlin/ObjC/Swift crashes. All four are needed — none substitutes for another.
3. **Install Sentry (primary recommendation).** `npx @sentry/wizard@latest -i reactNative` (bare) or the `@sentry/react-native/expo` config plugin (Expo). Call `Sentry.init` as the first import side effect in `index.js`, before the app registers; wrap the root with `Sentry.wrap(App)`.
4. **Place error boundaries.** One `react-error-boundary` `ErrorBoundary` per navigator/screen (e.g. around each stack screen or tab), each with a `FallbackComponent` offering retry via `resetErrorBoundary`, plus one app-root boundary as last resort. This way one crashing screen unmounts to a fallback while the rest of the app keeps working.
5. **Wire global and rejection handlers.** Sentry installs these automatically; if rolling your own, set `ErrorUtils.setGlobalHandler` (chain the previous handler) and enable unhandled-rejection tracking. In the fatal path, show a "something went wrong, restart" UI rather than leaving a frozen tree.
6. **Symbolicate releases.** Set explicit `release` and `dist` in `Sentry.init` matching the values used at upload. Bare RN: the wizard's Gradle/Xcode hooks run `sentry-cli` and handle Hermes `composeSourceMaps` automatically. Expo: `npx sentry-expo upload`-era flows are replaced by the config plugin + `npx expo export` upload hooks. Verify a test event shows readable frames before shipping.
7. **Scrub PII.** Use `beforeSend` to drop tokens, emails, and request bodies; set `sendDefaultPii: false` (default). Coordinate with [[rn-quality-security]] on what may leave the device.
8. **Classify errors at call sites.** Expected/operational errors (network offline, 401, validation) get inline UI states with retry — never thrown to a boundary. Programmer errors (undefined access, invariant violations) propagate to the boundary and are reported. Ban empty `catch` blocks; at minimum `Sentry.captureException(e)` or log with context.
9. **Gate releases on health.** Track crash-free sessions/users in Sentry Release Health (or Crashlytics velocity alerts); define a threshold (e.g. >= 99.5% crash-free sessions) as the promote/rollback criterion, paired with staged rollout and [[rn-quality-ota-updates]] for JS-level hotfixes.
10. **Test error paths deliberately.** Throw in a child and assert the fallback renders ([[rn-quality-unit-testing]]); trigger `Sentry.nativeCrash()` and a thrown JS error in a release build and confirm both arrive symbolicated.

## Code patterns

Init early and wrap the root (`index.js`):

```tsx
import * as Sentry from '@sentry/react-native';

Sentry.init({
  dsn: 'https://examplePublicKey@o0.ingest.sentry.io/0',
  release: 'com.acme.app@1.4.2+311',
  dist: '311',
  tracesSampleRate: 0.2,
  beforeSend(event) {
    delete event.user?.email;            // PII scrubbing
    if (event.request?.data) delete event.request.data;
    return event;
  },
});

AppRegistry.registerComponent(appName, () => Sentry.wrap(App));
```

Per-screen boundary with retry fallback:

```tsx
import { ErrorBoundary } from 'react-error-boundary';
import * as Sentry from '@sentry/react-native';

function ScreenFallback({ error, resetErrorBoundary }) {
  return (
    <View style={styles.center}>
      <Text>Something went wrong on this screen.</Text>
      <Button title="Try again" onPress={resetErrorBoundary} />
    </View>
  );
}

export function withScreenBoundary(Screen) {
  return (props) => (
    <ErrorBoundary
      FallbackComponent={ScreenFallback}
      onError={(error, info) =>
        Sentry.captureException(error, { extra: { componentStack: info.componentStack } })
      }
      onReset={() => props.navigation.replace(props.route.name)}
    >
      <Screen {...props} />
    </ErrorBoundary>
  );
}
```

Global handler and rejection tracking (when not using Sentry's auto-instrumentation):

```ts
const previousHandler = ErrorUtils.getGlobalHandler();

ErrorUtils.setGlobalHandler((error, isFatal) => {
  reportError(error, { fatal: isFatal });
  if (isFatal) showRestartScreen();
  previousHandler?.(error, isFatal);
});

// Surface unhandled promise rejections (Hermes)
import { setUnhandledPromiseRejectionTracker } from 'react-native-promise-rejection-utils';

setUnhandledPromiseRejectionTracker((id, error) => {
  reportError(error ?? new Error(`Unhandled rejection ${id}`), { fatal: false });
});
```

Operational vs programmer errors:

```ts
async function loadOrders() {
  try {
    return await api.getOrders();
  } catch (e) {
    if (e instanceof NetworkError) {
      setState({ status: 'offline' });   // inline retry UI, not a crash
      return;
    }
    throw e;                              // boundary + Sentry handle the rest
  }
}
```

Testing the boundary ([[rn-quality-unit-testing]]):

```tsx
const Bomb = () => { throw new Error('boom'); };

test('screen boundary renders fallback and recovers', () => {
  render(
    <ErrorBoundary FallbackComponent={ScreenFallback}>
      <Bomb />
    </ErrorBoundary>
  );
  expect(screen.getByText(/something went wrong/i)).toBeOnTheScreen();
});
```

## Verification
- Throwing inside one screen shows that screen's fallback with a working retry; other tabs/screens stay alive.
- A forced JS error and `Sentry.nativeCrash()` in a release build both appear in Sentry with readable, symbolicated stacks and the correct release/dist.
- Unhandled promise rejections appear in the dashboard (test with `Promise.reject(new Error('test'))`).
- Sent events contain no emails, tokens, or request bodies (inspect raw event JSON in Sentry).
- Airplane-mode network failures show inline retry states, not crash fallbacks, and produce no error reports.
- Release Health shows crash-free session data for the new release; the rollout gate threshold is documented.
- `grep -rn "catch (\w*) {}\|catch {}"` over `src/` returns no silent swallows.

## Edge cases & gotchas
- Error boundaries only catch render/lifecycle errors — async callbacks, event handlers, and `setTimeout` errors bypass them and need the global handler.
- Dev-mode RedBox/LogBox masks production behavior: an error that shows a RedBox in dev produces a white screen or crash in release. Always test error UX in a release build.
- Hermes ships bytecode: plain JS source maps won't symbolicate. The build must run `composeSourceMaps` (handled by Sentry's Gradle/Xcode integration); a mismatch between bundle and uploaded map yields garbage frames.
- `release`/`dist` in `Sentry.init` must exactly match the values used when uploading source maps, or events stay minified.
- Setting `ErrorUtils.setGlobalHandler` after `Sentry.init` clobbers Sentry's handler — always chain the previous handler, and prefer Sentry's `onerror` integration.
- `resetErrorBoundary` re-renders the same broken state unless `onReset` clears the cause (refetch, navigation reset) — pair it with `resetKeys` or an explicit recovery action.
- Crashlytics only uploads on next launch after a crash; during validation, relaunch the app before checking the console.
- OTA updates ([[rn-quality-ota-updates]]) change the JS bundle: each OTA release needs its own source map upload with a distinct `dist`, or post-update crashes are unreadable.

## References
- Sentry React Native docs: https://docs.sentry.io/platforms/react-native/
- Sentry RN source maps (Hermes): https://docs.sentry.io/platforms/react-native/sourcemaps/
- Sentry Release Health: https://docs.sentry.io/product/releases/health/
- react-error-boundary: https://github.com/bvaughn/react-error-boundary
- React Native Firebase Crashlytics: https://rnfirebase.io/crashlytics/usage
- React docs — error boundaries: https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary
- ErrorUtils in React Native source: https://github.com/facebook/react-native/blob/main/packages/react-native/Libraries/vendor/core/ErrorUtils.js

## Related skills
- [[rn-quality-unit-testing]] - throw in a child component and assert fallback/report behavior in tests
- [[rn-quality-ota-updates]] - hotfix path for JS-level crashes found via crash reports
- [[rn-quality-security]] - PII scrubbing and what data may leave the device in reports
- [[rn-quality-full-app-review]] - error handling as one axis of a whole-app quality audit
