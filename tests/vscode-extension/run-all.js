#!/usr/bin/env node
// Runs every VS Code extension test against the released extension, or the preview with:
//   L3_TARGET=preview node tests/vscode-extension/run-all.js
// Exits with 1 if any check fails.
"use strict";
const cp = require("child_process"), path = require("path");
const tests = ["test-backends.js", "test-process-reuse.js", "test-copilot-mcp.js"];
let failed = false;
for (const t of tests) {
  console.log("== " + t);
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, t)], { stdio: "inherit", env: process.env });
  if (r.status !== 0) failed = true;
}
console.log(failed ? "SOME CHECKS FAILED" : "ALL CHECKS PASSED");
process.exit(failed ? 1 : 0);
