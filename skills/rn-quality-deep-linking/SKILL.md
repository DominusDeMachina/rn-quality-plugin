---
name: rn-quality-deep-linking
description: Use when implementing or debugging React Native deep links — custom URL schemes, iOS Universal Links, Android App Links, `apple-app-site-association`, `assetlinks.json`, `android:autoVerify`, `applinks:` entitlements, react-navigation `linking` config, expo-router routes, `Linking.getInitialURL`, `addEventListener('url')`, deferred deep links, Branch/AppsFlyer attribution, or links that open the browser instead of the app. Wires all three link layers end to end, maps URLs into navigation for cold and warm starts, and treats every incoming URL as untrusted input.
---

# Deep Linking & Universal/App Links

## When to use
The team is adding deep links, links open Safari/Chrome instead of the app, `autoVerify` fails, Universal Links work in Notes but not elsewhere, cold-start links land on the wrong screen, push notifications must route to screens, or marketing wants install attribution from links.

## What this skill does (single responsibility)
Implements and verifies the full deep linking stack: custom schemes, iOS Universal Links, Android App Links, their server-side association files, and the react-navigation/expo-router wiring that turns URLs into screens on both cold and warm starts. Out of scope: broader input-validation and platform hardening ([[rn-quality-security]]) and writing the automated launch-via-link test suites ([[rn-quality-e2e-testing]]).

## Workflow
1. **Check versions and stack.** Confirm `@react-navigation/native` (v6/v7) or `expo-router`, and whether the project is Expo-managed (config via `app.json` + `npx expo prebuild`) or bare (edit `Info.plist` / `AndroidManifest.xml` directly).
2. **Pick layers deliberately.** Three layers exist:
   - Custom URL schemes (`myapp://`) — easy but insecure: any installed app can claim the same scheme and intercept the link. Acceptable only as an OAuth redirect fallback, and only with PKCE.
   - iOS Universal Links — `https://` links bound to your domain via an `apple-app-site-association` (AASA) file and the `applinks:` entitlement.
   - Android App Links — `https://` links verified via `assetlinks.json` and an `android:autoVerify="true"` intent filter.
   Production apps should use verified `https` links for anything user-facing or sensitive.
3. **Publish the association files.** AASA at `https://example.com/.well-known/apple-app-site-association` (JSON, no extension, served as `application/json`); `assetlinks.json` at `https://example.com/.well-known/assetlinks.json` with the release signing cert's SHA-256 fingerprint (plus Play App Signing's fingerprint).
4. **Configure the app side.** iOS: `com.apple.developer.associated-domains` entitlement with `applinks:example.com`. Android: `VIEW`/`BROWSABLE` intent filter with `autoVerify`. Expo: `ios.associatedDomains` and `android.intentFilters` in `app.json`, then `npx expo prebuild`.
5. **Wire navigation.** react-navigation: a `linking` object with `prefixes` and a `config` path map, passed to `NavigationContainer`; override `getInitialURL`/`subscribe` to also accept URLs from custom sources like push notifications. expo-router: file-based routes are the link map; set `scheme` in `app.json`.
6. **Handle cold vs warm start.** Cold start delivers the URL via `Linking.getInitialURL()`; a running app gets `Linking.addEventListener('url', ...)`. react-navigation and expo-router abstract both when `linking` is configured — don't double-handle.
7. **Validate every incoming URL.** Allowlist paths and param shapes, reject anything else to a safe screen, never feed URL params into WebView URLs, and auth-gate protected routes so a link cannot skip login ([[rn-quality-security]]).
8. **Decide on deferred deep links early.** Install → first-open attribution (link clicked before the app was installed) does not exist out of the box; it requires Branch, AppsFlyer, or similar.
9. **Test on both platforms** with `npx uri-scheme`, `xcrun simctl openurl`, and `adb shell am start`, then automate the flows ([[rn-quality-e2e-testing]]).

## Code patterns

react-navigation linking config with custom sources (e.g. push notifications):

```tsx
import { Linking } from 'react-native';
import messaging from '@react-native-firebase/messaging';

const linking = {
  prefixes: ['https://example.com', 'myapp://'],
  config: {
    screens: {
      Home: '',
      Product: 'products/:id',
      Order: { path: 'orders/:orderId', parse: { orderId: String } },
      NotFound: '*',
    },
  },
  async getInitialURL() {
    const url = await Linking.getInitialURL();
    if (url) return url;
    const message = await messaging().getInitialNotification(); // cold start via push
    return message?.data?.deepLink ?? null;
  },
  subscribe(listener) {
    const sub = Linking.addEventListener('url', ({ url }) => listener(url));
    const unsubPush = messaging().onNotificationOpenedApp((m) => {
      if (m.data?.deepLink) listener(m.data.deepLink);
    });
    return () => { sub.remove(); unsubPush(); };
  },
};

<NavigationContainer linking={linking} fallback={<Splash />} />
```

Expo config (`app.json`) — scheme, Universal Links, App Links:

```json
{
  "expo": {
    "scheme": "myapp",
    "ios": { "associatedDomains": ["applinks:example.com"] },
    "android": {
      "intentFilters": [{
        "action": "VIEW",
        "autoVerify": true,
        "data": [{ "scheme": "https", "host": "example.com", "pathPrefix": "/products" }],
        "category": ["BROWSABLE", "DEFAULT"]
      }]
    }
  }
}
```

Association files:

```json
// https://example.com/.well-known/apple-app-site-association
{ "applinks": { "details": [
  { "appIDs": ["TEAMID.com.example.app"],
    "components": [{ "/": "/products/*" }, { "/": "/orders/*" }] }
] } }

// https://example.com/.well-known/assetlinks.json
[{ "relation": ["delegate_permission/common.handle_all_urls"],
   "target": { "namespace": "android_app", "package_name": "com.example.app",
     "sha256_cert_fingerprints": ["AA:BB:...:FF"] } }]
```

Validate before navigating; auth-gate protected routes:

```tsx
const ALLOWED = [/^\/products\/[\w-]{1,64}$/, /^\/orders\/\d{1,12}$/];

function sanitizeDeepLink(url: string): string | null {
  const { pathname } = new URL(url);
  return ALLOWED.some((re) => re.test(pathname)) ? pathname : null;
}
// In the navigator: protected screens render <AuthGate> that redirects to Login,
// stashing the intended path to resume after sign-in — a link must not skip auth.
```

Manual testing:

```bash
npx uri-scheme open "myapp://products/42" --ios
xcrun simctl openurl booted "https://example.com/products/42"
adb shell am start -W -a android.intent.action.VIEW -d "https://example.com/products/42" com.example.app
adb shell pm get-app-links com.example.app   # check App Links verification state
```

## Verification
- `adb shell pm get-app-links com.example.app` shows `verified` for the domain.
- Apple's CDN serves your AASA: `curl https://app-site-association.cdn-apple.com/a/v1/example.com` returns the current file.
- Tapping an `https` link in Mail/Gmail (not Notes-paste) opens the app directly on both platforms, on a release build signed with the production cert.
- Cold start and warm start with the same URL land on the same screen with correct params.
- A deep link to a protected route while signed out shows login, then resumes to the intended screen.
- Malformed or non-allowlisted URLs land on a safe fallback screen, never a crash or a WebView.

## Edge cases & gotchas
- AASA files are fetched by Apple's CDN and cached on device at install; changes take time to propagate and won't apply until reinstall/update. Develop with `?mode=developer` in the entitlement on dev builds.
- Universal Links don't fire on redirects: if the tapped URL 301s to your domain, iOS opens the browser. Fragments (`#...`) are also not matched by AASA `components`.
- iOS deliberately opens the browser if the user previously chose "Open in Safari" via the banner — not a config bug.
- `assetlinks.json` must list the Play App Signing certificate fingerprint, not (only) your upload key — `autoVerify` fails silently otherwise.
- Custom schemes are first-come-first-served; a malicious app can register `myapp://` and capture OAuth codes — hence PKCE is mandatory, and verified `https` redirects are better.
- With react-navigation's `linking` configured, do not also call `Linking.getInitialURL` in app code — you'll navigate twice.
- expo-router owns the URL map via the file system; adding a parallel react-navigation `linking` config conflicts with it.
- Deferred deep links (clicked pre-install) require Branch/AppsFlyer fingerprinting or Play Install Referrer; the OS APIs alone cannot deliver them.

## References
- React Navigation deep linking: https://reactnavigation.org/docs/deep-linking/
- React Navigation linking config: https://reactnavigation.org/docs/configuring-links/
- Expo linking guide: https://docs.expo.dev/guides/linking/
- Expo router universal links: https://docs.expo.dev/router/advanced/native-intent/
- Apple Universal Links: https://developer.apple.com/documentation/xcode/supporting-associated-domains
- Android App Links verification: https://developer.android.com/training/app-links/verify-android-applinks
- RFC 7636 (PKCE): https://datatracker.ietf.org/doc/html/rfc7636

## Related skills
- [[rn-quality-security]] - URL/param validation, OAuth PKCE, and WebView hardening for link payloads
- [[rn-quality-e2e-testing]] - automating launch-via-deep-link flows in Detox/Maestro
- [[rn-quality-full-app-review]] - deep linking as one axis of a whole-app quality audit
