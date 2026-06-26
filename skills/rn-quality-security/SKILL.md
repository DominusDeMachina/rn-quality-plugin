---
name: rn-quality-security
description: "Use when hardening a React Native app's security posture — secrets leaking into the JS bundle, `.env`/`react-native-config` misuse, token storage in AsyncStorage or MMKV, `react-native-keychain`, `expo-secure-store`, certificate pinning, `react-native-ssl-pinning`, ATS, `cleartextTrafficPermitted`, WebView `injectedJavaScript`/`originWhitelist`, npm audit findings, jailbreak/root detection, or OWASP MASVS compliance. Applies a defensive, MASVS-aligned hardening checklist for an app you own: secrets server-side, credentials in Keychain/Keystore, strict TLS, hardened WebViews, validated inputs, and honest limits on client-side controls."
---

# React Native Security Hardening

## When to use
The team is hardening their own app before release, responding to a pentest or MASVS audit, deciding where to store tokens, evaluating certificate pinning, embedding a WebView, or asking whether API keys in `.env` are safe. Also use when reviewing dependencies for supply-chain risk or scrubbing PII from logs.

## What this skill does (single responsibility)
Applies a defensive hardening checklist to a React Native app: threat-model the shipped JS bundle, move secrets server-side, store credentials in platform secure storage, enforce strict TLS with deliberate pinning decisions, harden WebViews, and keep PII out of telemetry. Out of scope: deep link/URL input validation details ([[rn-quality-deep-linking]]), crash reporting and logging architecture ([[rn-quality-error-handling]]), and OTA update signing/integrity ([[rn-quality-ota-updates]]).

## Workflow
1. **Start from the threat model: the bundle is public.** The JS bundle ships on every device and is trivially extractable (`unzip app.apk`, then read `index.android.bundle`; Hermes bytecode disassembles with hermes-dec). Assume an attacker reads every string in it.
2. **Audit for embedded secrets.** Grep the source and a release bundle for API keys, signing secrets, and credentials. `react-native-config` and `.env` files are compile-time string substitution — they hide values from git, not from attackers. Move every real secret behind your backend; the app should receive short-lived, scoped, per-user tokens only.
3. **Fix credential storage.** Tokens, refresh tokens, and credentials go in iOS Keychain / Android Keystore via `react-native-keychain` or `expo-secure-store`, with `accessible`/`accessControl` options chosen deliberately. Never AsyncStorage. Encrypted MMKV with a key held in JS is obfuscation, not a security boundary — the key ships in the same bundle.
4. **Verify TLS posture.** HTTPS everywhere; keep iOS App Transport Security exceptions and Android `cleartextTrafficPermitted` out of release builds (check `Info.plist` and `network_security_config.xml`). Decide on certificate pinning with a rotation plan (see gotchas) — pinning without one is an outage waiting to happen.
5. **Harden every WebView.** Set `originWhitelist` to explicit origins, never load untrusted/user-supplied URLs into a WebView that has `injectedJavaScript` or message handlers, and prefer `Linking.openURL` for third-party content.
6. **Treat deep links and all URL params as untrusted input.** Validate against an allowlist before navigation or display; details in [[rn-quality-deep-linking]].
7. **Run dependency hygiene.** `npm audit` (or socket.dev-style review) in CI, committed lockfiles, and explicit review of any new dependency with native code — a native SDK runs with full app privileges and is supply-chain risk.
8. **Add raise-the-bar measures last, with honest expectations.** Jailbreak/root detection (`jail-monkey`) and code obfuscation slow casual attackers; they stop nobody determined. Never let them substitute for steps 2–7.
9. **Scrub PII from logs and crash reports.** No tokens, emails, or user content in `console.log` or breadcrumbs; wire redaction into the reporting layer ([[rn-quality-error-handling]]).

## Code patterns

Storing credentials in platform secure storage:

```ts
import * as Keychain from 'react-native-keychain';

await Keychain.setGenericPassword('session', refreshToken, {
  service: 'com.example.app.session',
  accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE,
});

const creds = await Keychain.getGenericPassword({ service: 'com.example.app.session' });
if (creds) authenticate(creds.password);
```

Expo equivalent:

```ts
import * as SecureStore from 'expo-secure-store';

await SecureStore.setItemAsync('refreshToken', token, {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  requireAuthentication: true,
});
```

Anti-pattern — a "secret" in the bundle (extractable from any release build):

```ts
// .env: STRIPE_SECRET_KEY=sk_live_...   <- compile-time substitution, ships as plaintext
import Config from 'react-native-config';
fetch(`https://api.stripe.com/v1/charges`, {
  headers: { Authorization: `Bearer ${Config.STRIPE_SECRET_KEY}` }, // NEVER
});
// Correct: app calls YOUR backend with a short-lived user token; backend holds the key.
```

Android network security config (`android/app/src/main/res/xml/network_security_config.xml`):

```xml
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config>
    <domain includeSubdomains="true">api.example.com</domain>
    <pin-set expiration="2027-06-01">
      <pin digest="SHA-256">primaryIntermediateCAPinBase64=</pin>
      <pin digest="SHA-256">backupPinBase64=</pin> <!-- always ship a backup pin -->
    </pin-set>
  </domain-config>
</network-security-config>
```

Hardened WebView:

```tsx
import { WebView } from 'react-native-webview';

<WebView
  source={{ uri: 'https://app.example.com/help' }}
  originWhitelist={['https://app.example.com']}
  javaScriptCanOpenWindowsAutomatically={false}
  onShouldStartLoadWithRequest={(req) =>
    req.url.startsWith('https://app.example.com/')
  }
/>
// Never combine injectedJavaScript / onMessage with untrusted or user-supplied URLs.
```

## Verification
- Unzipping a release APK/IPA and grepping the bundle (`strings index.android.bundle | grep -iE 'sk_live|api[_-]?key|secret'`) finds no secrets.
- `react-native-keychain`/`expo-secure-store` is the only storage path for tokens; repo-wide grep for `AsyncStorage.setItem` shows no credential writes.
- Release `Info.plist` has no broad `NSAllowsArbitraryLoads`; `network_security_config.xml` keeps cleartext off.
- If pinned: a test against a host with a rotated leaf cert still connects (intermediate-CA pin or backup pin works); pin expiration date is tracked.
- Every WebView has an explicit `originWhitelist` and no `injectedJavaScript` on third-party content.
- `npm audit --audit-level=high` passes in CI; lockfile is committed and CI installs with `npm ci`.
- Crash reports and logs from a test session contain no tokens or PII.

## Edge cases & gotchas
- "Public" keys (Firebase config, Maps keys, analytics write keys) may legitimately ship in the bundle — but restrict them server-side (key restrictions, bundle ID allowlists) since anyone can extract them.
- Pin rotation can brick the app: a leaf-certificate pin dies on every cert renewal, and users on old app versions can't be force-updated. Pin the intermediate CA or include expiring backup pins, and only pin at all if you control the rotation calendar.
- `react-native-ssl-pinning` replaces your fetch client; pinning via native config (ATS/`network_security_config`) covers only OS-level networking — verify which stack your HTTP library actually uses.
- `Keychain.ACCESSIBLE.ALWAYS` defeats the purpose; `WHEN_UNLOCKED_THIS_DEVICE_ONLY` also excludes the item from cloud backups, which is usually what you want for tokens.
- Keystore entries can be invalidated when the user changes biometrics (`BIOMETRY_CURRENT_SET`); handle the "credentials gone" path by re-authenticating, not crashing.
- Root/jailbreak detection is bypassable by Frida/Magisk hide in minutes; report it as a signal to your backend rather than hard-blocking, unless compliance requires blocking.
- Hermes bytecode is not encryption — decompilers recover strings and control flow. Obfuscation budgets are better spent moving logic server-side.
- Debug-only tooling (Flipper network logs, dev menu) must be stripped from release; verify with a release-mode build, not `__DEV__` assumptions.

## References
- OWASP MASVS: https://mas.owasp.org/MASVS/
- OWASP MASTG (testing guide): https://mas.owasp.org/MASTG/
- React Native security docs: https://reactnative.dev/docs/security
- react-native-keychain: https://github.com/oblador/react-native-keychain
- expo-secure-store: https://docs.expo.dev/versions/latest/sdk/securestore/
- Android network security config: https://developer.android.com/privacy-and-security/security-config
- react-native-webview security guide: https://github.com/react-native-webview/react-native-webview/blob/master/docs/Guide.md

## Related skills
- [[rn-quality-deep-linking]] - validating incoming URLs and auth-gating deep-linked routes
- [[rn-quality-error-handling]] - PII redaction in logs and crash reports
- [[rn-quality-ota-updates]] - signed updates and OTA payload integrity
- [[rn-quality-full-app-review]] - security as one axis of a whole-app quality audit
