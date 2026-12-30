// Drives the extension host with a mocked vscode module and the fake claude.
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
const ext = require(EXT + "/extension.js");
const ctx = { subscriptions: [], extensionUri: {}, extensionPath: EXT, globalState: { get: () => undefined, update: async () => {} } };
const wait = (pred, ms = 8000) => new Promise((res, rej) => { const t0 = Date.now(); const i = setInterval(() => { const v = pred(); if (v) { clearInterval(i); res(v); } else if (Date.now() - t0 > ms) { clearInterval(i); rej(new Error("timeout")); } }, 20); });
const rec1 = () => JSON.parse(fs.readFileSync(C.T + '/fc1.json'));
const ok = C.ok;
(async () => {
  // patch index.html read: provide a minimal media/web/index.html
  fs.mkdirSync(EXT + "/media/web", { recursive: true });
  if (!fs.existsSync(EXT + "/media/web/index.html")) fs.writeFileSync(EXT + "/media/web/index.html", "<html><head></head><body><script src=\"js/app.js\"></script></body></html>");
  ext.activate(ctx);
  const cmds = ctx.subscriptions.filter((s) => s.n).map((s) => s.n);
  ok(cmds.join() === ["open", "selectModel", "selectBackend", "showTools"].map((c) => C.NS + "." + c).join(), "commands: " + cmds.join(", "));
  await ctx.subscriptions.find((s) => s.n === C.NS + ".open").f();
  await wait(() => onMsg);
  // 1. auto, no Copilot -> Claude Code, with page tool and images, MCP allowed
  config = { "tools.allow": ["knowledge|nfr|local|proj"], "claudeCode.model": "opus", "tools.timeoutSeconds": 90 };
  process.env.FAKE_LOG = C.T + "/fc1.json";
  onMsg({ type: "sample", id: 1, input: [{ role: "user", content: "Begin Phase 0 USE_TOOLS" }, { role: "assistant", content: "STATUS: NEEDS_INPUT" }, { role: "user", content: "1. yes" }],
    images: [{ mime: "image/png", data: "iVBORw0KGgo=" }], useTools: true,
    pageTools: [{ name: "appinfo_lookup", label: "AppInfo lookup", description: "Look up", inputSchema: { type: "object", properties: { query: { type: "string" } } } }] });
  const done1 = await wait(() => posted.find((m) => m.id === 1 && (m.type === "sampleDone" || m.type === "sampleError")));
  console.log("  result:", JSON.stringify(done1).slice(0, 300));
  const rec = JSON.parse(fs.readFileSync(C.T + "/fc1.json"));
  const a = rec.args, val = (f) => a[a.indexOf(f) + 1];
  ok(done1.type === "sampleDone" && rec1().call.content[0].text.includes("MF4471"), "AppInfo call answered by the page, through the page MCP server");
  ok(done1.model === "claude-opus-test", "model reported: " + done1.model);
  ok(JSON.stringify(done1.toolsUsed) === JSON.stringify(["AppInfo lookup", "knowledge/find_app (timed out)"]), "tools used: " + JSON.stringify(done1.toolsUsed));
  ok(val("--tools") === "", "built-in tools off (--tools \"\")");
  ok(val("--model") === "opus" && a.includes("--no-session-persistence") && val("--input-format") === "stream-json" && a.includes("--include-partial-messages"), "model, stream-json in/out, no session saved");
  ok(val("--allowedTools") === "mcp__knowledge,mcp__nfr-standards,mcp__local-one,mcp__proj-one,mcp__l3page", "allowed: " + val("--allowedTools") + " (jira-write excluded by tools.allow)");
  const mc = JSON.parse(val("--mcp-config")).mcpServers;
  ok(Object.keys(mc).join() === "local-one,proj-one,l3page", "mcp-config passes local + project servers and the page server: " + Object.keys(mc).join());
  ok(!a.includes("--strict-mcp-config"), "user servers still loaded");
  ok(rec.cwd.includes(C.WORKDIR), "runs in an empty working folder: " + rec.cwd);
  ok(rec.mcpTimeout === "90000", "MCP_TOOL_TIMEOUT from tools.timeoutSeconds: " + rec.mcpTimeout);
  const sent = rec.messages[0];
  ok(sent.message.content[0].text.includes("[Your previous reply]\nSTATUS: NEEDS_INPUT") && sent.message.content[0].text.includes("[Architect's response]\n1. yes"), "conversation flattened in order");
  ok(sent.message.content[1].type === "image" && sent.message.content[1].source.media_type === "image/png", "image sent as an image block");
  const tl = rec;
  ok(tl.tools.tools[0].name === "appinfo_lookup", "page MCP server lists the AppInfo tool");
  ok(posted.some((m) => m.id === 1 && m.type === "sampleDelta" && /Querying knowledge\/find_app|knowledge\/find_app timed out/.test(m.text)), "progress shows MCP tool activity");
  // 2. useTools false -> strict MCP, only page tools if any
  posted.length = 0; process.env.FAKE_LOG = C.T + "/fc2.json";
  onMsg({ type: "sample", id: 2, input: "Answer these", images: [], useTools: false, pageTools: [] });
  const done2 = await wait(() => posted.find((m) => m.id === 2 && m.type !== "sampleDelta"));
  const a2 = JSON.parse(fs.readFileSync(C.T + "/fc2.json")).args;
  ok(done2.type === "sampleDone" && a2.includes("--strict-mcp-config") && !a2.includes("--allowedTools") && !a2.includes("--mcp-config"), "no tools: strict MCP config, nothing allowed");
  // 3. sign-in error
  posted.length = 0; process.env.FAKE_LOG = C.T + "/fc3.json"; process.env.FAKE_MODE = "auth";
  onMsg({ type: "sample", id: 3, input: "x", images: [], useTools: true, pageTools: [] });
  const done3 = await wait(() => posted.find((m) => m.id === 3 && m.type !== "sampleDelta"));
  ok(done3.type === "sampleError" && done3.code === "permission_denied" && /sign in/.test(done3.message), "sign-in error explained: " + done3.message.slice(0, 120));
  delete process.env.FAKE_MODE;
  // Request limit, Claude Code: 200,000 tokens less 16,000 for the reply, at 3 bytes per token.
  posted.length = 0; delete process.env.FAKE_MODE;
  onMsg({ type: "limits", id: 40 });
  const lim1 = await wait(() => posted.find((m) => m.id === 40 && m.type === "limitsDone"));
  ok(lim1.maxRequestBytes === (200000 - 16000) * 3 && /Claude Code, 200,000 tokens/.test(lim1.limitFrom) && lim1.images, "request limit from Claude Code: " + lim1.maxRequestBytes + " bytes (" + lim1.limitFrom + ")");
  // 4. Copilot available -> auto uses Copilot (fake model)
  posted.length = 0;
  copilotModels = [{ id: "claude-opus-5.5", family: "claude-opus", name: "Claude Opus 5.5", sendRequest: async () => ({ stream: (async function* () { yield new (class LanguageModelTextPart { constructor() { this.value = "from copilot"; } })(); })() }) }];
  vscode.LanguageModelTextPart = Object.getPrototypeOf((await copilotModels[0].sendRequest()).stream).constructor; // placeholder
  vscode.LanguageModelChatMessage = { User: (c) => ({ c }), Assistant: (c) => ({ c }) };
  vscode.LanguageModelToolCallPart = class {};
  const TP = class { constructor(v) { this.value = v; } };
  vscode.LanguageModelTextPart = TP;
  copilotModels[0].sendRequest = async () => ({ stream: (async function* () { yield new TP("from copilot"); })() });
  onMsg({ type: "sample", id: 4, input: "x", images: [], useTools: false, pageTools: [] });
  const done4 = await wait(() => posted.find((m) => m.id === 4 && m.type !== "sampleDelta"));
  ok(done4.type === "sampleDone" && done4.text === "from copilot" && done4.model === "claude-opus-5.5", "auto picks Copilot when it has a Claude model");
  copilotModels[0].maxInputTokens = 128000; posted.length = 0;
  onMsg({ type: "limits", id: 41 });
  const lim2 = await wait(() => posted.find((m) => m.id === 41 && m.type === "limitsDone"));
  ok(lim2.maxRequestBytes === (128000 - 16000) * 3 && /Claude Opus 5.5 through GitHub Copilot, 128,000 tokens/.test(lim2.limitFrom), "request limit from the Copilot model's input limit: " + lim2.maxRequestBytes + " bytes");
  delete copilotModels[0].maxInputTokens; posted.length = 0;
  onMsg({ type: "limits", id: 42 });
  const lim3 = await wait(() => posted.find((m) => m.id === 42 && m.type === "limitsDone"));
  ok(!lim3.maxRequestBytes && lim3.images, "a Copilot model that reports no input limit: the page keeps its default");
  // 5. forced Claude Code even with Copilot present
  config.backend = "claudeCode"; posted.length = 0; process.env.FAKE_LOG = C.T + "/fc5.json";
  onMsg({ type: "sample", id: 5, input: "x", images: [], useTools: false, pageTools: [] });
  const done5 = await wait(() => posted.find((m) => m.id === 5 && m.type !== "sampleDelta"));
  ok(done5.type === "sampleDone" && done5.model === "claude-opus-test", "backend=claudeCode uses Claude Code");
  // 6. abort
  config.backend = "claudeCode"; posted.length = 0; process.env.FAKE_LOG = C.T + "/fc6.json";
  onMsg({ type: "sample", id: 6, input: "x", images: [], useTools: true, pageTools: [{ name: "appinfo_lookup", label: "AppInfo lookup" }] });
  onMsg({ type: "abort", id: 6 });
  const done6 = await wait(() => posted.find((m) => m.id === 6 && (m.type === "sampleDone" || m.type === "sampleError")));
  console.log("  done6:", JSON.stringify(done6).slice(0,200)); ok(done6.type === "sampleError" && done6.code === "aborted", "abort stops the claude process");
  // 6b. abort while running
  posted.length = 0; process.env.FAKE_MODE = "slow";
  const t0 = Date.now();
  onMsg({ type: "sample", id: 66, input: "x", images: [], useTools: false, pageTools: [] });
  setTimeout(() => onMsg({ type: "abort", id: 66 }), 400);
  const d66 = await wait(() => posted.find((m) => m.id === 66 && (m.type === "sampleDone" || m.type === "sampleError")));
  ok(d66.code === "aborted" && Date.now() - t0 < 2500, "abort mid-run kills claude (" + (Date.now() - t0) + " ms)");
  delete process.env.FAKE_MODE;
  // 7. Claude Code missing
  config.backend = "claudeCode"; config["claudeCode.path"] = "/nope/claude"; posted.length = 0;
  onMsg({ type: "sample", id: 7, input: "x", images: [], useTools: false, pageTools: [] });
  const done7 = await wait(() => posted.find((m) => m.id === 7 && m.type !== "sampleDelta"));
  ok(done7.type === "sampleError" && /Claude Code was not found/.test(done7.message), "missing Claude Code explained");
  ext.deactivate(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
