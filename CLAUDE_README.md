# RN Quality For Claude Code

Claude Code can load this package directly as a plugin directory. The package includes Claude plugin metadata in `.claude-plugin/plugin.json` and shared RN Quality skills in `skills/`.

```bash
claude --plugin-dir "$(pwd)"
```

## Installed Package

After installing the npm package globally:

```bash
npm install -g rn-quality-plugin
claude --plugin-dir "$(rn-quality-plugin path claude)"
```

## Marketplace Install

For marketplace-style npm distribution, this repo includes `marketplaces/claude-npm/.claude-plugin/marketplace.json`. After publishing the npm package:

```bash
claude plugin marketplace add "$(rn-quality-plugin path claude-marketplace)"
claude plugin install rn-quality@rn-quality-marketplace
```

## Invocation

Claude Code invokes plugin skills with the plugin namespace:

```text
/rn-quality:rn-quality-full-app-review
/rn-quality:rn-quality-unit-testing
/rn-quality:rn-quality-e2e-testing
/rn-quality:rn-quality-security
/rn-quality:rn-quality-deep-linking
```

For broad reviews, pre-launch checks, or store-readiness audits, start with `/rn-quality:rn-quality-full-app-review`.

## Automatic Mandate Hook

Installing the plugin is enough to make the skills mandatory — no per-project setup needed. The plugin ships hooks (`hooks/hooks.json`, referenced from `.claude-plugin/plugin.json`) that detect whether the working project depends on `react-native` or `expo` and, if so, inject the RN Quality mandatory-skill policy into Claude's context:

- **SessionStart** (startup, resume, and post-compaction) — the policy is present from the first message and survives context compaction.
- **PreToolUse** on `Edit|Write|MultiEdit|NotebookEdit` — re-injected once per session right before the first file edit, so it is fresh exactly when code changes begin.

The hook is read-only: it never blocks or auto-approves a tool call, and it stays silent in non-React-Native projects. To opt out, disable or uninstall the plugin (`/plugin`), or remove the hook entries via `/hooks`.

## Project CLAUDE.md Guidance

The hook above already enforces the policy wherever the plugin is installed. Add the snippet below to the target app's `CLAUDE.md` only as reinforcement — for example, for teammates who use the skills from a checkout without installing the plugin:

```md
## Mandatory RN Quality Skills

React Native project. For quality-sensitive work, use the RN Quality Claude Code plugin before implementation.

- Start broad reviews, pre-launch checks, or store-readiness audits with `/rn-quality:rn-quality-full-app-review`.
- Use the matching `/rn-quality:rn-quality-*` command before changing tests, accessibility props, credential storage, TLS or WebView configuration, error boundaries, crash reporting, OTA update channels, or deep link handling.
- Never store tokens or secrets in the JS bundle, .env files, AsyncStorage, or plain MMKV; use Keychain/Keystore.
- Treat every deep link URL and WebView payload as untrusted input.
- OTA updates may only change JS and assets; native changes require a store build.
```
