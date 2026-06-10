# rn-quality

A multi-platform React Native quality plugin bundling 8 shared Agent Skills for Codex, Claude Code, and Gemini CLI, covering the non-performance side of React Native best practices: testing, accessibility, security, error handling, OTA updates, and deep linking.

The orchestrator skill `rn-quality-full-app-review` surveys a React Native app end to end and dispatches to the specific skill that owns each fix.

Performance auditing is owned by the sibling [`rn-perf-plugin`](../rn-perf-plugin) and its `rn-perf-full-app-test` orchestrator.

## Documentation

- [INSTALL.md](./INSTALL.md) - package installation, publishing, and verification.
- [CODEX_README.md](./CODEX_README.md) - Codex plugin setup and invocation.
- [CLAUDE_README.md](./CLAUDE_README.md) - Claude Code plugin setup and marketplace use.
- [GEMINI_README.md](./GEMINI_README.md) - Gemini CLI extension setup and generated commands.
- [POWER.md](./POWER.md) - routing rules, guardrails, and release maintenance checks.

## Package

The npm package name is `rn-quality-plugin`.

```bash
npm install -g rn-quality-plugin
```

The package ships:

- Codex plugin metadata in `.codex-plugin/plugin.json`
- Claude Code plugin metadata in `.claude-plugin/plugin.json`
- Shared Agent Skills in `skills/`
- Gemini CLI extension output in `gemini-extension/`
- Platform-specific README files for Codex, Claude Code, and Gemini CLI
- A small helper CLI at `rn-quality-plugin`

The helper CLI exposes package paths and local installs:

```bash
rn-quality-plugin path [codex|claude|gemini|claude-marketplace]
rn-quality-plugin install codex [--force]
rn-quality-plugin install gemini [--force]
rn-quality-plugin install all [--force]
```

## Starter Prompts

Use the platform's invocation syntax for these shared skill names:

- `rn-quality-full-app-review` to review a React Native app end to end.
- `rn-quality-unit-testing` to set up Jest and React Native Testing Library.
- `rn-quality-e2e-testing` to add Maestro or Detox flows for critical journeys.
- `rn-quality-security` to harden token storage, TLS, and WebViews.
- `rn-quality-deep-linking` to wire universal links and app links correctly.

## Mandatory Use Via Claude Code Hook

The package ships a Claude Code plugin hook in `hooks/` (referenced from `.claude-plugin/plugin.json`). When the plugin is installed and the working project depends on `react-native` or `expo`, the hook injects the RN Quality mandatory-skill policy into context at session start (including resume and post-compaction) and once more right before the first file edit of the session. Non-React-Native projects are untouched, and the hook never blocks a tool call.

Codex and Gemini CLI have no hook mechanism, so the mandate travels differently there: add the `AGENTS.md` snippet from [CODEX_README.md](./CODEX_README.md) to the target project for Codex, and the generated `gemini-extension/GEMINI.md` context file carries the mandate for Gemini CLI automatically.

## Audit Guardrails

Use the same loop for every quality change: audit, fix the smallest justified gap, re-verify with the same evidence source.

Evidence requirements:

- Record concrete evidence before suggesting a fix: failing or missing tests, screen reader output, grep hits for insecure storage, store console warnings, crash-free rates.
- Check library versions before API-specific advice, especially Detox, react-navigation, expo-updates, and Sentry SDK majors.
- Treat lint output and code shape as supporting context; the primary evidence is observable behavior on device or in CI.

Security requirements:

- Review shell commands before running them and prefer pinned tooling in docs or CI.
- Do not pipe remote install scripts directly into a shell.
- Treat new packages, native SDKs, and OTA update channels as supply-chain changes.
- Treat every incoming deep link URL and WebView payload as untrusted input.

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

## Skills

### Orchestrator

- **rn-quality-full-app-review** - end-to-end quality review; dispatches to the skills below

### Testing

- **rn-quality-unit-testing** - Jest, React Native Testing Library, hooks, and native module mocks
- **rn-quality-e2e-testing** - Maestro and Detox flows for critical user journeys

### Accessibility

- **rn-quality-accessibility** - screen readers, font scaling, touch targets, and reduced motion

### Security

- **rn-quality-security** - secure storage, TLS/pinning, WebView hardening, and supply-chain hygiene

### Reliability

- **rn-quality-error-handling** - error boundaries, crash reporting, source maps, and release health

### Delivery

- **rn-quality-ota-updates** - expo-updates/EAS Update channels, runtime versions, and rollbacks
- **rn-quality-deep-linking** - custom schemes, universal links, app links, and navigation wiring

## License

MIT
