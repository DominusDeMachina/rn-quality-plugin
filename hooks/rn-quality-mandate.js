#!/usr/bin/env node
// Claude Code plugin hook: when the current project is a React Native app,
// inject the RN Quality mandatory-skill policy into context. Injects on
// session start (including resume/compact) and once per session before the
// first file edit. Exits silently everywhere else; never blocks the tool call.

const fs = require("fs");
const os = require("os");
const path = require("path");

const POLICY = [
  "RN Quality plugin policy (this project is a React Native app and the rn-quality plugin is installed):",
  "- RN Quality skills are MANDATORY when writing or changing code in this project.",
  "- New or changed components, hooks, and flows need tests per rn-quality-unit-testing; critical user journeys (auth, checkout, onboarding) need E2E coverage per rn-quality-e2e-testing.",
  "- UI changes follow rn-quality-accessibility: roles, labels, touch targets, font scaling, and reduced motion.",
  "- Changes touching credentials, storage, network, WebViews, or incoming URLs follow rn-quality-security and rn-quality-deep-linking. Never store tokens in AsyncStorage or plain MMKV; never put secrets in the JS bundle; treat every deep link as untrusted input.",
  "- Error paths follow rn-quality-error-handling: boundaries, crash reporting, and source-map upload.",
  "- Release and update configuration follows rn-quality-ota-updates: OTA may only change JS/assets; native changes need a store build and runtime version bump.",
  "- Start pre-launch, store-readiness, or broad reviews with rn-quality-full-app-review."
].join("\n");

function main() {
  const event = process.argv[2] === "pre-tool-use" ? "PreToolUse" : "SessionStart";
  let input = {};
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  } catch {
    input = {};
  }

  const filePath = input.tool_input && input.tool_input.file_path;
  const startDir = filePath ? path.dirname(path.resolve(filePath)) : input.cwd || process.cwd();
  if (!isReactNativeProject(startDir)) return;

  if (event === "PreToolUse") {
    const sessionId = String(input.session_id || "global").replace(/[^A-Za-z0-9_-]/g, "");
    const marker = path.join(os.tmpdir(), `rn-quality-mandate-${sessionId}`);
    if (fs.existsSync(marker)) return;
    try {
      fs.writeFileSync(marker, "");
    } catch {
      // If the marker cannot be written, still inject once rather than fail.
    }
  }

  process.stdout.write(
    `${JSON.stringify({
      hookSpecificOutput: {
        hookEventName: event,
        additionalContext: POLICY
      }
    })}\n`
  );
}

function isReactNativeProject(startDir) {
  let dir = startDir;
  for (let i = 0; i < 20; i += 1) {
    const pkgPath = path.join(dir, "package.json");
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
        const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies };
        if (deps["react-native"] || deps.expo) return true;
      } catch {
        // Unparseable package.json: keep walking up.
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return false;
}

try {
  main();
} catch {
  // A hook failure must never break the session.
}
process.exit(0);
