// Architecture Spec Generator (Domain and Product specifications): VS Code extension host.
// Opens the generator page in a webview tab and answers its model requests with either backend:
// - GitHub Copilot: Claude models through VS Code's Language Model API (as the released extension does), or
// - Claude Code: the claude command line in print mode (see claude-code.js).
// l3spec.backend chooses; "auto" uses Copilot when it offers a Claude model, otherwise Claude Code.
// Nothing is loaded from public CDNs.
"use strict";
const vscode = require("vscode");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { buildWebviewHtml } = require("./webview-html");
const CC = require("./claude-code");
const SP = require("./sharepoint");   // shared workspaces on SharePoint (only when l3spec.sharepoint.enabled)
const FOLDER = require("./folder");  // shared workspaces in a folder on this computer
let wsKind = "";

// The page's saved work, by the page's own storage keys (see js/types.js): one entry per specification type,
// the last type chosen, and "l3spec.state.v1", the earlier single-type form's work (read once, then carried over).
const STATE_KEY = "l3spec.pageState";           // where the earlier extension kept the single-type page's work
const PAGE_STORE_PREFIX = "l3spec.page:";
// The page's saved work, plus the workspace session (which workspace is open, and the screen it was on).
const PAGE_KEYS = ["l3spec.product.v1", "l3spec.domain.v1", "l3spec.lastType", "l3spec.state.v1.carried", "l3spec.ws.session", "l3spec.ws.only", "l3spec.ws.me", "l3spec.ws.ref"];
let pageType = null;                             // the type the panel shows; null opens the Domain / Product chooser
let storeChain = Promise.resolve();              // store writes, in order, so a redraw always sees the latest work
function pageStore(context) {
  const out = {};
  PAGE_KEYS.forEach((k) => { const v = context.globalState.get(PAGE_STORE_PREFIX + k); if (v !== undefined) out[k] = v; });
  const legacy = context.globalState.get(STATE_KEY);
  if (legacy) out["l3spec.state.v1"] = legacy;
  return out;
}
const MAX_TOOL_ROUNDS = 8;
let output = null;
// SharePoint through Microsoft Graph needs an app registered by IT; it stays off until the architect turns it on.
function sharepointEnabled() { return vscode.workspace.getConfiguration("l3spec").get("sharepoint.enabled") === true; }
function log(line) { if (!output) output = vscode.window.createOutputChannel("Architecture Spec Generator"); output.appendLine("[" + new Date().toISOString() + "] " + line); }
const MODEL_KEY = "l3spec.chosenModel";
const CC_MODEL_KEY = "l3spec.claudeCodeModel";
let panel = null;

function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand("l3spec.open", () => openPanel(context)),
    vscode.commands.registerCommand("l3spec.selectModel", () => pickModel(context)),
    vscode.commands.registerCommand("l3spec.selectBackend", () => pickBackend(context)),
    vscode.commands.registerCommand("l3spec.showTools", () => showTools(context)),
    vscode.workspace.onDidChangeConfiguration(async (e) => {
      if (!e.affectsConfiguration("l3spec")) return;
      CC.closeAll("settings changed");
      if (panel) panel.webview.html = await renderHtml(context, panel.webview);
    })
  );
}

// ---------- Model selection ----------
function describe(m) { return m.name + " (" + m.family + ")"; }
function matches(m, pref) {
  const p = pref.toLowerCase();
  return [m.id, m.family, m.name].some((v) => (v || "").toLowerCase() === p);
}

async function resolveModel(context) {
  const models = await vscode.lm.selectChatModels({ vendor: "copilot" });
  if (!models.length) {
    const e = new Error("No GitHub Copilot models are available. Install GitHub Copilot Chat, sign in, and try again.");
    e.code = "no_model"; throw e;
  }
  const pref = vscode.workspace.getConfiguration("l3spec").get("model") || context.globalState.get(MODEL_KEY) || "";
  let model = pref ? models.find((m) => matches(m, pref)) : null;
  if (!model) model = models.find((m) => /claude/i.test([m.id, m.family, m.name].join(" ")));
  if (!model) {
    const e = new Error("No Claude model is available through your GitHub Copilot plan. Ask your Copilot administrator to enable Anthropic Claude models, or run 'Architecture Spec Generator: Choose model' to pick another model.");
    e.code = "no_claude"; throw e;
  }
  return model;
}

// ---------- Backend: GitHub Copilot or Claude Code ----------
function backendSetting() { return vscode.workspace.getConfiguration("l3spec").get("backend") || "auto"; }
function claudeCodeModel(context) {
  return String(vscode.workspace.getConfiguration("l3spec").get("claudeCode.model") || context.globalState.get(CC_MODEL_KEY) || "").trim();
}
// Returns { kind: "copilot", model } or { kind: "claudeCode", claude, model }.
async function resolveBackend(context) {
  const pref = backendSetting();
  const claudeCode = () => {
    const claude = CC.findClaude();
    if (!claude) {
      const e = new Error("Claude Code was not found. Install Claude Code (the claude command), or set l3spec.claudeCode.path to it.");
      e.code = "no_claude_code"; throw e;
    }
    return { kind: "claudeCode", claude, model: claudeCodeModel(context) };
  };
  if (pref === "claudeCode") return claudeCode();
  if (pref === "copilot") return { kind: "copilot", model: await resolveModel(context) };
  // auto: Copilot when it offers a Claude model (or a model was chosen), otherwise Claude Code.
  let copilotErr;
  try { return { kind: "copilot", model: await resolveModel(context) }; } catch (e) { copilotErr = e; }
  try { return claudeCode(); } catch (e) {
    const err = new Error("No model is available. GitHub Copilot: " + copilotErr.message + " Claude Code: " + e.message + " Run 'Architecture Spec Generator: Choose backend' to pick one.");
    err.code = "no_model"; throw err;
  }
}

// How much text one request may carry, from the model the backend uses: GitHub Copilot reports each model's input
// limit; Claude Code's models take 200,000 tokens. Counted at 3 bytes per token (Markdown tables and IDs are
// denser than prose), with 16,000 tokens kept for the reply. The hosted page's 256 KiB limit doesn't apply here.
const CLAUDE_CODE_INPUT_TOKENS = 200000, REPLY_TOKENS = 16000, BYTES_PER_TOKEN = 3;
async function requestLimits(context) {
  try {
    const b = await resolveBackend(context);
    const tokens = b.kind === "claudeCode" ? CLAUDE_CODE_INPUT_TOKENS : (b.model.maxInputTokens || 0);
    if (!tokens) return { images: true };
    const from = b.kind === "claudeCode" ? "Claude Code, " + tokens.toLocaleString("en-US") + " tokens" : b.model.name + " through GitHub Copilot, " + tokens.toLocaleString("en-US") + " tokens";
    log("Request limit: " + from + " -> " + Math.round((tokens - REPLY_TOKENS) * BYTES_PER_TOKEN / 1024) + " KiB per request");
    return { images: true, maxRequestBytes: Math.max(0, (tokens - REPLY_TOKENS) * BYTES_PER_TOKEN), limitFrom: from };
  } catch (e) { return { images: true }; }
}

async function pickBackend(context) {
  const cc = CC.findClaude();
  let copilotNote = "";
  try { copilotNote = (await resolveModel(context)).name; } catch (e) { copilotNote = "not available: " + e.message; }
  const items = [
    { label: "Automatic", description: "GitHub Copilot when it offers a Claude model, otherwise Claude Code", value: "auto" },
    { label: "GitHub Copilot", description: copilotNote, value: "copilot" },
    { label: "Claude Code", description: cc ? "found " + cc.where : "not found: install it or set l3spec.claudeCode.path", value: "claudeCode" },
  ];
  const choice = await vscode.window.showQuickPick(items, { placeHolder: "Where the Architecture Spec Generator sends model requests (now: " + backendSetting() + ")" });
  if (!choice) return;
  await vscode.workspace.getConfiguration("l3spec").update("backend", choice.value, vscode.ConfigurationTarget.Global);
  vscode.window.showInformationMessage("Architecture Spec Generator will use: " + choice.label + ".");
}

async function pickModel(context) {
  let backend = null;
  try { backend = await resolveBackend(context); } catch (e) { /* fall through to Copilot's message */ }
  if (backend && backend.kind === "claudeCode") {
    const now = claudeCodeModel(context);
    const items = [
      { label: "Claude Code's default", description: "the model set in Claude Code", value: "" },
      { label: "opus", description: "latest Opus model", value: "opus" },
      { label: "sonnet", description: "latest Sonnet model", value: "sonnet" },
      { label: "haiku", description: "latest Haiku model", value: "haiku" },
      { label: "Enter a model name…", description: "for example a full model ID your Claude Code set-up allows", value: "?" },
    ];
    const choice = await vscode.window.showQuickPick(items, { placeHolder: "Claude Code model for the Architecture Spec Generator (now: " + (now || "default") + ")" });
    if (!choice) return;
    let value = choice.value;
    if (value === "?") { value = await vscode.window.showInputBox({ prompt: "Model name or ID for Claude Code", value: now }); if (value === undefined) return; }
    if (vscode.workspace.getConfiguration("l3spec").get("claudeCode.model")) {
      await vscode.workspace.getConfiguration("l3spec").update("claudeCode.model", value.trim(), vscode.ConfigurationTarget.Global);
    } else await context.globalState.update(CC_MODEL_KEY, value.trim());
    vscode.window.showInformationMessage("Claude Code will use " + (value.trim() || "its default model") + ".");
    if (panel) panel.webview.html = await renderHtml(context, panel.webview);
    return;
  }
  const models = await vscode.lm.selectChatModels({ vendor: "copilot" });
  if (!models.length) { vscode.window.showWarningMessage("No GitHub Copilot models are available. Sign in to GitHub Copilot and try again."); return; }
  const items = models
    .map((m) => ({ label: m.name, description: m.family, detail: "id: " + m.id + (m.maxInputTokens ? " · max input " + m.maxInputTokens + " tokens" : ""), model: m }))
    .sort((a, b) => Number(/claude/i.test(b.label + b.description)) - Number(/claude/i.test(a.label + a.description)));
  const choice = await vscode.window.showQuickPick(items, { placeHolder: "Copilot model for the Architecture Spec Generator (Claude models listed first)" });
  if (!choice) return;
  await context.globalState.update(MODEL_KEY, choice.model.id);
  vscode.window.showInformationMessage("Architecture Spec Generator will use " + describe(choice.model) + " through GitHub Copilot.");
  if (panel) panel.webview.html = await renderHtml(context, panel.webview);
}

// ---------- MCP tools ----------
// Only tools from MCP servers registered in VS Code are offered to the model (not VS Code's
// built-in tools, which can edit files or run commands). l3spec.tools.allow narrows the list further.
function isMcpTool(t) {
  return /^mcp_/i.test(t.name) || (t.tags || []).some((tag) => /mcp/i.test(String(tag)));
}
function selectTools() {
  const cfg = vscode.workspace.getConfiguration("l3spec");
  if (cfg.get("tools.enabled") === false) return [];
  const allow = (cfg.get("tools.allow") || []).filter(Boolean).map((p) => new RegExp(p, "i"));
  return (vscode.lm.tools || [])
    .filter(isMcpTool)
    .filter((t) => !allow.length || allow.some((re) => re.test(t.name)));
}
async function showTools(context) {
  let backend = null;
  try { backend = await resolveBackend(context); } catch (e) { /* show Copilot's list */ }
  if (backend && backend.kind === "claudeCode") {
    const list = CC.describeServers();
    if (!list.length) { vscode.window.showWarningMessage("No MCP servers were found for Claude Code or in GitHub Copilot's ~/.copilot/mcp-config.json (or l3spec.tools settings exclude them). Add them with 'claude mcp add' or to the Copilot file, then try again."); return; }
    list[0].notes.forEach((t) => log(t));
    await vscode.window.showQuickPick(list.map((s) => ({ label: s.name, detail: "From " + s.source })), { placeHolder: list.length + " MCP servers Claude Code may use (read only list)" });
    return;
  }
  const tools = selectTools();
  if (!tools.length) {
    vscode.window.showWarningMessage("No MCP tools are available to the Architecture Spec Generator. Start your MCP servers (run 'MCP: List Servers'), then try again.");
    return;
  }
  await vscode.window.showQuickPick(tools.map((t) => ({ label: t.name, detail: t.description })), { placeHolder: tools.length + " MCP tools the model can use (read only list)" });
}
function truncate(s, n) { s = String(s); return s.length > n ? s.slice(0, n) + "…" : s; }
function resultText(result) {
  return (result && result.content || []).map((p) => (p && typeof p.value === "string" ? p.value : "")).join("");
}

// ---------- Webview ----------
async function renderHtml(context, webview) {
  const media = vscode.Uri.joinPath(context.extensionUri, "media");
  const indexHtml = fs.readFileSync(path.join(context.extensionPath, "media", "web", "index.html"), "utf8");
  let label;
  try {
    const be = await resolveBackend(context);
    if (be.kind === "copilot") {
      const toolCount = selectTools().length;
      label = "Copilot · " + be.model.name + " · " + toolCount + " MCP tool" + (toolCount === 1 ? "" : "s");
    } else {
      const n = CC.describeServers().length;
      label = "Claude Code · " + (be.model || "default model") + " · " + n + " MCP server" + (n === 1 ? "" : "s");
    }
  } catch (e) { label = "No model available: run Choose backend"; }
  return buildWebviewHtml({
    indexHtml,
    toUri: (rel) => webview.asWebviewUri(vscode.Uri.joinPath(media, ...rel.split("/"))).toString(),
    cspSource: webview.cspSource,
    nonce: crypto.randomBytes(16).toString("base64"),
    initialStore: pageStore(context),
    initialType: pageType,
    label,
    sharepoint: sharepointEnabled(),
  });
}

async function openPanel(context) {
  if (panel) { panel.reveal(); return; }
  panel = vscode.window.createWebviewPanel("l3spec", "Architecture Spec Generator", vscode.ViewColumn.One, {
    enableScripts: true,
    retainContextWhenHidden: true,
    localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, "media")],
  });
  panel.iconPath = new vscode.ThemeIcon("symbol-structure");
  const pending = new Map();
  panel.onDidDispose(() => { pending.forEach((c) => c.cancel()); CC.closeAll("the page was closed"); panel = null; pageType = null; }, null, context.subscriptions);
  panel.webview.onDidReceiveMessage((msg) => handleMessage(context, msg, pending), null, context.subscriptions);
  panel.webview.html = await renderHtml(context, panel.webview);
}

function post(msg) { if (panel) panel.webview.postMessage(msg); }

// Tools that run in the page (for example the AppInfo spreadsheet lookup): the model's call is sent to the
// webview, which answers with the result. Waiting calls, by id.
const pageCalls = new Map();
function callPageTool(requestId, call, token) {
  const callId = requestId + ":" + call.callId;
  const ms = toolTimeoutMs();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pageCalls.delete(callId); const e = new Error("did not respond within " + Math.round(ms / 1000) + " seconds"); e.timedOut = true; reject(e); }, ms);
    const sub = token.onCancellationRequested(() => { clearTimeout(timer); pageCalls.delete(callId); reject(new vscode.CancellationError()); });
    pageCalls.set(callId, (m) => {
      clearTimeout(timer); sub.dispose(); pageCalls.delete(callId);
      if (m.ok) resolve(m.result); else reject(new Error(m.error || "the page tool failed"));
    });
    post({ type: "pageToolCall", id: requestId, callId, name: call.name, input: call.input });
  });
}

async function handleMessage(context, msg, pending) {
  if (!msg || !msg.type) return;
  if (msg.type === "sample") return runModel(context, msg, pending);
  if (msg.type === "limits") return post(Object.assign({ type: "limitsDone", id: msg.id }, await requestLimits(context)));
  if (msg.type === "abort") { const c = pending.get(msg.id); if (c) c.cancel(); return; }
  if (msg.type === "pageToolResult") { const done = pageCalls.get(msg.callId); if (done) done(msg); return; }
  if (msg.type === "store") {
    if (!PAGE_KEYS.includes(msg.key)) return;
    storeChain = storeChain.then(() => context.globalState.update(PAGE_STORE_PREFIX + msg.key, msg.value));
    await storeChain; return;
  }
  if (msg.type === "switchType") {          // the architect chose Domain or Product: redraw the page on that type
    if (msg.key !== "domain" && msg.key !== "product") return;
    pageType = msg.key;
    await storeChain;
    if (panel) panel.webview.html = await renderHtml(context, panel.webview);
    return;
  }
  if (msg.type === "save") return saveFile(msg);
  if (msg.type === "ws") {                   // a shared-workspace request from the page (js/workspace.js)
    // A folder on this computer (for example synced by OneDrive) or SharePoint itself; list/read/write go to the one opened last.
    if (msg.op === "openFolder") wsKind = "folder";
    else if (msg.op === "open") {
      if (!sharepointEnabled()) { post({ type: "wsDone", id: msg.id, ok: false, code: "disabled", message: "Opening SharePoint directly is turned off (l3spec.sharepoint.enabled). Use Open a folder on the SharePoint library synced by OneDrive." }); return; }
      wsKind = "sharepoint";
    }
    try { post({ type: "wsDone", id: msg.id, ok: true, result: await (wsKind === "folder" ? FOLDER.handle(msg, log) : SP.handle(msg, log)) }); }
    catch (e) { post({ type: "wsDone", id: msg.id, ok: false, code: e.code || "", status: e.status || 0, message: (e && e.message) || String(e) }); }
    return;
  }
}

function errorCode(e) {
  if (e && (e.code === "no_model" || e.code === "no_claude" || e.code === "images_unsupported" || e.code === "no_claude_code" ||
    e.code === "permission_denied" || e.code === "rate_limited" || e.code === "aborted")) return e.code === "no_claude_code" ? "no_model" : e.code;
  if (e && /image|vision|multimodal/i.test(String(e.message || "")) && /support|allow|invalid|enabled/i.test(String(e.message || ""))) return "images_unsupported";
  if (e instanceof vscode.LanguageModelError) {
    // Not "not_granted": that would switch the page to copy/paste mode. Show the error with Retry instead.
    if (e.code === vscode.LanguageModelError.NoPermissions().code) return "permission_denied";
    if (e.code === vscode.LanguageModelError.Blocked().code) return "rate_limited";
    if (e.code === vscode.LanguageModelError.NotFound().code) return "no_model";
  }
  if (e instanceof vscode.CancellationError) return "aborted";
  return "error";
}

const DEFAULT_TOOL_TIMEOUT_SECONDS = 120;
function toolTimeoutMs() {
  const n = Number(vscode.workspace.getConfiguration("l3spec").get("tools.timeoutSeconds"));
  return (Number.isFinite(n) && n >= 5 ? n : DEFAULT_TOOL_TIMEOUT_SECONDS) * 1000;
}

// What the model is told when a tool fails or times out: fall back to the architect's input, otherwise ask.
function fallbackNote(name, why) {
  return "Tool error: " + name + " " + why + ". Do not call " + name + " again in this step. Fall back to the architect's input " +
    "for the data this tool would have provided, and note in the section that " + name + " was unavailable so the architect's input was used. " +
    "Where the architect's input does not provide that data, do not assume it: reply with STATUS: NEEDS_INPUT and ask the architect for it.";
}

// Runs one MCP tool with a time limit. On timeout the call is cancelled and a timeout error is thrown.
async function invokeWithTimeout(name, input, parentToken) {
  const ms = toolTimeoutMs();
  const child = new vscode.CancellationTokenSource();
  const sub = parentToken.onCancellationRequested(() => child.cancel());
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => { child.cancel(); const e = new Error("did not respond within " + Math.round(ms / 1000) + " seconds"); e.timedOut = true; reject(e); }, ms);
  });
  try {
    return await Promise.race([vscode.lm.invokeTool(name, { input, toolInvocationToken: undefined }, child.token), timeout]);
  } finally {
    clearTimeout(timer); sub.dispose(); child.dispose();
  }
}

function maxToolRounds() {
  const n = Number(vscode.workspace.getConfiguration("l3spec").get("tools.maxRounds"));
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : MAX_TOOL_ROUNDS;
}

async function runModel(context, msg, pending) {
  const cts = new vscode.CancellationTokenSource();
  pending.set(msg.id, cts);
  const toolsUsed = [];   // reported back to the page, shown on the phase
  try {
    const backend = await resolveBackend(context);
    if (backend.kind === "claudeCode") {
      const r = await CC.run({
        claude: backend.claude, msg, model: backend.model, toolTimeoutMs: toolTimeoutMs(), maxRounds: maxToolRounds(),
        post, log, token: cts.token, extensionPath: context.extensionPath,
        callPageTool: (call) => callPageTool(msg.id, call, cts.token),
      });
      post({ type: "sampleDone", id: msg.id, text: r.text, model: r.model, toolsUsed: r.toolsUsed });
      return;
    }
    const model = backend.model;
    const input = typeof msg.input === "string" ? [{ role: "user", content: msg.input }] : msg.input;
    const messages = input.map((m) => (m.role === "assistant"
      ? vscode.LanguageModelChatMessage.Assistant(String(m.content))
      : vscode.LanguageModelChatMessage.User(String(m.content))));
    // Images (diagrams read from an existing specification) go with the last user message.
    if (msg.images && msg.images.length) {
      if (!vscode.LanguageModelDataPart || typeof vscode.LanguageModelDataPart.image !== "function") {
        const e = new Error("This version of VS Code can't send images to models. Update VS Code to 1.106 or later to read diagrams from images.");
        e.code = "images_unsupported"; throw e;
      }
      const last = messages.length - 1;
      const parts = [new vscode.LanguageModelTextPart(String(input[last].content))]
        .concat(msg.images.map((im) => vscode.LanguageModelDataPart.image(new Uint8Array(Buffer.from(im.data, "base64")), im.mime || "image/png")));
      messages[last] = vscode.LanguageModelChatMessage.User(parts);
      log("Sending " + msg.images.length + " image(s) to " + model.id);
    }
    // The page sets useTools=false for auto-answers on the fictional sample, so no real system is queried for it.
    const tools = msg.useTools === false ? [] : selectTools();
    // Tools the page provides (not MCP): offered whenever the page sends them, even with l3spec.tools.enabled off or
    // MCP tools excluded for this request (the baseline draft sends the AppInfo lookup with MCP tools off).
    const pageTools = (msg.pageTools || []).filter((t) => t && t.name);
    const pageToolNames = new Map(pageTools.map((t) => [t.name, t.label || t.name]));
    const offered = new Set(tools.map((t) => t.name).concat(pageTools.map((t) => t.name)));
    const failed = new Map();   // tools that errored or timed out in this step are not called again
    const chatTools = tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }))
      .concat(pageTools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })));
    const rounds = maxToolRounds();
    const activity = [];   // shown in the page while generating
    let text = "";
    let last = 0;
    for (let round = 0; round < rounds; round++) {
      // On the last round, offer no tools so the model must produce its answer.
      const offerTools = chatTools.length > 0 && round < rounds - 1;
      const options = {
        justification: "The Architecture Spec Generator uses a Claude model, and the MCP tools registered in VS Code, to draft a domain or product architecture specification from the context you entered.",
      };
      if (offerTools) {
        options.tools = chatTools;
        if (vscode.LanguageModelChatToolMode) options.toolMode = vscode.LanguageModelChatToolMode.Auto;
      } else if (chatTools.length && round > 0) {
        messages.push(vscode.LanguageModelChatMessage.User("Tool-call limit reached. Do not call any more tools; finish your reply now with the information you have."));
      }
      const response = await model.sendRequest(messages, options, cts.token);
      const calls = [];
      text = "";
      for await (const part of response.stream) {
        if (part instanceof vscode.LanguageModelTextPart) {
          text += part.value;
          const now = Date.now();
          if (now - last > 120) { post({ type: "sampleDelta", id: msg.id, text: activity.concat(text ? [text] : []).join("\n"), delta: part.value }); last = now; }
        } else if (part instanceof vscode.LanguageModelToolCallPart) {
          calls.push(part);
        }
      }
      if (!calls.length) break;

      // Run the requested MCP tools and send their results back to the model.
      messages.push(vscode.LanguageModelChatMessage.Assistant((text ? [new vscode.LanguageModelTextPart(text)] : []).concat(calls)));
      const results = [];
      for (const call of calls) {
        activity.push("Querying " + call.name + "…");
        post({ type: "sampleDelta", id: msg.id, text: activity.join("\n"), delta: "" });
        log("Tool call " + call.name + " input=" + truncate(JSON.stringify(call.input), 2000));
        try {
          if (!offered.has(call.name)) throw new Error("is not available to the Architecture Spec Generator");
          if (failed.has(call.name)) { const e = new Error("was skipped because it " + failed.get(call.name) + " earlier in this step"); e.skipped = true; throw e; }
          if (pageToolNames.has(call.name)) {
            const value = await callPageTool(msg.id, call, cts.token);
            const json = JSON.stringify(value);
            log("Page tool result " + call.name + ": " + truncate(json, 4000));
            const label = pageToolNames.get(call.name);
            activity[activity.length - 1] = label + ": " + truncate(JSON.stringify((call.input && call.input.query) || call.input), 80) + ".";
            toolsUsed.push(label);
            results.push(new vscode.LanguageModelToolResultPart(call.callId, [new vscode.LanguageModelTextPart(json)]));
            continue;
          }
          const result = await invokeWithTimeout(call.name, call.input, cts.token);
          log("Tool result " + call.name + ": " + truncate(resultText(result), 4000));
          activity[activity.length - 1] = "Queried " + call.name + ".";
          toolsUsed.push(call.name);
          results.push(new vscode.LanguageModelToolResultPart(call.callId, result.content));
        } catch (err) {
          if (cts.token.isCancellationRequested) throw new vscode.CancellationError();
          const timedOut = !!(err && err.timedOut);
          const skipped = !!(err && err.skipped);
          const why = timedOut || skipped ? err.message : "returned an error (" + ((err && err.message) || String(err)) + ")";
          if (!failed.has(call.name)) failed.set(call.name, timedOut ? "timed out" : "returned an error");
          log("Tool " + (timedOut ? "timeout " : skipped ? "skipped " : "error ") + call.name + ": " + why);
          activity[activity.length - 1] = call.name + " " + why + ". Using the architect's input instead.";
          if (!skipped) toolsUsed.push(call.name + (timedOut ? " (timed out)" : " (failed)"));
          results.push(new vscode.LanguageModelToolResultPart(call.callId, [new vscode.LanguageModelTextPart(fallbackNote(call.name, why))]));
        }
      }
      messages.push(vscode.LanguageModelChatMessage.User(results));
    }
    post({ type: "sampleDone", id: msg.id, text, model: model.id, toolsUsed });
  } catch (e) {
    const code = errorCode(e);
    let message = (e && e.message) || String(e);
    if (code === "permission_denied" && !(e && e.code === "permission_denied")) message = "Permission to use GitHub Copilot models was not granted to the Architecture Spec Generator. Click Retry and choose Allow when VS Code asks.";
    post({ type: "sampleError", id: msg.id, code, message });
  } finally {
    pending.delete(msg.id);
    cts.dispose();
  }
}

async function saveFile(msg) {
  const folder = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
  const defaultUri = folder ? vscode.Uri.joinPath(folder.uri, msg.filename) : vscode.Uri.file(path.join(require("os").homedir(), msg.filename));
  const uri = await vscode.window.showSaveDialog({ defaultUri, filters: { Markdown: ["md"] }, saveLabel: "Save specification" });
  if (!uri) { post({ type: "saveDone", id: msg.id, ok: false, message: "Save cancelled." }); return; }
  await vscode.workspace.fs.writeFile(uri, Buffer.from(msg.data, "utf8"));
  post({ type: "saveDone", id: msg.id, ok: true, path: uri.fsPath });
  const open = await vscode.window.showInformationMessage("Specification saved to " + uri.fsPath, "Open");
  if (open) vscode.window.showTextDocument(uri);
}

function deactivate() { CC.closeAll("VS Code is closing"); CC.stopBridge(); }

module.exports = { activate, deactivate };
