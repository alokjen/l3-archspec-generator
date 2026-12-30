/* Source material and product knowledge: build it from the architect's own documents.
 * - Reads decks (.pptx), Word (.docx), PDFs, Markdown, Confluence exports (.html, .doc) and
 *   application spreadsheets (.xlsx, .csv) in the browser.
 * - One model call per document lists what it states, by topic, with where it says it.
 *   One more call finds conflicts between documents, what's missing and (when updating) what changed.
 * - The architect reviews, edits and adds it to the Source material box. Nothing is added that
 *   isn't in a document, and conflicts are never resolved silently.
 * Exposes window.L3_SOURCES.create(api); app.js supplies the api.
 */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clean = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();

  // Topics: the headings of the built material, of the outline and of the Markdown template (same order).
  const TOPICS = (window.SPEC_TYPE || {}).topics;
  const TOPIC = Object.fromEntries(TOPICS.map((t) => [t.id, t]));
  const BUILT_END = "<!-- End of built material. Your own notes go below. -->";
  const BUILT_RE = /<!-- (?:Built from your documents|Changes since the existing specification)[\s\S]*?<!-- End of built material[^>]*-->\n*/;
  const NOTES_H = "## Added by the architect";
  const MAX_CHUNK = 60000;       // characters of document text per extraction call
  const MAX_IMAGES = 6;          // pictures sent with one document's extraction call

  // ---------- File reading ----------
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
  const cellMd = (v) => clean(v).replace(/\|/g, "/");
  function mdTable(rows) {
    rows = rows.filter((r) => r.some((c) => clean(c)));
    if (!rows.length) return "";
    const n = Math.max(...rows.map((r) => r.length));
    const pad = (r) => Array.from({ length: n }, (_, k) => cellMd(r[k]));
    return ["| " + pad(rows[0]).join(" | ") + " |", "|" + " --- |".repeat(n)].concat(rows.slice(1).map((r) => "| " + pad(r).join(" | ") + " |")).join("\n");
  }

  // Word (.docx): headings, paragraphs, lists and tables, plus up to MAX_IMAGES pictures.
  async function readDocx(file) {
    await loadJszip();
    let zip;
    try { zip = await window.JSZip.loadAsync(await file.arrayBuffer()); } catch (e) { throw new Error("This isn't a readable Word (.docx) file."); }
    const part = zip.file("word/document.xml");
    if (!part) throw new Error("This isn't a readable Word (.docx) file.");
    const doc = new DOMParser().parseFromString(await part.async("string"), "application/xml");
    const kids = (el, name) => Array.from(el.childNodes).filter((n) => n.nodeType === 1 && n.localName === name);
    const desc = (el, name) => Array.from(el.getElementsByTagNameNS("*", name));
    const paraText = (p) => {
      let t = "";
      desc(p, "r").forEach((r) => Array.from(r.childNodes).forEach((n) => {
        if (n.localName === "t") t += n.textContent; else if (n.localName === "tab") t += " "; else if (n.localName === "br") t += " ";
      }));
      return t.replace(/\s+/g, " ").trim();
    };
    const out = [];
    const body = desc(doc, "body")[0];
    let pictures = 0;
    const walk = (el) => Array.from(el.childNodes).forEach((n) => {
      if (n.nodeType !== 1) return;
      if (n.localName === "p") {
        const pPr = kids(n, "pPr")[0];
        const style = pPr && kids(pPr, "pStyle")[0] ? kids(pPr, "pStyle")[0].getAttribute("w:val") || "" : "";
        const list = pPr && kids(pPr, "numPr").length;
        if (desc(n, "drawing").length || desc(n, "pict").length) pictures++;
        const t = paraText(n);
        if (!t) return;
        const h = style.match(/^(?:Heading|heading)\s?(\d)$/) || (/^Title$/i.test(style) ? [0, "1"] : null);
        out.push(h ? "#".repeat(Math.min(+h[1] + 1, 6)) + " " + t : list ? "- " + t : t);
      } else if (n.localName === "tbl") {
        const rows = kids(n, "tr").map((tr) => kids(tr, "tc").map((tc) => desc(tc, "p").map(paraText).filter(Boolean).join(" ")));
        const md = mdTable(rows);
        if (md) out.push(md);
      } else if (n.localName === "sdt") {
        const c = kids(n, "sdtContent")[0]; if (c) walk(c);
      }
    });
    if (body) walk(body);
    const images = [];
    const media = Object.keys(zip.files).filter((p) => /^word\/media\/.+\.(png|jpe?g)$/i.test(p)).slice(0, MAX_IMAGES);
    for (const p of media) {
      const blob = new Blob([await zip.file(p).async("uint8array")], { type: /png$/i.test(p) ? "image/png" : "image/jpeg" });
      images.push({ blob, where: "picture " + (images.length + 1) });
    }
    const text = out.join("\n\n");
    if (!text.trim()) throw new Error("No text was found in it.");
    return { kind: "Word document", text, images, note: pictures > images.length ? (pictures - images.length) + " other pictures not read" : "" };
  }

  // HTML, including Confluence "Export to Word" (.doc), which is HTML or MHTML.
  function decodeQuotedPrintable(s) {
    const bytes = [];
    s = s.replace(/=\r?\n/g, "");
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "=" && /^[0-9A-F]{2}$/i.test(s.substr(i + 1, 2))) { bytes.push(parseInt(s.substr(i + 1, 2), 16)); i += 2; }
      else { const c = s.charCodeAt(i); if (c < 128) bytes.push(c); else new TextEncoder().encode(s[i]).forEach((b) => bytes.push(b)); }
    }
    return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
  }
  function htmlFromMhtml(raw) {
    const boundary = (raw.match(/boundary="?([^"\r\n;]+)"?/i) || [])[1];
    if (!boundary) return raw;
    for (const part of raw.split("--" + boundary)) {
      if (!/Content-Type:\s*text\/html/i.test(part)) continue;
      const i = part.search(/\r?\n\r?\n/);
      const head = part.slice(0, i), body = part.slice(i).trim();
      return /quoted-printable/i.test(head) ? decodeQuotedPrintable(body) : body;
    }
    return raw;
  }
  function htmlToMarkdown(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("script,style,noscript,head,nav,footer").forEach((n) => n.remove());
    const out = [];
    const inline = (el) => clean(el.textContent);
    const walk = (el) => Array.from(el.children).forEach((n) => {
      const tag = n.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) { const t = inline(n); if (t) out.push("#".repeat(Math.min(+tag[1] + 1, 6)) + " " + t); }
      else if (tag === "p" || tag === "blockquote") { if (n.querySelector("table")) walk(n); else { const t = inline(n); if (t) out.push(t); } }
      else if (tag === "ul" || tag === "ol") { const items = Array.from(n.children).filter((li) => li.tagName === "LI").map((li) => "- " + inline(li)).filter((l) => l.length > 2); if (items.length) out.push(items.join("\n")); }
      else if (tag === "table") {
        const rows = Array.from(n.querySelectorAll("tr")).map((tr) => Array.from(tr.children).filter((c) => /^(TD|TH)$/.test(c.tagName)).map((c) => inline(c)));
        const md = mdTable(rows); if (md) out.push(md);
      } else if (tag === "pre") { const t = n.textContent.trim(); if (t) out.push("```\n" + t + "\n```"); }
      else if (tag === "img") { /* pictures in exported pages are not read */ }
      else if (n.children.length) walk(n);
      else { const t = inline(n); if (t) out.push(t); }
    });
    walk(doc.body || doc.documentElement);
    return { text: out.join("\n\n"), title: clean((doc.querySelector("title") || {}).textContent || ""), pictures: doc.querySelectorAll("img").length };
  }
  async function readHtml(file) {
    const raw = await file.text();
    if (/\.doc$/i.test(file.name) && !/<html|MIME-Version/i.test(raw.slice(0, 4000))) {
      throw new Error("Older binary .doc files can't be read. Open it in Word and save it as .docx, or export the Confluence page again as Word or HTML.");
    }
    const r = htmlToMarkdown(/MIME-Version/i.test(raw.slice(0, 2000)) ? htmlFromMhtml(raw) : raw);
    if (!r.text.trim()) throw new Error("No text was found in it.");
    return { kind: /\.doc$/i.test(file.name) ? "Word export (HTML)" : "web page (HTML)", text: (r.title ? "# " + r.title + "\n\n" : "") + r.text, images: [], note: r.pictures ? r.pictures + " pictures not read" : "" };
  }

  // Spreadsheets: rows of cells from the first sheet that has a header row with an application name column.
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
    return out.filter((r) => r.some((v) => clean(v)));
  }
  async function readXlsxSheets(file) {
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
    const shared = [];
    const ss = zip.file("xl/sharedStrings.xml");
    if (ss) for (const m of (await ss.async("string")).matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(unxml([...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")));
    const colNum = (letters) => letters.split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
    const sheets = [];
    for (const m of wbXml.matchAll(/<(?:\w+:)?sheet\b[^>]*>/g)) {
      const name = unxml((m[0].match(/\bname="([^"]*)"/) || [])[1] || "");
      const rid = (m[0].match(/\br:id="([^"]+)"/) || m[0].match(/\b\w+:id="([^"]+)"/) || [])[1];
      const part = zip.file(rels[rid] || "");
      if (!part) continue;
      const xml = await part.async("string");
      const rows = [];
      for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
        const row = [];
        for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const ref = (cm[1].match(/\br="([A-Z]+)\d+"/) || [])[1];
          if (!ref) continue;
          const t = (cm[1].match(/\bt="([^"]+)"/) || [])[1] || "n", inner = cm[2] || "";
          let v = "";
          if (t === "inlineStr") v = unxml([...inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(""));
          else { const raw = (inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1]; if (raw !== undefined) v = t === "s" ? (shared[+raw] || "") : unxml(raw); }
          row[colNum(ref)] = v;
          if (rows.length > 5000) break;
        }
        if (row.some((v) => clean(v))) rows.push(Array.from(row, (v) => v || ""));
      }
      sheets.push({ name, rows });
    }
    return sheets;
  }

  // Application columns, matched by header in any order.
  const COLS = [
    ["name", /^(app(lication)?|application name|app name|name|system( name)?|application_name)$/i, "Application"],
    ["id", /^(app(lication)?[ _-]?id|id|apm id|mainframe_id|dist \(mf\) id)$/i, "App ID"],
    ["owner", /owner|manager|contact|responsible/i, "Owner"],
    ["platform", /platform|hosting|technology|infrastructure|hosted/i, "Platform / hosting"],
    ["lifecycle", /lifecycle|status|stage/i, "Lifecycle"],
  ];
  function matchHeader(hdr) {
    const idx = {}, used = [], extra = [];
    hdr.forEach((h, i) => {
      const t = clean(h);
      const c = COLS.find(([k, re]) => !(k in idx) && re.test(t));
      if (c) { idx[c[0]] = i; used.push(t + " → " + c[2]); } else if (t) extra.push([i, t]);
    });
    return "name" in idx ? { idx, used, extra } : null;
  }
  // Rows (first row may be a header) -> application rows and a note on how columns were matched.
  function rowsToApps(rows, source) {
    rows = rows.filter((r) => r.some((v) => clean(v)));
    if (!rows.length) return { apps: [], note: "" };
    let m = matchHeader(rows[0]), note;
    if (m) {
      rows = rows.slice(1);
      note = "Columns matched by header: " + m.used.join(", ") + "." + (m.extra.length ? " Other columns kept as details: " + m.extra.map((e) => e[1]).join(", ") + "." : "");
    } else {
      m = { idx: { name: 0, owner: 1, platform: 2, lifecycle: 3 }, extra: [] };
      note = "No header row found, so the columns were read in order: Application, Owner, Platform / hosting, Lifecycle. Add a header row to match columns in any order.";
    }
    const apps = rows.map((r) => {
      const get = (k) => (m.idx[k] === undefined ? "" : clean(r[m.idx[k]]));
      const extra = {};
      m.extra.forEach(([i, h]) => { if (clean(r[i])) extra[h] = clean(r[i]); });
      return { name: get("name"), givenId: get("id"), owner: get("owner"), platform: get("platform"), lifecycle: get("lifecycle"), extra, source };
    }).filter((a) => a.name);
    return { apps, note: source + ": " + note };
  }
  // One pasted line: tab-separated (Excel) or comma-separated with "quoted, values".
  function splitPasted(text) {
    const lines = text.replace(/\r\n?/g, "\n").split("\n").filter((l) => l.trim());
    if (lines.some((l) => l.includes("\t"))) return lines.map((l) => l.split("\t"));
    return parseCsv(lines.join("\n"));
  }

  // ---------- The module ----------
  function create(api) {
    const S = () => {
      const st = api.state();
      st.src = st.src || { docs: [], apps: [], colNote: "", review: null, ui: {}, added: false, dirty: false };
      return st.src;
    };
    const mem = { files: {}, busy: false };   // document text and pictures, by document id (not saved)
    const isUpdate = () => api.isUpdate();
    const save = () => api.save();
    const markDirty = () => { const s = S(); if (s.added) s.dirty = true; };

    // ----- Documents -----
    const MAX_APPS = 500;
    const APPINFO_MSG = "This looks like the AppInfo export. Upload it under \"AppInfo spreadsheet\" at the top of the form: it's used to look up application IDs, not as this " + window.SPEC_TYPE.name + "'s application list.";
    function checkAppList(rows, sheetName) {
      const hdr = (rows[0] || []).map((h) => clean(h).toLowerCase().replace(/[^a-z0-9]+/g, ""));
      if (/^appinfo$/i.test(sheetName || "") || hdr.includes("distributedid") || hdr.includes("distmfid")) throw new Error(APPINFO_MSG);
      if (rows.length - 1 > MAX_APPS) throw new Error("It lists " + (rows.length - 1).toLocaleString() + " applications. Upload only this " + window.SPEC_TYPE.name + "'s applications (up to " + MAX_APPS + ").");
    }
    // A picture attached in the reply box (a diagram, a whiteboard photo, a screenshot of a table). It is scaled
    // down and re-encoded until it fits PICTURE_MAX, so the extraction request stays well within the request limit.
    const PICTURE_MAX = 150 * 1024, PICTURE_FILE_MAX = 20 * 1024 * 1024;
    async function readPicture(file) {
      if (file.size > PICTURE_FILE_MAX) throw new Error(file.name + " is too large to attach (" + Math.round(file.size / 1048576) + " MB). Attach a picture under 20 MB, or a cropped screenshot of the part that matters.");
      let bmp;
      try { bmp = await createImageBitmap(file); } catch (e) { throw new Error(file.name + " can't be read as a picture."); }
      if (Math.max(bmp.width, bmp.height) < 160) throw new Error(file.name + " is too small to read (" + bmp.width + " × " + bmp.height + " pixels).");
      let blob = file.size <= PICTURE_MAX && Math.max(bmp.width, bmp.height) <= 1600 ? file : null;
      for (const [side, q] of [[1600, 0.85], [1600, 0.7], [1280, 0.7], [1024, 0.65], [800, 0.6]]) {
        if (blob) break;
        const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
        const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
        const b = await new Promise((res) => c.toBlob(res, "image/jpeg", q));
        if (b && b.size <= PICTURE_MAX) blob = b;
      }
      if (!blob) throw new Error(file.name + " is too detailed to send even after scaling it down. Crop it to the part that matters and attach it again.");
      return { kind: "picture", text: "[IMAGE IMG-1 " + file.name + "]", images: [{ blob, where: file.name, alt: "" }], picture: true };
    }
    async function readFile(file) {
      const ext = ((file.name.match(/\.([a-z0-9]+)$/i) || [])[1] || "").toLowerCase();
      if (ext === "xlsx" || ext === "xlsm") {
        const sheets = await readXlsxSheets(file);
        if (sheets.some((s) => /^appinfo$/i.test(s.name))) throw new Error(APPINFO_MSG);
        const hit = sheets.find((s) => s.rows.length && matchHeader(s.rows[0]));
        if (hit) { checkAppList(hit.rows, hit.name); return { apps: rowsToApps(hit.rows, file.name + (sheets.length > 1 ? " · " + hit.name : "")) }; }
        const text = sheets.filter((s) => s.rows.length).map((s) => "## Sheet: " + s.name + "\n\n" + mdTable(s.rows.slice(0, 400))).join("\n\n");
        if (!text.trim()) throw new Error("The workbook is empty.");
        return { kind: "spreadsheet", text, images: [], note: "no application list found, so its sheets were read as tables" };
      }
      if (ext === "csv") {
        const rows = parseCsv((await file.text()).replace(/^﻿/, ""));
        if (rows.length && matchHeader(rows[0])) { checkAppList(rows); return { apps: rowsToApps(rows, file.name) }; }
        if (!rows.length) throw new Error("The file is empty.");
        return { kind: "spreadsheet (CSV)", text: mdTable(rows.slice(0, 400)), images: [], note: "no application list found, so it was read as a table" };
      }
      if (ext === "xls") throw new Error("Older .xls workbooks can't be read. Save it as .xlsx or .csv and upload it again.");
      if (ext === "docx") return readDocx(file);
      if (ext === "png" || ext === "jpg" || ext === "jpeg") return readPicture(file);   // pictures in the reply box
      if (ext === "doc" || ext === "html" || ext === "htm" || ext === "mht" || ext === "mhtml") return readHtml(file);
      if (["pptx", "ppsx", "potx", "pdf", "md", "markdown", "txt", "ppt", "pps"].includes(ext)) {
        const r = await window.L3_EXTRACT.toText(file);
        const kind = { pptx: "PowerPoint deck", ppsx: "PowerPoint deck", potx: "PowerPoint deck", pdf: "PDF" }[ext] || "Markdown or text";
        return { kind, text: r.text, images: (r.images || []).slice(0, MAX_IMAGES).map((x) => ({ blob: x.blob, where: x.where, alt: x.alt })),
          note: (r.images || []).length > MAX_IMAGES ? ((r.images.length - MAX_IMAGES) + " more pictures not read") : "" };
      }
      throw new Error("This file type can't be read. Upload a deck (.pptx), Word (.docx), PDF, Markdown, Confluence export (.doc or .html), a spreadsheet (.xlsx or .csv) or, in the reply box, a picture (.png or .jpg).");
    }
    async function addFiles(files) {
      const s = S();
      for (const file of files) {
        const id = "D" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const doc = { id, name: file.name, kind: "", chars: 0, note: "", status: "reading" };
        s.docs.push(doc); render();
        try {
          const r = await readFile(file);
          if (r.apps) {
            mergeApps(r.apps.apps); s.colNote = r.apps.note;
            doc.kind = "application list"; doc.status = "apps"; doc.note = r.apps.apps.length + " applications added to the Applications table";
          } else {
            mem.files[id] = { text: r.text, images: r.images || [] };
            doc.kind = r.kind; doc.chars = r.text.length; doc.note = r.note || ""; doc.status = "ready";
          }
        } catch (e) { doc.status = "error"; doc.note = (e && e.message) || String(e); }
        markDirty(); save(); render();
      }
    }

    // ----- Applications -----
    function mergeApps(list) {
      const s = S();
      list.forEach((a) => {
        const ex = s.apps.find((x) => x.name.toLowerCase() === a.name.toLowerCase());
        if (!ex) { s.apps.push(a); return; }
        ["givenId", "owner", "platform", "lifecycle"].forEach((k) => { if (!ex[k] && a[k]) ex[k] = a[k]; });
        ex.extra = Object.assign({}, a.extra, ex.extra);
      });
    }
    // Official ID from AppInfo (looked up by name, then by the ID given), when the spreadsheet is loaded.
    function appId(a) {
      const AI = api.AI;
      if (!AI || !AI.info()) return a.givenId ? { id: a.givenId, how: "given" } : { how: "noappinfo" };
      let r = AI.lookup(a.name);
      if ((!r.total_matches) && a.givenId) r = AI.lookup(a.givenId);
      if (r.error || !r.total_matches) return a.givenId ? { id: a.givenId, how: "given-notfound" } : { how: "notfound" };
      if (r.total_matches > 1) return { how: "several", n: r.total_matches };
      const m = r.matches[0];
      return m.app_id ? { id: m.app_id, how: "appinfo", from: m.app_id_from } : { how: "noofficial" };
    }
    function idCell(a) {
      const r = appId(a);
      if (r.how === "appinfo") return "<strong>" + esc(r.id) + '</strong> <span class="tag tag-app">AppInfo</span>';
      if (r.how === "given") return esc(r.id) + ' <span class="hint" style="display:inline">(from your list)</span>';
      if (r.how === "given-notfound") return esc(r.id) + ' <span class="tag tag-gap">not in AppInfo: confirm</span>';
      if (r.how === "noofficial") return '<span class="tag tag-gap">no official ID: ask</span>';
      if (r.how === "several") return '<span class="tag tag-gap">' + r.n + " AppInfo matches: ask</span>";
      if (r.how === "notfound") return '<span class="tag tag-gap">not in AppInfo: ask</span>';
      return '<span class="hint" style="display:inline">AppInfo not uploaded</span>';
    }
    function idText(a) {
      const r = appId(a);
      return { appinfo: r.id + " (AppInfo)", given: r.id + " (from the architect's list)", "given-notfound": r.id + " (from the architect's list; not in AppInfo)",
        noofficial: "[No official ID in AppInfo: ask the architect]", several: "[Several AppInfo matches: ask the architect]", notfound: "[Not in AppInfo: ask the architect]",
        noappinfo: "[Look up: Knowledge OS, then AppInfo]" }[r.how];
    }
    const details = (a) => Object.entries(a.extra || {}).map(([k, v]) => k + ": " + v).join("; ");
    function appStatusOf(a) {
      const rv = S().review;
      return rv && rv.update && rv.appStatus ? rv.appStatus[a.name.toLowerCase()] || null : null;
    }
    function appTag(st) {
      if (!st) return '<span class="hint" style="display:inline">Build to compare</span>';
      if (st.s === "new") return '<span class="tag tag-new">New</span>';
      if (st.s === "changed") return '<span class="tag tag-chg">Changed</span>' + (st.was ? '<div class="was">' + esc(st.was) + "</div>" : "");
      return '<span class="tag tag-same">Same as baseline</span>';
    }
    function renderApps() {
      const s = S(), upd = isUpdate();
      const tbl = $("srcAppsTbl");
      tbl.hidden = !s.apps.length;
      tbl.querySelector("thead").innerHTML = "<tr><th>Application</th>" + (upd ? "<th>vs baseline</th>" : "") + "<th>App ID</th><th>Owner</th><th>Platform / hosting</th><th>Lifecycle</th><th>Other details</th><th>Source</th><th></th></tr>";
      const cell = (v) => (v ? "<td>" + esc(v) + "</td>" : '<td class="empty">not given</td>');
      tbl.querySelector("tbody").innerHTML = s.apps.map((a, i) => "<tr><td>" + esc(a.name) + "</td>" + (upd ? "<td>" + appTag(appStatusOf(a)) + "</td>" : "") +
        "<td>" + idCell(a) + "</td>" + cell(a.owner) + cell(a.platform) + cell(a.lifecycle) +
        '<td class="det"><div class="clamp" title="' + esc(details(a)) + '">' + esc(details(a)) + '</div></td><td><span class="tag tag-src">' + esc(a.source) + '</span></td><td><button class="linkish" data-del="' + i + '" type="button">Remove</button></td></tr>').join("");
      $("srcColNote").hidden = !s.colNote || !s.apps.length; $("srcColNote").textContent = s.colNote || "";
      const rv = s.review, only = upd && rv && rv.update ? (rv.baseOnly || []) : [];
      $("srcBaseOnly").hidden = !only.length || !s.apps.length;
      $("srcBaseOnly").innerHTML = only.length ? "<strong>In the baseline but not in your list:</strong> " + esc(only.join(", ")) + ". They're kept from the baseline; Phase 4 asks whether they've gone." : "";
    }

    // ----- Building: one extraction call per document, then one consolidation call -----
    function extractPrompt(doc, text, part, parts, hasImages) {
      return [
        "You are reading one document that an enterprise architect uploaded as source material for a " + (window.SPEC_TYPE || {}).specLower + ". List what it states, sorted by topic, so the architect can review it.",
        "Topics (id: title — what the specification needs):",
        TOPICS.map((t) => "- " + t.id + ": " + t.title + " — " + t.need).join("\n"),
        "Rules:",
        "- Use ONLY what this document states. Never infer, complete, correct or add outside knowledge. Keep names, IDs, numbers, dates and targets exactly as written.",
        "- One item per fact or closely related group of facts (for example one PRA with its owner and maturity), under 40 words, in plain prose.",
        "- 'where' is the slide, page, section heading or table it comes from, as precisely as the text allows (for example \"slide 6\", \"§4.2\", \"Integrations table\").",
        "- Content in a [DIAGRAM …] block came from a diagram: say so in 'where' (for example \"slide 8 diagram\"); an unlabelled connection stays unlabelled. [IMAGE …] or [Diagram only …] markers are pictures" + (hasImages ? " sent with this message: use only boxes, arrows and labels you can actually read, and add \", read from a picture: verify\" to 'where'." : " that were not read: ignore them."),
        "- Statements that are only intentions, opinions or open questions in the document are items too, worded as such (for example \"Proposed (not decided): …\").",
        "- Skip document control, tables of contents and boilerplate.",
        "Reply with ONLY a JSON object: {\"items\":[{\"topic\":\"<topic id>\",\"text\":\"<the fact>\",\"where\":\"<where in the document>\"}]}",
        "<document name=\"" + doc.name.replace(/"/g, "") + "\" kind=\"" + doc.kind + "\"" + (parts > 1 ? " part=\"" + part + " of " + parts + "\"" : "") + ">\n" + text + "\n</document>",
      ].join("\n\n");
    }
    function consolidatePrompt(items, upd) {
      const s = S();
      const apps = s.apps.map((a) => "- " + a.name + " | owner: " + (a.owner || "—") + " | platform: " + (a.platform || "—") + " | lifecycle: " + (a.lifecycle || "—") + (details(a) ? " | " + details(a) : "") + " (" + a.source + ")").join("\n");
      const gapAreas = upd ? api.coverageGaps() : [];
      return [
        "You are checking source material that a tool extracted from an enterprise architect's documents, before it is used to write a " + (window.SPEC_TYPE || {}).specLower + " with the skill below. The architect will review your findings.",
        "<skill>\n" + api.skill() + "\n</skill>",
        "Topics and what the specification needs:\n" + TOPICS.map((t) => "- " + t.id + ": " + t.title + " (Phase " + t.phase + ") — " + t.need).join("\n"),
        "Tasks:",
        "1. conflicts: where two items from DIFFERENT documents, or an item and a row of the application list, state different values for the same fact (a number, date, owner, decision). Give each side as an item id, or as list:<application name> for the application list. Never resolve a conflict yourself. At most 10.",
        "2. gaps: the most important facts the skill needs for each topic that NO item states (and the application list does not cover). Phrase each as a short question for the architect, with 'why' saying what was or wasn't found, and the phase that needs it. At most 12, most important first. Do not list a gap for something an item already states.",
        upd ? "3. UPDATE MODE: the architect is updating the existing specification in <baseline_specification>. For EVERY item, compare it with the baseline: s = \"new\" (not in the baseline), \"changed\" (the baseline states something different; put what the baseline says in 'was', starting \"Baseline: \") or \"same\" (the baseline already states it). For each application in the list, do the same by name (key: the application name in lower case). List the baseline's applications that are not in the list in baseline_only. For each gap: if the baseline answers it, set baseline_answer (verbatim or close paraphrase) and baseline_where; if the baseline also lacks it, set coverage_area to the matching area id from this list, when one matches: " + gapAreas.map((a) => a.id + " (" + a.area + ")").join(", ") + "." : "",
        "Reply with ONLY a JSON object:",
        upd
          ? "{\"conflicts\":[{\"topic\":\"<id>\",\"question\":\"<what differs>\",\"a\":\"<item id>\",\"b\":\"<item id>\"}],\"gaps\":[{\"topic\":\"<id>\",\"question\":\"<question>\",\"why\":\"<one line>\",\"phase\":<n>,\"baseline_answer\":\"<or empty>\",\"baseline_where\":\"<or empty>\",\"coverage_area\":\"<area id or empty>\"}],\"status\":{\"<item id>\":{\"s\":\"new|changed|same\",\"was\":\"<for changed>\"}},\"apps\":{\"<application name lower case>\":{\"s\":\"new|changed|same\",\"was\":\"<for changed>\"}},\"baseline_only\":[\"<application name>\"]}"
          : "{\"conflicts\":[{\"topic\":\"<id>\",\"question\":\"<what differs>\",\"a\":\"<item id>\",\"b\":\"<item id>\"}],\"gaps\":[{\"topic\":\"<id>\",\"question\":\"<question>\",\"why\":\"<one line>\",\"phase\":<n>}]}",
        "<items>\n" + items.map((it) => it.id + " [" + it.topic + "] " + it.text + " (" + it.doc + ", " + it.where + ")").join("\n") + "\n</items>",
        "<application_list>\n" + (apps || "(none)") + "\n</application_list>",
        upd ? "<baseline_specification>\n" + api.baselineText() + "\n</baseline_specification>" : "",
      ].filter(Boolean).join("\n\n");
    }
    function chunks(text) {
      if (text.length <= MAX_CHUNK) return [text];
      const out = []; let rest = text;
      while (rest.length > MAX_CHUNK) {
        let cut = rest.lastIndexOf("\n#", MAX_CHUNK); if (cut < MAX_CHUNK / 2) cut = rest.lastIndexOf("\n\n", MAX_CHUNK); if (cut < MAX_CHUNK / 2) cut = MAX_CHUNK;
        out.push(rest.slice(0, cut)); rest = rest.slice(cut);
      }
      out.push(rest); return out;
    }
    // one document attached to a reply. Reads it like Source material: one extraction call per part, pictures
    // included when the page can send them. Returns Markdown lines "- [Topic] fact (where)".
    async function extractDoc(name, kind, text, images) {
      const sample = api.sample(), canImages = await api.imagesSupported(), out = [], parts = chunks(text || "");
      for (let p = 0; p < parts.length; p++) {
        const imgs = canImages && p === 0 ? (images || []).map((x) => x.blob) : [];
        const res = await sample(extractPrompt({ name, kind }, parts[p], p + 1, parts.length, imgs.length > 0), Object.assign({ modelTier: "default", cache: false, hostTools: false }, imgs.length ? { images: imgs } : {}));
        (api.extractJson(res.text || "").items || []).forEach((it) => { if (it && TOPIC[it.topic] && clean(it.text)) out.push("- [" + TOPIC[it.topic].title + "] " + clean(it.text) + " (" + (clean(it.where) || "—") + ")"); });
      }
      return out.join("\n");
    }
    async function build() {
      const s = S();
      if (mem.busy || !api.live()) return;
      const docs = s.docs.filter((d) => d.status === "ready" || d.status === "done");
      const missingText = docs.filter((d) => !mem.files[d.id]);
      if (missingText.length) { status("Upload " + missingText.map((d) => d.name).join(", ") + " again: documents are kept in memory only, and the page was reloaded."); return; }
      mem.busy = true; render();
      const upd = isUpdate();
      try {
        const sample = api.sample();
        const items = [];
        const canImages = await api.imagesSupported();
        for (let k = 0; k < docs.length; k++) {
          const d = docs[k], f = mem.files[d.id], parts = chunks(f.text);
          d.status = "reading"; render();
          for (let p = 0; p < parts.length; p++) {
            status("Reading " + d.name + (parts.length > 1 ? " (part " + (p + 1) + " of " + parts.length + ")" : "") + "… document " + (k + 1) + " of " + docs.length + ", one model call each.");
            const imgs = canImages && p === 0 ? f.images.map((x) => x.blob) : [];
            const res = await sample(extractPrompt(d, parts[p], p + 1, parts.length, imgs.length > 0), Object.assign({ modelTier: "default", cache: false, hostTools: false }, imgs.length ? { images: imgs } : {}));
            const obj = api.extractJson(res.text || "");
            (obj.items || []).forEach((it) => {
              if (!it || !TOPIC[it.topic] || !clean(it.text)) return;
              items.push({ id: "I" + (items.length + 1), topic: it.topic, text: clean(it.text), where: clean(it.where) || "—", doc: d.name });
            });
          }
          d.status = "done"; save(); render();
        }
        status("Checking for conflicts" + (upd ? ", comparing with the existing specification" : "") + " and listing what's missing… one model call.");
        let check = { conflicts: [], gaps: [] };
        if (items.length || s.apps.length) {
          const res = await sample(consolidatePrompt(items, upd), { modelTier: "complex", cache: false, hostTools: false });
          check = api.extractJson(res.text || "");
        }
        const ids = new Set(items.map((i) => i.id));
        const okRef = (x) => ids.has(x) || (/^list:/i.test(x || "") && !!findApp(x));
        const conflicts = (check.conflicts || []).filter((c) => c && okRef(c.a) && okRef(c.b) && c.a !== c.b && (ids.has(c.a) || ids.has(c.b))).slice(0, 10)
          .map((c, n) => { const it = items.find((i) => i.id === c.a || i.id === c.b);
            return { id: "C" + (n + 1), topic: TOPIC[c.topic] ? c.topic : it.topic, question: clean(c.question), a: c.a, b: c.b }; });
        const gaps = (check.gaps || []).filter((g) => g && clean(g.question)).slice(0, 12).map((g, n) => ({
          id: "G" + (n + 1), topic: TOPIC[g.topic] ? g.topic : "context", question: clean(g.question), why: clean(g.why), phase: +g.phase || (TOPIC[g.topic] || {}).phase || 0,
          baseAnswer: upd ? clean(g.baseline_answer) : "", baseWhere: upd ? clean(g.baseline_where) : "", covArea: upd ? clean(g.coverage_area) : "" }));
        const st = {};
        if (upd) Object.entries(check.status || {}).forEach(([k, v]) => { if (ids.has(k) && v && /^(new|changed|same)$/.test(v.s)) st[k] = { s: v.s, was: clean(v.was) }; });
        const appStatus = {};
        if (upd) Object.entries(check.apps || {}).forEach(([k, v]) => { if (v && /^(new|changed|same)$/.test(v.s)) appStatus[k.toLowerCase()] = { s: v.s, was: clean(v.was) }; });
        s.review = { at: new Date().toLocaleString(), update: upd, items, conflicts, gaps, status: st, appStatus,
          baseOnly: upd ? (check.baseline_only || []).map(clean).filter((n) => n && !s.apps.some((a) => a.name.toLowerCase() === n.toLowerCase())) : [] };
        s.ui = { off: {}, edits: {}, choice: {}, ans: {}, hideSame: true };
        s.added = false; s.dirty = false;
        status("");
      } catch (e) {
        docs.forEach((d) => { if (d.status === "reading") d.status = "ready"; });
        status("Building did not complete: " + ((e && e.message) || e) + (e && e.code === "rate_limited" ? " Please wait a minute." : "") + " Click Build source material to try again.");
      } finally { mem.busy = false; save(); render(); }
    }
    function status(t) { const el = $("srcStatus"); el.hidden = !t; el.querySelector("span").textContent = t || ""; el.querySelector(".spinner").hidden = !mem.busy; }

    // A conflict side: an extracted item, or a row of the application list ("list:<name>").
    function findApp(ref) { const n = String(ref).replace(/^list:\s*/i, "").trim().toLowerCase(); return S().apps.find((a) => a.name.toLowerCase() === n); }
    function side(ref, byId) {
      if (byId[ref]) return byId[ref];
      const a = findApp(ref);
      if (!a) return { text: String(ref), doc: "application list", where: "—" };
      const facts = [a.lifecycle && "lifecycle " + a.lifecycle, a.owner && "owner " + a.owner, a.platform && "platform " + a.platform, details(a)].filter(Boolean).join("; ");
      return { text: a.name + ": " + facts, doc: a.source, where: "row for " + a.name };
    }

    // ----- Review -----
    const itemState = (id) => { const rv = S().review; return rv && rv.update ? (rv.status[id] || { s: "new" }) : null; };
    function statusTag(st) {
      if (!st) return "";
      if (st.s === "new") return '<span class="tag tag-new">New</span>';
      if (st.s === "changed") return '<span class="tag tag-chg">Changed</span>';
      return '<span class="tag tag-same">Same as baseline</span>';
    }
    function renderReview() {
      const s = S(), rv = s.review, box = $("srcReview");
      box.hidden = !rv;
      if (!rv) return;
      const ui = s.ui, inConflict = new Set(rv.conflicts.flatMap((c) => [c.a, c.b]));
      const byId = Object.fromEntries(rv.items.map((i) => [i.id, i]));
      const upd = rv.update;
      $("srcRevCount").textContent = "· " + rv.items.length + " lines from " + new Set(rv.items.map((i) => i.doc)).size + " documents · " + rv.conflicts.length + " conflicts · " + rv.gaps.length + " not found · built " + rv.at;
      const html = TOPICS.map((t) => {
        const items = rv.items.filter((i) => i.topic === t.id && !inConflict.has(i.id));
        const confs = rv.conflicts.filter((c) => c.topic === t.id);
        const gaps = rv.gaps.filter((g) => g.topic === t.id);
        if (!items.length && !confs.length && !gaps.length) return "";
        const rows = items.map((i) => {
          const st = itemState(i.id), same = st && st.s === "same";
          return '<div class="item' + (same ? " same" : "") + (ui.off[i.id] ? " off" : "") + '"><input type="checkbox" data-k="' + i.id + '"' + (ui.off[i.id] ? "" : " checked") + ">" + statusTag(st) +
            '<span class="txt" contenteditable="true" spellcheck="false" data-k="' + i.id + '">' + esc(ui.edits[i.id] != null ? ui.edits[i.id] : i.text) + "</span>" +
            '<span class="tag tag-src">' + esc(i.doc + ", " + i.where) + "</span>" + (st && st.s === "changed" && st.was ? '<div class="was">' + esc(st.was) + "</div>" : "") + "</div>";
        }).join("");
        const cf = confs.map((c) => {
          const a = side(c.a, byId), b = side(c.b, byId), v = ui.choice[c.id] || "";
          const opt = (key, it) => '<label><input type="radio" name="src' + c.id + '" value="' + key + '"' + (v === key ? " checked" : "") + "> " + esc(it.text) + ' <span class="tag tag-src">' + esc(it.doc + ", " + it.where) + "</span></label>";
          return '<div class="conf' + (v ? " done" : "") + '"><span class="tag tag-conf">conflict</span> <strong>' + esc(c.question) + "</strong>" + opt("a", a) + opt("b", b) +
            '<label><input type="radio" name="src' + c.id + '" value=""' + (v ? "" : " checked") + "> Not sure: ask me in the phase</label></div>";
        }).join("");
        const gq = gaps.map((g) => {
          if (upd && g.baseAnswer) return '<div class="item same"><span class="tag tag-same">Answered by the baseline</span><span class="txt"><strong>' + esc(g.question) + ":</strong> " + esc(g.baseAnswer) + (g.baseWhere ? " (" + esc(g.baseWhere) + ")" : "") + "</span></div>";
          if (upd && g.covArea) return '<div class="gapq"><span class="tag tag-gap">not found</span> <strong>' + esc(g.question) + '</strong> <span class="why">Also missing from the baseline: answer it in the Baseline coverage panel above (' + esc(api.areaName(g.covArea) || g.covArea) + ").</span></div>";
          return '<div class="gapq"><span class="tag tag-gap">not found</span> <strong>' + esc(g.question) + '</strong> <span class="why">' + esc(g.why) + '</span><input data-g="' + g.id + '" value="' + esc(ui.ans[g.id] || "") + '" placeholder="Answer now, or leave blank and Phase ' + g.phase + ' asks"></div>';
        }).join("");
        const cnt = [items.length + " found", confs.length ? confs.length + " conflict" + (confs.length > 1 ? "s" : "") : "", gaps.length ? gaps.length + " not found" : ""].filter(Boolean).join(" · ");
        return '<details class="topic" open><summary><span>' + esc(t.title) + '</span><span class="cnt">' + cnt + '</span></summary><div class="items">' + rows + cf + gq + "</div></details>";
      }).join("");
      $("srcTopics").innerHTML = (upd ? '<div class="cov-filter"><label><input type="checkbox" id="srcHideSame"' + (ui.hideSame ? " checked" : "") + '> Hide lines that are the same as the baseline</label><span class="hint" style="margin:0">Untick a Changed line to keep the baseline\'s version.</span></div>' : "") +
        (html || '<p class="hint">Nothing was found in the documents. Use the outline below, or leave it to the phases to ask.</p>');
      $("srcTopics").classList.toggle("hide-same", !!(upd && ui.hideSame));
    }

    // ----- Adding to the form -----
    function builtMarkdown() {
      const s = S(), rv = s.review, ui = s.ui, upd = rv && rv.update;
      const out = [];
      const byId = rv ? Object.fromEntries(rv.items.map((i) => [i.id, i])) : {};
      if (rv) {
        const inConflict = new Set(rv.conflicts.flatMap((c) => [c.a, c.b]));
        TOPICS.forEach((t) => {
          const lines = [];
          rv.items.filter((i) => i.topic === t.id && !inConflict.has(i.id) && !ui.off[i.id]).forEach((i) => {
            const txt = clean(ui.edits[i.id] != null ? ui.edits[i.id] : i.text);
            if (!txt) return;
            const src = "(source: " + i.doc + ", " + i.where + (ui.edits[i.id] != null && clean(ui.edits[i.id]) !== i.text ? "; edited by the architect" : "") + ")";
            if (upd) {
              const st = itemState(i.id);
              if (st.s === "same") return;   // the baseline already has it
              lines.push(st.s === "new" ? "- [New] " + txt + " " + src : "- [Changed] " + txt + " " + src.replace(/\)$/, "; " + (st.was || "differs from the baseline") + ")"));
            } else lines.push("- " + txt + " " + src);
          });
          rv.conflicts.filter((c) => c.topic === t.id).forEach((c) => {
            const a = side(c.a, byId), b = side(c.b, byId), v = ui.choice[c.id];
            if (v) { const x = v === "a" ? a : b, y = v === "a" ? b : a; lines.push("- " + (upd ? "[Changed] " : "") + x.text + " (source: " + x.doc + ", " + x.where + "; the architect chose this over " + y.doc + ", " + y.where + ")"); }
            else lines.push("- [Conflict, ask the architect: " + c.question + ": \"" + a.text + "\" (" + a.doc + ", " + a.where + ") vs \"" + b.text + "\" (" + b.doc + ", " + b.where + ")]");
          });
          rv.gaps.filter((g) => g.topic === t.id).forEach((g) => {
            if (upd && (g.baseAnswer || g.covArea)) return;   // the baseline answers it, or the coverage panel sends it
            const v = clean(ui.ans[g.id]);
            lines.push(v ? "- " + g.question + " " + v + " (source: architect)" : "- [Not found in documents: " + g.question + "]");
          });
          if (lines.length) out.push("## " + t.title + "\n" + lines.join("\n"));
        });
      }
      if (s.apps.length) {
        const rows = s.apps.map((a) => [a, upd ? appStatusOf(a) || { s: "new" } : null]).filter(([, st]) => !st || st.s !== "same");
        const only = upd ? rv.baseOnly || [] : [];
        if (rows.length || only.length) {
          out.push("## Application inventory" + (upd ? " (changes since the existing specification)" : "") + "\n| Application |" + (upd ? " vs baseline |" : "") + " App ID | Owner | Platform / hosting | Lifecycle | Other details | Source |\n|---|" + (upd ? "---|" : "") + "---|---|---|---|---|---|\n" +
            rows.map(([a, st]) => "| " + cellMd(a.name) + " |" + (upd ? " " + (st.s === "new" ? "[New]" : "[Changed] " + cellMd(st.was || "")) + " |" : "") + " " + cellMd(idText(a)) + " | " + cellMd(a.owner || "[not given]") + " | " + cellMd(a.platform || "[not given]") + " | " +
              cellMd(a.lifecycle || "[not given]") + " | " + cellMd(details(a) || "—") + " | " + cellMd(a.source) + " |").join("\n") +
            (only.length ? "\n\n- [In the baseline, not in the architect's list: " + only.join(", ") + ". Keep unless the architect says they've gone.]" : ""));
        }
      }
      if (!out.length) return "";
      return (upd ? "<!-- Changes since the existing specification, built from your documents. Lines the same as the baseline are left out: the baseline already has them. -->\n"
        : "<!-- Built from your documents. Each line names its source. -->\n") + out.join("\n\n") + "\n" + BUILT_END;
    }
    function cleanOutline(text) {
      if (window.SPEC_INTAKE) text = window.SPEC_INTAKE.stripEmpty(window.SPEC_INTAKE.stripExamples(text));   // template tables
      const names = TOPICS.map((t) => "## " + t.title);
      return text.split(/(?=^## )/m).map((p) => {
        const head = p.split("\n")[0].trim();
        if (!names.includes(head)) return p;
        const body = p.split("\n").slice(1).filter((l) => !/^<!--.*-->$/.test(l.trim()) && !/^-\s*$/.test(l.trim()));
        return body.some((l) => l.trim()) ? [head].concat(body).join("\n").trimEnd() + "\n\n" : "";
      }).join("").trim();
    }
    function architectNotes(v) {
      let rest = v.replace(BUILT_RE, "\n").trim();
      rest = rest.split("\n").filter((l) => l.trim() !== NOTES_H).join("\n").trim();
      return cleanOutline(rest);
    }
    function addToForm() {
      const s = S(), box = api.sourcesField();
      const built = builtMarkdown(), notes = architectNotes(box.value);
      box.value = built ? built + (notes ? "\n\n" + NOTES_H + "\n" + notes : "") : notes;
      s.added = true; s.dirty = false;
      api.fieldChanged(); save(); render();
      $("srcUseNote").textContent = built ? "Added to the box below. You can still edit it." : "Nothing to add.";
    }

    // ----- Outline -----
    function outlineText() {
      const upd = isUpdate(), s = S();
      return TOPICS.map((t) => {
        if (upd) return "## " + t.title + "\n<!-- Only what's different from the existing specification: new, changed or retired. Leave blank to keep the baseline's. -->\n- ";
        const note = t.id === "apps" && s.apps.length ? s.apps.length + " applications are already in the Applications table above. Add others here" : t.guide + ". Leave blank and Phase " + t.phase + " asks";
        return "## " + t.title + "\n<!-- " + note + ". -->\n- ";
      }).join("\n\n");
    }

    // ----- Rendering -----
    function render() {
      const s = S(), upd = isUpdate(), connected = api.live();
      $("srcDocList").hidden = !s.docs.length;
      $("srcDocList").innerHTML = s.docs.map((d, i) => {
        const st = { reading: "Reading…", ready: mem.files[d.id] ? "Ready" : "Upload again to rebuild", done: mem.files[d.id] ? "Read" : "Read (upload again to rebuild)", apps: "Application list", error: "Couldn't read" }[d.status] || "";
        return '<li class="' + (d.status === "error" ? "err" : "") + '"><span><strong>' + esc(d.name) + "</strong> " + (d.kind ? '<span class="muted">· ' + esc(d.kind) + (d.chars ? ", " + d.chars.toLocaleString() + " characters" : "") + "</span>" : "") +
          (d.note ? '<br><span class="muted">' + esc(d.note) + "</span>" : "") + '</span><span class="doc-st">' + esc(st) + ' <button class="linkish" type="button" data-rmdoc="' + i + '">Remove</button></span></li>';
      }).join("");
      renderApps();
      const usable = s.docs.some((d) => (d.status === "ready" || d.status === "done")) || s.apps.length;
      $("srcBuildBtn").disabled = mem.busy || !usable || !connected;
      $("srcBuildBtn").textContent = s.review ? "Build again" : "Build source material";
      $("srcBuildNote").textContent = !connected ? "Building needs a Claude connection (not available in copy/paste mode). You can still paste applications and use the outline."
        : !usable ? "Upload documents or add applications first." : upd ? "Lines are compared with the existing specification and marked New, Changed or Same." : "";
      $("srcUseBtn").disabled = mem.busy;
      renderReview();
      const box = api.sourcesField();
      $("srcOutlineBar").hidden = !!architectNotes(box.value).trim() || !!box.value.match(BUILT_RE);
      $("srcOutlineBtn").textContent = upd ? "Use a \"What's changed\" outline" : "Use an outline";
      $("srcOutlineMsg").innerHTML = upd ? "<strong>Nothing to upload?</strong> Use a \"What's changed\" outline: the same headings, for only what's different from the existing specification."
        : "<strong>Nothing to upload?</strong> Start from a short outline and jot down only what you know under each heading. Leave a heading blank and its phase asks you.";
    }

    // ----- Before generation starts -----
    // Returns true to go ahead. Otherwise shows a warning whose buttons call proceed().
    function preSubmit(proceed) {
      const s = S(), w = $("startWarn");
      const tidy = () => { const box = api.sourcesField(); const before = box.value; const notes = architectNotes(before); const m = before.match(BUILT_RE);
        const v = m ? m[0].trim() + (notes ? "\n\n" + NOTES_H + "\n" + notes : "") : notes; if (v !== before) { box.value = v; api.fieldChanged(); } };
      if (s.review && !s.added) {
        w.hidden = false;
        w.innerHTML = "<strong>You built source material but haven't added it to the form.</strong> None of it would be sent. " +
          '<div class="baseline-row"><button class="btn btn-primary" type="button" id="swAdd">Add it and start</button><button class="btn" type="button" id="swSkip">Start without it</button></div>';
      } else if (s.review && s.added && s.dirty) {
        w.hidden = false;
        w.innerHTML = "<strong>You changed the review after adding it to the form.</strong> The form still has the earlier version. " +
          '<div class="baseline-row"><button class="btn btn-primary" type="button" id="swAdd">Update the form and start</button><button class="btn" type="button" id="swSkip">Start with the earlier version</button></div>';
      } else { w.hidden = true; tidy(); return true; }
      $("swAdd").onclick = () => { addToForm(); w.hidden = true; tidy(); proceed(); };
      $("swSkip").onclick = () => { s.added = true; s.dirty = false; w.hidden = true; tidy(); save(); proceed(); };
      w.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }

    // ----- Wiring -----
    $("srcInput").addEventListener("change", async (e) => { const files = Array.from(e.target.files); e.target.value = ""; await addFiles(files); });
    $("srcDocList").addEventListener("click", (e) => {
      const i = e.target.dataset.rmdoc; if (i === undefined) return;
      const d = S().docs.splice(+i, 1)[0]; if (d) delete mem.files[d.id];
      markDirty(); save(); render();
    });
    $("srcAppsTbl").addEventListener("click", (e) => { const i = e.target.dataset.del; if (i !== undefined) { S().apps.splice(+i, 1); markDirty(); save(); render(); } });
    $("srcPasteLink").onclick = () => { const w = $("srcPasteWrap"); w.hidden = !w.hidden; w.dataset.open = w.hidden ? "" : "1"; if (!w.hidden) $("srcPaste").focus(); };
    $("srcPasteBtn").onclick = () => {
      const v = $("srcPaste").value; if (!v.trim()) return;
      const r = rowsToApps(splitPasted(v), "Pasted");
      mergeApps(r.apps); S().colNote = r.note; $("srcPaste").value = ""; markDirty(); save(); render();
    };
    $("srcBuildBtn").onclick = build;
    $("srcUseBtn").onclick = addToForm;
    $("srcTopics").addEventListener("input", (e) => {
      const s = S();
      if (e.target.classList.contains("txt")) s.ui.edits[e.target.dataset.k] = e.target.textContent;
      if (e.target.dataset.g) s.ui.ans[e.target.dataset.g] = e.target.value;
      markDirty(); save();
    });
    $("srcTopics").addEventListener("change", (e) => {
      const s = S(), t = e.target;
      if (t.id === "srcHideSame") { s.ui.hideSame = t.checked; $("srcTopics").classList.toggle("hide-same", t.checked); save(); return; }
      if (t.type === "checkbox" && t.dataset.k) { if (t.checked) delete s.ui.off[t.dataset.k]; else s.ui.off[t.dataset.k] = true; t.closest(".item").classList.toggle("off", !t.checked); }
      if (t.type === "radio") { s.ui.choice[t.name.slice(3)] = t.value; t.closest(".conf").classList.toggle("done", !!t.value); }
      markDirty(); save();
    });
    $("srcOutlineBtn").onclick = () => {
      const box = api.sourcesField();
      box.value = outlineText(); box.rows = 24; api.fieldChanged(); render();
      box.focus(); const at = box.value.indexOf("\n- ") + 3; box.setSelectionRange(at, at);
    };
    api.sourcesField().addEventListener("input", () => { $("srcOutlineBar").hidden = !!api.sourcesField().value.trim(); });

    return {
      render, preSubmit, addToForm, outlineText, cleanOutline,
      reset() { mem.files = {}; $("srcStatus").hidden = true; $("startWarn").hidden = true; $("srcUseNote").textContent = ""; render(); },
      busy: () => mem.busy,
      // For tests and the sample.
      addFiles, rowsToApps, splitPasted, htmlToMarkdown, readDocx,
      readFile, extractDoc,   // attachments in the reply box
    };
  }

  window.L3_SOURCES = { create, TOPICS };
})();
