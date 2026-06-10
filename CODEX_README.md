# RN Quality For Codex

This package ships Codex plugin metadata in `.codex-plugin/plugin.json` and shared RN Quality skills in `skills/`. Each skill directory also includes a Codex agent manifest at `agents/openai.yaml`.

## Install

After installing the npm package globally:

```bash
npm install -g rn-quality-plugin
rn-quality-plugin install codex --force
```

The install command copies the plugin into the local Codex plugins directory and registers it in the personal Codex marketplace file.

## Invocation

Codex invokes skills with the `$` prefix:

```text
$rn-quality-full-app-review
$rn-quality-unit-testing
$rn-quality-e2e-testing
$rn-quality-accessibility
$rn-quality-security
$rn-quality-error-handling
$rn-quality-ota-updates
$rn-quality-deep-linking
```

For broad reviews, start with `$rn-quality-full-app-review`. It audits testing, accessibility, security, reliability, and delivery, then dispatches to the specific skill that owns each fix.

## AGENTS.md Guidance

Add project guidance to the target React Native app's `AGENTS.md` when RN Quality should be mandatory:

```md
## Mandatory RN Quality Skills

React Native project. For quality-sensitive work, use the RN Quality skills before implementation.

- Start broad reviews or store-readiness audits with $rn-quality-full-app-review.
- Use the matching $rn-quality-* skill before changing tests, accessibility props, credential storage, TLS or WebView configuration, error boundaries, crash reporting, OTA update channels, or deep link handling.
- Never store tokens or secrets in the JS bundle, .env files, AsyncStorage, or plain MMKV; use Keychain/Keystore.
- Treat every deep link URL and WebView payload as untrusted input.
```
