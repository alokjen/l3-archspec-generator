// Test helper: runs vscode-extension/folder.js for the webview test. One JSON request per line in, one reply per line out.
// The folder picker answers with $PICK_DIR.
"use strict";
const Module = require("module"), path = require("path"), readline = require("readline");
const vscode = { Uri: { file: (p) => ({ fsPath: p }) }, window: { showOpenDialog: async () => (process.env.PICK_DIR ? [{ fsPath: process.env.PICK_DIR }] : undefined),
  showInformationMessage: async () => { asked++; return "Allow (read only)"; } } };
let asked = 0;
const load = Module._load;
Module._load = function (req, ...a) { return req === "vscode" ? vscode : load.call(this, req, ...a); };
const F = require(path.join(__dirname, "..", "..", "vscode-extension", "folder.js"));
const rl = readline.createInterface({ input: process.stdin });
rl.on("line", async (line) => {
  const m = JSON.parse(line);
  try { process.stdout.write(JSON.stringify({ ok: true, result: m.op === "sharedAsked" ? { asked } : await F.handle(m, () => {}) }) + "\n"); }
  catch (e) { process.stdout.write(JSON.stringify({ ok: false, code: e.code || "", message: e.message }) + "\n"); }
});
