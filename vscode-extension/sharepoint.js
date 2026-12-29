// shared workspaces on SharePoint, through Microsoft Graph.
// Signs in with VS Code's built-in Microsoft account sign-in (no password is handled here). By default it uses
// VS Code's own sign-in app; if your IT registers an app for this extension, put its client ID (and tenant) in the
// l3spec.sharepoint.* settings and the sign-in uses that app instead.
// The page asks for: open (resolve a folder URL and list it), read (one file), write (one file into a folder).
"use strict";
const vscode = require("vscode");

const GRAPH = "https://graph.microsoft.com/v1.0";
const MAX_ITEMS = 3000;     // files and folders listed per workspace
const MAX_DEPTH = 3;        // workspace / folder / input|output / files

function cfg() { return vscode.workspace.getConfiguration("l3spec"); }
function scopes() {
  const list = (cfg().get("sharepoint.scopes") || ["Files.ReadWrite.All"]).map((s) => (/^https?:|^VSCODE_|^offline_access$|^openid$|^profile$/.test(s) ? s : "https://graph.microsoft.com/" + s));
  const id = String(cfg().get("sharepoint.clientId") || "").trim(), tenant = String(cfg().get("sharepoint.tenant") || "").trim();
  if (id) list.push("VSCODE_CLIENT_ID:" + id);
  if (tenant) list.push("VSCODE_TENANT:" + tenant);
  return list;
}

// ---------- Sign-in ----------
let session = null;
async function token(silent, log) {
  const sc = scopes();
  try {
    session = await vscode.authentication.getSession("microsoft", sc, silent ? { silent: true } : { createIfNone: true });
  } catch (e) {
    log("SharePoint sign-in failed (scopes " + sc.join(" ") + "): " + ((e && e.message) || e));
    const err = new Error("Signing in to Microsoft 365 didn't work: " + ((e && e.message) || e) + ". " + HELP); err.code = "signin"; throw err;
  }
  if (!session) { const err = new Error("Not signed in to Microsoft 365. Click Open again to sign in."); err.code = "signin"; throw err; }
  log("SharePoint: signed in as " + session.account.label + " (scopes " + sc.join(" ") + ")");
  return session.accessToken;
}
const HELP = "If your organization blocks VS Code's own sign-in app from reading SharePoint files, ask IT for an app registration (delegated Microsoft Graph permission Files.ReadWrite.All or Sites.Selected) and put its client ID and tenant ID in the settings l3spec.sharepoint.clientId and l3spec.sharepoint.tenant.";

// ---------- Graph requests ----------
async function graph(t, method, url, body, headers, log) {
  const res = await fetch(url.startsWith("http") ? url : GRAPH + url, { method, headers: Object.assign({ Authorization: "Bearer " + t }, headers || {}), body });
  if (res.ok) return res;
  let detail = "";
  try { const j = await res.json(); detail = (j.error && (j.error.code + ": " + j.error.message)) || ""; } catch (e) { /* not JSON */ }
  log("Graph " + method + " " + url + " -> " + res.status + " " + detail);
  const err = new Error(explain(res.status, detail)); err.status = res.status; err.detail = detail; throw err;
}
function explain(status, detail) {
  if (status === 401) return "Microsoft 365 refused the sign-in (401). " + HELP;
  if (status === 403) return "You don't have permission for this (403" + (detail ? ": " + detail : "") + "). Check you can open the folder in SharePoint, and that the sign-in app is allowed to read and write SharePoint files. " + HELP;
  if (status === 404) return "The folder wasn't found (404). Copy the URL from the browser while the workspace folder is open in SharePoint, or use Copy link on the folder.";
  if (status === 409) return "A file with that name already exists.";
  if (status === 429 || status === 503) return "SharePoint is busy (" + status + "). Wait a minute and try again.";
  return "SharePoint returned an error (" + status + (detail ? ": " + detail : "") + ").";
}
const b64url = (s) => Buffer.from(s, "utf8").toString("base64").replace(/=+$/, "").replace(/\//g, "_").replace(/\+/g, "-");

// A folder URL as pasted: a sharing link, a browser URL of the folder (…/AllItems.aspx?id=/sites/…/Folder), or the
// folder's own path (https://tenant.sharepoint.com/sites/EA/Shared Documents/Workspace).
function folderUrl(raw) {
  const u = new URL(raw.trim());
  const id = u.searchParams.get("id") || u.searchParams.get("RootFolder");
  if (id && id.startsWith("/")) return u.origin + id;
  return u.origin + decodeURIComponent(u.pathname).replace(/\/Forms\/[^/]+\.aspx$/i, "").replace(/\/+$/, "");
}
async function resolve(t, raw, log) {
  let first;
  // 1. The shares API takes sharing links and most item URLs.
  for (const candidate of [raw.trim(), (() => { try { return folderUrl(raw); } catch (e) { return ""; } })()].filter(Boolean)) {
    try {
      const r = await graph(t, "GET", "/shares/u!" + b64url(candidate) + "/driveItem?$select=id,name,webUrl,folder,parentReference", null, null, log);
      const j = await r.json();
      if (j.folder) return { driveId: j.parentReference.driveId, itemId: j.id, parentId: j.parentReference.id || "", name: j.name, webUrl: j.webUrl };
      const e = new Error("That URL is a file, not a folder. Open the workspace folder in SharePoint and copy its URL."); e.notFolder = true; throw e;
    } catch (e) { if (e.notFolder || e.status === 401) throw e; first = first || e; }
  }
  // 2. A site path: find the site, then the document library whose URL starts the path, then the folder in it.
  try {
    const full = folderUrl(raw), u = new URL(full);
    const m = decodeURIComponent(u.pathname).match(/^\/(sites|teams)\/([^/]+)(\/.*)?$/i);
    if (!m) throw first;
    const site = await (await graph(t, "GET", "/sites/" + u.hostname + ":/" + m[1] + "/" + m[2] + "?$select=id", null, null, log)).json();
    const drives = (await (await graph(t, "GET", "/sites/" + site.id + "/drives?$select=id,name,webUrl", null, null, log)).json()).value || [];
    const want = decodeURIComponent(full).toLowerCase();
    const drive = drives.map((d) => Object.assign(d, { url: decodeURIComponent(d.webUrl).toLowerCase() })).filter((d) => want === d.url || want.startsWith(d.url + "/")).sort((a, b) => b.url.length - a.url.length)[0];
    if (!drive) throw first;
    const rest = decodeURIComponent(full).slice(drive.url.length).replace(/^\/+/, "");
    const item = await (await graph(t, "GET", "/drives/" + drive.id + (rest ? "/root:/" + rest.split("/").map(encodeURIComponent).join("/") : "/root") + "?$select=id,name,webUrl,folder,parentReference", null, null, log)).json();
    if (!item.folder) { const e = new Error("That URL is a file, not a folder. Open the workspace folder in SharePoint and copy its URL."); e.notFolder = true; throw e; }
    return { driveId: drive.id, itemId: item.id, parentId: rest ? ((item.parentReference || {}).id || "") : "", name: rest ? item.name : drive.name, webUrl: item.webUrl };
  } catch (e) { throw e === undefined ? first : e; }
}

// Lists the workspace: every file to MAX_DEPTH, with who changed it and when; and the folder IDs, for writing.
async function list(t, root, log) {
  const files = {}, folders = { "": root.itemId };
  let count = 0;
  async function walk(itemId, prefix, depth) {
    let url = "/drives/" + root.driveId + "/items/" + itemId + "/children?$top=200&$select=id,name,size,folder,file,lastModifiedDateTime,lastModifiedBy";
    while (url) {
      const j = await (await graph(t, "GET", url, null, null, log)).json();
      for (const c of j.value || []) {
        if (++count > MAX_ITEMS) { const e = new Error("The workspace has more than " + MAX_ITEMS + " files and folders. Choose the workspace folder itself, not a whole library."); e.status = 413; throw e; }
        const p = prefix + c.name;
        if (c.folder) { folders[p] = c.id; if (depth < MAX_DEPTH) await walk(c.id, p + "/", depth + 1); }
        else files[p] = { id: c.id, size: c.size, modified: c.lastModifiedDateTime, by: ((c.lastModifiedBy || {}).user || {}).displayName || "" };
      }
      url = j["@odata.nextLink"] || "";
    }
  }
  await walk(root.itemId, "", 1);
  // The _shared folder next to the workspace (one level up), shared by every workspace: listed as "../_shared/…",
  // read only. Your own SharePoint permissions decide whether you can see it.
  if (root.parentId) {
    try {
      const sib = await (await graph(t, "GET", "/drives/" + root.driveId + "/items/" + root.parentId + "/children?$top=200&$select=id,name,folder", null, null, log)).json();
      const sh = (sib.value || []).find((c) => c.folder && c.name.toLowerCase() === "_shared");
      if (sh) {
        const j = await (await graph(t, "GET", "/drives/" + root.driveId + "/items/" + sh.id + "/children?$top=200&$select=id,name,size,folder,file,lastModifiedDateTime,lastModifiedBy", null, null, log)).json();
        for (const c of j.value || []) if (!c.folder) files["../_shared/" + c.name] = { id: c.id, size: c.size, modified: c.lastModifiedDateTime, by: ((c.lastModifiedBy || {}).user || {}).displayName || "" };
      }
    } catch (e) { log("SharePoint: the _shared folder next to the workspace couldn't be read: " + (e.message || e)); }
  }
  return { files, folders };
}

// ---------- What the page calls ----------
let current = null;   // { root, folders }
async function handle(msg, log) {
  if (msg.op === "open") {
    const t = await token(!!msg.silent, log);
    const root = await resolve(t, msg.url, log);
    const l = await list(t, root, log);
    current = { url: msg.url, root, folders: l.folders };
    log("SharePoint: opened " + root.webUrl + " (" + Object.keys(l.files).length + " files)");
    return { name: root.name, url: root.webUrl || msg.url, files: l.files, user: session ? session.account.label : "" };
  }
  if (!current) throw new Error("Open the workspace first.");
  const t = await token(true, log);
  if (msg.op === "list") { const l = await list(t, current.root, log); current.folders = l.folders; return { files: l.files }; }
  if (msg.op === "read") {
    const r = await graph(t, "GET", "/drives/" + current.root.driveId + "/items/" + msg.fileId + "/content", null, null, log);
    return { data: Buffer.from(await r.arrayBuffer()).toString("base64") };
  }
  if (msg.op === "write") {
    // Into <folder>/output/ or <folder>/input/ (attachments), created if missing. Never overwrites unless asked (conflictBehavior=fail).
    if (String(msg.path).startsWith("../")) throw new Error("The shared folder is read only.");
    const dir = msg.path.split("/").slice(0, -1).join("/"), name = msg.path.split("/").pop();
    let parent = current.folders[dir];
    if (!parent) {
      const up = dir.split("/").slice(0, -1).join("/"), leaf = dir.split("/").pop();
      if (!current.folders[up]) throw new Error("The folder " + up + " isn't in the workspace.");
      const made = await (await graph(t, "POST", "/drives/" + current.root.driveId + "/items/" + current.folders[up] + "/children",
        JSON.stringify({ name: leaf, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }), { "Content-Type": "application/json" }, log)).json();
      parent = current.folders[dir] = made.id;
    }
    try {
      const r = await graph(t, "PUT", "/drives/" + current.root.driveId + "/items/" + parent + ":/" + encodeURIComponent(name) + ":/content?@microsoft.graph.conflictBehavior=" + (msg.overwrite ? "replace" : "fail"),
        Buffer.from(msg.data, msg.b64 ? "base64" : "utf8"), { "Content-Type": msg.b64 ? "application/octet-stream" : "text/markdown" }, log);
      const j = await r.json();
      log("SharePoint: wrote " + msg.path);
      return { id: j.id, modified: j.lastModifiedDateTime, by: ((j.lastModifiedBy || {}).user || {}).displayName || "" };
    } catch (e) { if (e.status === 409) e.code = "exists"; throw e; }
  }
  throw new Error("Unknown workspace request " + msg.op);
}

module.exports = { handle, folderUrl, scopes };
