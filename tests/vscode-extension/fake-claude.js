#!/usr/bin/env node
// Fake claude for tests: stream-json in/out, several user messages per process (like claude -p --input-format stream-json).
// Records arguments and every message; on a message containing "USE_TOOLS" it starts the page MCP server and calls it.
const fs = require("fs"), cp = require("child_process");
const args = process.argv.slice(2);
const LOG = process.env.FAKE_LOG || require("path").join(require("os").tmpdir(), "fake-claude.json");
const rec = { pid: process.pid, args, messages: [], cwd: process.cwd(), mcpTimeout: process.env.MCP_TOOL_TIMEOUT };
const save = () => fs.writeFileSync(LOG, JSON.stringify(rec, null, 1));
const out = (o) => process.stdout.write(JSON.stringify(o) + "\n");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let page = null, rpcId = 10; const waiters = {};
function startPage() {
  const i = args.indexOf("--mcp-config"); if (i < 0) return null;
  const cfg = JSON.parse(args[i + 1]).mcpServers.l3page; if (!cfg) return null;
  const child = cp.spawn(cfg.command, cfg.args, { env: Object.assign({}, process.env, cfg.env) });
  let buf = "";
  child.stdout.on("data", (c) => { buf += c; let nl; while ((nl = buf.indexOf("\n")) >= 0) { const m = JSON.parse(buf.slice(0, nl)); buf = buf.slice(nl + 1); waiters[m.id] && waiters[m.id](m); } });
  return child;
}
const rpc = (method, params) => new Promise((r) => { const id = ++rpcId; waiters[id] = r; page.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
let queue = Promise.resolve(), started = false, buf = "";
async function handle(m) {
  rec.messages.push(m); save();
  const text = m.message.content[0].text;
  if (process.env.FAKE_MODE === "slow" || (rec.messages.length > 1 && process.env.FAKE_SLOW_FLAG && fs.existsSync(process.env.FAKE_SLOW_FLAG))) await sleep(5000);
  if (process.env.FAKE_FAIL_SECOND && rec.messages.length === 2) { out({ type: "result", subtype: "error_during_execution", is_error: true, result: "boom" }); return; }
  if (process.env.FAKE_MODE === "auth") { out({ type: "result", subtype: "success", is_error: true, result: "Invalid API key · Please run /login" }); return; }
  if (!started) { started = true; await sleep(300); out({ type: "system", subtype: "init", model: "claude-opus-test", mcp_servers: [{ name: "knowledge", status: "failed" }] }); }
  let toolText = "";
  if (/USE_TOOLS/.test(text)) {
    if (!page) { page = startPage(); await rpc("initialize", { protocolVersion: "2025-06-18" }); rec.tools = (await rpc("tools/list", {})).result; }
    out({ type: "stream_event", event: { type: "message_start" } });
    out({ type: "assistant", message: { content: [{ type: "tool_use", id: "t1", name: "mcp__l3page__appinfo_lookup", input: { query: "ClaimCenter" } }] } });
    const res = await rpc("tools/call", { name: "appinfo_lookup", arguments: { query: "ClaimCenter" } });
    toolText = res.result.content[0].text; rec.call = res.result; save();
    out({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t1", content: [{ type: "text", text: toolText }] }] } });
    out({ type: "stream_event", event: { type: "content_block_start", content_block: { type: "mcp_tool_use", name: "mcp__knowledge__find_app" } } });
    out({ type: "assistant", message: { content: [{ type: "tool_use", id: "t2", name: "mcp__knowledge__find_app", input: {} }] } });
    out({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t2", is_error: true, content: "MCP tool timed out after 120000ms" }] } });
  }
  const reply = "REPLY " + rec.messages.length + " to: " + text.slice(-30);
  out({ type: "stream_event", event: { type: "message_start" } });
  out({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text: reply } } });
  out({ type: "result", subtype: "success", is_error: false, result: reply, duration_api_ms: 1234 });
}
process.stdin.on("data", (c) => { buf += c; let nl; while ((nl = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, nl); buf = buf.slice(nl + 1); if (l.trim()) { const m = JSON.parse(l); queue = queue.then(() => handle(m)); } } });
process.stdin.on("end", () => { queue.then(() => { if (page) page.stdin.end(); rec.ended = true; save(); process.exit(0); }); });
