---
name: rn-quality-unit-testing
description: Use when a React Native app needs component, hook, or unit tests with Jest and React Native Testing Library, or has problems around `@testing-library/react-native`, `jest-expo`, the `react-native` Jest preset, `renderHook`, `userEvent` vs `fireEvent`, `getByRole`/`getByLabelText` queries, mocking `react-native-reanimated`/`react-native-gesture-handler`/`@react-native-async-storage/async-storage`, MSW network mocking, fake timers hanging, `transformIgnorePatterns` SyntaxError on `import`, snapshot churn, or slow CI test runs. Sets up Jest + RNTL correctly, writes behavior-focused tests with accessible queries and realistic interactions, and tunes mocks and CI speed.
---

# Unit & Component Testing (Jest + RNTL)

## When to use
Writing or fixing tests for React Native components, custom hooks, or plain modules; setting up Jest in a bare RN or Expo project; flaky or hanging tests caused by timers, animations, or unmocked native modules; `SyntaxError: Cannot use import statement outside a module` from untranspiled node_modules; brittle testID-first or snapshot-everything suites; slow Jest runs in CI.

## What this skill does (single responsibility)
Covers in-process JS testing: Jest configuration, React Native Testing Library component tests, `renderHook` hook tests, native-module mocks, and MSW network mocking. Out of scope: full-device end-to-end flows with Maestro or Detox ([[rn-quality-e2e-testing]]), accessibility audits beyond queries ([[rn-quality-accessibility]]), and runtime error-boundary/crash strategy ([[rn-quality-error-handling]]).

## Workflow
1. **Detect the project type and versions.** Read `package.json`: Expo projects should use the `jest-expo` preset; bare RN uses `preset: 'react-native'`. Confirm `jest`, `@testing-library/react-native` (v12.4+ for built-in Jest matchers), and `react-test-renderer` matching the React version.
2. **Set up Jest config and a setup file.** Add `setupFiles`/`setupFilesAfterEnv` for global mocks (reanimated, gesture-handler, async-storage). Tune `transformIgnorePatterns` so RN packages that ship untranspiled ES modules get transformed.
3. **Write tests against behavior, queried by accessibility.** Prefer `getByRole`, `getByLabelText`, `getByText`, `getByDisplayValue`. Reach for `getByTestId` only when no accessible attribute fits — accessible queries double as accessibility pressure ([[rn-quality-accessibility]]).
4. **Use `userEvent` for interactions.** `userEvent.press`/`type` fire realistic event sequences (pressIn/pressOut, keystroke-by-keystroke) and respect disabled state; fall back to `fireEvent` only for events `userEvent` does not cover (e.g. `scroll`, `layout`).
5. **Test hooks with `renderHook`** from `@testing-library/react-native`, wrapping providers via the `wrapper` option and using `act`/`waitFor` for async updates.
6. **Mock the network at the boundary with MSW** (`msw/native` server) instead of mocking `fetch`/axios internals, so tests survive refactors of the data layer.
7. **Audit what is tested.** Delete tests asserting implementation details (state variable names, style objects, call counts of internal functions) and giant snapshots; keep small targeted snapshots only for stable presentational output. Treat coverage as a signal for untested branches, not a target to game.
8. **Make CI fast.** Set `maxWorkers` appropriate to the runner, cache the Jest cache and node_modules, and keep `transformIgnorePatterns` tight so Babel does not transform all of node_modules.

## Code patterns

Jest config (bare RN; for Expo replace preset with `jest-expo`):

```js
// jest.config.js
module.exports = {
  preset: 'react-native',
  setupFiles: ['./jest.setup.js'],
  setupFilesAfterEnv: ['./jest.setup-after.js'],
  transformIgnorePatterns: [
    'node_modules/(?!(react-native|@react-native|@react-navigation|react-native-.*|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|@shopify/flash-list)/)',
  ],
};
```

Setup file with common native-module mocks:

```js
// jest.setup.js
import 'react-native-gesture-handler/jestSetup';

jest.mock('react-native-reanimated', () =>
  require('react-native-reanimated/mock'),
);

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
```

Component test with accessible queries and userEvent:

```tsx
import { render, screen, waitFor } from '@testing-library/react-native';
import { userEvent } from '@testing-library/react-native';

test('submits the login form', async () => {
  const user = userEvent.setup();
  render(<LoginScreen />);

  await user.type(screen.getByLabelText('Email'), 'a@b.com');
  await user.type(screen.getByLabelText('Password'), 'hunter2');
  await user.press(screen.getByRole('button', { name: 'Sign in' }));

  await waitFor(() =>
    expect(screen.getByText('Welcome back')).toBeOnTheScreen(),
  );
});
```

Hook test with renderHook:

```tsx
import { renderHook, waitFor } from '@testing-library/react-native';

test('useCart totals items', async () => {
  const { result } = renderHook(() => useCart(), {
    wrapper: ({ children }) => <CartProvider>{children}</CartProvider>,
  });
  await waitFor(() => expect(result.current.total).toBe(0));
});
```

MSW server for network mocking:

```ts
// test/server.ts
import { setupServer } from 'msw/native';
import { http, HttpResponse } from 'msw';

export const server = setupServer(
  http.get('https://api.example.com/user', () =>
    HttpResponse.json({ id: '1', name: 'Ada' }),
  ),
);
// jest.setup-after.js: beforeAll(() => server.listen()); afterEach(() => server.resetHandlers()); afterAll(() => server.close());
```

## Verification
- `npx jest` passes locally and in CI with no `Cannot use import statement outside a module` errors.
- Tests query by role/label/text; `getByTestId` appears only where no accessible query exists.
- Interactions go through `userEvent`; pressing a disabled button does not trigger handlers in tests.
- No test asserts styles, internal state, or full-tree snapshots; remaining snapshots are small and reviewed.
- Network-dependent tests pass with the MSW server and fail clearly when a handler is missing (`onUnhandledRequest: 'error'`).
- CI test job time is bounded (e.g. `--maxWorkers=50%` on shared runners) and the Jest cache is restored between runs.

## Edge cases & gotchas
- The reanimated mock must load before components import it — keep it in `setupFiles`, not inside individual tests.
- `jest.useFakeTimers()` plus `userEvent` requires `userEvent.setup({ advanceTimers: jest.advanceTimersByTime })`; otherwise `user.type` hangs awaiting internal delays.
- Fake timers freeze `Animated`/`setTimeout`-driven animations and can deadlock promise-based `waitFor`; prefer real timers unless the test specifically exercises time, and always restore with `jest.useRealTimers()` in `afterEach`.
- `fireEvent.press` fires even on `disabled` pressables and skips pressIn/pressOut — a common source of tests passing while the app is broken.
- `jest-expo` already configures `transformIgnorePatterns` and many Expo mocks; do not copy a bare-RN config into an Expo app.
- MSW in React Native needs `msw/native` and polyfills from `react-native-url-polyfill`/`fast-text-encoding` on older RN versions; the Node `msw/node` server only works under Jest's node environment, which is fine for Jest but not for in-app dev mocking.
- Coverage thresholds on `global` punish new modules; prefer per-directory thresholds or ratchet scripts.
- `renderHook` unmounts on test end; effects with cleanup that talk to native modules need those modules mocked or tests will warn about acts after teardown.

## References
- React Native Testing Library docs: https://callstack.github.io/react-native-testing-library/
- userEvent API: https://callstack.github.io/react-native-testing-library/docs/api/events/user-event
- RN testing overview: https://reactnative.dev/docs/testing-overview
- jest-expo: https://docs.expo.dev/develop/unit-testing/
- AsyncStorage Jest mock: https://react-native-async-storage.github.io/async-storage/docs/advanced/jest
- MSW: https://mswjs.io/docs/

## Related skills
- [[rn-quality-e2e-testing]] - critical user journeys on real builds with Maestro/Detox
- [[rn-quality-accessibility]] - accessible queries here enforce labels/roles that a11y work requires
- [[rn-quality-error-handling]] - testing error boundaries and failure paths exercised here
- [[rn-quality-full-app-review]] - test suite health as part of a whole-app quality audit
