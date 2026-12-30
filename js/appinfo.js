/* AppInfo spreadsheet: reads the architect's AppInfo export in the browser and gives the model a lookup tool
 * for official application IDs. Nothing is uploaded: the file stays in memory for this session only, and the
 * model receives only the rows a lookup returns.
 *
 * Reading: .xlsx files are read with JSZip (already used for PowerPoint), taking only the sheet named "AppInfo"
 * and only the columns used, so no spreadsheet library is added. .csv files are read directly. Four columns are
 * required (the IDs and the name); the application attributes (owner, lifecycle, build type, platform / hosting,
 * TIME, data classification, RPO, RTO, champion) are read when present.
 *
 * Lookup: searches distributed_id, mainframe_id and Dist (MF) ID (exact, case-insensitive) and application_name
 * (exact name first, else every search word starting a word of the name). The App ID is mainframe_id or
 * Dist (MF) ID, whichever has a value; Dist (MF) ID when both have values and they differ. A row with neither
 * has no official application ID.
 */
(function () {
  "use strict";

  const SHEET = "appinfo";
  const COLUMNS = [
    ["distributed_id", "distributed_id"],
    ["mainframe_id", "mainframe_id"],
    ["dist_mf_id", "Dist (MF) ID"],
    ["application_name", "application_name"],
  ];
  // Optional columns: the application attributes, taken from the row the App ID came from (the skill's rule).
  const ATTR_COLUMNS = [
    ["tech_mgr", "tech_mgr"], ["lifecycle", "lifecycle"], ["software_type", "software_type"],
    ["deploy_cur_src_bam", "deploy_cur_src_bam"], ["deploy_cur_mapped", "deploy_cur_mapped"],
    ["time_disposition", "time_disposition"], ["data_classification", "data_classification"],
    ["trtc_rpo", "TRPC(RPO)"], ["trtc_rto", "TRTC(RTO)"], ["champion", "champion"],
  ];
  const ALL = COLUMNS.concat(ATTR_COLUMNS);
  const key = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const COL_KEYS = { distributedid: "distributed_id", mainframeid: "mainframe_id", distmfid: "dist_mf_id", applicationname: "application_name" };
  ATTR_COLUMNS.forEach(([f, label]) => { COL_KEYS[key(label)] = f; });
  COL_KEYS[key("TRTC(RPO)")] = "trtc_rpo";   // the column name this page used before; still read
  const MAX_RESULTS = 10;

  let data = null;   // { name, sheet, otherSheets, rows: [{distributed_id, mainframe_id, dist_mf_id, application_name}], extraColumns }

  function loadJszip() {
    if (window.JSZip) return Promise.resolve();
    const m = document.querySelector('meta[name="l3-lib-jszip"]');
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = m.getAttribute("content");
      s.onload = () => (window.JSZip ? res() : rej(new Error("Could not start JSZip.")));
      s.onerror = () => rej(new Error("Could not load the library needed to read this file. Check your connection and try again."));
      document.head.appendChild(s);
    });
  }
  const unxml = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&amp;/g, "&");
  const clean = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();

  // Header row -> which column letter (xlsx) or index (csv) holds each needed field.
  function mapHeaders(headers) {
    const map = {}, extra = [];
    Object.entries(headers).forEach(([col, name]) => {
      const f = COL_KEYS[key(name)];
      if (f && !map[f]) map[f] = col; else if (clean(name)) extra.push(clean(name));
    });
    const missing = COLUMNS.filter(([f]) => !map[f]).map(([, label]) => label);
    const attrs = ATTR_COLUMNS.filter(([f]) => map[f]).map(([, label]) => label);
    return { map, missing, extra, attrs };
  }

  async function readXlsx(file) {
    await loadJszip();
    let zip;
    try { zip = await window.JSZip.loadAsync(await file.arrayBuffer()); } catch (e) { throw new Error("This isn't a readable Excel (.xlsx) file."); }
    const wb = zip.file("xl/workbook.xml");
    if (!wb) throw new Error("This isn't a readable Excel (.xlsx) file.");
    const wbXml = await wb.async("string");
    const relsXml = zip.file("xl/_rels/workbook.xml.rels") ? await zip.file("xl/_rels/workbook.xml.rels").async("string") : "";
    const rels = {};
    for (const m of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
      const id = (m[0].match(/\bId="([^"]+)"/) || [])[1], t = (m[0].match(/\bTarget="([^"]+)"/) || [])[1];
      if (id && t) rels[id] = t.startsWith("/") ? t.slice(1) : "xl/" + t.replace(/^\.\//, "");
    }
    const sheets = [...wbXml.matchAll(/<(?:\w+:)?sheet\b[^>]*>/g)].map((m) => ({
      name: unxml((m[0].match(/\bname="([^"]*)"/) || [])[1] || ""),
      rid: (m[0].match(/\br:id="([^"]+)"/) || m[0].match(/\b\w+:id="([^"]+)"/) || [])[1],
    }));
    const sheet = sheets.find((s) => key(s.name) === SHEET);
    if (!sheet) throw new Error("It has no sheet named \"AppInfo\" (its sheets are: " + (sheets.map((s) => s.name).join(", ") || "none") + "). Upload the AppInfo export, or rename the sheet.");
    const part = zip.file(rels[sheet.rid] || "");
    if (!part) throw new Error("The AppInfo sheet could not be found inside the file.");
    // Shared strings: the text of string cells.
    const shared = [];
    const ss = zip.file("xl/sharedStrings.xml");
    if (ss) for (const m of (await ss.async("string")).matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      shared.push(unxml([...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")));
    }
    const xml = await part.async("string");
    const cellValue = (attrs, inner) => {
      const t = (attrs.match(/\bt="([^"]+)"/) || [])[1] || "n";
      if (t === "inlineStr") return unxml([...(inner || "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(""));
      const v = ((inner || "").match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      if (v === undefined) return "";
      return t === "s" ? (shared[+v] || "") : unxml(v);
    };
    // Read row by row; keep only the header row and the columns used.
    let header = null, cols = null, letters = null;
    const rows = [];
    for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = {};
      for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = (cm[1].match(/\br="([A-Z]+)\d+"/) || [])[1];
        if (!ref) continue;
        if (header && !letters.has(ref)) continue;
        cells[ref] = cellValue(cm[1], cm[2]);
      }
      if (!header) {
        if (!Object.values(cells).some((v) => clean(v))) continue;   // skip blank rows above the header
        header = cells; cols = mapHeaders(header);
        if (cols.missing.length) throw new Error("The AppInfo sheet has no " + cols.missing.join(", ") + " column" + (cols.missing.length > 1 ? "s" : "") + " in its header row.");
        letters = new Set(Object.values(cols.map));
        continue;
      }
      const r = {};
      ALL.forEach(([f]) => { r[f] = cols.map[f] ? clean(cells[cols.map[f]]) : ""; });
      if (COLUMNS.some(([f]) => r[f])) rows.push(r);
    }
    if (!header) throw new Error("The AppInfo sheet is empty.");
    return { sheet: sheet.name, otherSheets: sheets.filter((s) => s !== sheet).map((s) => s.name), rows, extraColumns: cols.extra.length, attrColumns: cols.attrs };
  }

  function parseCsv(text) {
    const out = []; let row = [], field = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; } else field += c; }
      else if (c === '"') q = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(field); out.push(row); row = []; field = ""; }
      else field += c;
    }
    if (field || row.length) { row.push(field); out.push(row); }
    return out;
  }
  async function readCsv(file) {
    const lines = parseCsv((await file.text()).replace(/^﻿/, ""));
    const hi = lines.findIndex((r) => r.some((v) => clean(v)));
    if (hi < 0) throw new Error("The file is empty.");
    const headers = {}; lines[hi].forEach((v, k) => { headers[k] = v; });
    const cols = mapHeaders(headers);
    if (cols.missing.length) throw new Error("It has no " + cols.missing.join(", ") + " column" + (cols.missing.length > 1 ? "s" : "") + " in its header row.");
    const rows = lines.slice(hi + 1).map((l) => { const r = {}; ALL.forEach(([f]) => { r[f] = cols.map[f] != null ? clean(l[cols.map[f]]) : ""; }); return r; })
      .filter((r) => COLUMNS.some(([f]) => r[f]));
    return { sheet: "", otherSheets: [], rows, extraColumns: cols.extra.length, attrColumns: cols.attrs };
  }

  async function load(file) {
    const ext = ((file.name.match(/\.([a-z0-9]+)$/i) || [])[1] || "").toLowerCase();
    if (ext === "xls") throw new Error("Older .xls files can't be read. Open it in Excel and save it as .xlsx, then upload it again.");
    const r = ext === "csv" ? await readCsv(file) : await readXlsx(file);
    if (!r.rows.length) throw new Error("The AppInfo sheet has a header row but no applications.");
    data = Object.assign({ name: file.name }, r);
    return info();
  }
  function clear() { data = null; }
  function info() { return data ? { name: data.name, sheet: data.sheet, otherSheets: data.otherSheets, rows: data.rows.length, extraColumns: data.extraColumns, attrColumns: data.attrColumns || [] } : null; }

  // The application attributes from one row, with the inventory's names. A blank cell is null (the skill then uses
  // the architect's input, or asks). Platform / Hosting joins the two deployment columns with a comma.
  function attributes(r) {
    const v = (f) => r[f] || null;
    const plat = [r.deploy_cur_src_bam, r.deploy_cur_mapped].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(", ");
    return { owner: v("tech_mgr"), lifecycle_status: v("lifecycle"), build_type: v("software_type"), platform_hosting: plat || null,
      time_disposition: v("time_disposition"), data_classification: v("data_classification"), rpo: v("trtc_rpo"), rto: v("trtc_rto"), champion_app: v("champion") };
  }

  // The App ID rule for one row.
  function resolve(r) {
    const mf = r.mainframe_id, dm = r.dist_mf_id;
    if (mf && dm && mf !== dm) return { app_id: dm, app_id_from: "Dist (MF) ID", note: "mainframe_id " + mf + " differs from Dist (MF) ID; Dist (MF) ID is used" };
    if (dm) return { app_id: dm, app_id_from: mf ? "Dist (MF) ID (same as mainframe_id)" : "Dist (MF) ID" };
    if (mf) return { app_id: mf, app_id_from: "mainframe_id" };
    return { app_id: null, app_id_from: null, note: "no mainframe_id or Dist (MF) ID: this application has no official application ID, so ask the architect for it" };
  }
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  function lookup(query) {
    if (!data) return { error: "No AppInfo spreadsheet is loaded in this session." };
    const q = clean(query);
    if (!q) return { error: "Give an application ID or name to search for." };
    const nq = norm(q), kq = key(q);
    let hits = [], matchedOn = "";
    // 1. Exact ID match in any of the three ID columns.
    for (const [f, label] of COLUMNS.slice(0, 3)) {
      const found = data.rows.filter((r) => r[f] && key(r[f]) === kq);
      if (found.length) { hits = hits.concat(found.map((r) => ({ r, on: label }))); }
    }
    hits = hits.filter((h, i) => hits.findIndex((x) => x.r === h.r) === i);
    // 2. Name match: exact name, else every query word starts a word of the name.
    if (!hits.length) {
      let found = data.rows.filter((r) => norm(r.application_name) === nq);
      if (!found.length) {
        const words = nq.split(" ").filter(Boolean);
        found = data.rows.filter((r) => { const nw = norm(r.application_name).split(" "); return words.every((w) => nw.some((x) => x.startsWith(w))); });
      }
      hits = found.map((r) => ({ r, on: "application_name" }));
      matchedOn = "application_name";
    }
    const total = hits.length;
    return {
      query: q, total_matches: total,
      instruction: total === 0 ? "Not found in AppInfo." : total > 1 ? "Several rows match: ask the architect which one is meant; never pick one." : "One row matches.",
      matches: hits.slice(0, MAX_RESULTS).map(({ r, on }) => {
        const id = resolve(r);
        return Object.assign({ matched_on: on || matchedOn, application_name: r.application_name, distributed_id: r.distributed_id || null, mainframe_id: r.mainframe_id || null, dist_mf_id: r.dist_mf_id || null }, id,
          // Only with an official ID is AppInfo the application's source, so only then are its attributes used.
          id.app_id ? { attributes: attributes(r), attributes_note: "Use these as the application's Owner, Lifecycle status, Build type, Platform / Hosting, TIME disposition, Data classification, RPO, RTO and Champion app. A null value is blank in AppInfo: use the architect's input, or ask." } : {});
      }),
      more_not_shown: Math.max(0, total - MAX_RESULTS),
    };
  }

  // The tool the model can call while generating.
  function tool(onUse) {
    return {
      name: "appinfo_lookup",
      label: "AppInfo lookup",
      description: "Look up an application in the architect's AppInfo spreadsheet to find its official application ID and its attributes. Searches distributed_id, mainframe_id and Dist (MF) ID (exact) and application_name (by name). Returns matching rows with app_id already chosen by the organisation's rule (mainframe_id or Dist (MF) ID; Dist (MF) ID when they differ; none means the application has no official ID). When a row has an app_id, it also returns the application's attributes from that row (owner from tech_mgr, lifecycle status, build type from software_type, platform / hosting from deploy_cur_src_bam and deploy_cur_mapped, TIME disposition, data classification, RPO from TRPC(RPO), RTO from TRTC(RTO), champion app); null means blank in AppInfo. Call it once per application, by name or by any ID you have.",
      inputSchema: { type: "object", properties: { query: { type: "string", description: "Application name, distributed_id, mainframe_id or Dist (MF) ID" } }, required: ["query"] },
      execute: async (input) => { const r = lookup(input && input.query); if (onUse) onUse(input && input.query, r); return r; },
    };
  }

  window.L3_APPINFO = { load, clear, info, lookup, tool, resolve, attributes };
})();
