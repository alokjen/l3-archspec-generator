// Claude Code backend for the L3 Spec Generator (preview).
// Runs the Claude Code command line in print mode (claude -p) for each model request, with:
// - no built-in tools (--tools ""), so it can't read or change files or run commands,
// - only the MCP servers the architect has set up for Claude Code, plus the page's own tools
//   (the AppInfo lookup) through a small built-in MCP server,
// - streamed output (stream-json), so the page shows progress as it does with GitHub Copilot.
// Claude Code signs in on its own (Claude account, or the company's Bedrock / Vertex / gateway set-up).
"use strict";
const vscode = require("vscode");
const cp = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const crypto = require("crypto");

const IS_WIN = process.platform === "win32";

// ---------- Finding the claude command ----------
function isFile(p) { try { return fs.statSync(p).isFile(); } catch (e) { return false; } }
function onPath(name) {
  const exts = IS_WIN ? (process.env.PATHEXT || ".EXE;.CMD;.BAT").split(";").concat([""]) : [""];
  for (const dir of (process.env.PATH || "").split(path.delimiter)) {
    if (!dir) continue;
    for (const ext of exts) { const p = path.join(dir, name + ext.toLowerCase()); if (isFile(p)) return p; const q = path.join(dir, name + ext); if (isFile(q)) return q; }
  }
  return null;
}
// Common install locations that may not be on VS Code's PATH (VS Code started from the dock or Start menu).
function commonLocations() {
  const home = os.homedir();
  const list = [
    path.join(home, ".claude", "local", IS_WIN ? "claude.exe" : "claude"),
    path.join(home, ".local", "bin", IS_WIN ? "claude.exe" : "claude"),
    "/usr/local/bin/claude", "/opt/homebrew/bin/claude",
  ];
  if (IS_WIN) {
    const appData = process.env.APPDATA || "", local = process.env.LOCALAPPDATA || "";
    list.push(path.join(appData, "npm", "claude.cmd"), path.join(local, "Programs", "claude", "claude.exe"), path.join(home, ".local", "bin", "claude.exe"));
  }
  return list;
}
// The Claude Code VS Code extension bundles the CLI: look inside it as a last resort.
function inClaudeCodeExtension() {
  const ext = vscode.extensions.getExtension("anthropic.claude-code") || vscode.extensions.getExtension("Anthropic.claude-code");
  if (!ext) return null;
  const want = IS_WIN ? ["claude.exe"] : ["claude"];
  const stack = [[ext.extensionPath, 0]];
  let cli = null;
  while (stack.length) {
    const [dir, depth] = stack.pop();
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { continue; }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isFile() && want.includes(e.name)) return { command: p, args: [], env: {}, where: "bundled with the Claude Code extension" };
      if (e.isFile() && /^cli\.(m?js)$/.test(e.name) && /claude-code/.test(dir) && !cli) cli = p;
      if (e.isDirectory() && depth < 5 && e.name !== ".git") stack.push([p, depth + 1]);
    }
  }
  // A JavaScript CLI runs on the Node.js built into VS Code.
  if (cli) return { command: process.execPath, args: [cli], env: { ELECTRON_RUN_AS_NODE: "1" }, where: "bundled with the Claude Code extension" };
  return null;
}
function findClaude() {
  const configured = String(vscode.workspace.getConfiguration("l3specPreview").get("claudeCode.path") || "").trim();
  if (configured) {
    if (isFile(configured)) return { command: configured, args: [], env: {}, where: "from the claudeCode.path setting" };
    return null;
  }
  const p = onPath("claude");
  if (p) return { command: p, args: [], env: {}, where: "on PATH" };
  for (const c of commonLocations()) if (isFile(c)) return { command: c, args: [], env: {}, where: c };
  return inClaudeCodeExtension();
}

// ---------- MCP servers set up for Claude Code ----------
// User-scope servers (in ~/.claude.json) load wherever Claude Code runs. Local-scope servers (per folder, also in
// ~/.claude.json) and project servers (.mcp.json in the workspace) are passed explicitly, because the generator runs
// Claude Code in an empty working folder so that the workspace's CLAUDE.md and files are not part of the prompt.
function readJson(p) { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { return null; } }
function expandHome(p) { return p && p.replace(/^~(?=$|[\\/])/, os.homedir()); }
// GitHub Copilot's MCP settings file: l3specPreview.copilotMcpConfig, else $COPILOT_HOME/mcp-config.json, else ~/.copilot/mcp-config.json.
function copilotConfigPath() {
  const set = vscode.workspace.getConfiguration("l3specPreview").get("copilotMcpConfig");
  if (set) return expandHome(set);
  return path.join(process.env.COPILOT_HOME || path.join(os.homedir(), ".copilot"), "mcp-config.json");
}
// Converts one Copilot server entry to Claude Code's format. Returns { server, tools, notes } or { skip: reason }.
function fromCopilot(v) {
  if (!v || typeof v !== "object") return { skip: "not a server entry" };
  let type = String(v.type || (v.url ? "http" : "stdio")).toLowerCase();
  if (type === "local") type = "stdio";
  const notes = [];
  let server;
  if (type === "stdio") {
    if (!v.command) return { skip: "no command" };
    server = { type: "stdio", command: v.command };
    if (Array.isArray(v.args)) server.args = v.args.map(String);
    if (v.env && typeof v.env === "object") server.env = v.env;
    if (v.cwd) notes.push("its working folder (cwd) is not passed to Claude Code; use full paths in command and args");
  } else if (type === "http" || type === "sse") {
    if (!v.url) return { skip: "no url" };
    server = { type, url: v.url };
    if (v.headers && typeof v.headers === "object") server.headers = v.headers;
  } else return { skip: "unsupported type " + type };
  // Copilot's "tools" list limits which of the server's tools may be used; "*" or no list means all of them.
  const tools = Array.isArray(v.tools) && v.tools.length && !v.tools.includes("*") ? v.tools.map(String) : null;
  return { server, tools, notes };
}
function discoverMcp() {
  // user: servers Claude Code loads itself; extra: servers passed with --mcp-config; source/tools: per server.
  const out = { user: [], extra: {}, source: {}, tools: {}, notes: [] };
  const ws = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
  const cfgDir = process.env.CLAUDE_CONFIG_DIR || os.homedir();
  const main = readJson(path.join(cfgDir, ".claude.json")) || {};
  out.user = Object.keys(main.mcpServers || {});
  out.user.forEach((n) => { out.source[n] = "Claude Code (user)"; });
  if (ws) {
    const proj = (main.projects || {})[ws.uri.fsPath] || {};
    Object.entries(proj.mcpServers || {}).forEach(([n, v]) => { out.extra[n] = v; out.source[n] = "Claude Code (this folder)"; });
    const mcpJson = readJson(path.join(ws.uri.fsPath, ".mcp.json"));
    if (mcpJson && mcpJson.mcpServers) Object.entries(mcpJson.mcpServers).forEach(([n, v]) => { out.extra[n] = v; out.source[n] = "Claude Code (.mcp.json)"; });
  }
  // GitHub Copilot's servers, so one settings file serves both backends. A server Claude Code already has wins.
  if (vscode.workspace.getConfiguration("l3specPreview").get("copilotMcp.enabled") !== false) {
    const file = copilotConfigPath();
    const cop = fs.existsSync(file) ? readJson(file) : null;
    if (fs.existsSync(file) && !cop) out.notes.push("Could not read " + file + " (not valid JSON).");
    const list = cop ? (cop.mcpServers || cop.servers || {}) : {};
    Object.entries(list).forEach(([n, v]) => {
      if (out.source[n]) { out.notes.push("Copilot server '" + n + "' skipped: Claude Code has a server with the same name, which is used instead."); return; }
      const c = fromCopilot(v);
      if (c.skip) { out.notes.push("Copilot server '" + n + "' skipped: " + c.skip + "."); return; }
      out.extra[n] = c.server; out.source[n] = "GitHub Copilot (" + file + ")";
      if (c.tools) out.tools[n] = c.tools;
      c.notes.forEach((t) => out.notes.push("Copilot server '" + n + "': " + t + "."));
    });
  }
  return out;
}
// The servers the model may use, after l3specPreview.tools.allow (regular expressions matched against server names).
// allowed: the --allowedTools entries (a whole server, or the tools a Copilot entry lists).
function allowedServers() {
  const cfg = vscode.workspace.getConfiguration("l3specPreview");
  if (cfg.get("tools.enabled") === false) return { names: [], extra: {}, allowed: [], source: {}, notes: [] };
  const allow = (cfg.get("tools.allow") || []).filter(Boolean).map((p) => new RegExp(p, "i"));
  const ok = (n) => !allow.length || allow.some((re) => re.test(n));
  const d = discoverMcp();
  const extra = {};
  Object.entries(d.extra).forEach(([n, v]) => { if (ok(n)) extra[n] = v; });
  const names = Array.from(new Set(d.user.filter(ok).concat(Object.keys(extra))));
  const allowed = [];
  names.forEach((n) => { if (d.tools[n]) d.tools[n].forEach((t) => allowed.push("mcp__" + n + "__" + t)); else allowed.push("mcp__" + n); });
  const source = {}; names.forEach((n) => { source[n] = d.source[n]; });
  return { names, extra, allowed, source, notes: d.notes };
}

// ---------- The page's own tools (AppInfo lookup), through a small MCP server ----------
// Claude Code starts page-tools-mcp.js; it forwards each tool call to this local endpoint, which asks the page.
let bridge = null;   // { port, token, server }
const bridgeHandlers = new Map();   // request id -> (name, input) => Promise<result>
function startBridge() {
  if (bridge) return Promise.resolve(bridge);
  return new Promise((resolve, reject) => {
    const token = crypto.randomBytes(24).toString("hex");
    const server = http.createServer((req, res) => {
      if (req.method !== "POST" || req.headers["x-l3-token"] !== token) { res.writeHead(403); res.end(); return; }
      let body = "";
      req.on("data", (c) => { body += c; if (body.length > 1e6) req.destroy(); });
      req.on("end", async () => {
        let reply;
        try {
          const m = JSON.parse(body);
          const h = bridgeHandlers.get(String(m.request));
          if (!h) throw new Error("this request has finished");
          reply = { ok: true, result: await h(m.name, m.input || {}) };
        } catch (e) { reply = { ok: false, error: (e && e.message) || String(e) }; }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(reply));
      });
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => { bridge = { port: server.address().port, token, server }; resolve(bridge); });
  });
}
function stopBridge() { if (bridge) { bridge.server.close(); bridge = null; } }

// ---------- Running one request ----------
const SYSTEM_PROMPT = [
  "You are the language model behind the L3 Architecture Spec Generator, a tool an enterprise architect uses in VS Code.",
  "Each message holds the complete instructions for one step: follow them exactly and reply in the format they ask for, with nothing else.",
  "You have no file, shell or web tools. The only tools you may have are MCP lookup tools and the page's AppInfo lookup: use them only as the instructions say, and never to change or create anything.",
  "If a tool returns an error or does not respond, do not call it again in this step: fall back to the architect's input for that data and note in the section that the tool was unavailable; where the architect's input does not provide it, reply with STATUS: NEEDS_INPUT and ask for it rather than assuming.",
].join("\n");

// The page sends a conversation (instructions, replies, the architect's answers). Claude Code takes one message,
// so earlier turns are written out in order, as in the page's copy/paste mode.
function flatten(input) {
  if (typeof input === "string") return input;
  return input.map((m, k) => (k === 0 ? String(m.content)
    : (m.role === "assistant" ? "[Your previous reply]\n" : "[Architect's response]\n") + String(m.content))).join("\n\n");
}
function workDir() {
  const d = path.join(os.tmpdir(), "l3spec-preview-claude-code");
  try { fs.mkdirSync(d, { recursive: true }); } catch (e) { /* exists */ }
  return d;
}
function shortTool(name) {
  const m = String(name).match(/^mcp__(.+?)__(.+)$/);
  return m ? m[1] + "/" + m[2] : String(name);
}

// ---------- Claude Code processes ----------
// A phase's first request starts a Claude Code process. Its follow-up requests (the architect's answers, revisions,
// auto-answers) are sent to the same process as new messages, which skips Claude Code's start-up and the MCP
// connections, and doesn't resend the phase's history. A process is kept while its phase continues: it is closed
// after IDLE_MS without a request, when a new phase or step starts, when settings change, and when VS Code closes.
// Other requests (sample auto-answers, the baseline analysis and draft, Build source material) use a
// one-off process, as before.
const IDLE_MS = 10 * 60 * 1000;
const MAX_SESSIONS = 2;
const sessions = new Map();   // conversation key -> session
let seq = 0;

const hash = (s) => crypto.createHash("sha256").update(String(s)).digest("hex").slice(0, 16);
const secs = (ms) => (ms / 1000).toFixed(1) + " s";

function closeSession(s, why) {
  if (!s || s.closed) return;
  s.closed = true;
  clearTimeout(s.idleTimer);
  if (sessions.get(s.key) === s) sessions.delete(s.key);
  bridgeHandlers.delete(s.bridgeId);
  try { s.child.stdin.end(); } catch (e) { /* gone */ }
  setTimeout(() => { try { s.child.kill(); } catch (e) { /* gone */ } }, 2000);
  if (s.log && why) s.log("Claude Code process " + s.n + " closed (" + why + ").");
}
function closeAll(why) { Array.from(sessions.values()).forEach((s) => closeSession(s, why)); }

// The request continues this session when it is the same phase conversation with one more answer from the
// architect: the earlier messages, then the reply this session gave, then a new message.
function continues(s, input) {
  if (!Array.isArray(input) || input.length !== s.history.length + 2) return false;
  for (let i = 0; i < s.history.length; i++) {
    if (input[i].role !== s.history[i].role || String(input[i].content) !== String(s.history[i].content)) return false;
  }
  const a = input[input.length - 2], u = input[input.length - 1];
  return a.role === "assistant" && String(a.content) === s.lastReply && u.role === "user";
}

// Starts a Claude Code process. Output lines are passed to whatever turn is running.
function startProcess(o, args, env, bridgeId) {
  const s = { n: ++seq, child: null, turn: null, buf: "", stderr: "", closed: false, bridgeId, log: o.log, startedAt: Date.now() };
  s.child = cp.spawn(o.claude.command, args, { cwd: workDir(), env, shell: IS_WIN && /\.(cmd|bat)$/i.test(o.claude.command), windowsHide: true });
  s.child.stdout.on("data", (chunk) => {
    s.buf += chunk.toString("utf8");
    let nl;
    while ((nl = s.buf.indexOf("\n")) >= 0) {
      const raw = s.buf.slice(0, nl).trim(); s.buf = s.buf.slice(nl + 1);
      if (!raw) continue;
      let ev; try { ev = JSON.parse(raw); } catch (e) { continue; }
      if (s.turn) s.turn.onEvent(ev);
    }
  });
  s.child.stderr.on("data", (c) => { s.stderr = (s.stderr + c.toString("utf8")).slice(-4000); });
  s.child.on("error", (e) => { s.spawnError = e; });
  s.child.on("close", (code) => {
    s.exitCode = code;
    const t = s.turn;
    if (!s.closed) closeSession(s, "");
    s.closed = true;
    if (t) t.onClose(code);
  });
  s.child.stdin.on("error", () => { /* reported through close */ });
  return s;
}

function classify(why) {
  const e = new Error(why);
  if (/log ?in|logged in|signed in|authenticat|api key|unauthori[sz]ed|\/login|oauth/i.test(why)) {
    e.code = "permission_denied";
    e.message = "Claude Code isn't signed in (" + why.split("\n")[0].slice(0, 200) + "). Open Claude Code in VS Code or run claude in a terminal and sign in, then click Retry.";
  } else if (/rate.?limit|429|overloaded|usage limit|quota/i.test(why)) e.code = "rate_limited";
  else if (/image/i.test(why) && /support|invalid|too large/i.test(why)) e.code = "images_unsupported";
  else e.code = "error";
  return e;
}

/**
 * @param {object} o
 * @param {object} o.claude       result of findClaude()
 * @param {object} o.msg          the page's request {id, input, images, pageTools, useTools}
 * @param {string} o.model        model name or alias ("" = Claude Code's default)
 * @param {number} o.toolTimeoutMs
 * @param {number} o.maxRounds
 * @param {(msg:object)=>void} o.post            sends a message to the page
 * @param {(call:object)=>Promise<any>} o.callPageTool  runs a page tool {callId,name,input}
 * @param {vscode.CancellationToken} o.token
 * @param {(line:string)=>void} o.log
 * @param {string} o.extensionPath
 */
async function run(o) {
  const { msg, log } = o;
  const pageTools = (msg.pageTools || []).filter((t) => t && t.name);
  const useMcp = msg.useTools !== false;
  const servers = useMcp ? allowedServers() : { names: [], extra: {}, allowed: [], source: {}, notes: [] };
  const images = msg.images || [];
  // A phase conversation (an array that starts with the phase's instructions) can keep its process.
  const key = Array.isArray(msg.input) && msg.input.length ? hash(msg.input[0].content) : null;
  const sig = hash(JSON.stringify([o.claude.command, o.claude.args, o.model, useMcp, servers, pageTools.map((t) => t.name), o.toolTimeoutMs, o.maxRounds]));
  const imgSig = hash(images.map((im) => im.data.length + ":" + im.data.slice(0, 64)).join("|"));

  let s = key ? sessions.get(key) : null;
  // Pictures already sent in this conversation stay in its context, so a follow-up without pictures continues it.
  const reuse = !!(s && !s.closed && !s.turn && s.sig === sig && (!images.length || s.imgSig === imgSig) && continues(s, msg.input));
  // Starting a different phase or step closes processes kept for other conversations.
  if (!reuse) {
    if (s) closeSession(s, "the conversation changed");
    if (key) Array.from(sessions.values()).filter((x) => x.key !== key && sessions.size >= MAX_SESSIONS).forEach((x) => closeSession(x, "another phase started"));
  }
  try {
    return await turn(o, { key, sig, imgSig, reuse, s: reuse ? s : null, pageTools, servers, useMcp, images });
  } catch (e) {
    // A kept process that fails is replaced once by a new one, unless the failure isn't about the process.
    if (reuse && !o.token.isCancellationRequested && !["permission_denied", "rate_limited", "aborted"].includes(e.code)) {
      log("The kept Claude Code process failed (" + e.message + "); trying again with a new one.");
      closeSession(s, "failed");
      return turn(o, { key, sig, imgSig, reuse: false, s: null, pageTools, servers, useMcp, images });
    }
    throw e;
  }
}

async function turn(o, c) {
  const { msg, post, log } = o;
  const pageLabels = new Map(c.pageTools.map((t) => [t.name, t.label || t.name]));
  const t0 = Date.now();
  let s = c.s;
  if (o.token.isCancellationRequested) { const e = new Error("Request cancelled."); e.code = "aborted"; throw e; }

  // The message to send: the whole conversation for a new process, only the new answer for a kept one.
  const text = c.reuse ? String(msg.input[msg.input.length - 1].content) : flatten(msg.input);
  const content = [{ type: "text", text }];
  if (!c.reuse) images(content, c.images);
  const line = JSON.stringify({ type: "user", message: { role: "user", content } }) + "\n";

  if (!c.reuse) {
    const args = o.claude.args.concat([
      "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
      "--no-session-persistence", "--tools", "", "--system-prompt", SYSTEM_PROMPT, "--max-turns", String(Math.max(2, o.maxRounds + 1)),
    ]);
    if (o.model) args.push("--model", o.model);
    const mcp = Object.assign({}, c.servers.extra);
    const allowed = c.servers.allowed.slice();
    c.servers.notes.forEach((t) => log(t));
    const bridgeId = "S" + crypto.randomBytes(8).toString("hex");
    if (c.pageTools.length) {
      const b = await startBridge();
      mcp.l3page = {
        command: process.execPath,
        args: [path.join(o.extensionPath, "page-tools-mcp.js")],
        env: { ELECTRON_RUN_AS_NODE: "1", L3_BRIDGE_PORT: String(b.port), L3_BRIDGE_TOKEN: b.token, L3_REQUEST_ID: bridgeId,
          L3_TOOLS: JSON.stringify(c.pageTools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }))) },
      };
      allowed.push("mcp__l3page");
    }
    if (Object.keys(mcp).length) args.push("--mcp-config", JSON.stringify({ mcpServers: mcp }));
    if (!c.useMcp) args.push("--strict-mcp-config");
    if (allowed.length) args.push("--allowedTools", allowed.join(","));
    const env = Object.assign({}, process.env, o.claude.env, { MCP_TOOL_TIMEOUT: String(o.toolTimeoutMs) });
    try { s = startProcess(o, args, env, bridgeId); }
    catch (e) { const err = new Error("Claude Code could not be started (" + e.message + "). Set l3specPreview.claudeCode.path to the claude command."); err.code = "no_claude_code"; throw err; }
    s.key = c.key; s.sig = c.sig; s.imgSig = c.imgSig;
    log("Claude Code process " + s.n + " started: " + o.claude.command + " (" + o.claude.where + ")" + (o.model ? " model=" + o.model : "") +
      " MCP servers=" + (c.servers.names.map((n) => n + (/^GitHub Copilot/.test(c.servers.source[n] || "") ? " (from Copilot settings)" : "")).join(", ") || "none") + (c.pageTools.length ? " + page tools" : "") + (c.images.length ? " images=" + c.images.length : ""));
  } else {
    clearTimeout(s.idleTimer);
    log("Claude Code process " + s.n + " reused for the next message in this phase (" + text.length.toLocaleString() + " characters sent instead of " + flatten(msg.input).length.toLocaleString() + ").");
  }

  const toolsUsed = [], activity = [];
  let current = "", final = null, isError = false, errorText = "", model = s.model || "", last = 0;
  let tInit = 0, tFirst = 0, apiMs = 0, toolMs = 0, tToolStart = 0;
  const pendingCalls = new Map();

  bridgeHandlers.set(s.bridgeId, (name, input) => {
    if (!pageLabels.has(name)) return Promise.reject(new Error("is not available"));
    toolsUsed.push(pageLabels.get(name));
    activity.push(pageLabels.get(name) + ": " + JSON.stringify((input && input.query) || input).slice(0, 80) + ".");
    return o.callPageTool({ callId: crypto.randomBytes(6).toString("hex"), name, input });
  });

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      cancel.dispose();
      s.turn = null;
      const total = Date.now() - t0;
      log("Timing (process " + s.n + (c.reuse ? ", reused" : ", new") + "): " +
        (c.reuse ? "" : "start-up and MCP connections " + secs((tInit || t0) - t0) + ", ") +
        "first text after " + (tFirst ? secs(tFirst - t0) : "—") + ", model " + (apiMs ? secs(apiMs) : "—") +
        (toolMs ? ", tools " + secs(toolMs) : "") + ", total " + secs(total) + ".");
      if (err) { closeSession(s, err.code === "aborted" ? "cancelled" : "error"); reject(err); return; }
      // Keep the process for this phase's next message; otherwise let it finish.
      if (c.key && !s.closed) {
        s.history = msg.input.slice(); s.lastReply = value.text; s.model = value.model;
        sessions.set(c.key, s);
        s.idleTimer = setTimeout(() => closeSession(s, "idle for " + IDLE_MS / 60000 + " minutes"), IDLE_MS);
      } else closeSession(s, "");
      resolve(value);
    };
    const cancel = o.token.onCancellationRequested(() => {
      try { s.child.kill(); } catch (e) { /* gone */ }
      const e = new Error("Request cancelled."); e.code = "aborted"; finish(e);
    });
    const show = () => {
      const now = Date.now();
      if (now - last < 120) return;
      last = now;
      post({ type: "sampleDelta", id: msg.id, text: activity.concat(current ? [current] : []).join("\n"), delta: "" });
    };
    s.turn = {
      onEvent(ev) {
        if (ev.type === "system" && ev.subtype === "init") {
          tInit = tInit || Date.now();
          model = ev.model || model;
          (ev.mcp_servers || []).forEach((x) => { if (x.status && x.status !== "connected") log("MCP server " + x.name + ": " + x.status); });
        } else if (ev.type === "stream_event" && ev.event) {
          const e = ev.event;
          if (e.type === "message_start") current = "";
          else if (e.type === "content_block_delta" && e.delta && e.delta.type === "text_delta") { tFirst = tFirst || Date.now(); current += e.delta.text; show(); }
          else if (e.type === "content_block_start" && e.content_block && /tool_use$/.test(e.content_block.type || "")) {
            const n = e.content_block.name || "";
            if (!/^mcp__l3page__/.test(n)) { activity.push("Querying " + shortTool(n) + "…"); show(); }
          }
        } else if (ev.type === "assistant" && ev.message) {
          (ev.message.content || []).forEach((b) => {
            if (b.type === "tool_use") { tToolStart = Date.now(); pendingCalls.set(b.id, b.name); log("Tool call " + b.name + " input=" + JSON.stringify(b.input).slice(0, 2000)); }
          });
        } else if (ev.type === "user" && ev.message) {
          (ev.message.content || []).forEach((b) => {
            if (b.type !== "tool_result") return;
            if (tToolStart) { toolMs += Date.now() - tToolStart; tToolStart = 0; }
            const n = pendingCalls.get(b.tool_use_id) || "tool";
            if (/^mcp__l3page__/.test(n)) return;   // counted by the bridge
            const txt = Array.isArray(b.content) ? b.content.map((x) => x.text || "").join("") : String(b.content || "");
            log("Tool result " + n + (b.is_error ? " (error)" : "") + ": " + txt.slice(0, 4000));
            const timedOut = /timed? ?out|timeout/i.test(txt);
            toolsUsed.push(shortTool(n) + (b.is_error ? (timedOut ? " (timed out)" : " (failed)") : ""));
            for (let i = activity.length - 1; i >= 0; i--) if (activity[i] === "Querying " + shortTool(n) + "…") {
              activity[i] = b.is_error ? shortTool(n) + (timedOut ? " timed out" : " returned an error") + ". Using the architect's input instead." : "Queried " + shortTool(n) + ".";
              break;
            }
            show();
          });
        } else if (ev.type === "result") {
          final = typeof ev.result === "string" ? ev.result : "";
          apiMs = ev.duration_api_ms || 0;
          isError = !!ev.is_error || (ev.subtype && ev.subtype !== "success");
          errorText = isError ? (ev.subtype === "error_max_turns" ? "The model used its maximum number of tool rounds without finishing its reply." : (final || ev.subtype || "")) : "";
          if (!isError) finish(null, { text: final, model: model || o.model || "claude-code", toolsUsed });
          else { log("Claude Code error: " + errorText); finish(classify(errorText)); }
        }
      },
      onClose(code) {
        if (settled) return;
        if (s.spawnError) {
          const e = new Error("Claude Code could not be started (" + s.spawnError.message + "). Set l3specPreview.claudeCode.path to the claude command.");
          e.code = "no_claude_code"; finish(e); return;
        }
        const why = (errorText || s.stderr || "Claude Code exited with code " + code).trim();
        log("Claude Code error (exit " + code + "): " + why);
        finish(classify(why));
      },
    };
    if (o.token.isCancellationRequested) { try { s.child.kill(); } catch (e) { /* gone */ } }
    s.child.stdin.write(line);
  });
}
function images(content, list) {
  list.forEach((im) => content.push({ type: "image", source: { type: "base64", media_type: im.mime || "image/png", data: im.data } }));
}

// For "Show available MCP tools" and the header.
function describeServers() { const a = allowedServers(); return a.names.map((n) => ({ name: n, source: a.source[n] || "", notes: a.notes })); }

module.exports = { findClaude, run, describeServers, stopBridge, closeAll, flatten, SYSTEM_PROMPT };
