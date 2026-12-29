// a workspace in a folder on this computer, for example a SharePoint library synced by OneDrive, a network
// drive or a Git clone. The extension only reads and writes files in that folder; OneDrive (or whatever keeps the
// folder) does the rest. Nothing here talks to SharePoint.
"use strict";
const vscode = require("vscode");
const fs = require("fs");
const path = require("path");
const os = require("os");

const MAX_ITEMS = 3000;
const MAX_DEPTH = 3;        // workspace / folder / input|output / files
// Not workspace files: Office lock files, OneDrive and system files, temporary files.
const SKIP = /^(~\$|\.~lock|\.)|^(desktop\.ini|thumbs\.db)$|\.(tmp|temp|lnk)$/i;

let root = null;
// The _shared folder next to the workspace (one level up), shared by every workspace. Read only; its files are
// listed as "../_shared/…".
let shared = null;
const UP = "../_shared/";

// The folder OneDrive keeps work files in, to start the folder picker there.
function startFolder() {
  const c = process.env.OneDriveCommercial || process.env.OneDrive;
  if (c && fs.existsSync(c)) return c;
  const home = os.homedir();
  try { const d = fs.readdirSync(home).find((n) => /^OneDrive/i.test(n)); if (d) return path.join(home, d); } catch (e) { /* none */ }
  return home;
}
function inside(rel, forRead) {
  if (forRead && shared && String(rel).startsWith(UP)) {
    const q = path.resolve(shared, ...String(rel).slice(UP.length).split("/"));
    if (q.startsWith(shared + path.sep)) return q;
  }
  const p = path.resolve(root, ...String(rel).split("/"));
  if (p !== root && !p.startsWith(root + path.sep)) { const e = new Error("That path is outside the workspace folder."); e.code = "outside"; throw e; }
  return p;
}
const isOneDrive = (p) => /[\\/]OneDrive[^\\/]*[\\/]/i.test(p + path.sep) || [process.env.OneDriveCommercial, process.env.OneDrive].some((c) => c && p.toLowerCase().startsWith(c.toLowerCase()));

function list() {
  const files = {};
  let count = 0;
  (function walk(dir, prefix, depth) {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { if (depth === 1) throw e; return; }
    for (const d of entries) {
      if (SKIP.test(d.name)) continue;
      if (++count > MAX_ITEMS) { const e = new Error("The folder has more than " + MAX_ITEMS + " files and folders. Choose the workspace folder itself."); e.code = "too_big"; throw e; }
      const full = path.join(dir, d.name), rel = prefix + d.name;
      if (d.isDirectory()) { if (depth < MAX_DEPTH) walk(full, rel + "/", depth + 1); continue; }
      if (!d.isFile()) continue;
      let st; try { st = fs.statSync(full); } catch (e) { continue; }
      files[rel] = { id: rel, size: st.size, modified: st.mtime.toISOString(), by: "" };
    }
  })(root, "", 1);
  if (shared) {
    (function walkShared(dir, prefix, depth) {
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const d of entries) {
        if (SKIP.test(d.name)) continue;
        const full = path.join(dir, d.name), rel = prefix + d.name;
        if (d.isDirectory()) { if (depth < 2) walkShared(full, rel + "/", depth + 1); continue; }
        if (!d.isFile()) continue;
        let st; try { st = fs.statSync(full); } catch (e) { continue; }
        files[UP + rel] = { id: UP + rel, size: st.size, modified: st.mtime.toISOString(), by: "" };
      }
    })(shared, "", 1);
  }
  return files;
}
// The _shared folder next to the workspace is a prerequisite the architect sets up: it is read when it's there.
function findShared(log) {
  shared = null;
  const dir = path.resolve(path.dirname(root), "_shared");
  try { if (fs.statSync(dir).isDirectory()) shared = dir; } catch (e) { /* not there */ }
  log("Workspace folder: " + (shared ? "reading the shared folder " + shared : "no _shared folder next to the workspace (" + dir + ")"));
}
async function handle(msg, log) {
  if (msg.op === "openFolder") {
    let dir = msg.path || "";
    if (!dir) {
      if (msg.silent) throw new Error("No folder chosen.");
      const pick = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, canSelectMany: false,
        openLabel: "Use as workspace", title: "Choose the workspace folder (for example your synced SharePoint folder)", defaultUri: vscode.Uri.file(startFolder()) });
      if (!pick || !pick.length) { const e = new Error("No folder chosen."); e.code = "cancelled"; throw e; }
      dir = pick[0].fsPath;
    }
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) { const e = new Error("The folder " + dir + " isn't there any more. If it's a synced SharePoint folder, check OneDrive is running and signed in."); e.code = "missing"; throw e; }
    root = path.resolve(dir);
    findShared(log);
    const files = list();
    log("Workspace folder: opened " + root + " (" + Object.keys(files).length + " files)" + (isOneDrive(root) ? ", kept in step by OneDrive" : ""));
    return { name: path.basename(root), url: root, files, oneDrive: isOneDrive(root), user: os.userInfo().username };
  }
  if (!root) throw new Error("Open the workspace folder first.");
  if (msg.op === "list") return { files: list() };
  if (msg.op === "read") {
    // A OneDrive file that is online-only is downloaded by OneDrive when it's read.
    try { return { data: fs.readFileSync(inside(msg.fileId, true)).toString("base64") }; }
    catch (e) { if (e.code === "outside") throw e; throw new Error("Couldn't read " + msg.fileId + " (" + e.code + "). If the folder is synced by OneDrive, check OneDrive is running."); }
  }
  if (msg.op === "write") {
    // Saved versions are never overwritten: "wx" fails if the file is already there.
    if (String(msg.path).startsWith("../")) { const e = new Error("The shared folder is read only."); e.code = "outside"; throw e; }
    const p = inside(msg.path);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    // Text, or a binary file (an attachment saved to input/) sent as base64.
    try { fs.writeFileSync(p, msg.b64 ? Buffer.from(msg.data, "base64") : msg.data, msg.b64 ? { flag: msg.overwrite ? "w" : "wx" } : { encoding: "utf8", flag: msg.overwrite ? "w" : "wx" }); }
    catch (e) { if (e.code === "EEXIST") { const x = new Error("A file with that name already exists."); x.code = "exists"; throw x; } throw e; }
    log("Workspace folder: wrote " + msg.path);
    return { id: msg.path, modified: fs.statSync(p).mtime.toISOString(), by: os.userInfo().username };
  }
  throw new Error("Unknown workspace request " + msg.op);
}

module.exports = { handle, list, startFolder };
