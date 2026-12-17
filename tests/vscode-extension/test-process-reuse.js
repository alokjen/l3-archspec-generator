const Module = require("module"), fs = require("fs");
const C = require("./common");
const EXT = C.EXT;
let config = {}; const posted = []; let onMsg = null, copilotModels = [], logLines = [];
class CTS { constructor() { this.l = []; this.token = { isCancellationRequested: false, onCancellationRequested: (f) => { this.l.push(f); return { dispose() {} }; } }; } cancel() { this.token.isCancellationRequested = true; this.l.forEach((f) => f()); } dispose() {} }
const vscode = {
  commands: { registerCommand: (n, f) => ({ n, f }) },
  workspace: { workspaceFolders: [{ uri: { fsPath: C.T + "/ws" } }], getConfiguration: () => ({ get: (k) => config[k], update: async (k, v) => { config[k] = v; } }), onDidChangeConfiguration: () => ({ dispose() {} }) },
  extensions: { getExtension: () => null }, ConfigurationTarget: { Global: 1 }, ViewColumn: { One: 1 },
  ThemeIcon: class {}, CancellationTokenSource: CTS, CancellationError: class extends Error {}, LanguageModelError: class extends Error {},
  Uri: { joinPath: (...a) => ({ p: a }) }, lm: { selectChatModels: async () => copilotModels, tools: [] },
  window: { createOutputChannel: () => ({ appendLine: (l) => logLines.push(l) }), showInformationMessage: async () => undefined, showWarningMessage: async () => undefined,
    createWebviewPanel: () => ({ reveal() {}, onDidDispose(f) { this._d = f; }, webview: { cspSource: "csp", asWebviewUri: () => "uri",
      postMessage: (m) => { posted.push(m); if (m.type === "pageToolCall") setTimeout(() => onMsg({ type: "pageToolResult", callId: m.callId, ok: true, result: { total_matches: 1, matches: [{ app_id: "MF4471" }] } }), 10); },
      onDidReceiveMessage: (f) => { onMsg = f; }, set html(v) { this._h = v; }, get html() { return this._h; } } }) },
};
const orig = Module._load; Module._load = function (r, ...a) { return r === "vscode" ? vscode : orig.call(this, r, ...a); };
const ext = require(EXT + "/extension.js");
const ctx = { subscriptions: [], extensionUri: {}, extensionPath: EXT, globalState: { get: () => undefined, update: async () => {} } };
const wait = (pred, ms = 10000) => new Promise((res, rej) => { const t0 = Date.now(); const i = setInterval(() => { const v = pred(); if (v) { clearInterval(i); res(v); } else if (Date.now() - t0 > ms) { clearInterval(i); rej(new Error("timeout")); } }, 20); });
const ok = C.ok;
const ask = async (id, input, extra = {}) => { onMsg(Object.assign({ type: "sample", id, input, images: [], useTools: true, pageTools: [] }, extra)); return wait(() => posted.find((m) => m.id === id && (m.type === "sampleDone" || m.type === "sampleError"))); };
const rec = (f) => JSON.parse(fs.readFileSync(f));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return false; } };
const PT = [{ name: "appinfo_lookup", label: "AppInfo lookup", description: "d", inputSchema: { type: "object" } }];
(async () => {
  ext.activate(ctx);
  await ctx.subscriptions.find((s) => s.n === C.NS + ".open").f();
  await wait(() => onMsg);
  config = { backend: "claudeCode", "tools.allow": ["knowledge"] };
  // 1. first request of a phase: new process, tools and images
  process.env.FAKE_LOG = C.T + "/p1.json";
  const base = { role: "user", content: "PHASE 0 instructions USE_TOOLS" };
  const r1 = await ask(1, [base], { images: [{ mime: "image/png", data: "iVBORw0KGgo=" }], pageTools: PT });
  const p1 = rec(C.T + "/p1.json");
  ok(r1.type === "sampleDone" && r1.text.startsWith("REPLY 1"), "first request answered: " + r1.text);
  ok(p1.messages[0].message.content[1] && p1.messages[0].message.content[1].type === "image" && p1.call.content[0].text.includes("MF4471"), "images and AppInfo tool work in the first request");
  ok(alive(p1.pid) && !p1.ended, "process kept after the first reply");
  // 2. the architect answers: same process, only the answer sent
  const r2 = await ask(2, [base, { role: "assistant", content: r1.text }, { role: "user", content: "1. yes USE_TOOLS" }], { pageTools: PT });
  const p1b = rec(C.T + "/p1.json");
  ok(r2.type === "sampleDone" && r2.text.startsWith("REPLY 2"), "answer handled by the same process: " + r2.text);
  ok(p1b.messages.length === 2 && p1b.messages[1].message.content[0].text === "1. yes USE_TOOLS" && p1b.messages[1].message.content.length === 1, "only the new answer was sent");
  ok(JSON.stringify(r2.toolsUsed) === JSON.stringify(["AppInfo lookup", "knowledge/find_app (timed out)"]), "page tool works in the reused process: " + JSON.stringify(r2.toolsUsed));
  ok(logLines.some((l) => /reused for the next message/.test(l)), "log says the process was reused");
  const timing = logLines.filter((l) => /\] Timing/.test(l)).map((l) => l.replace(/^\[[^\]]*\] /, ""));
  console.log("  " + timing.join("\n  "));
  ok(timing.length === 2 && /new\): start-up and MCP connections \d/.test(timing[0]) && /reused\): first text/.test(timing[1]) && /model 1\.2 s/.test(timing[1]), "timings logged for new and reused requests");
  // 3. a third turn continues; a request with a different reply starts afresh
  const r3 = await ask(3, [base, { role: "assistant", content: r1.text }, { role: "user", content: "1. yes USE_TOOLS" }, { role: "assistant", content: r2.text }, { role: "user", content: "approve" }], { pageTools: PT });
  ok(r3.text.startsWith("REPLY 3") && rec(C.T + "/p1.json").messages.length === 3, "third message in the same process");
  process.env.FAKE_LOG = C.T + "/p2.json";
  const r4 = await ask(4, [base, { role: "assistant", content: "edited elsewhere" }, { role: "user", content: "x" }], { pageTools: PT });
  await wait(() => !alive(p1.pid), 4000).catch(() => {});
  ok(r4.text.startsWith("REPLY 1") && !alive(p1.pid) && rec(C.T + "/p2.json").messages[0].message.content[0].text.includes("[Your previous reply]\nedited elsewhere"), "history that doesn't match starts a new process with the whole conversation; old one closed");
  // 4. a different phase closes the kept one when two are already open
  const p2 = rec(C.T + "/p2.json");
  process.env.FAKE_LOG = C.T + "/p3.json";
  const r5 = await ask(5, [{ role: "user", content: "PHASE 1 instructions" }]);
  process.env.FAKE_LOG = C.T + "/p4.json";
  const r6 = await ask(6, [{ role: "user", content: "PHASE 2 instructions" }]);
  await new Promise((r) => setTimeout(r, 2500));
  ok(r5.type === "sampleDone" && r6.type === "sampleDone" && !alive(p2.pid) && alive(rec(C.T + "/p4.json").pid), "at most two kept processes; older ones closed");
  // 5. one-off request (string prompt): process ends
  process.env.FAKE_LOG = C.T + "/p5.json";
  const r7 = await ask(7, "auto-answer prompt", { useTools: false });
  await wait(() => rec(C.T + "/p5.json").ended, 3000).catch(() => {});
  ok(r7.type === "sampleDone" && rec(C.T + "/p5.json").ended, "one-off request: process finishes");
  // 6. failure in a kept process -> retried once with a new process
  process.env.FAKE_LOG = C.T + "/p6.json"; process.env.FAKE_FAIL_SECOND = "1";
  const b6 = { role: "user", content: "PHASE 3 instructions" };
  const r8 = await ask(8, [b6]);
  process.env.FAKE_LOG = C.T + "/p7.json";
  const r9 = await ask(9, [b6, { role: "assistant", content: r8.text }, { role: "user", content: "answer" }]);
  delete process.env.FAKE_FAIL_SECOND;
  ok(r9.type === "sampleDone" && rec(C.T + "/p7.json").messages[0].message.content[0].text.includes("[Architect's response]\nanswer"), "failed reused process replaced by a new one with the full conversation");
  // 7. cancel during a reused turn
  process.env.FAKE_LOG = C.T + "/p8.json";
  const b7 = { role: "user", content: "PHASE 4 instructions" };
  const r10 = await ask(10, [b7]);
  const pid8 = rec(C.T + "/p8.json").pid;
  process.env.FAKE_MODE = "slow";   // read by the fake at message time? set per process: use a file flag instead
  fs.writeFileSync(process.env.FAKE_SLOW_FLAG, "1");
  onMsg({ type: "sample", id: 11, input: [b7, { role: "assistant", content: r10.text }, { role: "user", content: "a" }], images: [], useTools: true, pageTools: [] });
  setTimeout(() => onMsg({ type: "abort", id: 11 }), 300);
  const r11 = await wait(() => posted.find((m) => m.id === 11 && (m.type === "sampleDone" || m.type === "sampleError")));
  delete process.env.FAKE_MODE;
  await new Promise((r) => setTimeout(r, 300));
  ok(r11.code === "aborted" && !alive(pid8), "cancel during a reused turn stops the process");
  // 8. sign-in error
  process.env.FAKE_LOG = C.T + "/p9.json"; process.env.FAKE_MODE = "auth";
  const r12 = await ask(12, [{ role: "user", content: "PHASE 5" }]);
  delete process.env.FAKE_MODE;
  ok(r12.type === "sampleError" && r12.code === "permission_denied", "sign-in error explained");
  // 9. closing the page closes kept processes
  process.env.FAKE_LOG = C.T + "/p10.json";
  await ask(13, [{ role: "user", content: "PHASE 6" }]);
  const pid10 = rec(C.T + "/p10.json").pid;
  ext.deactivate();
  await new Promise((r) => setTimeout(r, 2500));
  ok(!alive(pid10), "processes closed when VS Code closes");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
