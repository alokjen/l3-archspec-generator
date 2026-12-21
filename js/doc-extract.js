/* Converts an existing specification uploaded as PowerPoint (.pptx), PDF or Markdown into text the skill can use
 * as a baseline. Runs entirely in the browser; nothing is uploaded anywhere.
 *
 * Text: slide text, tables, speaker notes, SmartArt and chart data from decks; the text layer of PDFs; Markdown as is.
 * Diagrams:
 *   - PowerPoint boxes and connectors are rebuilt as Mermaid from the shapes themselves (exact structure).
 *   - SmartArt is rebuilt from its own data model (items and hierarchy); charts become tables of their data.
 *   - Mermaid blocks in Markdown are kept as they are.
 *   - Pictures (in decks and Markdown) and PDF pages with drawings are collected as images. The page sends them to
 *     the model to read later ("read from an image: verify"); until then the text holds an [IMAGE …] placeholder.
 * Nothing is inferred: a connector without a label stays unlabelled; an image that can't be read stays "Diagram only".
 * Libraries (JSZip, pdf.js) load only when such a file is chosen; their URLs come from <meta> tags in index.html,
 * so the VS Code extension can point them at its bundled copies.
 */
(function () {
  "use strict";

  const MAX_IMAGES = 20;              // images queued for reading per document
  const MIN_IMAGE_SIDE = 160;         // smaller pictures (icons, logos) are not diagrams
  const MAX_IMAGE_SIDE = 1600;        // larger images are scaled down before sending

  const loaded = {};
  function libUrl(name) {
    const m = document.querySelector('meta[name="' + name + '"]');
    if (!m) throw new Error("Missing library reference " + name + ".");
    return m.getAttribute("content");
  }
  function loadScript(name, ready) {
    if (ready()) return Promise.resolve();
    if (!loaded[name]) {
      loaded[name] = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = libUrl(name);
        s.onload = () => (ready() ? resolve() : reject(new Error("Could not start " + name + ".")));
        s.onerror = () => { delete loaded[name]; reject(new Error("Could not load the library needed to read this file (" + name + "). Check your connection and try again.")); };
        document.head.appendChild(s);
      });
    }
    return loaded[name];
  }

  const oneLine = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const cell = (s) => oneLine(s).replace(/\|/g, "\\|");
  function mdTable(rows) {
    rows = rows.filter((r) => r.some((c) => c));
    if (!rows.length) return "";
    const width = Math.max(...rows.map((r) => r.length));
    const pad = (r) => r.concat(Array(width - r.length).fill(""));
    const out = ["| " + pad(rows[0]).map(cell).join(" | ") + " |", "|" + " --- |".repeat(width)];
    rows.slice(1).forEach((r) => out.push("| " + pad(r).map(cell).join(" | ") + " |"));
    return out.join("\n");
  }
  const mmLabel = (s) => '"' + oneLine(s).replace(/"/g, "#quot;").replace(/[\[\]{}<>|]/g, " ") + '"';

  // ---------- Images (shared) ----------
  async function imageSize(blob) {
    try { const b = await createImageBitmap(blob); const r = { w: b.width, h: b.height }; b.close && b.close(); return r; }
    catch (e) { return null; }
  }
  async function scaleToPng(blob) {     // returns a PNG/JPEG blob no larger than MAX_IMAGE_SIDE
    try {
      const bmp = await createImageBitmap(blob);
      const k = Math.min(1, MAX_IMAGE_SIDE / Math.max(bmp.width, bmp.height));
      if (k === 1 && /image\/(png|jpeg)/.test(blob.type)) return blob;
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      return await new Promise((res) => c.toBlob((b) => res(b || blob), "image/png"));
    } catch (e) { return blob; }
  }
  function newImageQueue() {
    const list = [];
    let skippedSmall = 0, skippedOver = 0, unsupported = 0;
    const vector = { drawn: 0, failed: 0, previews: 0 };
    async function add(blob, where, alt, hint) {
      if (!blob || !/^image\/(png|jpe?g|gif|bmp|webp)$/i.test(blob.type)) { unsupported++; return "[Image " + where + ": format can't be read; Diagram only]"; }
      const size = await imageSize(blob);
      if (size && (size.w < MIN_IMAGE_SIDE || size.h < MIN_IMAGE_SIDE)) { skippedSmall++; return "[Small image " + where + ": icon or logo, not read]"; }
      if (list.length >= MAX_IMAGES) { skippedOver++; return "[Image " + where + ": not read (more than " + MAX_IMAGES + " images in this document); Diagram only]"; }
      const id = "IMG-" + (list.length + 1);
      list.push({ id, where, alt: oneLine(alt || ""), hint: (hint || []).slice(0, 80), blob: await scaleToPng(blob) });
      return "[IMAGE " + id + " " + where + (alt ? "; alt text: " + oneLine(alt) : "") + "]";
    }
    // A picture's bytes: EMF/WMF are drawn first; other formats are detected from their content, not the file name.
    async function addBytes(u8, ext, where, alt) {
      if (sniffMetafile(u8)) {
        let r = null;
        try { r = await metafileToPng(u8); } catch (e) { r = null; }
        if (r && r.blob) { vector.drawn++; return add(r.blob, where + " (" + r.kind.toUpperCase() + " drawing)", alt, r.labels); }
        vector.failed++;
        const words = r && r.labels && r.labels.length ? "; text in it: " + r.labels.slice(0, 30).join(", ") : "";
        return "[Image " + where + ": EMF/WMF drawing could not be drawn; Diagram only" + words + "]";
      }
      const magic = u8[0] === 0x89 && u8[1] === 0x50 ? "image/png" : u8[0] === 0xFF && u8[1] === 0xD8 ? "image/jpeg" : u8[0] === 0x47 && u8[1] === 0x49 ? "image/gif" : u8[0] === 0x42 && u8[1] === 0x4D ? "image/bmp" : "";
      const mime = magic || { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", webp: "image/webp" }[(ext || "").toLowerCase()] || "application/octet-stream";
      return add(new Blob([u8], { type: mime }), where, alt);
    }
    return { list, add, addBytes, vector, stats: () => ({ skippedSmall, skippedOver, unsupported }) };
  }

  // ---------- EMF / WMF pictures (common for diagrams pasted from Visio or older Office) ----------
  // Browsers can't display these formats. They are drawn with the bundled EMFJS/WMFJS libraries (rtf.js, MIT),
  // with two corrections: nested frames the library sizes wrongly are unwrapped, and EMF text, which the library
  // doesn't draw, is added from the file's own text records. The exact labels are also returned, as a hint.
  function sniffMetafile(u8) {
    if (u8.length < 44) return "";
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (dv.getUint32(0, true) === 1 && dv.getUint32(40, true) === 0x464D4520) return "emf";      // " EMF" signature
    if (dv.getUint32(0, true) === 0x9AC6CDD7) return "wmf";                                       // placeable WMF
    const t = dv.getUint16(0, true);
    if ((t === 1 || t === 2) && dv.getUint16(2, true) === 9) return "wmf";                          // standard WMF header
    return "";
  }
  // Text records with their position, font height and alignment, in the same coordinates the library draws in.
  // EMF: logical coordinates mapped through the window/viewport (the library draws shapes in device units).
  function emfText(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const fonts = {}, out = [];
    let off = 0, height = 0, align = 0, wox = 0, woy = 0, wex = 1, wey = 1, vox = 0, voy = 0, vex = 1, vey = 1, mapped = false;
    while (off + 8 <= u8.length) {
      const type = dv.getUint32(off, true), size = dv.getUint32(off + 4, true);
      if (size < 8 || off + size > u8.length) break;
      try {
        if (type === 9) { wex = dv.getInt32(off + 8, true) || 1; wey = dv.getInt32(off + 12, true) || 1; mapped = true; }
        else if (type === 10) { wox = dv.getInt32(off + 8, true); woy = dv.getInt32(off + 12, true); }
        else if (type === 11) { vex = dv.getInt32(off + 8, true) || 1; vey = dv.getInt32(off + 12, true) || 1; mapped = true; }
        else if (type === 12) { vox = dv.getInt32(off + 8, true); voy = dv.getInt32(off + 12, true); }
        else if (type === 22) align = dv.getUint32(off + 8, true);
        else if (type === 82) fonts[dv.getUint32(off + 8, true)] = Math.abs(dv.getInt32(off + 12, true));        // EXTCREATEFONTINDIRECTW
        else if (type === 37) { const h = dv.getUint32(off + 8, true); if (fonts[h] !== undefined) height = fonts[h]; }  // SELECTOBJECT
        else if (type === 84 || type === 83) {                                                                   // EXTTEXTOUTW / A
          const t = off + 36, x = dv.getInt32(t, true), y = dv.getInt32(t + 4, true);
          const n = dv.getUint32(t + 8, true), so = dv.getUint32(t + 12, true);
          let str = "";
          if (type === 84) for (let k = 0; k < n; k++) str += String.fromCharCode(dv.getUint16(off + so + k * 2, true));
          else for (let k = 0; k < n; k++) str += String.fromCharCode(u8[off + so + k]);
          str = str.replace(/[\u0000-\u001f]/g, "").trim();
          const sx = mapped ? vex / wex : 1, sy = mapped ? vey / wey : 1;
          if (str) out.push({ s: str, x: (x - wox) * sx + vox, y: (y - woy) * sy + voy, h: Math.abs((height || 12) * sy), align });
        }
      } catch (e) { /* malformed record: skip */ }
      if (type === 14) break;      // EMR_EOF
      off += size;
    }
    return out;
  }
  // WMF: logical coordinates, which is what the library draws in.
  function wmfText(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let off = dv.getUint32(0, true) === 0x9AC6CDD7 ? 22 : 0;
    off += dv.getUint16(off + 2, true) * 2;                    // skip the standard header (size in words)
    const slots = [], out = [];
    let height = 0, align = 0;
    const CREATE = new Set([0x02FA, 0x02FB, 0x02FC, 0x00F7, 0x01F9, 0x0142, 0x06FF]);
    const latin = (p, n) => { let s = ""; for (let k = 0; k < n; k++) s += String.fromCharCode(u8[p + k]); return s; };
    while (off + 6 <= u8.length) {
      const size = dv.getUint32(off, true) * 2, fn = dv.getUint16(off + 4, true), p = off + 6;
      if (size < 6 || off + size > u8.length || fn === 0) break;
      try {
        if (CREATE.has(fn)) {
          let slot = slots.indexOf(null); if (slot < 0) slot = slots.length;
          slots[slot] = fn === 0x02FB ? { font: Math.abs(dv.getInt16(p, true)) } : {};
        } else if (fn === 0x01F0) slots[dv.getUint16(p, true)] = null;
        else if (fn === 0x012D) { const o = slots[dv.getUint16(p, true)]; if (o && o.font !== undefined) height = o.font; }
        else if (fn === 0x012E) align = dv.getUint16(p, true);
        else if (fn === 0x0521) {                                                    // TEXTOUT
          const n = dv.getInt16(p, true), sp = p + 2, after = sp + n + (n % 2);
          out.push({ s: latin(sp, n), y: dv.getInt16(after, true), x: dv.getInt16(after + 2, true), h: height || 12, align });
        } else if (fn === 0x0A32) {                                                  // EXTTEXTOUT
          const y = dv.getInt16(p, true), x = dv.getInt16(p + 2, true), n = dv.getInt16(p + 4, true), opts = dv.getUint16(p + 6, true);
          const sp = p + 8 + (opts & 0x0006 ? 8 : 0);
          out.push({ s: latin(sp, n), x, y, h: height || 12, align });
        }
      } catch (e) { /* malformed record: skip */ }
      off += size;
    }
    return out.map((t) => Object.assign(t, { s: t.s.replace(/[\u0000-\u001f]/g, "").trim() })).filter((t) => t.s);
  }
  async function metafileToPng(u8) {
    const kind = sniffMetafile(u8);
    if (!kind) return null;
    if (kind === "emf") await loadScript("l3-lib-emfjs", () => !!window.EMFJS);
    else await loadScript("l3-lib-wmfjs", () => !!window.WMFJS);
    const lib = kind === "emf" ? window.EMFJS : window.WMFJS;
    try { lib.loggingEnabled(false); } catch (e) { /* older build */ }
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let w = 1000, h = 1000;
    if (kind === "emf") { w = Math.max(1, dv.getInt32(16, true) - dv.getInt32(8, true)); h = Math.max(1, dv.getInt32(20, true) - dv.getInt32(12, true)); }
    else if (dv.getUint32(0, true) === 0x9AC6CDD7) { w = Math.max(1, dv.getInt16(10, true) - dv.getInt16(6, true)); h = Math.max(1, dv.getInt16(12, true) - dv.getInt16(8, true)); }
    const buf = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    const svg = new lib.Renderer(buf).render({ width: w + "px", height: h + "px", wExt: w, hExt: h, xExt: w, yExt: h, mapMode: 8 });
    const NS = "http://www.w3.org/2000/svg";
    // Unwrap nested <svg> frames into groups, so nothing is clipped by their (often wrong) sizes.
    let nested;
    while ((nested = svg.querySelector("svg svg"))) {
      const g = document.createElementNS(NS, "g");
      while (nested.firstChild) g.appendChild(nested.firstChild);
      nested.replaceWith(g);
    }
    // Text: placed from the file's own records (the library leaves EMF text out and sizes WMF text unreliably).
    const labels = [];
    const texts = kind === "emf" ? emfText(u8) : wmfText(u8);
    const minFont = 0.018 * Math.max(w, h);      // labels too small to read at the drawing's scale are enlarged
    if (texts.length) {
      svg.querySelectorAll("text").forEach((t) => t.remove());
      texts.forEach((t) => {
        const el = document.createElementNS(NS, "text");
        const hz = t.align & 6, vt = t.align & 24;                   // TA_CENTER 6 / TA_RIGHT 2; TA_BASELINE 24 / TA_BOTTOM 8
        el.setAttribute("x", t.x); el.setAttribute("y", t.y); el.setAttribute("font-size", Math.max(minFont, t.h));
        el.setAttribute("text-anchor", hz === 6 ? "middle" : hz === 2 ? "end" : "start");
        el.setAttribute("dominant-baseline", vt === 24 ? "alphabetic" : vt === 8 ? "text-after-edge" : "hanging");
        el.setAttribute("font-family", "Arial, sans-serif"); el.setAttribute("fill", "#000");
        el.textContent = t.s; svg.appendChild(el); labels.push(t.s);
      });
    } else {
      svg.querySelectorAll("text").forEach((t) => { const s = oneLine(t.textContent); if (s) labels.push(s); });
    }
    // Size the picture to what was actually drawn.
    const host = document.createElement("div");
    host.style.cssText = "position:absolute;left:-10000px;top:0;visibility:hidden";
    svg.removeAttribute("width"); svg.removeAttribute("height"); svg.removeAttribute("viewBox");
    svg.setAttribute("xmlns", NS); svg.setAttribute("width", "4000"); svg.setAttribute("height", "4000");
    host.appendChild(svg); document.body.appendChild(host);
    let bb;
    try { bb = svg.getBBox(); } finally { host.remove(); }
    if (!bb || bb.width < 2 || bb.height < 2) return { blob: null, labels, kind };
    const pad = Math.max(bb.width, bb.height) * 0.03;
    svg.setAttribute("viewBox", [bb.x - pad, bb.y - pad, bb.width + 2 * pad, bb.height + 2 * pad].join(" "));
    const k = MAX_IMAGE_SIDE / Math.max(bb.width + 2 * pad, bb.height + 2 * pad);
    const pw = Math.max(1, Math.round((bb.width + 2 * pad) * k)), ph = Math.max(1, Math.round((bb.height + 2 * pad) * k));
    svg.setAttribute("width", pw); svg.setAttribute("height", ph); svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("draw failed")); i.src = url; });
      const c = document.createElement("canvas"); c.width = pw; c.height = ph;
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, pw, ph); g.drawImage(img, 0, 0, pw, ph);
      const blob = await new Promise((res) => c.toBlob(res, "image/png"));
      return { blob, labels, kind };
    } finally { URL.revokeObjectURL(url); }
  }

  // ---------- PowerPoint ----------
  const kids = (el, name) => Array.from(el ? el.children : []).filter((c) => c.localName === name);
  const kid = (el, name) => kids(el, name)[0] || null;
  const desc = (el, name) => (el ? Array.from(el.getElementsByTagName("*")).filter((c) => c.localName === name) : []);
  const xml = (text) => new DOMParser().parseFromString(text, "application/xml");
  const R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const rAttr = (el, name) => el && (el.getAttributeNS(R_NS, name) || el.getAttribute("r:" + name));

  function resolvePath(base, target) {      // base "ppt/slides/slide1.xml", target "../diagrams/data1.xml"
    if (target.startsWith("/")) return target.slice(1);
    const parts = base.split("/").slice(0, -1);
    target.split("/").forEach((p) => { if (p === "..") parts.pop(); else if (p !== ".") parts.push(p); });
    return parts.join("/");
  }
  async function rels(zip, partPath) {
    const i = partPath.lastIndexOf("/");
    const f = zip.file(partPath.slice(0, i) + "/_rels/" + partPath.slice(i + 1) + ".rels");
    const map = {};
    if (!f) return map;
    desc(xml(await f.async("string")).documentElement, "Relationship").forEach((r) => {
      map[r.getAttribute("Id")] = { target: resolvePath(partPath, r.getAttribute("Target")), type: r.getAttribute("Type") || "", external: r.getAttribute("TargetMode") === "External" };
    });
    return map;
  }
  function paragraphs(txBody) {
    return kids(txBody, "p").map((p) => {
      const pPr = kid(p, "pPr");
      const lvl = Number(pPr && pPr.getAttribute("lvl")) || 0;
      const text = oneLine(Array.from(p.getElementsByTagName("*")).map((n) => n.localName === "t" ? n.textContent : n.localName === "br" ? " " : "").join(""));
      return { lvl, text };
    }).filter((p) => p.text);
  }
  const shapeText = (sp) => paragraphs(kid(sp, "txBody")).map((p) => p.text).join(" ");
  function placeholderType(sp) {
    const ph = desc(kid(sp, "nvSpPr"), "ph")[0];
    return ph ? (ph.getAttribute("type") || "body") : "";
  }
  function shapeId(el) { const pr = desc(el, "cNvPr")[0]; return pr ? pr.getAttribute("id") : null; }
  function box(el) {
    const xf = desc(kid(el, "spPr"), "xfrm")[0];
    const off = xf && kid(xf, "off"), ext = xf && kid(xf, "ext");
    if (!off || !ext) return null;
    const x = +off.getAttribute("x"), y = +off.getAttribute("y"), w = +ext.getAttribute("cx"), h = +ext.getAttribute("cy");
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  }

  // Boxes joined by connectors -> Mermaid. Only connectors attached at both ends are used.
  function slideDiagram(spTree, slideNo) {
    const all = desc(spTree, "sp"), conns = desc(spTree, "cxnSp");
    const byId = {};
    all.forEach((sp) => { const id = shapeId(sp); if (id) byId[id] = sp; });
    const edges = [], used = new Set();
    let loose = 0;
    conns.forEach((c) => {
      const st = desc(c, "stCxn")[0], en = desc(c, "endCxn")[0];
      const a = st && byId[st.getAttribute("id")], b = en && byId[en.getAttribute("id")];
      if (!a || !b) { loose++; return; }
      const ln = desc(kid(c, "spPr"), "ln")[0];
      const head = ln && kid(ln, "headEnd"), tail = ln && kid(ln, "tailEnd");
      const arrowAtStart = !!head && (head.getAttribute("type") || "none") !== "none";
      const arrowAtEnd = !!tail && (tail.getAttribute("type") || "none") !== "none";
      edges.push({ from: shapeId(a), to: shapeId(b), arrowAtStart, arrowAtEnd, bbox: box(c), label: shapeText(c) });
    });
    if (!edges.length) return null;
    edges.forEach((e) => { used.add(e.from); used.add(e.to); });
    // Connector labels: the connector's own text, else the nearest free text box over the connector (each used once).
    const free = all.filter((sp) => { const id = shapeId(sp); return !used.has(id) && !placeholderType(sp) && shapeText(sp) && box(sp); });
    let placed = 0;
    edges.forEach((e) => {
      if (e.label || !e.bbox) return;
      const bb = e.bbox, padX = Math.max(bb.w * 0.25, 300000), padY = Math.max(bb.h * 0.25, 300000);
      let best = null, dist = Infinity;
      free.forEach((sp) => {
        const id = shapeId(sp); if (used.has(id)) return;
        const t = box(sp);
        if (t.cx < bb.x - padX || t.cx > bb.x + bb.w + padX || t.cy < bb.y - padY || t.cy > bb.y + bb.h + padY) return;
        const d = Math.hypot(t.cx - bb.cx, t.cy - bb.cy);
        if (d < dist) { dist = d; best = sp; }
      });
      if (best) { e.label = shapeText(best); used.add(shapeId(best)); placed++; }
    });
    const nodeIds = [...new Set(edges.flatMap((e) => [e.from, e.to]))];
    const nid = (id) => "S" + slideNo + "_" + id;
    const lines = ["flowchart LR"];
    nodeIds.forEach((id) => lines.push("  " + nid(id) + "[" + mmLabel(shapeText(byId[id]) || "(no text)") + "]"));
    let unlabelled = 0;
    edges.forEach((e) => {
      let a = e.from, b = e.to, arrow = "-->";
      if (e.arrowAtStart && !e.arrowAtEnd) { a = e.to; b = e.from; }
      else if (e.arrowAtStart && e.arrowAtEnd) arrow = "<-->";
      else if (!e.arrowAtStart && !e.arrowAtEnd) arrow = "---";
      if (!e.label) unlabelled++;
      lines.push("  " + nid(a) + (e.label ? " -- " + mmLabel(e.label) + " " + arrow + " " : " " + arrow + " ") + nid(b));
    });
    const notes = [edges.length + " connection" + (edges.length === 1 ? "" : "s")];
    if (placed) notes.push(placed + " label" + (placed === 1 ? "" : "s") + " matched to the nearest text box on the connector");
    if (unlabelled) notes.push(unlabelled + " connection" + (unlabelled === 1 ? " has" : "s have") + " no label");
    if (loose) notes.push(loose + " connector" + (loose === 1 ? " is" : "s are") + " not attached at both ends and was left out");
    return {
      used,
      text: "[DIAGRAM slide " + slideNo + ": converted from PowerPoint shapes; " + notes.join("; ") + "]\n```mermaid\n" + lines.join("\n") + "\n```",
    };
  }

  async function smartArt(zip, slideRels, el) {
    const relIds = desc(el, "relIds")[0];
    const dm = relIds && Array.from(relIds.attributes).find((a) => a.localName === "dm");
    const target = dm && slideRels[dm.value];
    const f = target && zip.file(target.target);
    if (!f) return "[SmartArt with no readable data]";
    const doc = xml(await f.async("string")).documentElement;
    const pts = {}, root = [];
    desc(doc, "pt").forEach((p) => {
      const type = p.getAttribute("type") || "node";
      pts[p.getAttribute("modelId")] = { type, text: oneLine(desc(p, "t").map((t) => t.textContent).join(" ")), kids: [] };
    });
    const parOf = desc(doc, "cxn").filter((c) => (c.getAttribute("type") || "parOf") === "parOf")
      .sort((a, b) => (+a.getAttribute("srcOrd") || 0) - (+b.getAttribute("srcOrd") || 0));
    parOf.forEach((c) => { const s = pts[c.getAttribute("srcId")], d = pts[c.getAttribute("destId")]; if (s && d) s.kids.push(d); });
    Object.values(pts).filter((p) => p.type === "doc").forEach((d) => root.push(...d.kids));
    const out = [];
    const walk = (list, depth) => list.forEach((p) => {
      if (p.type !== "node" && p.type !== "asst") return;
      if (p.text) out.push("  ".repeat(depth) + "- " + p.text);
      walk(p.kids, p.text ? depth + 1 : depth);
    });
    walk(root, 0);
    return out.length ? "[DIAGRAM SmartArt: structure from the SmartArt data (items in order, children indented)]\n" + out.join("\n") : "[SmartArt with no text]";
  }

  async function chartTable(zip, slideRels, el) {
    const ch = desc(el, "chart")[0];
    const rel = ch && slideRels[rAttr(ch, "id")];
    const f = rel && zip.file(rel.target);
    if (!f) return null;
    const doc = xml(await f.async("string")).documentElement;
    const title = oneLine(desc(desc(doc, "title")[0], "t").map((t) => t.textContent).join(" "));
    const pts = (el) => desc(el, "pt").map((p) => ({ i: +p.getAttribute("idx"), v: oneLine((kid(p, "v") || {}).textContent) }));
    const series = desc(doc, "ser").map((s) => ({
      name: oneLine(desc(kid(s, "tx"), "v").map((v) => v.textContent).join(" ")) || "Series",
      cats: pts(kid(s, "cat")), vals: pts(kid(s, "val") || kid(s, "yVal")),
    }));
    if (!series.length) return null;
    const cats = series[0].cats.length ? series[0].cats : series[0].vals.map((v) => ({ i: v.i, v: String(v.i + 1) }));
    const rows = [["Category"].concat(series.map((s) => s.name))];
    cats.forEach((c) => rows.push([c.v].concat(series.map((s) => (s.vals.find((v) => v.i === c.i) || {}).v || ""))));
    return "[DIAGRAM chart" + (title ? " \"" + title + "\"" : "") + ": data taken from the chart]\n\n" + mdTable(rows);
  }

  async function readPptx(file, images) {
    await loadScript("l3-lib-jszip", () => !!window.JSZip);
    const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
    const pres = zip.file("ppt/presentation.xml");
    if (!pres) throw new Error("This doesn't look like a PowerPoint (.pptx) file.");
    const presRels = await rels(zip, "ppt/presentation.xml");
    const order = desc(xml(await pres.async("string")).documentElement, "sldId")
      .map((s) => presRels[rAttr(s, "id")]).filter(Boolean).map((r) => r.target);
    const stats = { slides: order.length, shapes: 0, smartart: 0, charts: 0, other: 0, hidden: 0 };
    const out = [];
    let deckTitle = "";

    for (let n = 0; n < order.length; n++) {
      const path = order[n];
      const f = zip.file(path);
      if (!f) continue;
      const doc = xml(await f.async("string")).documentElement;
      const slideRels = await rels(zip, path);
      const hidden = doc.getAttribute("show") === "0";
      if (hidden) stats.hidden++;
      const tree = desc(doc, "spTree")[0];
      const diagram = tree ? slideDiagram(tree, n + 1) : null;
      if (diagram) stats.shapes++;
      let title = "";
      const body = [];

      async function walk(container) {
        for (const el of Array.from(container.children)) {
          const name = el.localName;
          if (name === "sp") {
            const type = placeholderType(el);
            if (type === "sldNum" || type === "dt" || type === "ftr") continue;
            if (diagram && diagram.used.has(shapeId(el))) continue;    // part of the rebuilt diagram
            const paras = paragraphs(kid(el, "txBody"));
            if (!paras.length) continue;
            if ((type === "title" || type === "ctrTitle") && !title) { title = paras.map((p) => p.text).join(" "); continue; }
            if (type === "subTitle") { body.push(paras.map((p) => p.text).join(" ")); continue; }
            paras.forEach((p) => body.push("  ".repeat(p.lvl) + "- " + p.text));
          } else if (name === "grpSp") {
            await walk(el);
          } else if (name === "graphicFrame") {
            const tbl = desc(el, "tbl")[0];
            const data = desc(el, "graphicData")[0];
            const uri = (data && data.getAttribute("uri")) || "";
            if (tbl) {
              const rows = kids(tbl, "tr").map((tr) => kids(tr, "tc").map((tc) => paragraphs(kid(tc, "txBody")).map((p) => p.text).join(" / ")));
              const t = mdTable(rows);
              if (t) body.push("", t, "");
            } else if (/diagram/i.test(uri)) {
              stats.smartart++; body.push("", await smartArt(zip, slideRels, el), "");
            } else if (/chart/i.test(uri)) {
              const t = await chartTable(zip, slideRels, el).catch(() => null);
              if (t) { stats.charts++; body.push("", t, ""); } else { stats.other++; body.push("[Chart: data not readable; Diagram only]"); }
            } else if (/\/ole$/i.test(uri) || desc(el, "oleObj").length) {
              // Embedded object (for example a Visio drawing): read the preview picture Office stores with it.
              const ole = desc(el, "oleObj")[0];
              const prog = oneLine((ole && ole.getAttribute("progId")) || "object").replace(/\.\d+$/, "");
              const blip = desc(el, "blip")[0];
              const rel = blip && slideRels[rAttr(blip, "embed")];
              const media = rel && !rel.external && zip.file(rel.target);
              if (media) { images.vector.previews++; body.push(await images.addBytes(await media.async("uint8array"), (rel.target.match(/\.([a-z0-9]+)$/i) || [])[1], "on slide " + (n + 1) + " (preview of an embedded " + prog + " object)", "")); }
              else { stats.other++; body.push("[Embedded " + prog + " object on slide " + (n + 1) + ": no preview picture; Diagram only]"); }
            } else { stats.other++; body.push("[Embedded object: not readable; Diagram only]"); }
          } else if (name === "pic") {
            const pr = desc(el, "cNvPr")[0];
            const blip = desc(el, "blip")[0];
            const rel = blip && slideRels[rAttr(blip, "embed")];
            const media = rel && !rel.external && zip.file(rel.target);
            const alt = pr && pr.getAttribute("descr");
            if (media) body.push(await images.addBytes(await media.async("uint8array"), (rel.target.match(/\.([a-z0-9]+)$/i) || [])[1], "on slide " + (n + 1), alt));
            else body.push(await images.add(null, "on slide " + (n + 1), alt));
          } else if (name === "AlternateContent") {
            // Office wraps newer content in a choice with a fallback: read the choice, else the fallback.
            const pick = kid(el, "Choice") || kid(el, "Fallback");
            if (pick) await walk(pick);
          }
        }
      }
      if (tree) await walk(tree);
      if (diagram) body.push("", diagram.text, "");

      const notesRel = Object.values(slideRels).find((r) => /\/notesSlide$/.test(r.type));
      let notes = "";
      if (notesRel && zip.file(notesRel.target)) {
        const nd = xml(await zip.file(notesRel.target).async("string")).documentElement;
        notes = desc(nd, "sp").filter((sp) => placeholderType(sp) === "body")
          .map((sp) => paragraphs(kid(sp, "txBody")).map((p) => p.text).join("\n")).join("\n").trim();
      }
      if (!deckTitle && title) deckTitle = title;
      out.push("## Slide " + (n + 1) + (title ? ": " + title : "") + (hidden ? " (hidden slide)" : "") + "\n\n" +
        (body.length ? body.join("\n").replace(/\n{3,}/g, "\n\n").trim() : "(no text on this slide)") +
        (notes ? "\n\nSpeaker notes:\n" + notes : ""));
    }
    if (!out.length) throw new Error("No slides were found in this file.");
    return { kind: "PowerPoint deck", count: stats.slides + " slide" + (stats.slides === 1 ? "" : "s"), title: deckTitle, body: out.join("\n\n"),
      diagrams: { shapes: stats.shapes, smartart: stats.smartart, charts: stats.charts, unreadable: stats.other } };
  }

  // ---------- PDF ----------
  async function readPdf(file, images) {
    await loadScript("l3-lib-pdfjs", () => !!window.pdfjsLib);
    // Run pdf.js on the page itself (no web worker), which works on the hosted page and in VS Code alike.
    await loadScript("l3-lib-pdfjs-worker", () => !!window.pdfjsWorker);
    const lib = window.pdfjsLib;
    lib.GlobalWorkerOptions.workerSrc = libUrl("l3-lib-pdfjs-worker");
    let pdf;
    try { pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise; }
    catch (e) { throw new Error(e && e.name === "PasswordException" ? "This PDF is password-protected. Remove the password and upload it again." : "This PDF could not be opened (" + ((e && e.message) || e) + ")."); }
    const out = [], empty = [];
    const OPS = lib.OPS || {};
    const imageOps = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageXObjectRepeat].filter((x) => x !== undefined));
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      let text = "", lastY = null;
      for (const item of content.items) {
        if (typeof item.str !== "string") continue;
        const y = item.transform ? item.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && !text.endsWith("\n")) text += "\n";
        else if (text && !/[\s\n]$/.test(text) && item.str && !/^\s/.test(item.str)) text += " ";
        text += item.str;
        if (item.hasEOL) text += "\n";
        if (y !== null) lastY = y;
      }
      text = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
      // A page with pictures or many drawn lines may hold a diagram: render it so the model can read it.
      let pictures = 0, paths = 0;
      try { const ops = await page.getOperatorList(); ops.fnArray.forEach((f) => { if (imageOps.has(f)) pictures++; else if (f === OPS.constructPath) paths++; }); } catch (e) { /* no operator list */ }
      let imageLine = "";
      if (pictures || paths >= 40) {
        try {
          const vp1 = page.getViewport({ scale: 1 });
          const scale = Math.min(3, MAX_IMAGE_SIDE / Math.max(vp1.width, vp1.height));
          const vp = page.getViewport({ scale });
          const c = document.createElement("canvas"); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
          const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: g, viewport: vp }).promise;
          const blob = await new Promise((res) => c.toBlob(res, "image/png"));
          imageLine = await images.add(blob, "page " + n + " (rendered page)", "");
        } catch (e) { imageLine = "[Page " + n + ": drawing could not be rendered; Diagram only]"; }
      }
      if (!text && !imageLine) empty.push(n);
      out.push("## Page " + n + "\n\n" + (text || (imageLine ? "" : "(no readable text on this page: image or scan)")) + (imageLine ? (text ? "\n\n" : "") + imageLine : ""));
    }
    if (empty.length === pdf.numPages) {
      throw new Error("This PDF has no readable text: it looks like scanned images. Upload a version exported with text (for example, saved as PDF from Word or PowerPoint), or a Markdown copy.");
    }
    let title = "";
    try { const meta = await pdf.getMetadata(); title = oneLine((meta && meta.info && meta.info.Title) || ""); } catch (e) { /* no metadata */ }
    const warnings = ["table layout may be lost"];
    if (empty.length) warnings.unshift(empty.length + " page" + (empty.length === 1 ? "" : "s") + " had no readable text (" + (empty.length > 8 ? "including pages " + empty.slice(0, 8).join(", ") + "…" : "page" + (empty.length === 1 ? " " : "s ") + empty.join(", ")) + ")");
    return { kind: "PDF", count: pdf.numPages + " page" + (pdf.numPages === 1 ? "" : "s"), title, body: out.join("\n\n"), warnings, diagrams: {} };
  }

  // ---------- Markdown: keep Mermaid; queue embedded images; mark linked ones ----------
  async function readMarkdown(text, images) {
    const outParts = [];
    let last = 0, linked = 0;
    const re = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    let m, n = 0;
    while ((m = re.exec(text))) {
      outParts.push(text.slice(last, m.index));
      const alt = m[1], src = m[2];
      n++;
      if (/^data:image\//i.test(src)) {
        let blob = null;
        try {   // decoded here rather than with fetch(), which the VS Code extension's security policy blocks
          const m2 = src.match(/^data:(image\/[a-z0-9.+-]+)(;base64)?,(.*)$/is);
          const raw = m2[2] ? atob(m2[3].replace(/\s+/g, "")) : decodeURIComponent(m2[3]);
          const bytes = new Uint8Array(raw.length);
          for (let k = 0; k < raw.length; k++) bytes[k] = raw.charCodeAt(k);
          blob = new Blob([bytes], { type: m2[1].toLowerCase() });
        } catch (e) { blob = null; }
        outParts.push(await images.add(blob, "in the document (image " + n + ")", alt));
      } else {
        linked++;
        outParts.push("[Linked image \"" + (alt || src) + "\" (" + src + "): not available, only the Markdown file was uploaded; Diagram only]");
      }
      last = re.lastIndex;
    }
    outParts.push(text.slice(last));
    const mermaid = (text.match(/^```mermaid\b/gim) || []).length;
    return { text: outParts.join(""), mermaid, linked };
  }

  // ---------- Entry point ----------
  async function toText(file) {
    const ext = ((file.name.match(/\.([a-z0-9]+)$/i) || [])[1] || "").toLowerCase();
    const images = newImageQueue();
    if (ext === "ppt" || ext === "pps") throw new Error("Older .ppt files can't be read. Open it in PowerPoint and save it as .pptx, then upload it again.");
    if (ext === "pptx" || ext === "ppsx" || ext === "potx") return finish(file, await readPptx(file, images), images);
    if (ext === "pdf") return finish(file, await readPdf(file, images), images);
    const raw = await file.text();
    if (!raw.trim()) throw new Error("The file is empty.");
    const md = await readMarkdown(raw, images);
    const s = images.stats();
    const d = { mermaid: md.mermaid, images: images.list.length, linked: md.linked, unreadable: s.unsupported + s.skippedOver };
    const any = md.mermaid || images.list.length || md.linked;
    return { text: md.text, images: images.list, converted: any ? { kind: "Markdown", count: "", warnings: [], diagrams: d } : null };
  }
  function finish(file, r, images) {
    const s = images.stats();
    const d = Object.assign({ images: images.list.length, unreadable: (r.diagrams.unreadable || 0) + s.unsupported + s.skippedOver + images.vector.failed,
      vectorDrawn: images.vector.drawn, oleObjects: images.vector.previews }, r.diagrams);
    const warnings = (r.warnings || []).slice();
    const base = file.name.replace(/\.[^.]+$/, "");
    if (/^(untitled|document\s*\d*|presentation\s*\d*|microsoft (word|powerpoint) - .*)$/i.test(r.title || "")) r.title = "";
    const header = [
      "# " + (r.title || base),
      "",
      "> Converted to text from the " + r.kind + " \"" + file.name + "\" (" + r.count + ") by the Product Architecture Spec Generator" +
        (warnings.length ? "; " + warnings.join("; ") : "") + ". [DIAGRAM …] blocks were rebuilt from the document's own structure. " +
        "[IMAGE …] markers are pictures or drawn pages to be read from the image. Use only what this text states. " +
        "Anything missing, vague or only in an unreadable diagram must be asked about.",
    ].join("\n");
    return { text: header + "\n\n" + r.body + "\n", images: images.list, converted: { kind: r.kind, count: r.count, warnings, diagrams: d } };
  }

  window.L3_EXTRACT = { toText, accept: ".md,.markdown,.txt,.pptx,.pdf" };
})();
