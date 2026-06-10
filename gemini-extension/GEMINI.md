# RN Quality Gemini CLI Extension

RN Quality provides React Native quality commands generated from the shared Agent Skills in this package.

When this extension is installed in a React Native project, RN Quality skills are mandatory when writing or changing code: use the matching `/rn-quality-*` command before changing tests, UI (accessibility), credential storage, TLS or WebView configuration, error handling, crash reporting, OTA update channels, or deep link handling.

Audit before fixing. Capture concrete evidence (failing tests, screen reader output, grep hits, store console warnings), make the smallest justified change, then re-verify.

For broad reviews, start with `/rn-quality-full-app-review`. For specific concerns, use the matching `/rn-quality-*` command.

The source skills are also shipped in the npm package for Codex and Claude Code. Gemini commands embed those instructions so they work without additional setup.
