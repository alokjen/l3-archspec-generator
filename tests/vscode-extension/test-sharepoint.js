// Tests vscode-extension/sharepoint.js against a simulated Microsoft Graph and a simulated VS Code sign-in.
//   node tests/test-sharepoint.js
"use strict";
const Module = require("module");
const path = require("path");

// ---------- Simulated VS Code ----------
const settings = { "sharepoint.scopes": ["Files.ReadWrite.All"], "sharepoint.clientId": "", "sharepoint.tenant": "" };
const auth = { calls: [], fail: null };
const vscode = {
  workspace: { getConfiguration: (section) => ({ get: (k) => (section === "l3spec" ? settings[k] : undefined) }) },
  authentication: {
    async getSession(provider, scopes, opts) {
      auth.calls.push({ provider, scopes, opts });
      if (auth.fail) throw new Error(auth.fail);
      return { accessToken: "TOKEN", account: { label: "priya.nair@harborpoint.example" } };
    },
  },
};
const load = Module._load;
Module._load = function (req, ...a) { return req === "vscode" ? vscode : load.call(this, req, ...a); };
const SP = require(path.join(__dirname, "..", "..", "vscode-extension", "sharepoint.js"));

// ---------- Simulated SharePoint (one site, one library, a workspace folder) ----------
const HOST = "https://harborpoint.sharepoint.com";
const LIB = HOST + "/sites/EA/Shared Documents";
let nextId = 1;
const items = {};   // id -> { id, name, parent, folder, content, modified, by }
function add(parent, name, folder, content) { const id = "I" + nextId++; items[id] = { id, name, parent, folder, content: content || "", modified: "2026-12-1" + (nextId % 9) + "T10:00:00Z", by: "Raj Mehta" }; return id; }
const root = add(null, "Shared Documents", true);
const wsId = add(root, "Architecture Workspace", true);
// The shared folder sits next to the workspace (one level up), shared by every workspace.
const shared = add(root, "_shared", true); add(shared, "AppInfo.xlsx", false, "XLSX");
const other = add(root, "Other Workspace", true); add(other, "secret.md", false, "other");
const prod = add(wsId, "Claims Management", true);
const pin = add(prod, "input", true); add(pin, "intake.md", false, "Type: Product\n## Product name\nClaims Management\n");
for (let k = 0; k < 230; k++) add(pin, "note-" + k + ".md", false, "n" + k);   // more than one page of children
const pout = add(prod, "output", true); add(pout, "claims-management-spec-v1.0.md", false, "# v1");
const dom = add(wsId, "Policy & Claims Operations", true); const din = add(dom, "input", true); add(din, "intake.md", false, "Type: Domain");
const deep = add(din, "a", true); const deeper = add(deep, "b", true); add(deeper, "too-deep.md", false, "x");
const DRIVE = "DRIVE1";
const childrenOf = (id) => Object.values(items).filter((i) => i.parent === id);
const pathOf = (id) => { const p = []; for (let i = items[id]; i && i.parent; i = items[i.parent]) p.unshift(i.name); return p.join("/"); };
const byPath = (p) => Object.values(items).find((i) => i.id !== root && pathOf(i.id) === p);
const meta = (i) => ({ id: i.id, name: i.name, size: i.content.length, webUrl: LIB + "/" + pathOf(i.id), folder: i.folder ? { childCount: childrenOf(i.id).length } : undefined, file: i.folder ? undefined : {}, lastModifiedDateTime: i.modified, lastModifiedBy: { user: { displayName: i.by } }, parentReference: { driveId: DRIVE, id: i.parent || undefined } });
const requests = [];
let forbid = false;
global.fetch = async (url, o) => {
  o = o || {}; const method = o.method || "GET";
  requests.push(method + " " + url);
  const send = (status, body, raw) => ({ ok: status < 300, status, json: async () => body, arrayBuffer: async () => Buffer.from(raw || ""), text: async () => JSON.stringify(body) });
  const err = (status, code, message) => send(status, { error: { code, message } });
  if ((o.headers || {}).Authorization !== "Bearer TOKEN") return err(401, "InvalidAuthenticationToken", "no token");
  if (forbid) return err(403, "accessDenied", "Access denied");
  const u = new URL(url), p = decodeURIComponent(u.pathname.replace(/^\/v1\.0/, ""));
  let m;
  if ((m = p.match(/^\/shares\/u!([^/]+)\/driveItem$/))) {
    const target = Buffer.from(m[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    if (target === HOST + "/:f:/s/EA/EsHaRiNgLiNk") return send(200, meta(items[wsId]));
    if (target === LIB + "/Architecture Workspace") return err(404, "itemNotFound", "shares needs a sharing link here");   // force the site-path route
    if (target.startsWith(LIB + "/")) { const i = byPath(target.slice(LIB.length + 1)); return i ? send(200, meta(i)) : err(404, "itemNotFound", "no"); }
    return err(400, "invalidRequest", "Invalid shares key.");   // what Graph may say for a URL it can't use
  }
  if (p === "/sites/harborpoint.sharepoint.com:/sites/EA") return send(200, { id: "SITE1" });
  if (p === "/sites/SITE1/drives") return send(200, { value: [{ id: "OTHER", name: "Site Pages", webUrl: HOST + "/sites/EA/SitePages" }, { id: DRIVE, name: "Documents", webUrl: LIB.replace(/ /g, "%20") }] });
  if ((m = p.match(/^\/drives\/DRIVE1\/root:\/(.+)$/))) { const i = byPath(m[1]); return i ? send(200, meta(i)) : err(404, "itemNotFound", "no"); }
  if ((m = p.match(/^\/drives\/DRIVE1\/items\/([^/]+)\/children$/)) && method === "GET") {
    const all = childrenOf(m[1]).map(meta), skip = +(u.searchParams.get("$skiptoken") || 0), top = +(u.searchParams.get("$top") || 200);
    const page = all.slice(skip, skip + top);
    return send(200, Object.assign({ value: page }, skip + top < all.length ? { "@odata.nextLink": "https://graph.microsoft.com/v1.0/drives/DRIVE1/items/" + m[1] + "/children?$top=" + top + "&$skiptoken=" + (skip + top) } : {}));
  }
  if ((m = p.match(/^\/drives\/DRIVE1\/items\/([^/]+)\/children$/)) && method === "POST") {
    const b = JSON.parse(o.body);
    if (childrenOf(m[1]).some((c) => c.name === b.name)) return err(409, "nameAlreadyExists", "exists");
    return send(201, meta(items[add(m[1], b.name, true)]));
  }
  if ((m = p.match(/^\/drives\/DRIVE1\/items\/([^/]+)\/content$/))) return send(200, {}, items[m[1]].content);
  if ((m = p.match(/^\/drives\/DRIVE1\/items\/([^/]+):\/(.+):\/content$/)) && method === "PUT") {
    const existing = childrenOf(m[1]).find((c) => c.name === m[2]);
    if (existing && u.searchParams.get("@microsoft.graph.conflictBehavior") === "fail") return err(409, "nameAlreadyExists", "The specified item name already exists.");
    const i = existing || items[add(m[1], m[2], false)];
    i.content = Buffer.from(o.body).toString("utf8"); i.modified = "2026-12-22T09:00:00Z"; i.by = "Priya Nair";
    return send(existing ? 200 : 201, meta(i));
  }
  return err(400, "badRequest", "unexpected " + method + " " + p);
};

// ---------- Tests ----------
const res = [];
function ok(c, m) { res.push(!!c); console.log((c ? "PASS " : "FAIL ") + m); }
const logs = []; const log = (l) => logs.push(l);
(async () => {
  // Sign-in scopes.
  let r = await SP.handle({ op: "open", url: HOST + "/:f:/s/EA/EsHaRiNgLiNk" }, log);
  const sc = auth.calls[0].scopes;
  ok(auth.calls[0].provider === "microsoft" && sc.includes("https://graph.microsoft.com/Files.ReadWrite.All") && !sc.some((s) => /^VSCODE_/.test(s)) && auth.calls[0].opts.createIfNone, "signs in with VS Code's Microsoft account, asking for Files.ReadWrite.All");
  ok(r.name === "Architecture Workspace" && r.user === "priya.nair@harborpoint.example", "a sharing link opens the workspace folder");
  ok(r.files["../_shared/AppInfo.xlsx"] && r.files["Claims Management/input/intake.md"] && r.files["Claims Management/output/claims-management-spec-v1.0.md"] && r.files["Policy & Claims Operations/input/intake.md"], "lists input and output files, and the _shared folder next to the workspace as ../_shared/");
  ok(!Object.keys(r.files).some((p) => /secret|Other Workspace/.test(p)), "nothing else next to the workspace is listed");
  const shr = await SP.handle({ op: "read", fileId: r.files["../_shared/AppInfo.xlsx"].id }, log);
  ok(Buffer.from(shr.data, "base64").toString() === "XLSX", "reads the shared AppInfo");
  let se = null; try { await SP.handle({ op: "write", path: "../_shared/AppInfo.xlsx", data: "x", overwrite: true }, log); } catch (x) { se = x; }
  ok(se && items[Object.keys(items).find((k) => items[k].name === "AppInfo.xlsx")].content === "XLSX", "the shared folder is read only");
  ok(Object.keys(r.files).filter((p) => /note-/.test(p)).length === 230, "follows paging (230 files in one folder)");
  ok(!r.files["Policy & Claims Operations/input/a/b/too-deep.md"], "doesn't go deeper than workspace / folder / input|output / files");
  ok(r.files["Claims Management/input/intake.md"].by === "Raj Mehta" && /^2026-12-/.test(r.files["Claims Management/input/intake.md"].modified), "each file has who changed it and when");

  // The folder's browser URL (AllItems.aspx?id=…): shares refuses it, so the site and library are found from the path.
  r = await SP.handle({ op: "open", url: HOST + "/sites/EA/Shared%20Documents/Forms/AllItems.aspx?id=%2Fsites%2FEA%2FShared%20Documents%2FArchitecture%20Workspace&viewid=abc" }, log);
  ok(r.files["../_shared/AppInfo.xlsx"] && r.name === "Architecture Workspace" && requests.some((q) => /\/sites\/SITE1\/drives/.test(q)) && requests.some((q) => /root:\/Architecture%20Workspace/.test(q)), "a folder's browser URL (AllItems.aspx?id=…) is resolved through the site and library");
  ok(SP.folderUrl(HOST + "/sites/EA/Shared%20Documents/Architecture%20Workspace/") === LIB + "/Architecture Workspace", "a plain folder URL is read as the folder path");

  // Read.
  const read = await SP.handle({ op: "read", fileId: r.files["Claims Management/input/intake.md"].id }, log);
  ok(Buffer.from(read.data, "base64").toString() === "Type: Product\n## Product name\nClaims Management\n", "reads a file's contents");

  // Write: a new version into an existing output/ folder.
  const w1 = await SP.handle({ op: "write", path: "Claims Management/output/claims-management-spec-v2.0.md", data: "# v2", overwrite: false }, log);
  ok(w1.id && w1.by === "Priya Nair" && byPath("Architecture Workspace/Claims Management/output/claims-management-spec-v2.0.md").content === "# v2", "writes a new version into output/");
  let e = null; try { await SP.handle({ op: "write", path: "Claims Management/output/claims-management-spec-v1.0.md", data: "overwrite?", overwrite: false }, log); } catch (x) { e = x; }
  ok(e && e.code === "exists" && byPath("Architecture Workspace/Claims Management/output/claims-management-spec-v1.0.md").content === "# v1", "never overwrites a saved version (conflictBehavior=fail)");
  await SP.handle({ op: "write", path: "Claims Management/output/source-material.md", data: "one", overwrite: true }, log);
  await SP.handle({ op: "write", path: "Claims Management/output/source-material.md", data: "two", overwrite: true }, log);
  ok(byPath("Architecture Workspace/Claims Management/output/source-material.md").content === "two", "source-material.md is replaced");
  // output/ missing: created.
  await SP.handle({ op: "write", path: "Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.0.md", data: "# d2", overwrite: false }, log);
  ok(byPath("Architecture Workspace/Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.0.md"), "creates output/ when a folder doesn't have one yet");
  const l = await SP.handle({ op: "list" }, log);
  ok(l.files["Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.0.md"] && l.files["Claims Management/output/claims-management-spec-v2.0.md"].by === "Priya Nair", "listing again shows the new files and who saved them");

  // An app registered by IT.
  settings["sharepoint.clientId"] = "11111111-2222-3333-4444-555555555555"; settings["sharepoint.tenant"] = "harborpoint.example";
  await SP.handle({ op: "open", url: HOST + "/:f:/s/EA/EsHaRiNgLiNk" }, log);
  const sc2 = auth.calls[auth.calls.length - 1].scopes;
  ok(sc2.includes("VSCODE_CLIENT_ID:11111111-2222-3333-4444-555555555555") && sc2.includes("VSCODE_TENANT:harborpoint.example"), "uses IT's app (client ID and tenant settings) for the sign-in");
  settings["sharepoint.clientId"] = ""; settings["sharepoint.tenant"] = "";

  // Failures explain what to do.
  auth.fail = "AADSTS65001: The user or administrator has not consented to use the application";
  e = null; try { await SP.handle({ op: "open", url: HOST + "/:f:/s/EA/EsHaRiNgLiNk" }, log); } catch (x) { e = x; }
  ok(e && e.code === "signin" && /AADSTS65001/.test(e.message) && /l3spec\.sharepoint\.clientId/.test(e.message), "a refused sign-in says why and how IT can allow it");
  auth.fail = null; forbid = true;
  e = null; try { await SP.handle({ op: "open", url: HOST + "/:f:/s/EA/EsHaRiNgLiNk" }, log); } catch (x) { e = x; }
  ok(e && e.status === 403 && /permission/.test(e.message), "no access to the folder (403) is explained");
  forbid = false;
  e = null; try { await SP.handle({ op: "open", url: HOST + "/sites/EA/Shared%20Documents/Nope" }, log); } catch (x) { e = x; }
  ok(e && e.status === 404 && /wasn't found/.test(e.message), "a wrong URL (404) is explained");
  e = null; try { await SP.handle({ op: "open", url: LIB + "/Architecture Workspace/Claims Management/input/intake.md" }, log); } catch (x) { e = x; }
  ok(e && /file, not a folder/.test(e.message), "a file's URL is refused: it must be the folder");
  ok(logs.some((x) => /signed in as priya/.test(x)) && logs.some((x) => /wrote Claims Management\/output\/claims-management-spec-v2.0.md/.test(x)), "sign-in and writes are logged in the output channel");

  console.log("-- " + res.filter(Boolean).length + " passed, " + res.filter((x) => !x).length + " failed");
  process.exit(res.every(Boolean) ? 0 : 1);
})().catch((x) => { console.error(x); process.exit(1); });
