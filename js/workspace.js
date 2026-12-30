/* shared workspaces.
 * A workspace is a shared folder (on SharePoint) with one folder per Domain or Product:
 * The shared files sit next to the workspace, one level up, so several workspaces use the same copy:
 *   <parent>/_shared/AppInfo.xlsx   the one AppInfo for every workspace (paths "../_shared/…" here; read only)
 *   <parent>/<workspace>/           the workspace itself
 * A workspace's own _shared/ (the earlier layout) is used only when there is none next to it, with a note.
 *   <folder>/input/intake.md        fills the form; its "Type: Domain" or "Type: Product" line picks the type
 *   <folder>/input/<other files>    Source material documents
 *   <folder>/output/<name>-spec-v<version>.md   saved specifications; the latest is the baseline next time
 *   <folder>/output/<name>-changes-v<version>.md the full change log of an update (section 9 summarises it)
 *   <folder>/output/source-material.md          the reviewed Source material, so colleagues don't rebuild it
 * A Product folder also uses its Domain folder's latest specification as the Domain context.
 *
 * Where the files come from:
 *   - sample: a simulated SharePoint folder (kept in this browser), for trying the whole flow;
 *   - zip:    a folder downloaded from SharePoint as a zip (saving gives files to upload back);
 *   - SharePoint URL: only in the VS Code extension, when its SharePoint route is turned on (l3spec.sharepoint.enabled,
 *     once IT has registered an app for Microsoft Graph).
 * Everything else uses the page's existing steps through window.SPEC_APP (js/app.js).
 */
(function () {
  "use strict";
  const APP = window.SPEC_APP;
  if (!APP || !document.getElementById("wsBody")) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SESSION_KEY = "l3spec.ws.session";   // { pending: {folder, type} } while the page switches type
  const ME_KEY = "l3spec.ws.me";
  const ONLY_KEY = "l3spec.ws.only";   // "Open a workspace" from the chooser: only the workspace box until a folder is loaded
  const TYPE_NAME = { product: "Product", domain: "Domain" };

  // ---------- Small helpers ----------
  // Small settings go in the page's saved-work store: the browser's, or VS Code's, so they survive the redraw there.
  const ls = {
    get(k) { try { return window.SPEC_STORE.get(k); } catch (e) { return null; } },
    set(k, v) { try { window.SPEC_STORE.set(k, v == null ? null : v); } catch (e) { /* unavailable */ } },
  };
  const REF_KEY = "l3spec.ws.ref";   // a live workspace's folder or URL, to reopen it after a redraw or restart
  const HOST = window.L3_HOST_WS || null;   // the VS Code extension's folder and SharePoint access; null in a browser
  // "Live" workspaces are read and written through the extension: a folder on this computer, or SharePoint itself.
  const live = (w) => !!(w && (w.kind === "sharepoint" || w.kind === "folder"));
  const me = () => (live(ws) && ws.user) || ls.get(ME_KEY) || "You";
  const day = (iso) => { try { return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); } catch (e) { return iso; } };
  const slug = (s) => String(s || "spec").toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const parts = (v) => String(v || "").split(".").map((n) => parseInt(n, 10) || 0);
  function cmpVersion(a, b) { const x = parts(a), y = parts(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; }
  const nextMinor = (v) => { const p = parts(v); return (p[0] || 0) + "." + ((p[1] || 0) + 1); };
  const nextMajor = (v) => ((parts(v)[0] || 0) + 1) + ".0";
  // The same rule as Analyze baseline on the page: finishing an unfinished specification (open items, or a status
  // that says incomplete) is the next minor version; anything else is the next major version.
  const unfinished = (t) => openCount(t) > 0 || /\[TBC\b/.test(t) || /\|\s*\**Status\**\s*\|[^\n]*incomplete/i.test(t);
  const isVersion = (v) => /^\d+(\.\d+)*$/.test(String(v || "").trim());
  function b64ToBlob(b64, type) { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); }
  const MIME = { md: "text/markdown", markdown: "text/markdown", txt: "text/plain", html: "text/html", htm: "text/html", csv: "text/csv",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pdf: "application/pdf" };
  const ext = (p) => ((p.match(/\.([a-z0-9]+)$/i) || [])[1] || "").toLowerCase();
  const base = (p) => p.split("/").pop();

  // ---------- Keeping the open workspace across the reload when the type changes (IndexedDB) ----------
  const DB = { name: "l3spec-ws", store: "kv" };
  const memory = {};
  function idb() {
    return new Promise((res, rej) => {
      try { const r = indexedDB.open(DB.name, 1); r.onupgradeneeded = () => r.result.createObjectStore(DB.store); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }
      catch (e) { rej(e); }
    });
  }
  async function kvGet(k) {
    try { const db = await idb(); return await new Promise((res, rej) => { const q = db.transaction(DB.store).objectStore(DB.store).get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
    catch (e) { return memory[k]; }
  }
  async function kvSet(k, v) {
    memory[k] = v;
    try { const db = await idb(); await new Promise((res, rej) => { const t = db.transaction(DB.store, "readwrite"); if (v == null) t.objectStore(DB.store).delete(k); else t.objectStore(DB.store).put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
    catch (e) { /* kept in memory only */ }
  }

  // ---------- The workspace: { kind: "sample" | "zip", name, url, files: { path: { blob, modified, by } }, pending: [paths] } ----------
  let ws = null;
  let ui = { msg: "", busy: "", confirm: null, doc: "", docActions: null };

  function sampleWorkspace() {
    const S = window.WS_SAMPLE, files = {};
    S.files.forEach((f) => { files[f.path] = { blob: f.base64 ? b64ToBlob(f.base64, MIME[ext(f.path)] || "") : new Blob([f.text], { type: MIME[ext(f.path)] || "text/plain" }), modified: f.modified, by: f.by }; });
    return { kind: "sample", name: S.name, url: S.url, files, pending: [] };
  }
  function loadJszip() {
    if (window.JSZip) return Promise.resolve();
    const m = document.querySelector('meta[name="l3-lib-jszip"]');
    return new Promise((res, rej) => { const s = document.createElement("script"); s.src = m.getAttribute("content"); s.onload = res; s.onerror = () => rej(new Error("Could not load the zip reader. Check your connection.")); document.head.appendChild(s); });
  }
  // A zip of one workspace (SharePoint's "Download" on the workspace folder), or of the workspace together with the
  // _shared folder next to it (both selected in the parent folder, or the parent folder itself). With several
  // workspaces in the zip, the architect picks one (ui.zipPick).
  async function zipWorkspace(file, pick) {
    await loadJszip();
    let zip;
    try { zip = await window.JSZip.loadAsync(await file.arrayBuffer()); } catch (e) { throw new Error("This isn't a readable zip file."); }
    let all = Object.keys(zip.files).filter((p) => !zip.files[p].dir && !/(^|\/)(__MACOSX|\.DS_Store)/.test(p)).map((p) => ({ p, z: zip.files[p] }));
    let name = file.name.replace(/\.zip$/i, "");
    const tops = (list) => new Set(list.map((x) => x.p.split("/")[0]));
    const isWorkspace = (list, top) => list.some((x) => x.p.split("/")[0] === top && x.p.split("/")[2] === "input");
    // The parent folder downloaded as one top folder: go inside it when it holds _shared or several workspaces.
    let t = tops(all);
    if (t.size === 1 && all.every((x) => x.p.includes("/"))) {
      const inner = all.map((x) => ({ p: x.p.slice(x.p.indexOf("/") + 1), z: x.z })), ti = [...tops(inner)];
      if (ti.includes("_shared") && ti.some((x) => x !== "_shared" && isWorkspace(inner, x))) { all = inner; t = tops(all); }
    }
    const spaces = [...t].filter((x) => x !== "_shared" && !x.startsWith("_") && isWorkspace(all, x)).sort();
    const files = {};
    const put = async (p, z) => { files[p] = { blob: new Blob([await z.async("uint8array")], { type: MIME[ext(p)] || "" }), modified: z.date ? z.date.toISOString() : "", by: "" }; };
    if (t.has("_shared") && spaces.length) {
      if (spaces.length > 1 && !pick) return { pickFrom: spaces, file };
      name = pick || spaces[0];
      for (const x of all) {
        if (x.p.startsWith("_shared/")) await put("../" + x.p, x.z);
        else if (x.p.startsWith(name + "/")) await put(x.p.slice(name.length + 1), x.z);
      }
      return { kind: "zip", name, url: "", files, pending: [] };
    }
    // One workspace: SharePoint's "Download" puts everything in one top folder named after the workspace: drop it.
    let cut = 0;
    if (t.size === 1 && all.every((x) => x.p.includes("/")) && ![...t][0].startsWith("_") && !all.some((x) => x.p.split("/")[1] === "input")) {
      name = [...t][0]; cut = name.length + 1;
    }
    for (const x of all) await put(x.p.slice(cut), x.z);
    return { kind: "zip", name, url: "", files, pending: [] };
  }
  async function persist() {
    if (live(ws)) {
      ls.set(REF_KEY, { kind: ws.kind, url: ws.url, name: ws.name });
      const files = {}; Object.entries(ws.files).forEach(([p, f]) => { files[p] = { id: f.id, modified: f.modified, by: f.by, size: f.size }; });
      await kvSet("ws", Object.assign({}, ws, { files })); return;
    }
    ls.set(REF_KEY, null);
    await kvSet("ws", ws); if (ws && ws.kind === "sample") await kvSet("sample-store", ws);
  }
  // SharePoint: open a folder URL, and list it again (to see colleagues' saves).
  async function sharepointWorkspace(url, silent) {
    const r = await HOST.open(url, silent);
    return { kind: "sharepoint", name: r.name, url: r.url, files: r.files, pending: [], user: r.user };
  }
  // A folder on this computer (for example a SharePoint library synced by OneDrive): the extension reads and writes it.
  async function folderWorkspace(dir, silent) {
    const r = await HOST.openFolder(dir, silent);
    return { kind: "folder", name: r.name, url: r.url, files: r.files, pending: [], user: r.user, oneDrive: !!r.oneDrive };
  }
  const reopen = (ref, silent) => (ref.kind === "folder" ? folderWorkspace(ref.url, silent) : sharepointWorkspace(ref.url, silent));
  async function refresh() {
    if (!live(ws)) return;
    const r = await HOST.list();
    Object.entries(r.files).forEach(([p, f]) => { const old = ws.files[p]; if (old && old.blob && old.modified === f.modified) f.blob = old.blob; });
    ws.files = r.files; await persist();
  }

  // ---------- Reading the layout ----------
  const SPEC_RE = /-v(\d+(?:\.\d+)*)\.md$/i;
  const CONFLICT_RE = /-[A-Z0-9]{4,}-?\d*\.md$|\(\d+\)\.md$|conflict/i;   // OneDrive / SharePoint conflict copies
  function folders() {
    const names = new Set();
    Object.keys(ws.files).forEach((p) => { const top = p.split("/")[0]; if (p.includes("/") && !top.startsWith("_") && !top.startsWith(".")) names.add(top); });
    return [...names].sort().map(describeFolder);
  }
  function filesIn(folder, sub) { return Object.keys(ws.files).filter((p) => p.startsWith(folder + "/" + sub + "/")).sort(); }
  // A file's contents: kept for the sample and zips; fetched from SharePoint on first use (and cached for the session).
  async function blobOf(p) {
    const f = ws.files[p];
    if (!f) return null;
    if (!f.blob && live(ws)) {
      const r = await HOST.read(f.id);
      f.blob = b64ToBlob(r.data, MIME[ext(p)] || "");
    }
    return f.blob;
  }
  async function fileOf(p) { const b = await blobOf(p); return new File([b], base(p), { type: b.type }); }
  async function text(p) { const b = await blobOf(p); return b ? await b.text() : ""; }
  const appinfoLike = (p) => /appinfo/i.test(base(p)) && /^(xlsx|xlsm|csv)$/.test(ext(p));
  const UP = "../_shared/";
  // Paths as architects see them: the shared folder is "_shared/… next to the workspace".
  const shown = (p) => (String(p).startsWith(UP) ? "_shared/" + p.slice(UP.length) + " (next to the workspace)" : p);
  const appinfoIn = (prefix) => Object.keys(ws.files).filter((p) => p.startsWith(prefix) && /^(xlsx|xlsm|csv)$/.test(ext(p))).sort((a, b) => Number(appinfoLike(b)) - Number(appinfoLike(a)))[0] || null;
  // The shared folder next to the workspace wins; the workspace's own _shared/ (earlier layout) only when there's none.
  function sharedAppinfo() { return appinfoIn(UP) || appinfoIn("_shared/"); }
  const innerShared = () => Object.keys(ws.files).some((p) => p.startsWith("_shared/"));
  const hasUpShared = () => Object.keys(ws.files).some((p) => p.startsWith(UP));
  function sharedNote() {
    if (hasUpShared() && innerShared()) return ["warn", "This workspace still has its own <strong>_shared/</strong> folder. It's ignored: every workspace uses the <strong>_shared</strong> folder next to it. Remove the inner one to avoid confusion."];
    if (!hasUpShared() && innerShared()) return ["warn", "Used this workspace's own <strong>_shared/</strong> folder. Move it up, next to the workspace, so every workspace shares one copy."];
    return null;
  }
  function specsIn(folder) {
    return filesIn(folder, "output").filter((p) => SPEC_RE.test(p) && !CONFLICT_RE.test(base(p)) && !/-changes-v\d/i.test(base(p)))
      .map((p) => ({ path: p, file: base(p), version: base(p).match(SPEC_RE)[1], modified: ws.files[p].modified, by: ws.files[p].by }))
      .sort((a, b) => cmpVersion(b.version, a.version));
  }
  function describeFolder(name) {
    const input = filesIn(name, "input");
    const intake = input.find((p) => /^intake\.md$/i.test(base(p))) || null;
    return { name, input, intake, docs: input.filter((p) => p !== intake && !appinfoLike(p)), skipped: input.filter(appinfoLike),
      specs: specsIn(name), sourceMaterial: filesIn(name, "output").find((p) => /^source-material\.md$/i.test(base(p))) || null, type: "", title: "", domain: "" };
  }
  // The type, the name and (for a Product) its Domain, from intake.md, without depending on the page's current type.
  function underHeading(t, re) {
    const lines = t.replace(/\r\n?/g, "\n").replace(/<!--[\s\S]*?-->/g, "").split("\n");
    for (let i = 0; i < lines.length; i++) {
      const h = lines[i].match(/^##\s+(.+?)\s*#*\s*$/);
      if (h && re.test(h[1].toLowerCase().replace(/\s*\(.*?\)\s*/g, " ").trim())) {
        for (let j = i + 1; j < lines.length && !/^##\s/.test(lines[j]); j++) { const v = lines[j].replace(/^[-*+]\s+/, "").replace(/[*_`]/g, "").trim(); if (v) return v; }
      }
    }
    return "";
  }
  async function readIntakes(list) {
    for (const f of list) {
      if (!f.intake) continue;
      const t = await text(f.intake);
      const m = t.match(/^\s*Type:\s*(Product|Domain)\b/im);
      f.type = m ? m[1].toLowerCase() : /^##\s+(product name|l3 domain name)\b/im.test(t) ? "product" : /^##\s+domain name\b/im.test(t) ? "domain" : "";
      f.title = underHeading(t, f.type === "domain" ? /^(domain|domain name)$/ : /^(product|product name|l3 domain name)$/) || f.name;
      f.domain = f.type === "product" ? underHeading(t, /^((parent )?domain( name)?|parent l4 domain)$/) : "";
    }
    return list;
  }
  function domainFolderFor(list, product) {
    const want = (product.domain || "").toLowerCase().trim();
    return want ? list.find((f) => f.type === "domain" && (f.title.toLowerCase() === want || f.name.toLowerCase() === want)) || null : null;
  }
  // ---------- The Domain context a Product gets: the parts it inherits, without diagrams ----------
  // A whole Domain spec sent with every Product phase made requests too large (the hosted page allows 256 KiB per
  // request). "full": overview, principles, products, shared platforms, integrations and NFR standards;
  // "core": principles, shared platforms and NFR standards only (used when a request would still be too large).
  const KEEP_FULL = /^(document control|1\.\s*domain overview|2\.\s*domain principles|3\.\s*products and capabilities|4\.\s*shared capabilities and platforms|5\.\s*cross-product integrations|8\.\s*nfr standards)\b/i;
  const KEEP_CORE = /^(document control|2\.\s*domain principles|4\.\s*shared capabilities and platforms|8\.\s*nfr standards)\b/i;
  const MAX_CONTEXT = 40000;
  function domainParts(t, keep) {
    const noDiagrams = t.replace(/```mermaid[\s\S]*?```/g, "[Diagram left out: the tables above say the same.]");
    const parts = noDiagrams.split(/^(?=## )/m);
    const kept = parts.filter((p, k) => k === 0 ? false : keep.test(p.replace(/^##\s*/, "").split("\n")[0].trim()));
    let out = kept.length ? (parts[0].split("\n")[0] + "\n\n" + kept.join("")).trim() : noDiagrams.trim();   // a non-standard spec: whole, without diagrams
    if (out.length > MAX_CONTEXT) out = out.slice(0, MAX_CONTEXT) + "\n\n[The rest of the Domain specification was left out to keep requests within size limits.]";
    return out;
  }
  function openCount(t) { return new Set((t.match(/\[OPEN-(\d+)/g) || [])).size; }

  // ---------- Workspace-only mode (from the chooser) ----------
  // Until a folder is loaded, the page shows only the workspace box: no type-specific form, tracker or saved work.
  const head = { title: null, sub: null };
  function wsOnly(on) {
    ls.set(ONLY_KEY, on ? true : null);
    document.body.classList.toggle("ws-only", !!on);
    const t = document.querySelector('[data-t="appTitle"]'), sub = document.querySelector(".topbar .sub");
    if (on) {
      if (head.title == null) { head.title = t.textContent; head.sub = sub.innerHTML; }
      t.textContent = "Architecture Spec Generator"; sub.textContent = "Open a shared workspace folder: its type (Domain or Product) decides which specification you work on.";
      $("typeChooser").hidden = true;
    } else if (head.title != null) { t.textContent = head.title; sub.innerHTML = head.sub; head.title = null; }
  }
  const isOnly = () => document.body.classList.contains("ws-only");

  // ---------- Opening and closing ----------
  async function openWorkspace(next) {
    ws = next; ui = { msg: "", busy: "", confirm: null, doc: "", docActions: null };
    await persist(); render();
  }
  async function closeWorkspace() {
    const back = isOnly();
    ws = null; await kvSet("ws", null); ls.set(REF_KEY, null);
    if (back) { wsOnly(false); $("typeChooser").hidden = false; $("chooserClose").hidden = !window.SPEC_TYPE_CHOSEN; }
    const s = APP.state(); if (s.workspace) { delete s.workspace; APP.save(); }
    ui = { msg: "", busy: "", confirm: null, doc: "", docActions: null }; render(); APP.render();
  }

  // ---------- Loading a folder into the form ----------
  async function loadFolder(name, type, fromSwitch) {
    if (type !== APP.type) {   // the page reloads on the other type and carries on there (workspace-only mode ends there)
      const other = window.SPEC_STORE.get(window.SPEC_TYPES[type].storeKey);
      const hasWork = other && (other.started || other.baseline || Object.values(other.intake || {}).some((v) => v));
      if (hasWork && !(ui.confirm && ui.confirm.folder === name)) { ui.confirm = { folder: name, type, other: true }; render(); return; }
      ui.confirm = null;
      await persist(); ls.set(SESSION_KEY, { pending: { folder: name, type } }); ls.set(ONLY_KEY, null);
      window.SPEC_SWITCH(type); return;
    }
    if (!fromSwitch && APP.started() && !(ui.confirm && ui.confirm.folder === name)) {
      ui.confirm = { folder: name, type }; render(); return;
    }
    ui.confirm = null; ui.busy = "Loading " + name + "…"; render();
    if (isOnly()) wsOnly(false);
    try { await refresh(); } catch (e) { ui.busy = ""; ui.msg = "Couldn't read the workspace" + (ws.kind === "sharepoint" ? " from SharePoint" : " folder") + ": " + esc(e.message || e); render(); return; }
    const list = await readIntakes(folders());
    const f = list.find((x) => x.name === name);
    const notes = [], used = { appinfo: null, intake: null, spec: null, docs: [], sourceMaterial: null };
    APP.reset();
    // AppInfo: the one shared copy.
    const ai = sharedAppinfo();
    if (ai) {
      try { await APP.loadAppinfo(await fileOf(ai)); const info = APP.appinfo();
        used.appinfo = { path: ai, shown: shown(ai), name: base(ai), rows: info ? info.rows : 0, modified: ws.files[ai].modified, by: ws.files[ai].by }; notes.push(["ok", "AppInfo from <strong>" + esc(shown(ai)) + "</strong>" + (info ? " (" + info.rows.toLocaleString() + " applications)" : "") + ", shared by every workspace" + (ws.files[ai].by ? "; updated " + esc(day(ws.files[ai].modified)) + " by " + esc(ws.files[ai].by) : "")]); }
      catch (e) { notes.push(["warn", "AppInfo in " + esc(shown(ai)) + " couldn't be used: " + esc(e.message || e)]); }
    } else notes.push(["warn", "No AppInfo found: there's no <strong>_shared</strong> folder with AppInfo next to the workspace" + (ws.kind === "zip" ? " in this zip (zip the workspace together with the _shared folder next to it, or upload AppInfo below)" : ". Setting it up is a prerequisite: create <strong>_shared/AppInfo.xlsx</strong> beside the workspace folder, or upload AppInfo below") + ". Until then, application IDs are asked about in the phases."]);
    const sn = sharedNote(); if (sn) notes.push(sn);
    f.skipped.forEach((p) => notes.push(["warn", "Left out <strong>" + esc(p) + "</strong>: it looks like AppInfo. The workspace uses the shared copy in _shared/."]));
    // The form, from intake.md.
    if (f.intake) { APP.importIntake(f.intake, await text(f.intake)); $("importInfo").hidden = true; used.intake = { path: f.intake, modified: ws.files[f.intake].modified, by: ws.files[f.intake].by }; notes.push(["ok", "Form filled from <strong>" + esc(f.intake) + "</strong>"]); }
    else notes.push(["warn", "No <strong>input/intake.md</strong>: fill in the form yourself."]);
    // The latest saved specification becomes the baseline.
    const latest = f.specs[0] || null;
    if (latest) {
      const t = await text(latest.path);
      APP.setBaseline(latest.file, t);
      const n = openCount(t);
      used.spec = { path: latest.path, file: latest.file, version: latest.version, modified: latest.modified, by: latest.by, open: n };
      notes.push(["ok", "Latest specification <strong>v" + esc(latest.version) + "</strong> (" + esc(latest.file) + (latest.by ? ", saved " + esc(day(latest.modified)) + " by " + esc(latest.by) : "") + ") is the existing specification to update" + (n ? (APP.unfinished && APP.unfinished(t) ? ": it's unfinished, with " + n + " open item" + (n === 1 ? "" : "s") + ". <strong>Finish open items</strong> (on the Existing specification line below) picks it up where it was left; a full update asks about them first" : ": its " + n + " open item" + (n === 1 ? " is" : "s are") + " asked about first") : "")]);
      const v = APP.field("version");
      if (!isVersion(v) || cmpVersion(v, latest.version) <= 0) {
        const fin = !unfinished(t), nv = fin ? nextMajor(latest.version) : nextMinor(latest.version);
        APP.setField("version", nv);
        notes.push(["ok", "Version set to <strong>" + esc(nv) + "</strong>: " + (fin ? "the next major version, because v" + esc(latest.version) + " is finished" : "the next minor version, because v" + esc(latest.version) + " is unfinished (it has open items or says incomplete)") + ". Change it in Document control if you want another"]);
      }
    } else notes.push(["ok", "No saved specification yet: this is a new specification"]);
    // Reviewed source material saved by a colleague.
    used.docs = f.docs.map((p) => ({ path: p, name: base(p), modified: ws.files[p].modified }));
    if (f.sourceMaterial) {
      used.sourceMaterial = { path: f.sourceMaterial, modified: ws.files[f.sourceMaterial].modified, by: ws.files[f.sourceMaterial].by };
      APP.setField("sources", await text(f.sourceMaterial));
      notes.push(["ok", "Source material from <strong>" + esc(f.sourceMaterial) + "</strong>" + (ws.files[f.sourceMaterial].by ? " (reviewed by " + esc(ws.files[f.sourceMaterial].by) + ", " + esc(day(ws.files[f.sourceMaterial].modified)) + ")" : "") + ", so it doesn't need building again"]);
    }
    // Documents, ready for Build source material.
    if (f.docs.length) {
      await APP.addSourceDocs(await Promise.all(f.docs.map(fileOf)));
      notes.push(["ok", f.docs.length + " document" + (f.docs.length === 1 ? "" : "s") + " from input/ added to <strong>Source material</strong>" + (f.sourceMaterial ? " (build again only if they changed)" : ", ready to build")]);
    }
    // A Product's Domain context.
    if (type === "product") {
      const d = domainFolderFor(list, f);
      const ds = d && d.specs[0];
      if (ds) {
        const full = await text(ds.path), ctx = { folder: d.name, file: ds.file, version: ds.version, text: domainParts(full, KEEP_FULL), core: domainParts(full, KEEP_CORE), size: full.length };
        APP.setDomainContext(ctx);
        notes.push(["ok", "Domain context: <strong>" + esc(d.name) + "</strong> specification v" + esc(ds.version) + ", sent with every phase: the parts a Product inherits (overview, principles, products, shared platforms, integrations and NFR standards, without diagrams; " + Math.round(ctx.text.length / 1000) + "K of " + Math.round(full.length / 1000) + "K characters)"]);
      } else notes.push(["info", f.domain ? "No Domain context: " + (d ? "the " + esc(d.name) + " folder has no saved specification yet" : "no folder for the Domain \"" + esc(f.domain) + "\" in this workspace") : "No Domain named in intake.md, so no Domain context"]);
    }
    const s = APP.state();
    s.workspace = { name: ws.name, kind: ws.kind, folder: f.name, title: f.title, loadedVersion: latest ? latest.version : "", loadedAt: new Date().toISOString(), notes, used };
    ui.alt = {};
    APP.save(); ui.busy = ""; ui.doc = ""; render(); APP.render();
    $("wsBox").scrollIntoView({ block: "start" });
  }

  // ---------- Saving a version to output/ ----------
  function specName(v) { const s = APP.state(); return slug(s.intake.domainName || s.workspace.title) + "-" + (APP.type === "domain" ? "domain-" : "") + "spec-v" + v + ".md"; }
  async function save(forceVersion) {
    const s = APP.state(), w = s.workspace;
    if (!w) return;
    if (!ws || ws.name !== w.name) { ui.doc = "Open the workspace <strong>" + esc(w.name) + "</strong> again to save to it."; ui.docActions = null; render(); return; }
    if (forceVersion) APP.setField("version", forceVersion);
    if (live(ws)) {
      ui.doc = ws.kind === "sharepoint" ? "Checking the folder on SharePoint…" : "Checking the workspace folder…"; ui.docActions = null; render();
      try { await refresh(); } catch (e) { ui.doc = (ws.kind === "sharepoint" ? "Couldn't reach SharePoint to save: " : "Couldn't read the workspace folder to save: ") + esc(e.message || e); ui.docActions = [["Try again", () => save(forceVersion)]]; render(); return; }
    }
    let v = (APP.state().intake.version || "").trim();
    if (!isVersion(v)) v = "0.1";
    const latest = specsIn(w.folder)[0];
    if (!forceVersion && latest && cmpVersion(v, latest.version) <= 0) {
      const after = latest.version !== w.loadedVersion;
      const nv = nextMinor(latest.version);
      ui.doc = (after ? "<strong>" + esc(latest.by || "Someone") + " saved v" + esc(latest.version) + " on " + esc(day(latest.modified)) + ", after you loaded " + (w.loadedVersion ? "v" + esc(w.loadedVersion) : "this folder") + ".</strong> Your specification doesn't include their changes. "
        : "<strong>v" + esc(v) + " is already saved in " + esc(w.folder) + "/output/.</strong> Saved versions are never overwritten. ") + "Save yours as v" + esc(nv) + "?";
      ui.docActions = [["Save as v" + nv, () => save(nv)], ["Cancel", () => { ui.doc = "Not saved."; ui.docActions = null; render(); }]];
      render(); return;
    }
    const name = specName(v), dir = w.folder + "/output/";
    const now = new Date().toISOString();
    const written = [];
    const doc = APP.assembleDoc(), src = APP.field("sources").trim(), log = APP.changeLogFile();
    if (live(ws)) {
      try {
        const r = await HOST.write(dir + name, doc, false);
        ws.files[dir + name] = { id: r.id, modified: r.modified, by: r.by || me(), blob: new Blob([doc], { type: "text/markdown" }) }; written.push(name);
        if (src) { const r2 = await HOST.write(dir + "source-material.md", src + "\n", true); ws.files[dir + "source-material.md"] = { id: r2.id, modified: r2.modified, by: r2.by || me(), blob: new Blob([src + "\n"], { type: "text/markdown" }) }; written.push("source-material.md"); }
        if (log) { const ln = log.name.replace(/-v[^-]*\.md$/, "-v" + v + ".md"), r3 = await HOST.write(dir + ln, log.text, true); ws.files[dir + ln] = { id: r3.id, modified: r3.modified, by: r3.by || me(), blob: new Blob([log.text], { type: "text/markdown" }) }; written.push(ln); }
      } catch (e) {
        if (e.code === "exists") { await refresh().catch(() => {}); ui.docActions = null; return save(); }   // someone saved it first: offer the next version
        ui.doc = "<strong>Not saved" + (ws.kind === "sharepoint" ? " to SharePoint" : "") + ":</strong> " + esc(e.message || e) + (written.length ? " (" + written.map(esc).join(", ") + " was saved)" : ""); ui.docActions = [["Try again", () => save(forceVersion)]]; render(); return;
      }
    } else {
      ws.files[dir + name] = { blob: new Blob([doc], { type: "text/markdown" }), modified: now, by: me() }; written.push(name);
      if (src) { ws.files[dir + "source-material.md"] = { blob: new Blob([src + "\n"], { type: "text/markdown" }), modified: now, by: me() }; written.push("source-material.md"); }
      if (log) { const ln = log.name.replace(/-v[^-]*\.md$/, "-v" + v + ".md"); ws.files[dir + ln] = { blob: new Blob([log.text], { type: "text/markdown" }), modified: now, by: me() }; written.push(ln); }
    }
    if (ws.kind === "zip") ws.pending = Array.from(new Set(ws.pending.concat(written.map((n) => dir + n))));
    w.loadedVersion = v; w.savedVersion = v; APP.save(); await persist();
    const n = APP.openCount();
    ui.doc = live(ws)
      ? "<strong>Saved to " + esc(dir) + "</strong>" + (ws.kind === "sharepoint" ? " on SharePoint" : ws.oneDrive ? " in the workspace folder (OneDrive uploads it to SharePoint)" : " in the workspace folder") + ": " + written.map(esc).join(" and ") + "." + (n ? " It has " + n + " open item" + (n === 1 ? "" : "s") + ": a colleague who opens the folder is asked about them first." : "")
      : ws.kind === "sample"
      ? "<strong>Saved to " + esc(dir) + "</strong> (simulated SharePoint): " + written.map(esc).join(" and ") + "." + (n ? " It has " + n + " open item" + (n === 1 ? "" : "s") + ": a colleague who opens the folder is asked about them first." : "")
      : "<strong>Ready to upload to " + esc(dir) + " in SharePoint:</strong> " + written.map(esc).join(" and ") + ". Download each file and upload it there (a zip opened from your computer can't be written to).";
    ui.docActions = ws.kind === "zip" ? written.map((fn) => ["Download " + fn, () => download(dir + fn)]) : null;
    render();
  }
  async function download(p) {
    const t = await text(p);
    try {
      const d = window.claude && window.claude.use ? await window.claude.use("downloads") : null;
      if (d) { await d.save({ filename: base(p), data: t }); return; }
    } catch (e) { /* fall back */ }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([t], { type: "text/markdown" })); a.download = base(p); document.body.appendChild(a); a.click(); a.remove();
  }
  // Sample workspace only: a colleague saves a newer version while you work, to try the version check.
  async function simulateColleague() {
    const w = APP.state().workspace; const latest = w && specsIn(w.folder)[0];
    if (!latest) { ui.msg = "There's no saved specification in this folder to copy."; render(); return; }
    const v = nextMinor(latest.version), p = w.folder + "/output/" + latest.file.replace(SPEC_RE, "-v" + v + ".md");
    ws.files[p] = { blob: new Blob([(await text(latest.path)).replace(/(\|\s*Version\s*\|\s*)[^|]*/i, "$1" + v + " ")], { type: "text/markdown" }), modified: new Date().toISOString(), by: "Priya Nair (simulated colleague)" };
    await persist(); ui.msg = "Simulated: Priya Nair saved <strong>" + esc(base(p)) + "</strong>. Saving yours now warns you first."; render();
  }

  // ---------- Rendering ----------
  // In the form, the workspace is a one-line bar, shown only when a workspace is open or the form came from one.
  // Opening a workspace and choosing a folder happen on the workspace screen (from "What are you specifying?").
  let saveMode = false;   // the workspace screen was opened from "Save to a workspace…"
  function toScreen(save) { saveMode = !!save; ui.msg = ""; wsOnly(true); render(); window.scrollTo(0, 0); }
  function toForm() { saveMode = false; wsOnly(false); render(); APP.render(); }
  function compactBar() {
    const s = APP.state(), w = s.workspace, box = $("wsBox"), body = $("wsBody");
    box.classList.add("ws-compact");
    if (!ws && !w) { box.hidden = true; return false; }
    box.hidden = false;
    const loaded = ws && w && w.name === ws.name;
    const source = ws ? (ws.kind === "sharepoint" ? "SharePoint" + (ws.user ? " · signed in as " + esc(ws.user) : "") : ws.kind === "folder" ? (ws.oneDrive ? "synced by OneDrive" : "folder on this computer") : ws.kind === "sample" ? "sample workspace" : "zip from SharePoint") : "";
    let html;
    if (loaded) html = '<div class="ws-barline"><span><strong>Workspace:</strong> ' + esc(ws.name) + " › <strong>" + esc(w.folder) + '</strong> <span class="muted">· ' + source + " · saves to " + esc(w.folder) + "/output/</span></span>" +
      '<span class="ws-baracts">' + (!s.started ? '<button class="btn btn-primary" type="button" id="wsStart">Start generation</button> ' : "") +
      '<button class="btn btn-ghost" type="button" id="wsSwitch">Switch folder</button> ' + (live(ws) ? '<button id="wsRefresh" class="btn btn-ghost" type="button">Refresh</button> ' : "") +
      '<button class="btn btn-ghost" type="button" id="wsClose">Close workspace</button></span></div>' +
      (w.notes ? '<details class="ws-loaded"' + (s.started ? "" : " open") + '><summary>What was loaded from ' + esc(w.folder) + "</summary><ul>" + w.notes.map(([k, h]) => '<li class="ws-' + k + '">' + h + "</li>").join("") + "</ul>" +
        '<p class="hint" style="margin:6px 0 0">When the specification is finished (Validation approved), it is saved to <strong>' + esc(w.folder) + "/output/</strong> as a new version, with the reviewed Source material." +
        (ws.kind === "sample" ? ' <button class="linkish" type="button" id="wsColleague">Simulate a colleague saving a newer version</button>' : "") + "</p></details>" : "");
    else if (ws) html = '<div class="ws-barline"><span><strong>Workspace:</strong> ' + esc(ws.name) + ' is open <span class="muted">· no folder is loaded into this form</span></span><span class="ws-baracts"><button class="btn" type="button" id="wsSwitch">Choose a folder</button> <button class="btn btn-ghost" type="button" id="wsClose">Close workspace</button></span></div>';
    else html = '<div class="ws-barline"><span><strong>Workspace:</strong> this form was loaded from <strong>' + esc(w.folder) + "</strong> in " + esc(w.name) + '. <span class="muted">Open the workspace again to save to it.</span></span><span class="ws-baracts"><button class="btn" type="button" id="wsSwitch">Open the workspace</button></span></div>';
    body.innerHTML = html + (ui.busy ? '<div class="stream"><div class="spinner"></div><span>' + esc(ui.busy) + "</span></div>" : "") + (ui.msg ? '<p class="hint">' + ui.msg + "</p>" : "");
    $("wsSwitch").onclick = () => toScreen(false);
    if ($("wsClose")) $("wsClose").onclick = closeWorkspace;
    if ($("wsStart")) $("wsStart").onclick = () => $("intakeForm").requestSubmit();
    if ($("wsColleague")) $("wsColleague").onclick = simulateColleague;
    if ($("wsRefresh")) $("wsRefresh").onclick = async () => { ui.msg = ""; try { await refresh(); ui.msg = ws.kind === "sharepoint" ? "Refreshed from SharePoint." : "Refreshed from the folder." + (ws.oneDrive ? " A colleague's save shows up here once OneDrive has synced it." : ""); } catch (e) { ui.msg = esc(e.message || e); } render(); };
    return true;
  }
  async function render() {
    const body = $("wsBody"), s = APP.state(), w = s.workspace;
    if (!isOnly()) {
      compactBar();
      renderDoc(!$("docView").hidden); fromLines();
      if (ws) { formFromIntake(); srcLines(); }
      return;
    }
    $("wsBox").hidden = false; $("wsBox").classList.remove("ws-compact");
    const back = saveMode || window.SPEC_TYPE_CHOSEN ? '<button type="button" class="linkish" id="wsToForm">' + (saveMode ? "Back to the specification" : "Back to the form") + "</button>" : '<button type="button" class="linkish" id="wsBack">Back to choosing a type</button>';
    if (!ws) {
      if (ui.busy) { body.innerHTML = '<div class="stream"><div class="spinner"></div><span>' + esc(ui.busy) + "</span></div>"; return; }
      body.innerHTML = '<p class="ws-only-intro">' + (saveMode ? "Open the workspace to save this " + esc(APP.typeName) + " specification to. " : "Choose where the workspace is. When you load one of its folders, the form for that folder's type opens, filled from its files. ") + back + "</p>" +
        '<p class="hint">A shared folder your team works in: one folder per Domain or Product, each with <code>input/</code> (intake.md and documents) and <code>output/</code> (saved specifications). Opening a folder fills this form, uses the shared AppInfo in the <code>_shared</code> folder next to the workspace (one copy for every workspace), and continues from the latest saved specification. Finished specifications are saved back as new versions.</p>' +
        (w ? '<div class="alert alert-info">This form was loaded from <strong>' + esc(w.folder) + "</strong> in <strong>" + esc(w.name) + "</strong>. Open the workspace again to save to it.</div>" : "") +
        (HOST && HOST.sharepoint ? '<div class="ws-row"><input id="wsUrl" value="' + esc(ui.url || "") + '" placeholder="SharePoint folder URL, for example https://contoso.sharepoint.com/sites/EA/Shared Documents/Architecture Workspace"><button id="wsUrlBtn" class="btn" type="button">Open</button></div>' : "") +
        (HOST ? '<div class="ws-row"><button id="wsFolderBtn" class="btn btn-primary" type="button">Open a folder</button><span class="hint" style="margin:0">for example your SharePoint folder synced by OneDrive, a network drive or a Git clone. The extension reads and writes only that folder.</span></div>' : "") +
        '<div class="ws-row"><button id="wsSampleBtn" class="btn' + (HOST ? "" : " btn-primary") + '" type="button">Use sample workspace</button><span class="hint" style="margin:0">or</span><label class="btn btn-ghost ws-file">Open a zip downloaded from SharePoint<input id="wsZip" type="file" accept=".zip" hidden></label></div>' +
        '<p class="hint" style="margin:4px 0 0">For a zip, select the workspace folder and the <code>_shared</code> folder next to it in SharePoint, then Download, so the zip has the shared AppInfo too.</p>' +
        (ui.zipPick ? '<div class="alert alert-info ws-zippick">The zip has ' + ui.zipPick.pickFrom.length + ' workspaces and their shared <strong>_shared</strong> folder. Which workspace? ' + ui.zipPick.pickFrom.map((n) => '<button class="btn" type="button" data-zippick="' + esc(n) + '">' + esc(n) + "</button>").join(" ") + "</div>" : "") +
        '<p class="hint" id="wsMsg">' + (ui.msg || "") + "</p>";
      body.querySelectorAll("[data-zippick]").forEach((b) => { b.onclick = async () => { const zp = ui.zipPick; ui.zipPick = null; try { await openWorkspace(await zipWorkspace(zp.file, b.dataset.zippick)); } catch (err) { ui.msg = esc(err.message || err); render(); } }; });
      if ($("wsUrlBtn")) $("wsUrlBtn").onclick = () => {
        const u = $("wsUrl").value.trim(); ui.url = u;
        if (u) { openSharepoint(u); return; }
        ui.msg = "Paste the URL of the workspace folder in SharePoint.";
        render();
      };
      $("wsSampleBtn").onclick = useSample;
      if ($("wsFolderBtn")) $("wsFolderBtn").onclick = () => openFolder();
      if ($("wsBack")) $("wsBack").onclick = () => { saveMode = false; wsOnly(false); $("typeChooser").hidden = false; $("chooserClose").hidden = !window.SPEC_TYPE_CHOSEN; render(); };
      if ($("wsToForm")) $("wsToForm").onclick = toForm;
      $("wsZip").onchange = async (e) => {
        const file = e.target.files[0]; e.target.value = ""; if (!file) return;
        try { const r = await zipWorkspace(file); if (r.pickFrom) { ui.zipPick = r; ui.msg = ""; render(); } else await openWorkspace(r); } catch (err) { ui.msg = esc(err.message || err); render(); }
      };
      renderDoc(!$("docView").hidden); fromLines();
      return;
    }
    const list = await readIntakes(folders());
    const ai = sharedAppinfo();
    const source = ws.kind === "sharepoint" ? "SharePoint" + (ws.user ? " · signed in as " + esc(ws.user) : "") : ws.kind === "folder" ? (ws.oneDrive ? "folder synced with SharePoint by OneDrive" : "folder on this computer") : ws.kind === "sample" ? "simulated SharePoint folder" : "zip downloaded from SharePoint";
    const loaded = w && w.name === ws.name ? w.folder : "";
    const rows = list.map((f) => {
      const t = f.type, latest = f.specs[0];
      const d = t === "product" ? domainFolderFor(list, f) : null;
      const btn = saveMode ? (t === APP.type ? '<button class="btn btn-primary" type="button" data-saveto="' + esc(f.name) + '">Save here</button>' : '<span class="muted">' + (t ? TYPE_NAME[t] + " folder" : "no Type line") + "</span>")
        : t ? '<button class="btn' + (loaded === f.name ? "" : " btn-primary") + '" type="button" data-load="' + esc(f.name) + '" data-type="' + t + '">' + (loaded === f.name ? "Load again" : "Load") + (t !== APP.type && !isOnly() ? " (opens " + TYPE_NAME[t] + ")" : "") + "</button>"
        : '<button class="btn" type="button" data-load="' + esc(f.name) + '" data-type="domain">Load as Domain</button> <button class="btn" type="button" data-load="' + esc(f.name) + '" data-type="product">Load as Product</button>';
      return "<tr" + (loaded === f.name ? ' class="ws-current"' : "") + "><td><strong>" + esc(f.name) + "</strong>" + (t === "product" ? '<div class="hint" style="margin:0">Domain: ' + esc(f.domain || "not named") + (d ? (d.specs[0] ? " · its spec v" + esc(d.specs[0].version) + " is used as context" : " · no Domain spec saved yet") : f.domain ? " · no folder for it" : "") + "</div>" : "") + "</td>" +
        "<td>" + (t ? TYPE_NAME[t] : '<span class="tag tag-gap">unknown: no Type line</span>') + "</td>" +
        "<td>" + (f.intake ? "intake.md" : '<span class="tag tag-gap">no intake.md</span>') + (f.docs.length ? " + " + f.docs.length + " document" + (f.docs.length === 1 ? "" : "s") : "") + (f.skipped.length ? '<div class="hint" style="margin:0">' + f.skipped.length + " AppInfo copy left out</div>" : "") + "</td>" +
        "<td>" + (latest ? "<strong>v" + esc(latest.version) + "</strong>" + (latest.by ? '<div class="hint" style="margin:0">' + esc(latest.by) + ", " + esc(day(latest.modified)) + "</div>" : "") : '<span class="muted">none yet</span>') + "</td><td>" + btn + "</td></tr>";
    }).join("");
    const c = ui.confirm;
    body.innerHTML = '<p class="ws-only-intro">' + (saveMode ? "Choose the " + esc(APP.typeName) + " folder to save this specification to: it's saved to that folder's output/ as a new version. " : "Choose a folder to work on: its form opens, filled from its files. ") + back + "</p>" +
      '<div class="ws-head"><div><strong>' + esc(ws.name) + '</strong> <span class="muted">· ' + source + "</span>" + (ws.url ? '<div class="hint" style="margin:0">' + esc(ws.url) + "</div>" : "") + "</div>" +
      '<div>' + (live(ws) ? '<button id="wsRefresh" class="btn btn-ghost" type="button">Refresh</button> ' : '<label class="ws-me">Your name <input id="wsMe" value="' + esc(me()) + '"></label> ') + '<button id="wsClose" class="btn btn-ghost" type="button">Close workspace</button></div></div>' +
      '<p class="ws-ai">' + (ai ? "AppInfo: <strong>" + esc(shown(ai)) + "</strong>" + (ws.files[ai].by ? " · updated " + esc(day(ws.files[ai].modified)) + " by " + esc(ws.files[ai].by) : "") + " · shared by every workspace" : '<span class="tag tag-gap">No _shared folder next to the workspace</span> Application IDs will be asked about.') + "</p>" +
      (sharedNote() ? '<p class="hint ws-shared-note">' + sharedNote()[1] + "</p>" : "") +
      (list.length ? '<table class="ws-folders"><thead><tr><th>Folder</th><th>Type</th><th>input/</th><th>Latest spec in output/</th><th></th></tr></thead><tbody>' + rows + "</tbody></table>"
        : '<p class="hint">No Domain or Product folders found. Each needs an <code>input/</code> folder with <code>intake.md</code>.</p>') +
      (c ? '<div class="alert alert-stop">Loading <strong>' + esc(c.folder) + "</strong> replaces the " + esc(c.other ? TYPE_NAME[c.type] : APP.typeName) + " work you have in this browser now (it isn't saved to the workspace). <button class=\"btn btn-primary\" type=\"button\" id=\"wsConfirm\">Replace and load</button> <button class=\"btn btn-ghost\" type=\"button\" id=\"wsCancel\">Cancel</button></div>" : "") +
      (ui.busy ? '<div class="stream"><div class="spinner"></div><span>' + esc(ui.busy) + "</span></div>" : "") +
      (ui.msg ? '<p class="hint">' + ui.msg + "</p>" : "") +
      (ws.kind === "sample" ? '<p class="hint" style="margin:6px 0 0"><button class="linkish" type="button" id="wsResetSample">Reset the sample workspace</button> (removes versions saved to it in this browser)</p>' : "");
    body.querySelectorAll("[data-load]").forEach((b) => { b.onclick = () => loadFolder(b.dataset.load, b.dataset.type); });
    body.querySelectorAll("[data-saveto]").forEach((b) => { b.onclick = () => saveTo(b.dataset.saveto); });
    if ($("wsBack")) $("wsBack").onclick = () => { saveMode = false; wsOnly(false); $("typeChooser").hidden = false; $("chooserClose").hidden = !window.SPEC_TYPE_CHOSEN; render(); };
    if ($("wsToForm")) $("wsToForm").onclick = toForm;
    $("wsClose").onclick = closeWorkspace;
    if ($("wsMe")) $("wsMe").onchange = (e) => ls.set(ME_KEY, e.target.value.trim() || null);
    if ($("wsRefresh")) $("wsRefresh").onclick = async () => { ui.msg = ""; try { await refresh(); ui.msg = ws.kind === "sharepoint" ? "Refreshed from SharePoint." : "Refreshed from the folder." + (ws.oneDrive ? " A colleague's save shows up here once OneDrive has synced it." : ""); } catch (e) { ui.msg = esc(e.message || e); } render(); };
    if (c) { $("wsConfirm").onclick = () => loadFolder(c.folder, c.type); $("wsCancel").onclick = () => { ui.confirm = null; render(); }; }
    if ($("wsResetSample")) $("wsResetSample").onclick = async () => { await kvSet("sample-store", null); ws = sampleWorkspace(); ui.msg = "The sample workspace is back to how it started."; await persist(); render(); };
  }
  // A specification started outside the workspace, saved into one of its folders ("Save to a workspace…").
  async function saveTo(name) {
    const list = await readIntakes(folders()), f = list.find((x) => x.name === name);
    if (!f) return;
    const s = APP.state(), latest = f.specs[0];
    s.workspace = { name: ws.name, kind: ws.kind, folder: f.name, title: f.title, loadedVersion: latest ? latest.version : "", loadedAt: new Date().toISOString(),
      notes: [["info", "This specification was started outside the workspace and saved into " + esc(f.name) + "."]], used: {} };
    APP.save(); saveMode = false; wsOnly(false); render(); APP.render();
    await save();
  }
  async function openSharepoint(url, silent) {
    ui.busy = silent ? "Reopening the SharePoint workspace…" : "Signing in to Microsoft 365 and reading the folder… (VS Code may ask you to allow the sign-in)"; ui.msg = ""; render();
    try { const next = await sharepointWorkspace(url, silent); ui.busy = ""; await openWorkspace(next); }
    catch (e) {
      ui.busy = ""; ws = null;
      ui.msg = (silent ? "The SharePoint workspace wasn't reopened: " : "") + "<strong>" + esc(e.message || e) + "</strong>" + (silent ? " Paste its URL and click Open." : "");
      render();
    }
  }
  async function openFolder(dir, silent) {
    ui.busy = "Reading the workspace folder…"; ui.msg = ""; render();
    try { const next = await folderWorkspace(dir, silent); ui.busy = ""; await openWorkspace(next); }
    catch (e) { ui.busy = ""; ws = null; ui.msg = e.code === "cancelled" ? "" : "<strong>" + esc(e.message || e) + "</strong>"; render(); }
  }
  async function useSample() { await openWorkspace((await kvGet("sample-store")) || sampleWorkspace()); }

  // ---------- "From the workspace" in the three upload sections ----------
  // After a folder is loaded, the AppInfo, existing-specification and Markdown-file sections show the file the
  // workspace supplied instead of an upload box. "Use a different file" brings the upload back.
  const SECTIONS = { appinfo: "appinfoInput", spec: "baselineInput", intake: "intakeInput" };
  function fromLines() {
    const w = APP.state().workspace, u = w && w.used;
    ui.alt = ui.alt || {};
    Object.entries(SECTIONS).forEach(([key, inputId]) => {
      const input = $(inputId); if (!input) return;
      const row = input.closest(".baseline-row"), fs = input.closest(".upl");
      let line = $("wsFrom-" + key);
      const item = u && u[key];
      let html = "", same = false;
      if (item && key === "appinfo") {
        const live = APP.appinfo();
        same = !!(live && live.name === item.name);
        html = live && live.name === item.name
          ? "From the workspace: <strong>" + esc(item.shown || item.path) + "</strong> · " + item.rows.toLocaleString() + " applications" + (item.by ? " · updated " + esc(day(item.modified)) + " by " + esc(item.by) : "") + " · shared by every workspace"
          : live ? "Not the workspace's AppInfo: you uploaded <strong>" + esc(live.name) + "</strong>. The workspace's other folders still use <strong>" + esc(item.shown || item.path) + "</strong>."
          : "From the workspace: <strong>" + esc(item.shown || item.path) + "</strong>. It's kept in memory only, so <strong>open the workspace again</strong> to reload it after a refresh, or upload a file.";
        if (!live && !ui.alt[key]) ui.alt[key] = true;
      } else if (item && key === "spec") {
        const b = APP.state().baseline;
        same = !!(b && b.name === item.file);
        html = b && b.name === item.file
          ? "From the workspace: <strong>" + esc(item.path) + "</strong> · v" + esc(item.version) + (item.by ? " · saved " + esc(day(item.modified)) + " by " + esc(item.by) : "") + (item.open ? " · " + item.open + " open item" + (item.open === 1 ? "" : "s") : "")
          : b ? "Not the workspace's latest specification: you uploaded <strong>" + esc(b.name) + "</strong>. When saved, this specification is still numbered from the workspace's latest version (v" + esc(item.version) + ")."
          : "The workspace's latest specification (" + esc(item.file) + ") was removed. Upload a file, or load the folder again.";
      } else if (item && key === "intake") {
        same = true;
        html = "From the workspace: <strong>" + esc(item.path) + "</strong>" + (item.by ? " · updated " + esc(day(item.modified)) + " by " + esc(item.by) : "") + ". Edit the form below; your changes aren't written back to intake.md.";
      }
      const intro = fs.querySelectorAll(":scope > p.hint, :scope > details.diag-how");
      if (!html) { if (line) line.remove(); row.hidden = false; intro.forEach((e) => { e.hidden = false; }); return; }
      intro.forEach((e) => { e.hidden = !ui.alt[key]; });
      if (!line) { line = document.createElement("div"); line.id = "wsFrom-" + key; line.className = "ws-from"; row.parentNode.insertBefore(line, row); }
      const warn = key === "spec" ? " Saved versions are numbered from the workspace's latest (v" + esc(item.version) + "), not from the file you choose." : key === "appinfo" ? " The workspace's other folders still use the shared copy." : "";
      line.innerHTML = '<span class="ws-from-tag">Workspace</span> ' + html + (ui.alt[key] ? "" : ' <button type="button" class="linkish" data-alt="' + key + '">Use a different file</button>') + (ui.alt[key] && warn ? '<div class="hint" style="margin:4px 0 0">' + warn + "</div>" : "");
      row.hidden = !ui.alt[key];
      const bi = key === "spec" ? $("baselineInfo") : key === "appinfo" ? $("appinfoInfo") : key === "intake" ? $("importInfo") : null;
      if (bi && same && !ui.alt[key]) bi.hidden = true;
      // An unfinished spec in output/: offer Finish open items on the workspace line (the baseline box is hidden).
      const fo = key === "spec" && bi && bi.hidden && APP.finishOffer && APP.finishOffer();
      if (fo) { const old = bi.querySelector("#finishOffer"); if (old) old.remove(); fo.classList.add("in-ws"); line.appendChild(fo); }
      const btn = line.querySelector("[data-alt]");
      if (btn) btn.onclick = () => { ui.alt[key] = true; fromLines(); };
    });
  }

  // ---------- Source material after a workspace load ----------
  // Step 1 lists the folder's input/ documents (upload behind "Add another file") and keeps the Applications
  // table (pasting behind "Paste rows"); step 2 says whether the saved source material still covers the documents.
  function srcLines() {
    const w = APP.state().workspace, u = w && w.used;
    const on = !!(u && u.docs);
    ui.alt = ui.alt || {};
    const step = (id) => $(id) && $(id).closest(".stepbody");
    const put = (key, after, html) => {
      let line = $("wsFrom-" + key);
      if (!html) { if (line) line.remove(); return null; }
      if (!line) { line = document.createElement("div"); line.id = "wsFrom-" + key; line.className = "ws-from"; after.insertAdjacentElement("afterend", line); }
      line.innerHTML = '<span class="ws-from-tag">Workspace</span> ' + html;
      return line;
    };
    // Step 1: documents.
    const s1 = step("srcInput"), row1 = $("srcInput").closest(".baseline-row"), hint1 = s1.querySelector(":scope > p.hint");
    const n = on ? u.docs.length : 0;
    const l1 = put("src1", s1.querySelector("h3"), on ? (n ? n + " document" + (n === 1 ? "" : "s") + " from <strong>" + esc(w.folder) + "/input/</strong>, listed below." : "No documents in <strong>" + esc(w.folder) + "/input/</strong>.") +
      (ui.alt.src1 || !n ? "" : ' <button type="button" class="linkish" data-alt="src1">Add another file</button>') +
      (ui.alt.src1 && n ? '<div class="hint" style="margin:4px 0 0">A file added here is used for this specification only. Put it in the folder\'s input/ to share it.</div>' : "") : "");
    row1.hidden = !!(on && n && !ui.alt.src1); if (hint1) hint1.hidden = row1.hidden;
    // Step 1, continued: applications.
    const linkRow = $("srcPasteLink").closest(".baseline-row"), wrap = $("srcPasteWrap");
    const lists = on ? ((APP.state().src || {}).docs || []).filter((d) => d.status === "apps").map((d) => d.name) : [];
    put("src2", $("srcDocList"), on ? (lists.length ? "Applications from <strong>" + lists.map(esc).join(", ") + "</strong> in input/." : "No application list in input/.") +
      (ui.alt.src2 ? "" : ' <button type="button" class="linkish" data-alt="src2">Paste rows</button>') : "");
    linkRow.hidden = on; wrap.hidden = on ? !ui.alt.src2 : !wrap.dataset.open;
    // Step 2: is the saved source material still up to date?
    const s3 = step("srcBuildBtn");
    let h3 = "";
    if (on) {
      const sm = u.sourceMaterial, rv = (APP.state().src || {}).review;
      const changed = sm ? u.docs.filter((d) => !sm.modified || (d.modified && d.modified > sm.modified)) : [];
      if (rv && rv.at && (!sm || new Date(rv.at) > new Date(sm.modified))) h3 = "Built in this session (" + esc(rv.at) + "). It's saved with the specification as source-material.md.";
      else if (sm && changed.length) h3 = "<strong>" + changed.length + " document" + (changed.length === 1 ? " changed or was" : "s changed or were") + " added since the saved source material was built</strong>" + (sm.by ? " (by " + esc(sm.by) + ", " + esc(day(sm.modified)) + ")" : "") + ": " + changed.map((d) => esc(d.name)).join(", ") + ". " + '<button type="button" class="btn" id="wsRebuild">Build again</button>';
      else if (sm) h3 = "Up to date: the saved source material" + (sm.by ? " (by " + esc(sm.by) + ", " + esc(day(sm.modified)) + ")" : "") + " already covers the documents in input/, and it's in the box below. Build again only to re-read them.";
      else if (n) h3 = "Not built yet for this folder: click <strong>Build source material</strong>. The result is saved to output/ with the specification, so colleagues don't need to build it again.";
    }
    put("src3", s3.querySelector("h3"), h3);
    // Step 1 folds into one summary line; anything that needs attention is named in it.
    const st1 = s1.closest(".step"), st2 = st1, st3 = s3.closest(".step"), st4 = step("srcOutlineBtn").closest(".step");
    let sum = $("wsFrom-srcsum");
    if (!on) {
      if (sum) sum.remove();
      [st1, st2].forEach((e) => { e.hidden = false; });
      st3.querySelector(".stepn").textContent = "2"; st4.querySelector(".stepn").textContent = "3";
    } else {
      const srcDocs = ((APP.state().src || {}).docs || []);
      const apps = [...document.querySelectorAll("#srcAppsTbl tbody tr")];
      const attention = srcDocs.filter((d) => d.status === "error").map((d) => "<strong>" + esc(d.name) + "</strong> couldn't be read (" + esc(d.note || "unknown reason") + ")")
        .concat(apps.filter((r) => r.querySelector(".tag-gap")).map((r) => "<strong>" + esc(r.cells[0].textContent) + "</strong>: " + esc(r.querySelector(".tag-gap").textContent)));
      const docsN = srcDocs.filter((d) => d.status !== "apps").length, listsN = srcDocs.length - docsN, filesN = srcDocs.length;
      const what = filesN + " file" + (filesN === 1 ? "" : "s") + " from <strong>" + esc(w.folder) + "/input/</strong>" + (filesN ? " (" + [docsN ? docsN + " document" + (docsN === 1 ? "" : "s") : "", listsN ? (listsN === 1 ? "an application list" : listsN + " application lists") + " with " + apps.length + " application" + (apps.length === 1 ? "" : "s") : ""].filter(Boolean).join(" and ") + ")" : "");
      if (!sum) { sum = document.createElement("div"); sum.id = "wsFrom-srcsum"; sum.className = "ws-from ws-srcsum"; st1.insertAdjacentElement("beforebegin", sum); }
      sum.innerHTML = '<span class="ws-from-tag">Workspace</span> ' + what +
        (attention.length ? ' · <span class="ws-attn">' + attention.length + " need" + (attention.length === 1 ? "s" : "") + " attention:</span> " + attention.join("; ") + "." : filesN ? " · all read" + (apps.length ? ", and every application has an official ID." : ".") : "") +
        ' <button type="button" class="linkish" id="wsSrcDetails">' + (ui.alt.srcDetails ? "Hide details" : "Show details") + "</button>";
      [st1, st2].forEach((e) => { e.hidden = !ui.alt.srcDetails; });
      st3.querySelector(".stepn").textContent = ui.alt.srcDetails ? "2" : "1"; st4.querySelector(".stepn").textContent = ui.alt.srcDetails ? "3" : "2";
      $("wsSrcDetails").onclick = () => { ui.alt.srcDetails = !ui.alt.srcDetails; srcLines(); };
    }
    document.querySelectorAll("#wsFrom-src1 [data-alt], #wsFrom-src2 [data-alt]").forEach((b) => { b.onclick = () => { ui.alt[b.dataset.alt] = true; srcLines(); }; });
    if ($("wsRebuild")) $("wsRebuild").onclick = () => $("srcBuildBtn").click();
  }

  // After a workspace load the form came from intake.md, not from the existing specification: say so.
  function formFromIntake() {
    const w = APP.state().workspace, u = w && w.used, b = APP.state().baseline;
    const on = !!(u && u.intake);
    $("intakeForm").classList.toggle("ws-intake", on);
    const banner = $("modeBanner");
    if (on && b && !banner.hidden) {
      banner.innerHTML = "<strong>Updating " + esc(b.name) + ".</strong> The form was filled from <strong>" + esc(u.intake.path) + "</strong>, which takes precedence over the existing specification. " +
        "<strong>Analyze baseline</strong> fills only fields intake.md left empty. Things the specification never covered go in the Baseline coverage panel; changes since it go in Source material.";
    }
  }

  // The bar on the specification view.
  function renderDoc(visible) {
    const bar = $("wsDocBar"), w = APP.state().workspace;
    if (!bar) return;
    const done = APP.finished();
    if (!w) {
      bar.hidden = !visible;
      if (bar.hidden) return;
      bar.innerHTML = '<span><strong>Workspace:</strong> this specification isn\'t in a workspace.</span> <button class="btn" type="button" id="wsSaveToBtn"' + (done ? "" : " disabled") + ">Save to a workspace…</button>" +
        (done ? "" : '<span class="hint" style="margin:0"> Available when Validation is approved.</span>');
      $("wsSaveToBtn").onclick = () => toScreen(true);
      return;
    }
    bar.hidden = !visible;
    if (bar.hidden) return;
    bar.innerHTML = '<span><strong>Workspace:</strong> ' + esc(w.folder) + " · " + esc(w.name) + (w.savedVersion ? " · saved as v" + esc(w.savedVersion) : "") + "</span> " +
      '<button class="btn" type="button" id="wsSaveBtn"' + (done ? "" : " disabled") + ">Save to workspace</button>" +
      (done ? "" : '<span class="hint" style="margin:0"> Saved automatically when Validation is approved.</span>') +
      (ui.doc ? '<div class="ws-docmsg">' + ui.doc + "</div>" : "") + '<div class="ws-docacts"></div>';
    $("wsSaveBtn").onclick = () => save();
    const acts = bar.querySelector(".ws-docacts");
    (ui.docActions || []).forEach(([label, fn]) => { const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.textContent = label; b.onclick = fn; acts.appendChild(b); });
  }

  // ---------- Hooks from app.js ----------
  // A file attached to a reply (Requested changes or Your answers) is saved to the folder's input/, so colleagues
  // see what the specification drew on. Never overwrites: a name that's taken gets the date added.
  async function saveInput(file) {
    const w = APP.state().workspace;
    if (!w || !ws || ws.name !== w.name) return null;
    const dir = w.folder + "/input/";
    let name = file.name;
    if (ws.files[dir + name]) { const m = name.match(/^(.*?)(\.[^.]*)?$/); name = m[1] + " (" + new Date().toISOString().slice(0, 10) + (ws.files[dir + m[1] + " (" + new Date().toISOString().slice(0, 10) + ")" + (m[2] || "")] ? " " + Date.now().toString(36) : "") + ")" + (m[2] || ""); }
    if (live(ws)) {
      const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => rej(r.error); r.readAsDataURL(file); });
      const r = await HOST.write(dir + name, b64, false, true);
      ws.files[dir + name] = { id: r.id, modified: r.modified, by: r.by || me(), blob: file };
    } else {
      ws.files[dir + name] = { blob: file, modified: new Date().toISOString(), by: me() };
      if (ws.kind === "zip") ws.pending = Array.from(new Set(ws.pending.concat([dir + name])));
    }
    await persist();
    return { name };
  }

  window.SPEC_WS = {
    saveInput,
    onFinished() { if (APP.state().workspace) save(); },
    renderDoc(visible) { renderDoc(visible); fromLines(); formFromIntake(); srcLines(); },
    test: { files: () => Object.keys(ws ? ws.files : {}), async touch(p) { ws.files[p].modified = new Date(Date.now() + 60000).toISOString(); await persist(); } },   // tests only
    nextVersion: (specText, v) => (unfinished(specText) ? nextMinor(v) : nextMajor(v)),   // for tests
  };
  // Source material changes on its own (documents read, a build finishing): keep its workspace lines current.
  let srcTimer = null;
  const srcWatch = new MutationObserver(() => { clearTimeout(srcTimer); srcTimer = setTimeout(srcLines, 150); });
  ["srcDocList", "srcReview", "srcAppsTbl"].forEach((id) => { if ($(id)) srcWatch.observe($(id), { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] }); });
  Object.values(SECTIONS).forEach((id) => { const el = $(id); if (el) el.addEventListener("change", () => { [600, 2000, 5000].forEach((ms) => setTimeout(fromLines, ms)); }); });
  $("wsChooserBtn").onclick = () => { wsOnly(true); render(); window.scrollTo(0, 0); };
  // Choosing a type on the chooser ends workspace-only mode.
  document.querySelectorAll("#typeChooser [data-type]").forEach((b) => b.addEventListener("click", () => { if (isOnly()) { wsOnly(false); render(); } }));
  $("typeChangeBtn").addEventListener("click", () => { if (isOnly()) wsOnly(false); });

  // ---------- Start: restore the open workspace, and finish a load that switched the type ----------
  (async function start() {
    ws = (await kvGet("ws")) || null;
    const sess = ls.get(SESSION_KEY), ref = ls.get(REF_KEY);
    if (HOST && ref && ref.url) {   // a folder or SharePoint: list it again (file contents are fetched when used)
      const cached = live(ws) ? ws : null;
      ws = null;
      try { ws = await reopen(ref, true); } catch (e) { ws = cached && cached.kind !== "folder" ? cached : null; ui.msg = ws ? "" : "The workspace wasn't reopened: <strong>" + esc(e.message || e) + "</strong>"; }
    } else if (live(ws)) ws = null;   // no extension here: a live workspace can't be used
    if (ls.get(ONLY_KEY) && !(sess && sess.pending)) wsOnly(true);
    const w0 = APP.state().workspace, ai0 = w0 && w0.used && w0.used.appinfo;
    if (ws && ai0 && ws.name === w0.name && ws.files[ai0.path] && !APP.appinfo() && !(sess && sess.pending)) {
      try { await APP.loadAppinfo(await fileOf(ai0.path)); } catch (e) { /* the line says to reload */ }
    }
    await render();
    if (sess && sess.pending) {
      ls.set(SESSION_KEY, null);
      if (!ws) { ui.msg = "The workspace closed when the page switched to " + esc(TYPE_NAME[sess.pending.type] || "the other type") + ". Open it again and load <strong>" + esc(sess.pending.folder) + "</strong>."; render(); }
      else if (sess.pending.type === APP.type) await loadFolder(sess.pending.folder, sess.pending.type, true);
    }
  })();
})();
