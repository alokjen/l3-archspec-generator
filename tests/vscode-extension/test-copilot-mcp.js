// Drives the extension host (released or preview, see common.js) with a mocked vscode module and the fake claude.
const Module = require("module"), path = require("path"), fs = require("fs");
const C = require("./common");
const EXT = C.EXT;
let config = {}; const posted = []; let onMsg = null, copilotModels = [], logLines = [];
class CTS { constructor() { this.l = []; this.token = { isCancellationRequested: false, onCancellationRequested: (f) => { this.l.push(f); return { dispose() {} }; } }; } cancel() { this.token.isCancellationRequested = true; this.l.forEach((f) => f()); } dispose() {} }
const vscode = {
  commands: { registerCommand: (n, f) => ({ n, f }) },
  workspace: {
    workspaceFolders: [{ uri: { fsPath: C.T + "/ws" } }],
    getConfiguration: () => ({ get: (k) => config[k], update: async (k, v) => { config[k] = v; } }),
    onDidChangeConfiguration: () => ({ dispose() {} }),
  },
  extensions: { getExtension: () => null },
  ConfigurationTarget: { Global: 1 }, ViewColumn: { One: 1 },
  ThemeIcon: class {}, CancellationTokenSource: CTS, CancellationError: class extends Error {},
  LanguageModelError: class extends Error {},
  Uri: { joinPath: (...a) => ({ p: a }) },
  lm: { selectChatModels: async () => copilotModels, tools: [] },
  window: {
    createOutputChannel: () => ({ appendLine: (l) => logLines.push(l) }),
    showInformationMessage: async () => undefined, showWarningMessage: async () => undefined,
    createWebviewPanel: () => ({
      reveal() {}, onDidDispose() {}, iconPath: null,
      webview: { cspSource: "csp", asWebviewUri: () => "uri", postMessage: (m) => { posted.push(m); if (m.type === "pageToolCall") setTimeout(() => onMsg({ type: "pageToolResult", callId: m.callId, ok: true, result: { total_matches: 1, matches: [{ app_id: "MF4471", query: m.input.query }] } }), 10); },
        onDidReceiveMessage: (f) => { onMsg = f; }, set html(v) { this._h = v; }, get html() { return this._h; } },
    }),
  },
};
const orig = Module._load; Module._load = function (r, ...a) { return r === "vscode" ? vscode : orig.call(this, r, ...a); };
process.env.COPILOT_HOME = C.T + "/copilot";
const ext = require(EXT + "/extension.js");
const ctx = { subscriptions: [], extensionUri: {}, extensionPath: EXT, globalState: { get: () => undefined, update: async () => {} } };
const wait = (pred, ms = 8000) => new Promise((res, rej) => { const t0 = Date.now(); const i = setInterval(() => { const v = pred(); if (v) { clearInterval(i); res(v); } else if (Date.now() - t0 > ms) { clearInterval(i); rej(new Error("timeout")); } }, 20); });
const rec1 = () => JSON.parse(fs.readFileSync(C.T + '/fc1.json'));
const ok = C.ok;
  if (!fs.existsSync(EXT + "/media/web/index.html")) fs.writeFileSync(EXT + "/media/web/index.html", "<html><head></head><body><script src=\"js/app.js\"></script></body></html>");
  ext.activate(ctx);
(async () => {
  fs.mkdirSync(EXT + "/media/web", { recursive: true });
  ext.activate(ctx);
  await ctx.subscriptions.find((s) => s.n === C.NS + ".open").f();
  await wait(() => onMsg);
  const send = async (id, log) => {
    process.env.FAKE_LOG = log;
    onMsg({ type: "sample", id, input: [{ role: "user", content: "Phase X " + id }], useTools: true, pageTools: [] });
    const d = await wait(() => posted.find((m) => m.id === id && (m.type === "sampleDone" || m.type === "sampleError")));
    const r = JSON.parse(fs.readFileSync(log)); const a = r.args;
    return { d, a, val: (f) => a[a.indexOf(f) + 1] };
  };
  config = { backend: "claudeCode" };
  let { d, a, val } = await send(1, C.T + "/fc3a.json");
  ok(d.type === "sampleDone", "request runs with Copilot servers added");
  const mc = JSON.parse(val("--mcp-config")).mcpServers;
  ok(Object.keys(mc).join() === "local-one,proj-one,kos-apps,nfr-http,limited,withcwd", "mcp-config: " + Object.keys(mc).join());
  ok(JSON.stringify(mc["kos-apps"]) === JSON.stringify({ type: "stdio", command: "node", args: ["/opt/kos/server.js", "--fast"], env: { KOS_TOKEN: "xxx" } }), "local -> stdio, args and env kept, tools field dropped");
  ok(JSON.stringify(mc["nfr-http"]) === JSON.stringify({ type: "http", url: "https://nfr.example/mcp", headers: { Authorization: "Bearer xxx" } }), "http server with headers");
  ok(!("cwd" in mc.withcwd) && mc.withcwd.type === "stdio", "cwd not passed on");
  ok(!mc.knowledge, "Claude Code's own 'knowledge' wins over Copilot's");
  const al = val("--allowedTools").split(",");
  ok(al.includes("mcp__limited__find_app") && al.includes("mcp__limited__get_nfr") && !al.includes("mcp__limited"), "Copilot tools list limits the server: " + al.filter((x) => /limited/.test(x)).join(","));
  ok(al.includes("mcp__kos-apps") && al.includes("mcp__nfr-http") && al.includes("mcp__knowledge"), "whole servers allowed where tools is *");
  const L = logLines.join("\n");
  ok(/'knowledge' skipped: Claude Code has a server/.test(L) && /'broken' skipped: no command/.test(L) && /'odd' skipped: unsupported type ws/.test(L) && /'withcwd': its working folder/.test(L), "skips and notes logged");
  ok(/kos-apps \(from Copilot settings\)/.test(L), "start log marks Copilot servers");
  const CC = require(EXT + "/claude-code.js");
  const ds = CC.describeServers();
  ok(ds.find((s) => s.name === "kos-apps").source.startsWith("GitHub Copilot (" + C.T + "/copilot/mcp-config.json") && ds.find((s) => s.name === "knowledge").source === "Claude Code (user)", "Show tools gives each server's source");
  config = { backend: "claudeCode", "tools.allow": ["kos|nfr"] };
  ({ d, a, val } = await send(2, C.T + "/fc3b.json"));
  ok(val("--allowedTools") === "mcp__nfr-standards,mcp__kos-apps,mcp__nfr-http", "tools.allow applies to Copilot servers: " + val("--allowedTools"));
  config = { backend: "claudeCode", "copilotMcp.enabled": false };
  ({ d, a, val } = await send(3, C.T + "/fc3c.json"));
  ok(!JSON.parse(val("--mcp-config")).mcpServers["kos-apps"], "copilotMcp.enabled false: Copilot servers not used");
  config = { backend: "claudeCode", copilotMcpConfig: C.T + "/copilot2/mcp-config.json" };
  logLines.length = 0;
  ({ d, a, val } = await send(4, C.T + "/fc3d.json"));
  ok(d.type === "sampleDone" && /Could not read .*copilot2.*not valid JSON/.test(logLines.join("\n")), "invalid Copilot file: noted, request still runs");
  process.env.COPILOT_HOME = C.T + "/no-copilot"; config = { backend: "claudeCode" };
  ({ d, a, val } = await send(5, C.T + "/fc3e.json"));
  ok(d.type === "sampleDone" && !/kos-apps/.test(val("--mcp-config") || ""), "no Copilot file: works as before");
  ext.deactivate(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
