// Tests vscode-extension/folder.js (a workspace in a folder on this computer) on a real temporary folder.
//   node tests/test-folder.js
"use strict";
const Module = require("module");
const fs = require("fs");
const os = require("os");
const path = require("path");

const pick = { dir: null, asked: null, sharedAsked: 0 };
const vscode = {
  Uri: { file: (p) => ({ fsPath: p }) },
  window: { async showOpenDialog(o) { pick.asked = o; return pick.dir ? [{ fsPath: pick.dir }] : undefined; },
    async showInformationMessage() { pick.sharedAsked++; } },
};
const load = Module._load;
Module._load = function (req, ...a) { return req === "vscode" ? vscode : load.call(this, req, ...a); };

// A workspace as OneDrive would sync it, under a folder named like OneDrive's.
const home = fs.mkdtempSync(path.join(os.tmpdir(), "l3ws-"));
const od = path.join(home, "OneDrive - Harbor Point");
const W = path.join(od, "Architecture Workspace");
const put = (rel, text) => { const p = path.join(W, ...rel.split("/")); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
// The shared folder sits next to the workspace, shared by every workspace.
const putUp = (rel, text) => { const p = path.join(od, ...rel.split("/")); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
putUp("_shared/AppInfo.xlsx", "XLSX");
putUp("Other Workspace/X/input/intake.md", "Type: Product");
put("Claims Management/input/intake.md", "Type: Product");
put("Claims Management/input/~$draft.docx", "lock");
put("Claims Management/input/desktop.ini", "ini");
put("Claims Management/output/claims-management-spec-v1.0.md", "# v1");
put("Policy & Claims Operations/input/intake.md", "Type: Domain");
put("Policy & Claims Operations/input/a/b/too-deep.md", "x");
process.env.OneDriveCommercial = od;
const F = require(path.join(__dirname, "..", "..", "vscode-extension", "folder.js"));

const res = [];
function ok(c, m) { res.push(!!c); console.log((c ? "PASS " : "FAIL ") + m); }
const logs = []; const log = (l) => logs.push(l);
(async () => {
  let e = null;
  try { await F.handle({ op: "openFolder" }, log); } catch (x) { e = x; }
  ok(e && e.code === "cancelled" && pick.asked && pick.asked.canSelectFolders && pick.asked.defaultUri.fsPath === od, "Open a folder asks for a folder, starting in OneDrive; cancelling is quiet");
  pick.dir = W;
  const r = await F.handle({ op: "openFolder" }, log);
  ok(r.name === "Architecture Workspace" && r.url === W && r.oneDrive, "opens the chosen folder and knows OneDrive keeps it");
  ok(r.files["../_shared/AppInfo.xlsx"] && r.files["Claims Management/input/intake.md"] && r.files["Claims Management/output/claims-management-spec-v1.0.md"], "lists input and output files, and the _shared folder next to the workspace as ../_shared/");
  ok(pick.sharedAsked === 0, "reads the shared folder without asking (it's a prerequisite the architect sets up)");
  ok(!Object.keys(r.files).some((p) => p.includes("Other Workspace")), "nothing else next to the workspace is listed");
  const sh = await F.handle({ op: "read", fileId: "../_shared/AppInfo.xlsx" }, log);
  ok(Buffer.from(sh.data, "base64").toString() === "XLSX", "reads the shared AppInfo");
  e = null; try { await F.handle({ op: "write", path: "../_shared/AppInfo.xlsx", data: "x", overwrite: true }, log); } catch (x) { e = x; }
  ok(e && fs.readFileSync(path.join(od, "_shared/AppInfo.xlsx"), "utf8") === "XLSX", "the shared folder is read only");
  e = null; try { await F.handle({ op: "read", fileId: "../_shared/../Other Workspace/X/input/intake.md" }, log); } catch (x) { e = x; }
  ok(e && e.code === "outside", "reading through ../_shared can't reach other folders");
  ok(!r.files["Claims Management/input/~$draft.docx"] && !r.files["Claims Management/input/desktop.ini"], "leaves out Office lock files and system files");
  ok(!r.files["Policy & Claims Operations/input/a/b/too-deep.md"], "doesn't go deeper than workspace / folder / input|output / files");
  ok(/^20\d\d-/.test(r.files["Claims Management/input/intake.md"].modified), "each file has its modified time");
  const rd = await F.handle({ op: "read", fileId: "Claims Management/input/intake.md" }, log);
  ok(Buffer.from(rd.data, "base64").toString() === "Type: Product", "reads a file");
  await F.handle({ op: "write", path: "Claims Management/output/claims-management-spec-v2.0.md", data: "# v2", overwrite: false }, log);
  ok(fs.readFileSync(path.join(W, "Claims Management/output/claims-management-spec-v2.0.md"), "utf8") === "# v2", "writes a new version into output/");
  e = null; try { await F.handle({ op: "write", path: "Claims Management/output/claims-management-spec-v1.0.md", data: "overwrite?", overwrite: false }, log); } catch (x) { e = x; }
  ok(e && e.code === "exists" && fs.readFileSync(path.join(W, "Claims Management/output/claims-management-spec-v1.0.md"), "utf8") === "# v1", "never overwrites a saved version");
  await F.handle({ op: "write", path: "Claims Management/output/source-material.md", data: "one", overwrite: true }, log);
  // An attachment saved to input/ as binary (base64), byte for byte.
  const bin = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0xff, 0x80, 0x0a]);
  await F.handle({ op: "write", path: "Claims Management/input/notes.docx", data: bin.toString("base64"), overwrite: false, b64: true }, log);
  ok(fs.readFileSync(path.join(W, "Claims Management", "input", "notes.docx")).equals(bin), "a binary attachment is written to input/ byte for byte");
  await F.handle({ op: "write", path: "Claims Management/output/source-material.md", data: "two", overwrite: true }, log);
  ok(fs.readFileSync(path.join(W, "Claims Management/output/source-material.md"), "utf8") === "two", "source-material.md is replaced");
  await F.handle({ op: "write", path: "Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.0.md", data: "# d2", overwrite: false }, log);
  ok(fs.existsSync(path.join(W, "Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.0.md")), "creates output/ when a folder doesn't have one");
  for (const bad of ["../escape.md", "Claims Management/../../escape.md"]) {
    e = null; try { await F.handle({ op: "write", path: bad, data: "x", overwrite: true }, log); } catch (x) { e = x; }
    ok(e && e.code === "outside" && !fs.existsSync(path.join(od, "escape.md")), "refuses to write outside the workspace folder (" + bad + ")");
  }
  e = null; try { await F.handle({ op: "read", fileId: "../../etc/passwd" }, log); } catch (x) { e = x; }
  ok(e && e.code === "outside", "refuses to read outside the workspace folder");
  const l = await F.handle({ op: "list" }, log);
  ok(l.files["Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.0.md"] && l.files["Claims Management/output/claims-management-spec-v2.0.md"], "listing again shows the new files");
  // Reopening after a restart: no dialog.
  pick.asked = null;
  const r2 = await F.handle({ op: "openFolder", path: W, silent: true }, log);
  ok(r2.url === W && pick.asked === null && r2.files["../_shared/AppInfo.xlsx"], "reopens a remembered folder without asking, shared folder included");
  // No _shared next to the workspace: it still opens, without one.
  fs.renameSync(path.join(od, "_shared"), path.join(od, "_shared-moved"));
  const r3 = await F.handle({ op: "openFolder", path: W }, log);
  ok(!Object.keys(r3.files).some((p) => p.startsWith("../")) && r3.files["Claims Management/input/intake.md"] && pick.sharedAsked === 0 && logs.some((x) => /no _shared folder next to the workspace/.test(x)), "without a _shared folder next to it, the workspace opens without one (logged)");
  e = null; try { await F.handle({ op: "openFolder", path: path.join(od, "Gone"), silent: true }, log); } catch (x) { e = x; }
  ok(e && e.code === "missing" && /OneDrive is running/.test(e.message), "a folder that's gone says to check OneDrive");
  ok(logs.some((x) => /kept in step by OneDrive/.test(x)) && logs.some((x) => /wrote Claims Management\/output\/claims-management-spec-v2\.0\.md/.test(x)), "opening and writes are logged");
  fs.rmSync(home, { recursive: true, force: true });
  console.log("-- " + res.filter(Boolean).length + " passed, " + res.filter((x) => !x).length + " failed");
  process.exit(res.every(Boolean) ? 0 : 1);
})().catch((x) => { console.error(x); process.exit(1); });
