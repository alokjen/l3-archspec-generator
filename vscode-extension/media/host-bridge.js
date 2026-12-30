// Bridge between the generator page and the VS Code extension host.
// Provides the same window.claude.use(...) interface the page uses on claude.ai,
// but routes model calls to GitHub Copilot (VS Code Language Model API) via the extension.
(function () {
  "use strict";
  const vscodeApi = acquireVsCodeApi();
  const waiting = new Map();
  let seq = 0;

  window.addEventListener("message", (event) => {
    const m = event.data || {};
    const w = waiting.get(m.id);
    if (!w) return;
    if (m.type === "sampleDelta") {
      if (w.onText) { try { w.onText({ text: m.text, delta: m.delta || "" }); } catch (e) { /* page callback error */ } }
    } else if (m.type === "sampleDone") {
      waiting.delete(m.id); w.resolve({ text: m.text, truncated: false, modelApplied: m.model, toolsUsed: m.toolsUsed || [] });
    } else if (m.type === "sampleError") {
      waiting.delete(m.id);
      const err = new Error(m.message || "The model request failed."); err.code = m.code || "error"; w.reject(err);
    } else if (m.type === "pageToolCall") {
      // The model called a tool the page provided: run it here and send the result back.
      const tool = (w.tools || {})[m.name];
      Promise.resolve().then(() => { if (!tool) throw new Error("Unknown page tool " + m.name); return tool.execute(m.input || {}); })
        .then((result) => vscodeApi.postMessage({ type: "pageToolResult", callId: m.callId, ok: true, result }))
        .catch((e) => vscodeApi.postMessage({ type: "pageToolResult", callId: m.callId, ok: false, error: (e && e.message) || String(e) }));
    } else if (m.type === "wsDone") {
      waiting.delete(m.id);
      if (m.ok) w.resolve(m.result); else { const err = new Error(m.message || "The workspace request failed."); err.code = m.code || ""; err.status = m.status || 0; w.reject(err); }
    } else if (m.type === "limitsDone") {
      waiting.delete(m.id); w.resolve({ images: m.images !== false, maxRequestBytes: m.maxRequestBytes || 0, limitFrom: m.limitFrom || "" });
    } else if (m.type === "saveDone") {
      waiting.delete(m.id);
      if (m.ok) w.resolve({ path: m.path });
      else { const err = new Error(m.message || "Save cancelled."); err.code = "declined"; w.reject(err); }
    }
  });

  // Images (Blob[]) are sent to the extension as base64, which attaches them to the last user message.
  async function encodeImages(blobs) {
    const out = [];
    for (const b of blobs || []) {
      const bytes = new Uint8Array(await b.arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      out.push({ mime: b.type || "image/png", data: btoa(bin) });
    }
    return out;
  }

  async function sample(input, opts) {
    opts = opts || {};
    const id = ++seq;
    const images = opts.images && opts.images.length ? await encodeImages(opts.images) : [];
    return new Promise((resolve, reject) => {
      const tools = {};
      (opts.tools || []).forEach((t) => { tools[t.name] = t; });
      waiting.set(id, { resolve, reject, onText: opts.onText, tools });
      if (opts.signal) {
        opts.signal.addEventListener("abort", () => {
          if (!waiting.has(id)) return;
          waiting.delete(id);
          vscodeApi.postMessage({ type: "abort", id });
          const err = new Error("Request cancelled."); err.code = "aborted"; reject(err);
        });
      }
      const pageTools = (opts.tools || []).map((t) => ({ name: t.name, label: t.label || t.name, description: t.description, inputSchema: t.inputSchema }));
      vscodeApi.postMessage({ type: "sample", id, input, images, pageTools, useTools: opts.hostTools !== false });
    });
  }

  // Images are attached through VS Code's Language Model API (VS Code 1.106 or later). Whether the chosen model
  // accepts them is only known when it is asked; a refusal comes back as an error with code images_unsupported.
  // The request limit comes from the model the extension uses (see requestLimits in extension.js).
  sample.limits = () => new Promise((resolve) => {
    const id = ++seq;
    const t = setTimeout(() => { if (waiting.delete(id)) resolve({ images: true }); }, 15000);
    waiting.set(id, { resolve: (v) => { clearTimeout(t); resolve(v); }, reject: () => { clearTimeout(t); resolve({ images: true }); } });
    vscodeApi.postMessage({ type: "limits", id });
  });

  const downloads = {
    save({ filename, data }) {
      const id = ++seq;
      return new Promise((resolve, reject) => {
        waiting.set(id, { resolve, reject });
        vscodeApi.postMessage({ type: "save", id, filename, data: typeof data === "string" ? data : String(data) });
      });
    },
  };

  // Shared workspaces, through the extension: a folder on this computer, or SharePoint through Microsoft Graph
  // when l3spec.sharepoint.enabled is on (the page shows the SharePoint URL box only then).
  function ws(op, args) {
    const id = ++seq;
    return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); vscodeApi.postMessage(Object.assign({ type: "ws", id, op }, args || {})); });
  }
  window.L3_HOST_WS = {
    open: (url, silent) => ws("open", { url, silent: !!silent }),
    openFolder: (path, silent) => ws("openFolder", { path: path || "", silent: !!silent }),
    list: () => ws("list"),
    read: (fileId) => ws("read", { fileId }),
    write: (path, data, overwrite, b64) => ws("write", { path, data, overwrite: !!overwrite, b64: !!b64 }),
    sharepoint: !!window.L3_SHAREPOINT,
  };

  window.claude = {
    use: async (name) => (name === "sample" ? sample : name === "downloads" ? downloads : null),
  };

  // Persist the page's work in the extension (survives closing the tab and restarting VS Code), by key:
  // one entry per specification type, plus the last type chosen.
  const store = Object.assign({}, window.L3_INITIAL_STORE || {});
  const timers = {};
  const send = (key) => { clearTimeout(timers[key]); delete timers[key]; vscodeApi.postMessage({ type: "store", key, value: store[key] }); };
  window.L3_HOST_STORE = {
    get: (key) => (key in store ? store[key] : null),
    set: (key, value) => { store[key] = value; clearTimeout(timers[key]); timers[key] = setTimeout(() => send(key), 300); },
  };
  // Switching between Domain and Product: save everything now, then the extension redraws the page on that type.
  window.L3_HOST_SWITCH = (type) => {
    Object.keys(timers).forEach(send);
    vscodeApi.postMessage({ type: "switchType", key: type });
  };

  window.L3_CONNECTED_LABEL = window.L3_HOST_LABEL || "Connected via GitHub Copilot";
})();
