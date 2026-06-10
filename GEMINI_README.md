# RN Quality For Gemini CLI

The Gemini CLI extension is generated into `gemini-extension/` from the shared skills in `skills/`. Each skill becomes a `/rn-quality-*` command with the full skill instructions embedded.

## Install

From a local checkout or the installed npm package:

```bash
npm install -g rn-quality-plugin
rn-quality-plugin install gemini --force
```

Or install the extension directory directly:

```bash
gemini extensions install "$(rn-quality-plugin path gemini)"
```

## Invocation

```text
/rn-quality-full-app-review
/rn-quality-unit-testing
/rn-quality-e2e-testing
/rn-quality-accessibility
/rn-quality-security
/rn-quality-error-handling
/rn-quality-ota-updates
/rn-quality-deep-linking
```

For broad reviews, start with `/rn-quality-full-app-review`.

## Regenerating

The extension is build output. Edit the skills in `skills/`, then:

```bash
npm run build
npm run check
```

This rewrites `gemini-extension/commands/*.toml`, `gemini-extension/GEMINI.md`, and `gemini-extension/gemini-extension.json`.
