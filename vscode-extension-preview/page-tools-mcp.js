// A minimal MCP server (stdio, JSON-RPC 2.0, one message per line) that Claude Code starts for one request.
// It offers the page's own tools (the AppInfo lookup) and forwards each call to the extension, which asks the
// page and returns the result. It reads no files and makes no other connections.
"use strict";
const http = require("http");

const PORT = Number(process.env.L3_BRIDGE_PORT);
const TOKEN = process.env.L3_BRIDGE_TOKEN || "";
const REQUEST = process.env.L3_REQUEST_ID || "";
let TOOLS = [];
try { TOOLS = JSON.parse(process.env.L3_TOOLS || "[]"); } catch (e) { TOOLS = []; }

function send(obj) { process.stdout.write(JSON.stringify(obj) + "\n"); }
function reply(id, result) { send({ jsonrpc: "2.0", id, result }); }
function fail(id, code, message) { send({ jsonrpc: "2.0", id, error: { code, message } }); }

function callExtension(name, input) {
  return new Promise((resolve) => {
    const body = JSON.stringify({ request: REQUEST, name, input });
    const req = http.request({ host: "127.0.0.1", port: PORT, method: "POST", path: "/call",
      headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body), "x-l3-token": TOKEN } }, (res) => {
      let data = "";
      res.on("data", (c) => { data += c; });
      res.on("end", () => { try { resolve(JSON.parse(data)); } catch (e) { resolve({ ok: false, error: "bad reply from the extension" }); } });
    });
    req.on("error", (e) => resolve({ ok: false, error: "the extension did not answer (" + e.message + ")" }));
    req.end(body);
  });
}

async function handle(m) {
  if (m.id === undefined || m.id === null) return;   // notifications need no reply
  if (m.method === "initialize") {
    return reply(m.id, { protocolVersion: (m.params && m.params.protocolVersion) || "2024-11-05", capabilities: { tools: {} },
      serverInfo: { name: "l3-page-tools", version: "1.0.0" } });
  }
  if (m.method === "ping") return reply(m.id, {});
  if (m.method === "tools/list") {
    return reply(m.id, { tools: TOOLS.map((t) => ({ name: t.name, description: t.description || "", inputSchema: t.inputSchema || { type: "object", properties: {} } })) });
  }
  if (m.method === "tools/call") {
    const name = m.params && m.params.name, input = (m.params && m.params.arguments) || {};
    if (!TOOLS.some((t) => t.name === name)) return reply(m.id, { content: [{ type: "text", text: "Unknown tool " + name }], isError: true });
    const r = await callExtension(name, input);
    if (r.ok) return reply(m.id, { content: [{ type: "text", text: JSON.stringify(r.result) }] });
    return reply(m.id, { content: [{ type: "text", text: "Tool error: " + r.error }], isError: true });
  }
  return fail(m.id, -32601, "Method not found: " + m.method);
}

let buf = "";
process.stdin.on("data", (chunk) => {
  buf += chunk.toString("utf8");
  let nl;
  while ((nl = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
    if (!line) continue;
    let m; try { m = JSON.parse(line); } catch (e) { continue; }
    handle(m).catch((e) => { if (m && m.id !== undefined) fail(m.id, -32603, (e && e.message) || String(e)); });
  }
});
process.stdin.on("end", () => process.exit(0));
