// Shared set-up for the VS Code extension tests.
// - Chooses the extension under test: the released one (vscode-extension/) by default, or the preview
//   (vscode-extension-preview/) when L3_TARGET=preview.
// - Builds a throw-away sandbox in the system temp folder with fake Claude Code and MCP settings, so the tests
//   never read your own ~/.claude.json or ~/.copilot/mcp-config.json and never call a real model.
// - Puts a fake `claude` command (fake-claude.js) first on PATH.
// Runs on macOS and Linux (or WSL / Git Bash on Windows): the fake claude is started through its #! line.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");

const PREVIEW = /^preview$/i.test(process.env.L3_TARGET || "");
const REPO = path.resolve(__dirname, "..", "..");
const EXT = path.join(REPO, PREVIEW ? "vscode-extension-preview" : "vscode-extension");
const NS = PREVIEW ? "l3specPreview" : "l3spec";                       // command and setting prefix
const WORKDIR = PREVIEW ? "l3spec-preview-claude-code" : "l3spec-claude-code";   // Claude Code's empty working folder

// The sandbox.
const T = fs.mkdtempSync(path.join(os.tmpdir(), "l3spec-test-"));
const write = (rel, text) => { const p = path.join(T, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const WS = path.join(T, "ws");                                           // the VS Code workspace folder
// Claude Code's settings: three user servers, and one server added for the workspace folder.
write("home/.claude.json", JSON.stringify({
  mcpServers: { knowledge: { command: "x" }, "nfr-standards": { command: "y" }, "jira-write": { command: "z" } },
  projects: { [WS]: { mcpServers: { "local-one": { command: "l" } } } },
}));
write("ws/.mcp.json", JSON.stringify({ mcpServers: { "proj-one": { command: "p" } } }));
// GitHub Copilot's MCP file, with every case the conversion handles.
write("copilot/mcp-config.json", JSON.stringify({ mcpServers: {
  knowledge: { type: "local", command: "dup", tools: ["*"] },
  "kos-apps": { type: "local", command: "node", args: ["/opt/kos/server.js", "--fast"], env: { KOS_TOKEN: "xxx" }, tools: ["*"] },
  "nfr-http": { type: "http", url: "https://nfr.example/mcp", headers: { Authorization: "Bearer xxx" }, tools: ["*"] },
  limited: { type: "stdio", command: "lim", tools: ["find_app", "get_nfr"] },
  withcwd: { type: "local", command: "./run.sh", cwd: "/opt/x" },
  broken: { type: "local" },
  odd: { type: "ws", url: "wss://x" },
} }, null, 1));
write("copilot2/mcp-config.json", "{ not json");
fs.mkdirSync(path.join(T, "no-copilot"), { recursive: true });
// The fake claude command.
const fake = path.join(__dirname, "fake-claude.js");
fs.chmodSync(fake, 0o755);
fs.mkdirSync(path.join(T, "bin"), { recursive: true });
fs.symlinkSync(fake, path.join(T, "bin", "claude"));

process.env.CLAUDE_CONFIG_DIR = path.join(T, "home");
process.env.COPILOT_HOME = path.join(T, "no-copilot");
process.env.PATH = path.join(T, "bin") + path.delimiter + process.env.PATH;
process.env.FAKE_SLOW_FLAG = path.join(T, "slow-flag");

// The extension reads media/web/index.html. Build the extension first (npm run build) to test the real page;
// otherwise a stub page is written so the host-side tests can still run.
const index = path.join(EXT, "media", "web", "index.html");
if (!fs.existsSync(index)) {
  fs.mkdirSync(path.dirname(index), { recursive: true });
  fs.writeFileSync(index, "<html><head></head><body><script src=\"js/app.js\"></script></body></html>");
}

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m); }
process.on("exit", () => {
  console.log("-- " + pass + " passed, " + fail + " failed (" + (PREVIEW ? "preview" : "released") + " extension)");
  try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) { /* left in the temp folder */ }
  if (fail) process.exitCode = 1;
});

module.exports = { EXT, NS, WORKDIR, T, WS, PREVIEW, ok };
