/* L3 Architecture Spec Generator
 * Drives the l3-domain-architecture-spec skill (skill/skill.js -> window.L3_SKILL)
 * one phase at a time, with a hard stop whenever input is missing.
 */
(function () {
  "use strict";

  const PHASES = window.L3_PHASES;
  const SKILL = window.L3_SKILL || "";
  const STORE_KEY = "l3spec.state.v1";
  const $ = (id) => document.getElementById(id);

  // A host (e.g. the VS Code extension) can supply its own storage through window.L3_HOST_STORE.
  const HOST_STORE = window.L3_HOST_STORE || null;

  // ---------- State ----------
  const freshState = () => ({
    intake: {},
    files: [],               // [{name, text}]
    baseline: null,          // existing specification to update: {name, text}
    current: 0,              // furthest active phase
    viewing: null,           // phase shown in main pane (null = intake form)
    started: false,
    autoAnswer: false,       // sample testing: Claude answers the skill's questions
    src: null,               // Source material built from the architect's documents (js/sources.js)
    phases: PHASES.map(() => ({ status: "not_started", base: "", turns: [], parsed: null, approved: "" })),
  });
  let state = load() || freshState();
  // File attachments are switched off on the form for now. Drop any kept from earlier work so nothing
  // is sent that the architect can't see. To bring them back, restore the "Attach text files" control in index.html.
  const ATTACHMENTS_ENABLED = false;
  if (!ATTACHMENTS_ENABLED && state.files.length) { state.files = []; save(); }
  let sample = null, downloads = null, mode = "connecting"; // connecting | live | manual
  let SRC = null;            // Source material builder (js/sources.js), created below
  let busy = false, abortCtl = null;

  function load() {
    try {
      const s = HOST_STORE ? HOST_STORE.get() : JSON.parse(localStorage.getItem(STORE_KEY));
      return s && s.phases && s.phases.length === PHASES.length ? s : null;
    } catch (e) { return null; }
  }
  function save() {
    try { if (HOST_STORE) HOST_STORE.set(JSON.parse(JSON.stringify(state))); else localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
    catch (e) { /* storage unavailable */ }
  }

  // ---------- Claude connection ----------
  async function connect() {
    for (let i = 0; i < 15 && !(window.claude && window.claude.use); i++) await sleep(200);
    if (window.claude && window.claude.use) {
      try { sample = await window.claude.use("sample"); } catch (e) { sample = null; }
      try { downloads = await window.claude.use("downloads"); } catch (e) { downloads = null; }
    }
    mode = sample ? "live" : "manual";
    const c = $("connStatus");
    c.className = "conn " + (sample ? "conn-ok" : "conn-manual");
    c.textContent = sample ? (window.L3_CONNECTED_LABEL || "Connected to Claude") : "Manual mode (copy / paste)";
    if (AI && AI.info()) renderAppinfo();
    if (SRC) SRC.render();
    render();
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // Local calendar date (YYYY-MM-DD) in the viewer's time zone.
  const localDate = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

  // ---------- Intake ----------
  const REQUIRED = [
    ["domainName", "L3 domain name"],
    ["parentL4", "Parent L4 domain"],
    ["scope", "Scope boundary"],
    ["drivers", "Business drivers"],
  ];
  const meaningful = (v) => (v || "").replace(/\s+/g, " ").trim().length >= 3;

  function readForm() {
    const fd = new FormData($("intakeForm"));
    const o = {}; for (const [k, v] of fd.entries()) o[k] = String(v).trim();
    return o;
  }
  function fillForm() {
    const f = $("intakeForm");
    Object.entries(state.intake).forEach(([k, v]) => { if (f.elements[k]) f.elements[k].value = v; });
    renderFiles();
  }
  function validateIntake(o) {
    const missing = [];
    document.querySelectorAll("#intakeForm .invalid").forEach((el) => el.classList.remove("invalid"));
    // With a baseline specification, only the domain names are required: the baseline covers the rest.
    const required = state.baseline ? REQUIRED.filter(([k]) => k === "domainName" || k === "parentL4") : REQUIRED;
    required.forEach(([k, label]) => { if (!meaningful(o[k])) { missing.push(label); $("intakeForm").elements[k].classList.add("invalid"); } });
    // Source material is optional: the phases ask for anything it doesn't cover.
    return missing;
  }

  if ($("fileInput")) $("fileInput").addEventListener("change", async (e) => {
    for (const file of e.target.files) {
      try { state.files.push({ name: file.name, text: await file.text() }); }
      catch (err) { state.files.push({ name: file.name + " (could not be read)", text: "" }); }
    }
    e.target.value = ""; save(); renderFiles();
  });
  function renderFiles() {
    const ul = $("fileList"); if (!ul) return; ul.innerHTML = "";
    state.files.forEach((f, i) => {
      const li = document.createElement("li");
      li.textContent = f.name + " — " + f.text.length.toLocaleString() + " chars";
      const b = document.createElement("button"); b.type = "button"; b.textContent = "Remove";
      b.onclick = () => { state.files.splice(i, 1); save(); renderFiles(); };
      li.appendChild(b); ul.appendChild(li);
    });
  }

  // ---------- Baseline specification (update mode) ----------
  function renderBaseline() {
    const info = $("baselineInfo");
    $("intakeForm").classList.toggle("has-baseline", !!state.baseline);
    renderBaseTags();
    if (SRC) SRC.render();
    if (!state.baseline) { info.hidden = true; info.innerHTML = ""; renderBaselineTools(); return; }
    info.hidden = false;
    const filled = state.baseline.filled || [], missing = state.baseline.missing || [];
    const conv = state.baseline.converted;
    info.innerHTML = "<span><strong>Updating:</strong> " + esc(state.baseline.name) + " (" + (conv ? esc(conv.kind + ", " + conv.count) + ", converted to " : "") + state.baseline.text.length.toLocaleString() + " characters" + (conv ? " of text" : "") + ")" +
      (conv && conv.warnings.length ? "<br>Note: " + esc(conv.warnings.join("; ")) + "." : "") +
      (filled.length ? "<br>Filled in from the baseline: " + esc(filled.join(" and ")) + "." : "") +
      (missing.length ? "<br>Not found in the baseline, please enter: " + esc(missing.join(" and ")) + "." : "") + "</span>";
    const b = document.createElement("button"); b.type = "button"; b.className = "btn btn-ghost"; b.textContent = "Remove";
    b.onclick = () => { state.baseline = null; baselineImages = []; save(); renderBaseline(); updateAutoToggle(); };
    info.appendChild(b);
    renderBaselineTools();
  }
  // Find the L3 and parent L4 domain names in a baseline specification.
  function clean(v) { return (v || "").replace(/[*_`]/g, "").replace(/\s+/g, " ").trim(); }
  function extractDomains(text) {
    const pick = (patterns) => {
      for (const re of patterns) { const m = text.match(re); const v = m && clean(m[1]); if (v && v.length < 100) return v; }
      return "";
    };
    const l4 = pick([
      /^\|\s*\**\s*Parent\s+L4\s+domain\s*\**\s*\|\s*([^|\n]+?)\s*\|/im,   // | Parent L4 domain | X |
      /^\|\s*\**\s*L4\s+domain\s*\**\s*\|\s*([^|\n]+?)\s*\|/im,             // | L4 domain | X |
      /Parent\s+L4\s+domain\**\s*[:\u2013\u2014-]\s*\**\s*([^\n|]+)/i,       // Parent L4 domain: X
      /within the ([^.,;\n()]+?) L4 domain/i,                                    // ... within the X L4 domain
      /parent L4(?: domain)?[,:]?\s+([A-Z][^.,;\n()]+?)(?:[.,;\n(]|$)/,          // parent L4 domain X
    ]);
    const tableL3 = pick([
      /^\|\s*\**\s*L3\s+domain(?:\s+name)?\s*\**\s*\|\s*([^|\n]+?)\s*\|/im,   // | L3 domain | X |
      /L3\s+domain(?:\s+name)?\**\s*[:\u2013\u2014-]\s*\**\s*([^\n|]+)/i,          // L3 domain: X
    ]);
    const h1 = (text.match(/^#\s+(.+)$/m) || [])[1];
    let fromTitle = h1 ? clean(h1.split(/\s+[\u2014\u2013-]\s+|:\s+|\s+L3\b/i)[0]) : "";
    // A generic title ("L3 Architecture Specification") is not a domain name: leave it for the architect.
    if (/^l[34]\b|\b(architecture|specification|spec)\b/i.test(fromTitle)) fromTitle = "";
    const l3 = tableL3 || fromTitle;
    return { l3: l3.length < 100 ? l3 : "", l4 };
  }
  function setBaseline(name, text, converted, images) {
    baselineImages = images || [];
    state.baseline = { name, text, converted: converted || null, filled: [], missing: [], imageIds: baselineImages.map((x) => x.id), imageReads: {}, coverage: null, additions: {}, draft: null };
    // Pre-fill the L3 and parent L4 domain names from the baseline, without overwriting what the architect typed.
    const f = $("intakeForm");
    const found = extractDomains(text);
    [["domainName", found.l3, "L3 domain"], ["parentL4", found.l4, "parent L4 domain"]].forEach(([field, value, label]) => {
      if (f.elements[field].value.trim()) return;
      if (value) { f.elements[field].value = value; f.elements[field].classList.remove("invalid"); state.baseline.filled.push(label); }
      else state.baseline.missing.push(label);
    });
    state.intake = readForm();
    $("intakeError").hidden = true;
    save(); renderBaseline(); updateAutoToggle();
  }
  $("baselineInput").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const info = $("baselineInfo");
    info.hidden = false; info.textContent = "Reading " + file.name + "…";
    try {
      const r = window.L3_EXTRACT ? await window.L3_EXTRACT.toText(file) : { text: await file.text(), converted: null };
      if (!r.text.trim()) throw new Error("The file is empty.");
      setBaseline(file.name, r.text, r.converted, r.images);
    } catch (err) {
      renderBaseline();
      const box = $("intakeError"); box.hidden = false;
      const why = (err && err.message) || "";
      box.textContent = "Could not read " + file.name + ". " + why + (/upload/i.test(why) ? "" : " Upload a Markdown, text, PowerPoint (.pptx) or PDF file.");
    }
  });

  // ---------- Fill the form from a Markdown file ----------
  // One "## " heading per field. "Source material" runs to the end of the file, so whole documents
  // (with their own "##" headings) can be pasted there. Other "## " sections are added to the source material.
  const IMPORT_FIELDS = [
    [/^(the )?l3 domain( name)?$/, "domainName", "L3 domain name"],
    [/^(parent )?l4 domain( name)?$/, "parentL4", "Parent L4 domain"],
    [/^scope( boundary)?\b/, "scope", "Scope boundary"],
    [/^(business )?drivers?\b|^strategic objectives\b/, "drivers", "Business drivers"],
    [/^stakeholders?\b/, "stakeholders", "Stakeholders"],
    [/^(additional )?conventions\b|^frameworks\b/, "frameworks", "Additional conventions"],
    [/^document (control|metadata)\b|^metadata$/, "_meta", "Document control"],
    [/^source material\b|^sources?$|^domain knowledge\b/, "sources", "Source material"],
  ];
  const META_KEYS = { version: "version", author: "author", status: "status", reviewers: "reviewers", reviewer: "reviewers" };
  function normHeading(h) {
    return clean(h).toLowerCase().replace(/^\d+(\.\d+)*[.)]?\s+/, "").replace(/\s*\(.*?\)\s*/g, " ").replace(/[:*]+$/, "").trim();
  }
  function cleanValue(v) {
    v = v.replace(/<!--[\s\S]*?-->/g, "").trim();
    const fence = v.match(/^```[a-z]*\n([\s\S]*?)\n```$/i);   // a value wrapped in one code fence
    return fence ? fence[1].trim() : v;
  }
  function parseIntake(text) {
    text = text.replace(/\r\n?/g, "\n");
    const out = { fields: {}, extra: [] };
    const lines = text.split("\n");
    let cur = null, buf = [], inFence = false;
    const flush = () => {
      if (!cur) return;
      const value = cleanValue(buf.join("\n"));
      if (cur.key === "_meta") {
        value.split("\n").forEach((line) => {
          const m = line.match(/^\s*(?:[-*+]\s*|\|\s*)?\**\s*(version|author|status|reviewers?)\s*\**\s*[:|]\s*(.*?)\s*\|?\s*$/i);
          if (m) { const v = clean(m[2].replace(/`/g, "")); if (v) out.fields[META_KEYS[m[1].toLowerCase()]] = v; }
        });
      } else if (cur.key === "domainName" || cur.key === "parentL4") {
        const first = value.split("\n").map((l) => clean(l.replace(/^[-*+]\s+/, ""))).find(Boolean);
        if (first) out.fields[cur.key] = first;
      } else if (cur.key === "frameworks") {   // a single-line field on the form
        const joined = value.split("\n").map((l) => l.replace(/^\s*[-*+]\s+/, "").trim()).filter(Boolean).join("; ");
        if (joined) out.fields.frameworks = joined;
      } else if (cur.key) { if (value) out.fields[cur.key] = value; }
      else if (value) out.extra.push("## " + cur.heading + "\n\n" + value);
    };
    for (let n = 0; n < lines.length; n++) {
      const line = lines[n];
      if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
      const h = !inFence && line.match(/^##\s+(.+?)\s*#*\s*$/);
      if (h) {
        flush();
        const norm = normHeading(h[1]);
        const hit = IMPORT_FIELDS.find(([re]) => re.test(norm));
        if (hit && hit[1] === "sources") {   // the rest of the file is source material
          cur = { key: "sources" }; buf = lines.slice(n + 1); break;
        }
        cur = { key: hit ? hit[1] : null, heading: clean(h[1]) }; buf = [];
        continue;
      }
      if (cur) buf.push(line);
    }
    flush();
    if (out.extra.length) out.fields.sources = out.extra.join("\n\n") + (out.fields.sources ? "\n\n" + out.fields.sources : "");
    return out;
  }
  function importIntake(name, text) {
    const info = $("importInfo");
    const parsed = parseIntake(text);
    const keys = Object.keys(parsed.fields);
    info.hidden = false;
    if (!keys.length) {
      info.innerHTML = "<span><strong>No form fields found in " + esc(name) + ".</strong> Use one <code>##</code> heading per field, as in the template. " +
        "To use it as source material instead, paste its contents into <strong>Source material and domain knowledge</strong>.</span>";
      return;
    }
    const f = $("intakeForm");
    keys.forEach((k) => { if (f.elements[k]) { f.elements[k].value = parsed.fields[k]; f.elements[k].classList.remove("invalid"); } });
    state.intake = readForm();
    $("intakeError").hidden = true;
    save(); updateAutoToggle();
    const labels = { version: "Version", author: "Author", status: "Status", reviewers: "Reviewers" };
    IMPORT_FIELDS.forEach(([, k, label]) => { labels[k] = label; });
    const filled = keys.map((k) => labels[k] || k);
    const required = state.baseline ? REQUIRED.filter(([k]) => k === "domainName" || k === "parentL4") : REQUIRED;
    const missing = required.filter(([k]) => !meaningful(f.elements[k].value)).map(([, l]) => l);
    info.innerHTML = "<span><strong>Filled from " + esc(name) + ":</strong> " + esc(filled.join(", ")) + "." +
      (parsed.extra.length ? "<br>Other sections added to the source material: " + parsed.extra.length + "." : "") +
      (missing.length ? "<br>Still required, please enter: " + esc(missing.join(", ")) + "." : "<br>All required fields are filled. Review the form, then start generation.") + "</span>";
    if (!missing.length) {
      const b = document.createElement("button"); b.type = "button"; b.className = "btn btn-primary"; b.textContent = "Start generation";
      b.onclick = () => f.requestSubmit();
      info.appendChild(b);
    }
  }
  $("intakeInput").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      if (!text.trim()) throw new Error("empty");
      importIntake(file.name, text);
    } catch (err) {
      const info = $("importInfo"); info.hidden = false;
      info.innerHTML = "<span>Could not read " + esc(file.name) + ". Upload a Markdown (.md) or text file.</span>";
    }
  });
  $("templateBtn").onclick = () => {
    if (!window.L3_INTAKE_TEMPLATE) return;
    saveText("l3-intake-template.md", window.L3_INTAKE_TEMPLATE, (m) => { const info = $("importInfo"); info.hidden = false; info.textContent = m; });
  };

  // ---------- Baseline: diagrams read from images, coverage analysis, baseline draft ----------
  // Pictures collected from the uploaded file (kept in memory only: they are too large to save).
  let baselineImages = [];
  let baselineBusy = false;

  const COVERAGE_AREAS = [
    { id: "doc", area: "Document control and domains", phase: "Intake", detail: "L3 domain, parent L4 domain, version, date, author or owner, status, reviewers" },
    { id: "scope", area: "Scope boundary", phase: "Intake", detail: "in scope and out of scope" },
    { id: "drivers", area: "Business drivers and horizon", phase: "Intake", detail: "drivers, strategic objectives, measurable targets, target-state horizon" },
    { id: "stake", area: "Stakeholders", phase: "Intake", detail: "domain owner, business sponsor, key consumers" },
    { id: "curcap", area: "Current L2 capabilities", phase: "Phase 1", detail: "capabilities, descriptions, owners, maturity or pain points" },
    { id: "tgtcap", area: "Target capabilities and change types", phase: "Phase 2", detail: "target capabilities and a change type (Retained, Enhanced, New, Consolidated, Retired) for each" },
    { id: "curapp", area: "Current applications", phase: "Phase 3", detail: "applications and their application IDs, supported capabilities, owner, platform and hosting, build type, lifecycle status, data classification, known issues", tool: "When the Knowledge OS MCP tool is available (VS Code), it is queried first for application data, data classification and application IDs; an uploaded AppInfo spreadsheet is searched next for application IDs. You may not need to enter these." },
    { id: "tgtapp", area: "Target applications and TIME dispositions", phase: "Phase 4", detail: "target applications and a TIME disposition (Tolerate, Invest, Migrate, Eliminate) for each current application" },
    { id: "integ", area: "Integrations", phase: "Phases 3–4", detail: "current and target integrations, their type and data exchanged" },
    { id: "roadmap", area: "Transition roadmap", phase: "Phase 4", detail: "transition phases with start and end dates" },
    { id: "data", area: "Data strategy: entities, ownership, systems of record", phase: "Phase 5", detail: "data entities, systems of record, ownership and stewardship, classification, retention, data quality, governance" },
    { id: "reporting", area: "Reporting and analytics (regulatory / non-regulatory, ADS)", phase: "Phase 5", detail: "reporting and analytics use cases, regulatory or non-regulatory, use of ADS data products" },
    { id: "nfr", area: "Non-functional requirements", phase: "Phase 6", detail: "NFRs with measurable targets, what they apply to, verification", tool: "When an enterprise NFR standards MCP tool is available (VS Code), it is queried first for NFRs." },
  ];
  const COV_LABEL = { found: "Found", partial: "Partial", vague: "Vague", missing: "Not found" };

  function live() { return mode === "live" && !!sample; }
  function imageReads() { return (state.baseline && state.baseline.imageReads) || {}; }
  function pendingImages() {
    const reads = imageReads();
    return (state.baseline ? (state.baseline.imageIds || []) : []).filter((id) => !reads[id]);
  }
  // The baseline text as the model sees it: each [IMAGE …] marker replaced by what reading that image produced.
  function baselineText() {
    if (!state.baseline) return "";
    const reads = imageReads();
    return state.baseline.text.replace(/\[IMAGE (IMG-\d+) ([^\];]*)(?:; alt text: ([^\]]*))?\]/g, (m, id, where) => {
      const r = reads[id];
      if (!r) return "[Diagram only: image " + where + " was not read" + (baselineImages.length ? "" : " (upload the file again to read it)") + "]";
      if (r.status === "diagram") return "[DIAGRAM " + where + ": read from an image, verify" + (r.note ? "; " + r.note : "") + "]\n" + r.content;
      if (r.status === "not_diagram") return "[Image " + where + ": not a diagram" + (r.note ? " (" + r.note + ")" : "") + "]";
      return "[Diagram only: image " + where + " could not be read" + (r.note ? " (" + r.note + ")" : "") + "]";
    });
  }
  async function imagesSupported() {
    if (!live()) return false;
    try { return !!(typeof sample.limits === "function" && (await sample.limits()).images); } catch (e) { return false; }
  }
  const READ_IMAGE_PROMPT = [
    "You are transcribing one image from an existing enterprise architecture specification so it can be reused as text.",
    "Look at the image. Reply in EXACTLY this format:",
    "STATUS: DIAGRAM or TABLE or NOT_A_DIAGRAM or UNREADABLE",
    "NOTE: <one line: what the image shows, and any labels you could not read>",
    "===CONTENT===",
    "<for DIAGRAM: one fenced ```mermaid block (flowchart LR or TB) of the boxes and arrows; for TABLE: a Markdown table; otherwise leave empty>",
    "",
    "Rules: transcribe only what is visible. Never add boxes, arrows, labels or text that are not in the image, and never correct or complete them.",
    "Keep box and arrow labels exactly as written. An arrow without a label stays unlabelled. Text you cannot read becomes [unreadable].",
    "Use quoted node labels, e.g. A[\"Claims Portal\"], and simple node IDs (N1, N2, ...). Groups or swimlanes become subgraphs.",
    "If the image is a photo, logo, screenshot of text, or decoration, use NOT_A_DIAGRAM. If it is too small, blurry or dense to transcribe reliably, use UNREADABLE and say why.",
  ].join("\n");
  function parseImageRead(text) {
    const st = (text.match(/STATUS:\s*\**\s*(DIAGRAM|TABLE|NOT_A_DIAGRAM|UNREADABLE)/i) || [])[1];
    const note = ((text.match(/NOTE:\s*(.*)/i) || [])[1] || "").trim().slice(0, 300);
    const ci = text.indexOf("===CONTENT===");
    const content = ci >= 0 ? text.slice(ci + 13).trim() : "";
    if (!st) return { status: "unreadable", note: "the model's reply could not be understood" };
    const s = st.toUpperCase();
    if ((s === "DIAGRAM" || s === "TABLE") && content) return { status: "diagram", note, content };
    return { status: s === "NOT_A_DIAGRAM" ? "not_diagram" : "unreadable", note };
  }
  // Reads every picture not read yet. Runs before the analysis, the draft and generation.
  async function readDiagramImages(report) {
    const todo = pendingImages();
    if (!todo.length) return;
    const reads = state.baseline.imageReads = state.baseline.imageReads || {};
    if (!baselineImages.length) return;                // images lost (page reloaded): they stay "not read"
    if (!(await imagesSupported())) {
      todo.forEach((id) => { reads[id] = { status: "failed", note: "this connection can't send images to the model" }; });
      save(); return;
    }
    for (let k = 0; k < todo.length; k++) {
      const img = baselineImages.find((x) => x.id === todo[k]);
      if (!img) continue;
      report("Reading diagram " + (k + 1) + " of " + todo.length + " (" + img.where + ") from its image…");
      try {
        const hint = img.hint && img.hint.length ? "\nText found in the drawing file itself (exact spellings; use these, and only where you can see them in the image): " + img.hint.join(" | ") : "";
        const res = await sample(READ_IMAGE_PROMPT + (img.alt ? "\nThe image's alt text (for context only): " + img.alt : "") + hint, { images: [img.blob], modelTier: "default", cache: false, hostTools: false });
        reads[img.id] = parseImageRead(res.text || "");
      } catch (e) {
        if (e && e.code === "rate_limited") { report("Rate limited while reading images. Try again in a minute."); throw e; }
        reads[img.id] = { status: "failed", note: (e && e.code === "images_unsupported") ? "this model or VS Code version can't take images" : ((e && e.message) || "the request failed").slice(0, 160) };
      }
      save();
    }
  }
  function diagramSummary() {
    const b = state.baseline, d = (b.converted && b.converted.diagrams) || {};
    const parts = [];
    if (d.shapes) parts.push(d.shapes + " rebuilt from PowerPoint shapes");
    if (d.smartart) parts.push(d.smartart + " SmartArt rebuilt from its structure");
    if (d.charts) parts.push(d.charts + " chart" + (d.charts === 1 ? "" : "s") + " converted to " + (d.charts === 1 ? "a table" : "tables"));
    if (d.mermaid) parts.push(d.mermaid + " Mermaid diagram" + (d.mermaid === 1 ? "" : "s") + " kept as is");
    const ids = b.imageIds || [], reads = imageReads();
    if (ids.length) {
      const c = { diagram: 0, not_diagram: 0, bad: 0, pending: 0 };
      ids.forEach((id) => { const r = reads[id]; if (!r) c.pending++; else if (r.status === "diagram") c.diagram++; else if (r.status === "not_diagram") c.not_diagram++; else c.bad++; });
      if (c.diagram) parts.push(c.diagram + " read from " + (c.diagram === 1 ? "an image" : "images") + " (verify)");
      if (c.not_diagram) parts.push(c.not_diagram + " image" + (c.not_diagram === 1 ? "" : "s") + " not a diagram");
      if (c.bad) parts.push(c.bad + " image" + (c.bad === 1 ? "" : "s") + " couldn't be read (Diagram only)");
      if (c.pending) parts.push(c.pending + " picture" + (c.pending === 1 ? "" : "s") + (baselineImages.length ? " to read from the image when you analyze, draft or start generation" : " not read: upload the file again to read " + (c.pending === 1 ? "it" : "them")));
    }
    if (d.linked) parts.push(d.linked + " linked image" + (d.linked === 1 ? "" : "s") + " not available");
    if (d.vectorDrawn) parts.push(d.vectorDrawn + " EMF/WMF drawing" + (d.vectorDrawn === 1 ? "" : "s") + " converted to " + (d.vectorDrawn === 1 ? "an image" : "images") + " for reading");
    if (d.oleObjects) parts.push(d.oleObjects + " embedded object" + (d.oleObjects === 1 ? "" : "s") + " (for example Visio) read from " + (d.oleObjects === 1 ? "its" : "their") + " preview");
    if (d.unreadable) parts.push(d.unreadable + " chart" + (d.unreadable === 1 ? "" : "s") + ", drawing" + (d.unreadable === 1 ? "" : "s") + " or object" + (d.unreadable === 1 ? "" : "s") + " not readable");
    return parts.join("; ");
  }

  // ---- Coverage analysis ----
  function extractJson(text) {
    const t = text.replace(/^[\s\S]*?```(?:json)?\s*\n(?=\{)/, "").replace(/\n```[\s\S]*$/, "");
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a < 0 || b <= a) throw new Error("The analysis did not return JSON.");
    return JSON.parse(t.slice(a, b + 1));
  }
  function coveragePrompt() {
    return [
      "You are analysing an existing L3 domain architecture specification that an enterprise architect uploaded as a baseline, for the skill below.",
      "<skill>\n" + SKILL + "\n</skill>",
      "Task: report what the baseline actually contains for each area below, so the architect can see its coverage before generating. Do NOT generate any specification content, do NOT infer or complete anything, and do not use outside knowledge.",
      "Status per area: found (everything the area needs is stated), partial (some of it is stated), vague (stated only approximately or qualitatively, e.g. \"high availability\" or \"most claims\"), missing (nothing stated).",
      "Content marked [DIAGRAM …] was rebuilt from the document's diagrams and counts as found; say so in diagram_note (for one read from an image, add that it needs verifying). Content in [Diagram only …] or [Image …] markers was not readable: mention it in diagram_note and treat what it may contain as missing.",
      "Areas (id: name — what it needs):",
      COVERAGE_AREAS.map((a) => "- " + a.id + ": " + a.area + " — " + a.detail).join("\n"),
      "Also copy these form values from the baseline, so the form can be filled from it: scope (in scope and out of scope), drivers (business drivers or objectives, one per line, with the target-state horizon if stated), stakeholders (domain owner, sponsor and consumers, one per line), version, status, author, reviewers. Copy them as stated, as plain text without Markdown tables; use an empty string for anything the baseline doesn't state. Never invent or complete them.",
      "Reply with ONLY a JSON object, no prose: {\"areas\":[{\"id\":\"<area id>\",\"status\":\"found|partial|vague|missing\",\"where\":\"<slides, pages or headings, or —>\",\"found\":[\"<short factual item, with counts where useful>\"],\"gaps\":[\"<what is missing or vague, specifically>\"],\"diagram_note\":\"<optional>\"}],\"form\":{\"scope\":\"\",\"drivers\":\"\",\"stakeholders\":\"\",\"version\":\"\",\"status\":\"\",\"author\":\"\",\"reviewers\":\"\"}}",
      "Include every area id exactly once. Keep each item under 25 words and at most 5 items per list.",
      "<baseline_specification file=\"" + state.baseline.name.replace(/"/g, "") + "\">\n" + baselineText() + "\n</baseline_specification>",
    ].join("\n\n");
  }
  function normaliseCoverage(obj) {
    const byId = {};
    ((obj && obj.areas) || []).forEach((a) => { if (a && a.id) byId[a.id] = a; });
    return COVERAGE_AREAS.map((def) => {
      const a = byId[def.id];
      if (!a) return { id: def.id, status: "missing", where: "—", found: [], gaps: ["Not reported by the analysis: re-analyze, or the phases will ask"] };
      const list = (v) => (Array.isArray(v) ? v : v ? [v] : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 8);
      return { id: def.id, status: COV_LABEL[a.status] ? a.status : "partial", where: String(a.where || "—").slice(0, 80), found: list(a.found), gaps: list(a.gaps), diagram_note: a.diagram_note ? String(a.diagram_note).slice(0, 300) : "" };
    });
  }
  async function analyzeBaseline() {
    if (!state.baseline || baselineBusy || !live()) return;
    baselineBusy = true; renderBaseline();
    const status = $("baselineStatus");
    const report = (t) => { status.hidden = false; status.querySelector("span").textContent = t; };
    try {
      await readDiagramImages(report);
      report("Analyzing the baseline… one model call, reading only what the document states (no MCP tools are called).");
      const res = await sample(coveragePrompt(), { modelTier: "complex", cache: false, hostTools: false });
      const obj = extractJson(res.text || "");
      state.baseline.coverage = normaliseCoverage(obj);
      prefillFromBaseline(obj && obj.form);
      state.baseline.coverageAt = new Date().toLocaleString();
      state.baseline.additions = state.baseline.additions || {};
      status.hidden = true;
    } catch (e) {
      report("The analysis did not complete: " + ((e && e.message) || e) + (e && e.code === "rate_limited" ? " Please wait a minute." : "") + " Click Analyze baseline to try again.");
    } finally { baselineBusy = false; save(); renderBaseline(); }
  }
  function renderCoverage() {
    const box = $("coverage");
    const cov = state.baseline && state.baseline.coverage;
    box.hidden = !cov;
    if (!cov) return;
    const adds = state.baseline.additions || {};
    $("covWhen").textContent = state.baseline.coverageAt || "";
    const counts = { found: 0, partial: 0, vague: 0, missing: 0 };
    cov.forEach((a) => { counts[a.status]++; });
    const added = COVERAGE_AREAS.filter((d) => meaningful(adds[d.id])).length;
    $("covSummary").innerHTML = Object.keys(counts).map((k) => '<span class="chip st-' + k + '">' + COV_LABEL[k] + ": " + counts[k] + "</span>").join("") +
      '<span class="chip st-added">Your additions: ' + added + "</span>";
    const gapsOnly = $("covGapsOnly").checked;
    const rows = $("covRows");
    const open = new Set(Array.from(rows.querySelectorAll("details[open]")).map((d) => d.dataset.id));
    rows.innerHTML = cov.filter((a) => !gapsOnly || a.gaps.length || a.status !== "found").map((a) => {
      const def = COVERAGE_AREAS.find((d) => d.id === a.id);
      return '<details class="cov-row" data-id="' + a.id + '"' + (open.has(a.id) ? " open" : "") + "><summary>" +
        '<span class="area">' + esc(def.area) + "<small>" + esc(def.phase) + "</small></span>" +
        '<span class="chip st-' + a.status + '">' + COV_LABEL[a.status] + "</span>" +
        '<span class="where">' + esc(a.where) + "</span>" +
        '<span class="added">' + (meaningful(adds[a.id]) ? "✓ Added" : "") + "</span></summary>" +
        '<div class="cov-body"><div><h4>Found in the baseline</h4>' +
          (a.found.length ? "<ul>" + a.found.map((f) => "<li>" + esc(f) + "</li>").join("") + "</ul>" : '<p class="hint">Nothing in the readable content.</p>') +
          (a.gaps.length ? '<h4>Missing or vague</h4><ul class="gaps">' + a.gaps.map((g) => "<li>" + esc(g) + "</li>").join("") + "</ul>" : "") +
          (a.diagram_note ? '<div class="diag-note">' + esc(a.diagram_note) + "</div>" : "") +
          (def.tool ? '<div class="tools-note">' + esc(def.tool) + "</div>" : "") +
        '</div><div><label class="add">Add what\'s missing (optional)<textarea rows="4" data-add="' + a.id + '"></textarea></label>' +
          '<p class="hint">Not required. If you leave it empty, you\'re asked about the gaps in ' + esc(def.phase) + ".</p></div></div></details>";
    }).join("");
    rows.querySelectorAll("[data-add]").forEach((t) => {
      t.value = adds[t.dataset.add] || "";
      t.addEventListener("input", () => {
        state.baseline.additions = state.baseline.additions || {};
        state.baseline.additions[t.dataset.add] = t.value;
        t.closest(".cov-row").querySelector(".added").textContent = meaningful(t.value) ? "✓ Added" : "";
        const n = COVERAGE_AREAS.filter((d) => meaningful(state.baseline.additions[d.id])).length;
        const chip = $("covSummary").querySelector(".st-added"); if (chip) chip.textContent = "Your additions: " + n;
        save(); updateAutoToggle();
      });
    });
  }
  // The architect's additions, labelled by area, for the phase prompts.
  function additionsBlock() {
    const adds = (state.baseline && state.baseline.additions) || {};
    return COVERAGE_AREAS.filter((d) => meaningful(adds[d.id]))
      .map((d) => "### Architect additions: " + d.area + " (for " + d.phase + ")\n" + adds[d.id].trim()).join("\n\n");
  }
  function coverageTable() {
    const cov = state.baseline && state.baseline.coverage;
    if (!cov) return "";
    const adds = state.baseline.additions || {};
    return "| Area | Status | Where | Found | Missing or vague | Architect added |\n|---|---|---|---|---|---|\n" + cov.map((a) => {
      const def = COVERAGE_AREAS.find((d) => d.id === a.id);
      const c = (l) => l.join("; ").replace(/\|/g, "/") || "—";
      return "| " + def.area + " | " + COV_LABEL[a.status] + " | " + a.where.replace(/\|/g, "/") + " | " + c(a.found) + " | " + c(a.gaps.concat(a.diagram_note ? [a.diagram_note] : [])) + " | " + (meaningful(adds[a.id]) ? "Yes" : "No") + " |";
    }).join("\n");
  }

  // ---- Update mode: fill the form from the baseline ----
  // Only empty fields are filled, so nothing the architect typed is overwritten. The version is the next
  // major version and the status Draft. Filled fields are tagged "From the baseline" until edited.
  const PREFILL = ["scope", "drivers", "stakeholders", "author", "reviewers"];
  function prefillFromBaseline(form) {
    if (!form || typeof form !== "object" || !state.baseline) return;
    const f = $("intakeForm"), pre = state.baseline.prefill = state.baseline.prefill || {};
    const val = (k) => String(form[k] == null ? "" : form[k]).trim();
    PREFILL.forEach((k) => {
      const v = val(k);
      if (!meaningful(v) || f.elements[k].value.trim()) return;
      f.elements[k].value = v; f.elements[k].classList.remove("invalid"); pre[k] = v;
    });
    const ver = val("version"), m = ver.match(/^v?(\d+)(?:\.\d+)*$/i);
    if (m && !f.elements.version.value.trim()) { f.elements.version.value = (+m[1] + 1) + ".0"; pre.version = f.elements.version.value; pre.versionWas = ver; }
    if (!f.elements.status.value.trim()) { f.elements.status.value = "Draft"; pre.status = "Draft"; pre.statusWas = val("status"); }
    state.intake = readForm(); save(); renderBaseTags();
  }
  function renderBaseTags() {
    const pre = (state.baseline && state.baseline.prefill) || {}, f = $("intakeForm");
    document.querySelectorAll("#intakeForm .base-tag").forEach((t) => {
      const k = t.dataset.for, v = pre[k];
      t.hidden = v == null;
      if (v == null) return;
      const same = f.elements[k].value.trim() === String(v).trim();
      t.classList.toggle("changed", !same);
      t.textContent = !same ? "Changed from the baseline"
        : k === "version" ? "Proposed from the baseline" + (pre.versionWas ? ": " + pre.versionWas + " → " + v : "")
        : k === "status" ? "Proposed" + (pre.statusWas ? " (baseline: " + pre.statusWas + ")" : "")
        : "From the baseline";
    });
    const banner = $("modeBanner");
    banner.hidden = !state.baseline;
    if (state.baseline) {
      banner.innerHTML = "<strong>Updating " + esc(state.baseline.name) + ".</strong> " + (Object.keys(pre).length
        ? "Fields filled from it are tagged <em>From the baseline</em>: change only what's different; anything you leave is kept. "
        : "Click <strong>Analyze baseline</strong> to fill the fields from it. ") +
        "Things it never covered go in the Baseline coverage panel; changes since it go in Source material.";
    }
  }

  // ---- Baseline draft: one call per section, only from the baseline ----
  const DRAFT_SECTIONS = [
    { id: "s2", title: "Current State Business Capability Map", heading: "## 2. Current State Business Capability Map", phase: 1 },
    { id: "s3", title: "Target State Business Capability Map", heading: "## 3. Target State Business Capability Map", phase: 2 },
    { id: "s4", title: "Current State Application Landscape", heading: "## 4. Current State Application Landscape", phase: 3 },
    { id: "s5", title: "Target State Application Landscape", heading: "## 5. Target State Application Landscape", phase: 4 },
    { id: "s6", title: "Domain Data Strategy", heading: "## 6. Domain Data Strategy", phase: 5 },
    { id: "s7", title: "Non-Functional Requirements", heading: "## 7. Non-Functional Requirements", phase: 6 },
    { id: "s1", title: "Executive Summary (from what was found)", heading: "## 1. Executive Summary", phase: 7 },
    { id: "app", title: "Appendices A–B: glossary and gaps", heading: "## Appendix A: Glossary", phase: 8 },
  ];
  const DRAFT_RULES = [
    "BASELINE DRAFT MODE. You are writing one section of a draft that shows what an existing specification already contains, in this skill's structure. It is not the validated specification.",
    "- Use ONLY the content of <baseline_specification>. Do not ask questions, do not propose anything, do not use MCP tools or outside knowledge, and never infer, complete or correct facts.",
    "- Keep the skill's section headings, table columns and conventions. Keep the baseline's capability, NFR and use case IDs; where it gives no capability IDs, assign CAP-01, CAP-02… as the skill says.",
    "- Application IDs: never number applications yourself (no APP01). If the appinfo_lookup tool is available (the architect's AppInfo spreadsheet), look up every application by name or by any ID the baseline gives. One match with an app_id: use that app_id, marked once in the cell as [From AppInfo: <app_id_from>], and if the baseline gave a different ID add (baseline: <its ID>). Several matches: keep the baseline's ID if any, else write [Vague: several AppInfo matches: <app_id application_name, …>]. Not found, or app_id is null: keep the baseline's ID if it gives one, else write [Not in baseline: application ID]. Without the tool: keep the baseline's ID if any, else write [Not in baseline: application ID].",
    "- Mark every gap in place, never leaving a cell empty: [Not in baseline: <what is missing>]. Keep approximate or qualitative content as written and flag it: [Vague: <why>].",
    "- Keep non-standard values as stated and flag them, e.g. a disposition 'Replace' stays 'Replace [Vague: not a TIME disposition]'.",
    "- Content from a [DIAGRAM …] block: use it and mark its source once where used, e.g. [From diagram: slide 8, converted from PowerPoint shapes] or [From diagram: page 3, read from an image: verify]. Reproduce such diagrams as Mermaid without adding or removing nodes, edges or labels.",
    "- Content in [Diagram only …] or [Image …] markers was not readable: write [Diagram only: <where and what it seems to be, from its surrounding text only>].",
    "- Draw the skill's other diagrams only where the baseline's content fully supports them; otherwise write [Not drawn: <why>]. Mermaid must be valid and must never contain these bracket markers.",
    "- Reply with only the Markdown for this section, starting with its heading. No preamble.",
  ].join("\n");
  function draftPrompt(sec, done) {
    const extra = {
      s1: "Write the Executive Summary (about one page) ONLY from the draft sections in <draft_sections>, limited to what was found. End with a paragraph headed **What this draft cannot yet say.** that states the most important gaps and counts the [Not in baseline], [Vague] and [Diagram only] markers across the draft.",
      app: "Write '## Appendix A: Glossary' (terms and acronyms that appear in the baseline, defined only as the baseline defines them; otherwise [Not in baseline: definition]) and '## Appendix B: Gaps and Vague Items' (a table: Section | Missing | Vague | Diagram only | From a diagram (verify) | From AppInfo | Supplied in (phase), counting the markers in <draft_sections>, with a total row; then list the diagrams that were and were not converted, and the applications still without an application ID). Do not write Appendix C.",
    }[sec.id] || "Write section " + sec.heading.replace(/^## /, "") + " as the skill's Phase " + sec.phase + " defines it, from the baseline only.";
    return [
      "<skill>\n" + SKILL + "\n</skill>",
      DRAFT_RULES,
      "Domain: L3 domain \"" + (state.intake.domainName || "[Not in baseline]") + "\", parent L4 domain \"" + (state.intake.parentL4 || "[Not in baseline]") + "\".",
      "<baseline_specification file=\"" + state.baseline.name.replace(/"/g, "") + "\">\n" + baselineText() + "\n</baseline_specification>",
      done.length ? "<draft_sections>\n" + done.join("\n\n") + "\n</draft_sections>" : "",
      "Now write: " + sec.title + ". " + extra,
    ].filter(Boolean).join("\n\n");
  }
  function draftMarkdown() {
    const d = state.baseline && state.baseline.draft;
    if (!d) return "";
    const i = state.intake;
    const src = state.baseline.name + (state.baseline.converted && state.baseline.converted.count ? " (" + state.baseline.converted.count + ")" : "");
    const dc = "## Document Control\n\n| Field | Value |\n|---|---|\n" +
      [["L3 domain", i.domainName || "[Not in baseline]"], ["Parent L4 domain", i.parentL4 || "[Not in baseline]"], ["Baseline document", src],
        ["Status", "Baseline draft: not validated, not for approval"], ["Date", (d.at || localDate()) + " (date of this draft)"]]
        .map(([k, v]) => "| " + k + " | " + String(v).replace(/\|/g, "/") + " |").join("\n");
    const head = "# " + (i.domainName || "Domain") + " — L3 Domain Architecture Specification (baseline draft)\n\n" +
      "> **Baseline draft: not validated, not for approval.** Generated only from " + src + ". Gaps are marked [Not in baseline: …], unclear content [Vague: …], " +
      "content converted from the baseline's diagrams [From diagram: …], and diagrams that couldn't be read [Diagram only: …]. Nothing was inferred, and no MCP tools were used." +
      (d.appinfoUsed ? " Application IDs were looked up in the architect's AppInfo spreadsheet and are marked [From AppInfo: …]." : "");
    const order = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "app"];
    const body = order.map((id) => d.sections[id] || (DRAFT_SECTIONS.find((s) => s.id === id).heading + "\n\n_Not generated._"));
    return [head, dc].concat(body, ["## Appendix C: Validation Results\n\nNot run. This is a baseline draft: the skill's validation checks run in the full generation, after every section is approved."]).join("\n\n");
  }
  async function generateDraft() {
    if (!state.baseline || baselineBusy || !live()) return;
    baselineBusy = true;
    state.baseline.draft = { sections: {}, status: {}, at: localDate() };
    state.viewing = "draft"; save(); render();
    try {
      await readDiagramImages((t) => { $("draftMsg").textContent = t; });
      const done = [];
      for (const sec of DRAFT_SECTIONS) {
        state.baseline.draft.status[sec.id] = "running"; renderDraftSteps();
        $("draftMsg").textContent = "Generating " + sec.title + "…";
        // MCP tools stay off for the draft; the AppInfo lookup (the architect's own spreadsheet) is offered for application IDs.
        const tools = AI && AI.info() ? [AI.tool(() => { state.baseline.draft.appinfoUsed = true; })] : null;
        const res = await sample(draftPrompt(sec, done), Object.assign(tools ? { tools } : { cache: false }, { modelTier: "complex", hostTools: false }));
        let md = (res.text || "").trim().replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i, "$1");
        if (!/^##\s/.test(md)) md = sec.heading + "\n\n" + md;
        state.baseline.draft.sections[sec.id] = md;
        state.baseline.draft.status[sec.id] = "done";
        done.push(md); save(); renderDraftSteps();
      }
      $("draftMsg").textContent = "Draft ready: " + DRAFT_SECTIONS.length + " calls, one per section.";
    } catch (e) {
      const sec = DRAFT_SECTIONS.find((s) => state.baseline.draft.status[s.id] === "running");
      if (sec) state.baseline.draft.status[sec.id] = "failed";
      $("draftMsg").textContent = "The draft did not complete: " + ((e && e.message) || e) + (e && e.code === "rate_limited" ? " Please wait a minute." : "") + " Click Regenerate to try again.";
    } finally { baselineBusy = false; save(); renderDraft(); renderBaseline(); }
  }
  function gapCount(md) { return (md.match(/\[(Not in baseline|Vague|Diagram only|Not drawn)\b/g) || []).length; }
  function renderDraftSteps() {
    const d = state.baseline && state.baseline.draft;
    $("draftSteps").innerHTML = DRAFT_SECTIONS.map((s, k) => {
      const st = (d && d.status[s.id]) || "waiting";
      const label = st === "running" ? "Generating…" : st === "failed" ? "Failed" : st === "done" ? (gapCount(d.sections[s.id] || "") ? gapCount(d.sections[s.id]) + " gaps marked" : "Done") : "Waiting";
      return '<li class="' + st + '"><span class="ds-num">' + (k + 1) + '</span><span class="ds-title">' + esc(s.title) + '</span><span class="ds-state">' + label + "</span></li>";
    }).join("");
  }
  function markGaps(html) {   // highlight markers outside code blocks
    return html.split(/(<pre[\s\S]*?<\/pre>)/).map((part) => part.startsWith("<pre") ? part :
      part.replace(/\[(Not in baseline|Vague|Diagram only|Not drawn|From diagram|From AppInfo)(:[^\]]*)?\]/g, (m, kind) =>
        '<span class="gm gm-' + { "Not in baseline": "missing", "Vague": "vague", "Diagram only": "diagram", "Not drawn": "diagram", "From diagram": "fromdiag", "From AppInfo": "appinfo" }[kind] + '">' + m.slice(1, -1) + "</span>")).join("");
  }
  async function renderDraft() {
    const d = state.baseline && state.baseline.draft;
    if (!d) { $("draftBody").innerHTML = ""; return; }
    $("draftTitle").textContent = "Draft from " + state.baseline.name;
    renderDraftSteps();
    const complete = DRAFT_SECTIONS.every((s) => d.status[s.id] === "done");
    $("draftActions").hidden = baselineBusy;
    $("draftBody").hidden = baselineBusy && !complete;
    if (!baselineBusy) await renderMd($("draftBody"), draftMarkdown(), markGaps);
  }

  function renderBaselineTools() {
    const b = state.baseline;
    const tools = $("baselineTools");
    tools.hidden = !b;
    if (!b) { $("coverage").hidden = true; return; }
    const canRun = live();
    $("analyzeBtn").disabled = baselineBusy || !canRun;
    $("draftBtn").disabled = baselineBusy || !canRun;
    $("analyzeBtn").textContent = b.coverage ? "Re-analyze baseline" : "Analyze baseline";
    $("viewDraftBtn").hidden = !b.draft;
    $("baselineToolsNote").textContent = canRun ? "" : "Analyze and draft need a Claude connection (not available in copy/paste mode).";
    const ds = diagramSummary();
    $("diagSummary").hidden = !ds;
    $("diagSummary").textContent = ds ? "Diagrams: " + ds + "." : "";
    renderCoverage();
  }

  // ---------- AppInfo spreadsheet (session only) ----------
  const AI = window.L3_APPINFO;
  function renderAppinfo() {
    if (SRC) SRC.render();   // application IDs in the Applications table come from AppInfo
    const info = AI && AI.info();
    const box = $("appinfoInfo");
    box.classList.remove("ai-error");
    box.hidden = !info; $("appinfoTry").hidden = !info;
    if (!info) { box.innerHTML = ""; $("appinfoResults").innerHTML = ""; return; }
    box.innerHTML = '<div class="appinfo-top"><span><strong>AppInfo loaded:</strong> ' + esc(info.name) +
      (info.sheet ? " · sheet <strong>" + esc(info.sheet) + "</strong>" + (info.otherSheets.length ? " (other sheets ignored: " + esc(info.otherSheets.join(", ")) + ")" : "") : "") +
      " · <strong>" + info.rows.toLocaleString() + "</strong> applications</span></div>" +
      '<div class="appinfo-cols"><span class="ok">✓ distributed_id</span><span class="ok">✓ mainframe_id</span><span class="ok">✓ Dist (MF) ID</span><span class="ok">✓ application_name</span>' +
      (info.extraColumns ? '<span class="hint" style="margin:0">' + info.extraColumns + " other columns not used</span>" : "") + "</div>" +
      '<p class="hint" style="margin:6px 0 0">App ID used: <strong>mainframe_id</strong> or <strong>Dist (MF) ID</strong>, whichever has a value; <strong>Dist (MF) ID</strong> when they differ. If neither has a value, the application has no official ID and you\'re asked for it. In memory for this session only.' +
      (live() ? "" : " The model can only search it when connected to Claude (not in copy/paste mode).") + "</p>";
    const b = document.createElement("button"); b.type = "button"; b.className = "btn btn-ghost"; b.textContent = "Remove";
    b.onclick = () => { AI.clear(); $("appinfoQ").value = ""; renderAppinfo(); };
    box.querySelector(".appinfo-top").appendChild(b);
  }
  function appinfoSearch() {
    const r = AI.lookup($("appinfoQ").value), out = $("appinfoResults");
    if (r.error) { out.innerHTML = '<p class="hint">' + esc(r.error) + "</p>"; return; }
    if (!r.total_matches) { out.innerHTML = '<p class="hint">No match. The model would ask whether the application has an official ID; if not, it is numbered APP01, APP02…</p>'; return; }
    const cols = [["distributed_id", "distributed_id"], ["mainframe_id", "mainframe_id"], ["dist_mf_id", "Dist (MF) ID"], ["application_name", "application_name"]];
    out.innerHTML = '<p class="hint">' + r.total_matches + " match" + (r.total_matches === 1 ? "" : "es") + (r.total_matches > 1 ? ": the model would ask you which one." : ".") +
      (r.more_not_shown ? " Showing the first " + r.matches.length + "." : "") + "</p><table><thead><tr>" + cols.map(([, l]) => "<th>" + esc(l) + "</th>").join("") + "<th>App ID used</th></tr></thead><tbody>" +
      r.matches.map((m) => "<tr>" + cols.map(([f, l]) => '<td class="' + (m.matched_on === l ? "hit" : "") + '">' + esc(m[f] || "—") + "</td>").join("") +
        "<td>" + (m.app_id ? '<span class="chosen">' + esc(m.app_id) + '</span> <span class="hint">(' + esc(m.app_id_from) + (m.note ? "; " + esc(m.note) : "") + ")</span>"
          : '<span class="ask">No official application ID: the model asks you for it</span>') + "</td></tr>").join("") + "</tbody></table>";
  }
  if (AI) {
    $("appinfoInput").addEventListener("change", async (e) => {
      const file = e.target.files[0]; e.target.value = "";
      if (!file) return;
      const box = $("appinfoInfo"); box.hidden = false; box.textContent = "Reading " + file.name + "…";
      try { await AI.load(file); renderAppinfo(); }
      catch (err) { AI.clear(); renderAppinfo(); box.hidden = false; box.classList.add("ai-error"); box.textContent = "Couldn't use " + file.name + ": " + ((err && err.message) || err); }
    });
    $("appinfoGo").onclick = appinfoSearch;
    $("appinfoQ").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); appinfoSearch(); } });
  }
  // The lookup tool for a phase, when a spreadsheet is loaded and the model can call tools.
  function phaseTools(ph) {
    if (!AI || !AI.info() || !live()) return null;
    return [AI.tool((query, r) => { ph.toolsUsed = (ph.toolsUsed || []).concat(["AppInfo lookup"]); })];
  }

  // ---------- Source material built from the architect's documents ----------
  if (window.L3_SOURCES) {
    SRC = window.L3_SOURCES.create({
      state: () => state, save, live, sample: () => sample, imagesSupported, AI,
      isUpdate: () => !!state.baseline,
      baselineText, skill: () => SKILL, extractJson,
      coverageGaps: () => ((state.baseline && state.baseline.coverage) || []).filter((a) => a.status !== "found").map((a) => ({ id: a.id, area: COVERAGE_AREAS.find((d) => d.id === a.id).area })),
      areaName: (id) => (COVERAGE_AREAS.find((d) => d.id === id) || {}).area || "",
      sourcesField: () => $("intakeForm").elements.sources,
      fieldChanged: () => { state.intake = readForm(); save(); updateAutoToggle(); },
    });
  }

  // ---------- Sample data ----------
  const SAMPLE = window.L3_SAMPLE;
  let sampleArmed = false;
  function formHasInput() {
    const o = readForm();
    return Object.values(o).some((v) => v) || state.files.length > 0;
  }
  function loadSample() {
    const btn = $("loadSampleBtn");
    if (formHasInput() && !sampleArmed) {
      sampleArmed = true;
      btn.textContent = "Click again to replace";
      setTimeout(() => { sampleArmed = false; btn.textContent = "Load sample data"; }, 4000);
      return;
    }
    sampleArmed = false; btn.textContent = "Load sample data";
    const f = $("intakeForm");
    f.reset();
    Object.entries(SAMPLE.fields).forEach(([k, v]) => { if (f.elements[k]) f.elements[k].value = v; });
    state.files = SAMPLE.files.map((x) => ({ name: x.name, text: x.text }));
    state.intake = readForm();
    document.querySelectorAll("#intakeForm .invalid").forEach((el) => el.classList.remove("invalid"));
    $("intakeError").hidden = true;
    save(); renderFiles(); updateAutoToggle();
    const msg = $("sampleMsg");
    msg.hidden = false;
    msg.innerHTML = "<strong>Sample loaded:</strong> " + esc(SAMPLE.title) + ". All fields are filled, including the source material box. " +
      "If a phase still asks questions, the auto-answer option below answers them for you; you still approve each phase to continue. " +
      "Click <strong>Start generation</strong> to begin. Clear the Parent L4 domain first if you want to see the required-field check.";
  }
  // True only when the form holds the sample exactly as shipped, so auto-answers
  // can never be invented for an architect's real data.
  function isUnmodifiedSample(o) {
    if (!SAMPLE || !SAMPLE.fields || state.files.length) return false;
    if (state.baseline && !(SAMPLE.baseline && state.baseline.text === SAMPLE.baseline.text)) return false;
    // With the sample baseline, the sample's form values change slightly (for example version 2.0).
    const expected = Object.assign({}, SAMPLE.fields, state.baseline ? (SAMPLE.baseline.fields || {}) : {});
    const keys = new Set(Object.keys(expected).concat(Object.keys(o)));
    for (const k of keys) if ((o[k] || "").trim() !== (expected[k] || "").trim()) return false;
    return true;
  }
  function updateAutoToggle() { $("autoAnswerWrap").hidden = !isUnmodifiedSample(readForm()); }
  if (SAMPLE && SAMPLE.fields) { $("sampleBar").hidden = false; $("loadSampleBtn").onclick = loadSample; }
  if (SAMPLE && SAMPLE.docs && SAMPLE.docs.length && SRC) {
    $("srcSampleBtn").hidden = false;
    $("srcSampleBtn").onclick = () => {
      $("srcSampleBtn").disabled = true;
      SRC.addFiles(SAMPLE.docs.map((d) => new File([d.text], d.name, { type: d.type || "text/plain" }))).finally(() => { $("srcSampleBtn").disabled = false; });
    };
  }
  if (SAMPLE && SAMPLE.baseline) {
    $("sampleBaselineBtn").hidden = false;
    $("sampleBaselineBtn").onclick = () => {
      // If the form holds the sample, apply the sample baseline's form values (for example version 2.0).
      const f = $("intakeForm");
      const sampleLoaded = Object.keys(SAMPLE.fields).every((k) => (f.elements[k] ? f.elements[k].value.trim() : "") === String(SAMPLE.fields[k]).trim());
      if (sampleLoaded) Object.entries(SAMPLE.baseline.fields || {}).forEach(([k, v]) => { if (f.elements[k]) f.elements[k].value = v; });
      setBaseline(SAMPLE.baseline.name, SAMPLE.baseline.text);
    };
  }

  $("intakeForm").addEventListener("input", () => { state.intake = readForm(); save(); updateAutoToggle(); renderBaseTags(); });
  $("intakeForm").addEventListener("submit", (e) => {
    e.preventDefault();
    // Built source material not added to the form (or changed since): ask first. Also tidies empty outline headings.
    if (SRC && !SRC.preSubmit(() => $("intakeForm").requestSubmit())) return;
    const o = readForm(); state.intake = o;
    const missing = validateIntake(o);
    const err = $("intakeError");
    if (missing.length) {
      err.hidden = false;
      err.innerHTML = "<strong>Generation stopped — required context is missing.</strong> The skill never assumes content, so please provide:<ul>" +
        missing.map((m) => "<li>" + esc(m) + "</li>").join("") + "</ul>";
      state.phases[0].status = state.started ? state.phases[0].status : "needs_input";
      save(); renderTracker(); err.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    err.hidden = true;
    // (Re)start from Phase 0 with the current context.
    const files = state.files, baseline = state.baseline, src = state.src;
    state = freshState(); state.intake = o; state.files = files; state.baseline = baseline; state.src = src; state.started = true;
    state.autoAnswer = $("autoAnswerChk").checked && isUnmodifiedSample(o);
    state.viewing = 0; save();
    if (state.baseline && pendingImages().length && baselineImages.length && live()) {
      baselineBusy = true; state.phases[0].status = "generating"; render();
      $("streamBox").hidden = false; $("streamText").textContent = "";
      readDiagramImages((t) => { $("streamLabel").textContent = t; })
        .catch(() => {}).finally(() => { baselineBusy = false; startPhase(0); });
      return;
    }
    startPhase(0);
  });

  // ---------- Prompt construction ----------
  function contextBlock() {
    const i = state.intake, L = [];
    const add = (label, v) => { if (meaningful(v)) L.push("### " + label + "\n" + v); };
    add("L3 domain name (the domain this specification covers)", i.domainName); add("Parent L4 domain", i.parentL4 || i.l1l2); add("Scope boundary", i.scope);
    add("Business drivers, objectives, horizon", i.drivers); add("Stakeholders", i.stakeholders);
    add("Frameworks / conventions", i.frameworks);
    const meta = ["version", "author", "status", "reviewers"].filter((k) => meaningful(i[k])).map((k) => k + ": " + i[k]);
    meta.push("date: " + localDate() + " (date of this generation run; use it as the Document Control date)");
    L.push("### Document metadata\n" + meta.join("\n"));
    L.push("### Output format\nMarkdown document with tables and embedded Mermaid diagrams, assembled by the tool.");
    add("Source material and domain knowledge", i.sources);
    const extraAdds = additionsBlock();
    if (extraAdds) L.push("### Architect additions to the baseline, by area (these take precedence over the baseline)\n\n" + extraAdds);
    state.files.forEach((f) => { if (meaningful(f.text)) L.push("### Attached file: " + f.name + "\n```\n" + f.text + "\n```"); });
    return L.join("\n\n");
  }

  function approvedBlock(upTo) {
    const parts = [];
    for (let k = 0; k < upTo; k++) if (state.phases[k].approved) parts.push(state.phases[k].approved);
    return parts.length ? parts.join("\n\n---\n\n") : "(none yet)";
  }

  function phaseRules(p) {
    const extra = {
      0: "This is the intake checkpoint. In SECTION write '## Intake Summary' covering the L3 domain, its parent L4 domain, scope, drivers, stakeholders, sources received, additional conventions, output destination and document metadata, strictly from the context. In QUESTIONS list what is missing or unclear for the intake (do not ask for anything already supplied).",
      7: "Write the Executive Summary ONLY from the approved sections. Introduce no new facts. Roughly one page.",
      8: "Run every Phase 8 check against the approved sections. SECTION must contain exactly three headings: '## Appendix A: Glossary', '## Appendix B: Open Items & Assumptions' (every [TBC] item with owner) and '## Appendix C: Validation Results' (table: Check | Result | Notes). If a check fails and an approved section needs correcting, use NEEDS_INPUT and state the exact correction in QUESTIONS so the architect can reopen that phase.",
    }[p.id] || "";
    return [
      "<tool_protocol>",
      "You are executing " + p.title + " ONLY. Do not draft any other phase.",
      "Address the architect directly; they cannot see this protocol.",
      "Organisation domain hierarchy: the domain being specified is an L3 domain, and its parent is an L4 domain. Follow the skill's Domain hierarchy section.",
      "Reply in EXACTLY this format, with nothing before the STATUS line:",
      "STATUS: NEEDS_INPUT or READY_FOR_REVIEW",
      "===QUESTIONS===",
      "<numbered clarifying questions grouped by topic, offering options where helpful; or the single word None>",
      "===SECTION===",
      "<Markdown for this section starting with the heading '## " + p.heading + "'>",
      "",
      "Use NEEDS_INPUT whenever information this phase requires is missing, ambiguous or contradictory, or when a proposal needs the architect's confirmation. Include any draft that the supplied facts support and leave gaps visible; if the context contains nothing relevant to this phase, leave SECTION empty and ask.",
      "Use READY_FOR_REVIEW only when no open questions remain apart from items the architect explicitly deferred, which must appear as [TBC: <what is needed> — owner: <name if given>].",
      "Put diagrams in ```mermaid fenced blocks that follow the skill's diagram conventions and are syntactically valid.",
      "If tools are available to you (for example MCP tools for Knowledge OS, AppInfo or the enterprise NFR standards), use them as the skill requires: where the skill makes a tool the first source (Knowledge OS for current-state application data and data classification, Knowledge OS and then the AppInfo lookup for application IDs, the enterprise NFR standards for NFRs), use the tool first; otherwise use tools to look up what the architect has not supplied. Cite the tool as the source. Never call a tool to change or create anything. If no suitable tool is available, ask the architect. If a tool returns an error or does not respond within 2 minutes, do not call it again in this step: fall back to the architect's input for that data and note in the section that the tool was unavailable; where the architect's input does not provide the data, reply with STATUS: NEEDS_INPUT and ask for it rather than assuming.",
      extra,
      state.baseline ? "UPDATE MODE: the architect supplied an existing specification in <baseline_specification>. Follow the skill's 'Updating an existing specification' rules: start from the baseline's section that corresponds to this phase, carry forward what is still valid, apply the source precedence (MCP tools where the skill makes them first, then the architect's new input, then the baseline), keep baseline IDs, and never drop baseline content silently. The baseline may be incomplete" + (state.baseline.converted ? ", and here it was converted to text from a " + state.baseline.converted.kind + ": layout, diagrams, images and charts were not read" : "") + ". Use only what it actually states. Where it is missing, vague, ambiguous or contradictory for anything this phase needs, or where something is only referenced in a diagram, ask the architect (NEEDS_INPUT); never infer from slide or page titles alone, layout, or content you cannot see. [DIAGRAM …] blocks were rebuilt from the baseline's diagrams: use them as baseline content, cite the slide or page, and ask the architect to confirm anything read from an image or any unlabelled connection before relying on it. [Diagram only …] means a diagram could not be read. Draw this specification's own diagrams from its tables, not by copying the baseline's." + (state.baseline.prefill && state.baseline.prefill.drivers != null ? " The Business drivers field was filled from the baseline and then edited by the architect: a baseline driver that is no longer in it was deleted on purpose, so record it as Retired in the change log without asking." : "") + (p.id === 8 ? " SECTION must also contain '## Appendix D: Change Log' (table: Section | Change (Added / Updated / Removed) | Description | Source), covering every change from the baseline across all approved sections." : "") : "",
      AI && AI.info() && live() ? "APPINFO: the architect uploaded their AppInfo spreadsheet (" + AI.info().rows.toLocaleString() + " applications). Use the appinfo_lookup tool for every application whose App ID you need and that Knowledge OS did not provide, by name or by any ID you have, following the skill's Application IDs standard. It returns app_id already chosen by the rule; when app_id is null the application has no official ID, so ask the architect for it; when several rows match, ask which one is meant." : "",
      state.autoAnswer ? "TEST RUN with fictional sample data: use NEEDS_INPUT only when a fact the section requires is completely missing. For edge cases, timing nuances, cross-references between sections and wording choices, choose the simplest reading consistent with the source material and earlier answers, state it in the section as a confirmed decision, and do not ask about it." : "",
      "</tool_protocol>",
    ].join("\n");
  }

  function buildBase(i) {
    const p = PHASES[i];
    return [
      "You are running the skill below inside a web tool used by an enterprise architect. Follow it exactly, especially the core rules: never assume, separate facts from proposals, and stop to ask when information is missing.",
      "<skill>\n" + SKILL + "\n</skill>",
      phaseRules(p),
      "<architect_context>\n" + contextBlock() + "\n</architect_context>",
      state.baseline ? "<baseline_specification file=\"" + state.baseline.name.replace(/"/g, "") + "\"" + (state.baseline.converted ? " format=\"" + state.baseline.converted.kind + " converted to text\"" : "") + ">\n" + baselineText() + "\n</baseline_specification>" : "",
      state.baseline && state.baseline.coverage && i === 0 ? "<baseline_coverage analyzed=\"" + (state.baseline.coverageAt || "") + "\">\nThe architect already reviewed this analysis of the baseline's coverage. In the intake summary, show it as the Baseline coverage table (updated for the architect's additions) instead of analysing the baseline again.\n\n" + coverageTable() + "\n</baseline_coverage>" : "",
      "<approved_sections>\n" + approvedBlock(i) + "\n</approved_sections>",
      "Begin " + p.title + " now.",
    ].join("\n\n");
  }

  function messagesFor(i) {
    const ph = state.phases[i];
    return [{ role: "user", content: ph.base }].concat(ph.turns);
  }

  // ---------- Response parsing ----------
  function parse(raw) {
    const text = raw.replace(/^\s*```[a-z]*\n([\s\S]*?)\n```\s*$/i, "$1");
    const m = text.match(/STATUS:\s*\**\s*(NEEDS_INPUT|READY_FOR_REVIEW)/i);
    const qi = text.indexOf("===QUESTIONS==="), si = text.indexOf("===SECTION===");
    if (!m || si < 0) {
      return { status: "NEEDS_INPUT", malformed: true, section: "",
        questions: "The response did not follow the expected format, so it is shown as-is. Reply below to continue.\n\n" + raw };
    }
    let questions = qi >= 0 && qi < si ? text.slice(qi + 15, si).trim() : "";
    if (/^none\.?$/i.test(questions)) questions = "";
    return { status: m[1].toUpperCase(), questions, section: text.slice(si + 13).trim() };
  }

  // ---------- Phase engine ----------
  function startPhase(i) {
    const ph = state.phases[i];
    ph.base = buildBase(i); ph.turns = []; ph.parsed = null; ph.approved = "";
    ph.autoAnswers = []; ph.autoRounds = 0; ph.toolsUsed = [];
    state.current = Math.max(state.current, i); state.viewing = i;
    generate(i);
  }

  async function generate(i) {
    const ph = state.phases[i];
    $("errorBox").hidden = true;
    if (mode !== "live") { ph.status = ph.parsed ? ph.status : "needs_input"; save(); render(); showManual(i); return; }
    busy = true; ph.status = "generating"; save(); render();
    $("streamLabel").textContent = "Generating…";
    $("streamText").textContent = "";
    abortCtl = new AbortController();
    try {
      const tools = phaseTools(ph);
      const res = await sample(messagesFor(i), Object.assign(tools ? { tools } : { cache: false }, {
        modelTier: "complex", signal: abortCtl.signal,
        onText: ({ text }) => { $("streamText").textContent = text; const pre = $("streamText"); pre.scrollTop = pre.scrollHeight; },
      }));
      if (res.toolsUsed && res.toolsUsed.length) ph.toolsUsed = (ph.toolsUsed || []).concat(res.toolsUsed.filter((n) => n !== "AppInfo lookup"));
      accept(i, res.text);
    } catch (err) {
      busy = false;
      if (err && err.code === "not_granted") { mode = "manual"; $("connStatus").className = "conn conn-manual"; $("connStatus").textContent = "Manual mode (copy / paste)"; }
      ph.status = ph.parsed ? (ph.parsed.status === "READY_FOR_REVIEW" ? "review" : "needs_input") : "not_started";
      // Drop the unanswered user turn so it can be resent.
      if (ph.turns.length && ph.turns[ph.turns.length - 1].role === "user") ph.pendingReply = ph.turns.pop().content;
      save(); render();
      const box = $("errorBox"); box.hidden = false;
      box.innerHTML = "<strong>Generation did not complete.</strong> " + esc((err && err.message) || String(err)) +
        (err && err.code === "rate_limited" ? " Please wait a minute before retrying." : "") +
        ' <button class="btn" type="button" id="retryBtn">Retry</button>';
      $("retryBtn").onclick = () => retry(i);
      if (mode === "manual") showManual(i);
    }
  }

  function retry(i) {
    const ph = state.phases[i];
    if (ph.pendingReply) { ph.turns.push({ role: "user", content: ph.pendingReply }); ph.pendingReply = null; }
    if (!ph.base) ph.base = buildBase(i);
    generate(i);
  }

  function accept(i, raw) {
    const ph = state.phases[i];
    busy = false;
    ph.turns.push({ role: "assistant", content: raw });
    ph.parsed = parse(raw);
    ph.status = ph.parsed.status === "READY_FOR_REVIEW" ? "review" : "needs_input";
    save(); render();
    if (ph.status === "needs_input" && state.autoAnswer && mode === "live" && !ph.parsed.malformed &&
        ph.parsed.questions && (ph.autoRounds || 0) < MAX_AUTO_ROUNDS) autoAnswer(i);
  }

  // ---------- Auto-answer (sample testing only) ----------
  const MAX_AUTO_ROUNDS = 3;
  const RESOLVE_NOTE = "Domain owner instruction for this test run: if these answers raise any further minor point, resolve it yourself with the simplest option consistent with the source material and earlier answers, record it in the section as a confirmed decision, and return READY_FOR_REVIEW instead of asking again.";
  const RESOLVE_ALL = "Domain owner instruction for this test run: resolve every open question above yourself, choosing the simplest option consistent with the source material and earlier answers. Record each choice in the section as a confirmed decision, do not mark anything [TBC], and return READY_FOR_REVIEW.";
  function resolveAutomatically(i) {
    const ph = state.phases[i];
    ph.autoAnswers = (ph.autoAnswers || []).concat([{ questions: ph.parsed.questions, answers: "(Resolved by the skill using the simplest option consistent with the source material.)" }]);
    ph.turns.push({ role: "user", content: RESOLVE_ALL });
    save(); generate(i);
  }
  async function autoAnswer(i) {
    const ph = state.phases[i];
    const earlier = [];
    state.phases.forEach((p, k) => (p.autoAnswers || []).forEach((a) => earlier.push("Phase " + k + ":\n" + a.answers)));
    const prompt = [
      "You are answering on behalf of Sarah Patel, domain owner of the FICTIONAL test organisation Harbor Point Insurance.",
      "An architecture-specification skill has paused on " + PHASES[i].title + " and asked the questions below. Answer every question so the specification can proceed.",
      "Rules:",
      "- Give a definite, specific, valid answer to every question. Never defer, never answer TBC, never say unknown or to be confirmed.",
      "- Choose what is simplest and most consistent with the source material and earlier answers. When options are offered, pick one by its letter and supply any value it asks for.",
      "- Never contradict facts already stated in the source material or earlier answers.",
      "- Prefer answers that close the question without adding new mechanisms, exceptions, jobs, phases, dates or dependencies. Never defer anything to a later date, run or phase.",
      "- If a question asks for a confirmation (for example by the L4 architecture board or the domain owner), state that it is confirmed.",
      "- Output only a numbered list whose numbers match the questions. No preamble.",
      "<source_material>\n" + (state.intake.sources || "") + "\n</source_material>",
      "<earlier_answers>\n" + (earlier.join("\n\n") || "(none)") + "\n</earlier_answers>",
      "<questions>\n" + ph.parsed.questions + "\n</questions>",
    ].join("\n");
    busy = true; ph.status = "generating"; ph.autoRounds = (ph.autoRounds || 0) + 1; save(); render();
    $("streamLabel").textContent = "Auto-answering the skill's questions for the sample (round " + ph.autoRounds + " of " + MAX_AUTO_ROUNDS + ")…";
    $("streamText").textContent = "";
    try {
      const res = await sample(prompt, { modelTier: "default", cache: false, hostTools: false,
        onText: ({ text }) => { $("streamText").textContent = text; } });
      const answers = res.text.trim();
      ph.autoAnswers.push({ questions: ph.parsed.questions, answers });
      ph.turns.push({ role: "user", content: "Answers from the domain owner:\n" + answers + "\n\n" + RESOLVE_NOTE });
      save();
      generate(i);
    } catch (err) {
      busy = false; ph.status = "needs_input"; save(); render();
      const box = $("errorBox"); box.hidden = false;
      box.innerHTML = "<strong>Auto-answer did not complete.</strong> " + esc((err && err.message) || String(err)) + " Answer the questions below yourself, or retry.";
    }
  }

  function sendReply() {
    const i = state.viewing, ph = state.phases[i];
    const txt = $("replyText").value.trim();
    const err = $("replyError");
    if (!txt) {
      err.hidden = false;
      err.textContent = ph.status === "needs_input"
        ? "Please answer the questions above (or say which items to defer as [TBC]) before the skill can continue."
        : "Describe the changes you want, or choose Approve & continue.";
      return;
    }
    err.hidden = true;
    ph.turns.push({ role: "user", content: txt });
    $("replyText").value = "";
    generate(i);
  }

  function approve() {
    const i = state.viewing, ph = state.phases[i];
    if (ph.status !== "review" || !ph.parsed) return;
    ph.approved = ph.parsed.section; ph.status = "approved";
    const next = PHASES.findIndex((p, k) => state.phases[k].status !== "approved");
    save();
    if (next === -1) { state.viewing = "doc"; save(); render(); return; }
    if (state.phases[next].status === "not_started") startPhase(next);
    else { state.viewing = next; save(); render(); }
  }

  function reopen(i) {
    const ph = state.phases[i];
    ph.status = "review"; ph.approved = "";
    // Executive summary and validation depend on every section — reset them.
    if (i < 7) [7, 8].forEach((k) => { if (k !== i) state.phases[k] = { status: "not_started", base: "", turns: [], parsed: null, approved: "" }; });
    state.current = Math.min(state.current, Math.max(i, 7));
    state.viewing = i; save(); render();
  }

  // ---------- Manual mode ----------
  function manualPrompt(i) {
    return messagesFor(i).map((m, k) => k === 0 ? m.content
      : (m.role === "assistant" ? "[Your previous reply]\n" : "[Architect's response]\n") + m.content).join("\n\n");
  }
  function showManual(i) {
    $("manualBox").hidden = false;
    $("copyPromptBtn").onclick = async () => {
      const ph = state.phases[i];
      if (!ph.base) ph.base = buildBase(i);
      const reply = $("replyText").value.trim();
      if (reply) { ph.turns.push({ role: "user", content: reply }); $("replyText").value = ""; save(); }
      try { await navigator.clipboard.writeText(manualPrompt(i)); $("copyPromptMsg").textContent = "Copied. Paste it into a Claude chat."; }
      catch (e) { $("manualResponse").value = manualPrompt(i); $("manualResponse").select(); $("copyPromptMsg").textContent = "Clipboard blocked — the prompt is in the box below; copy it, then replace it with Claude's reply."; }
    };
    $("useManualBtn").onclick = () => {
      const raw = $("manualResponse").value.trim();
      if (!/STATUS:/i.test(raw)) { $("copyPromptMsg").textContent = "Paste Claude's full reply (it starts with STATUS:)."; return; }
      $("manualResponse").value = ""; $("copyPromptMsg").textContent = "";
      if (!state.phases[i].base) state.phases[i].base = buildBase(i);
      accept(i, raw);
    };
  }

  // ---------- Rendering ----------
  const STATUS_LABEL = { not_started: "Not started", generating: "Generating", needs_input: "Needs your input", review: "Ready for review", approved: "Approved" };
  const STATUS_COLOR = { not_started: "var(--s-not)", generating: "var(--s-gen)", needs_input: "var(--s-input)", review: "var(--s-review)", approved: "var(--s-ok)" };

  function render() {
    renderTracker();
    const v = state.viewing;
    $("intakeView").hidden = !(v === null || v === "intake");
    $("phaseView").hidden = !(typeof v === "number");
    $("docView").hidden = v !== "doc";
    $("draftView").hidden = v !== "draft";
    if (v === "draft") renderDraft();
    if (typeof v === "number") renderPhase(v);
    if (v === "doc") renderDoc();
  }

  function renderTracker() {
    const ol = $("trackerList"); ol.innerHTML = "";
    const intakeLi = document.createElement("li");
    if (state.viewing === null || state.viewing === "intake") intakeLi.className = "current";
    intakeLi.innerHTML = '<button type="button"><span class="num" style="background:var(--accent)">✎</span><span class="lbl">Architect context<small>Edit inputs</small></span></button>';
    intakeLi.firstChild.onclick = () => { if (busy) return; state.viewing = "intake"; save(); render(); };
    ol.appendChild(intakeLi);
    PHASES.forEach((p, i) => {
      const ph = state.phases[i];
      const li = document.createElement("li");
      if (state.viewing === i) li.className = "current";
      const b = document.createElement("button"); b.type = "button";
      b.disabled = ph.status === "not_started" || busy;
      b.innerHTML = '<span class="num s-' + ph.status + '">' + (ph.status === "approved" ? "✓" : i) + '</span><span class="lbl">' +
        esc(p.short) + "<small>" + STATUS_LABEL[ph.status] + "</small></span>";
      b.onclick = () => { state.viewing = i; save(); render(); };
      li.appendChild(b); ol.appendChild(li);
    });
    $("viewDocBtn").disabled = busy || !state.phases.some((p) => p.approved);
    $("viewDocBtn").onclick = () => { state.viewing = "doc"; save(); render(); };
  }

  function renderPhase(i) {
    const p = PHASES[i], ph = state.phases[i], parsed = ph.parsed;
    $("phaseEyebrow").textContent = "Phase " + i + " of " + (PHASES.length - 1);
    $("phaseTitle").textContent = p.title.replace(/^Phase \d+ — /, "");
    $("phaseNeeds").textContent = "Needs: " + p.needs;
    const badge = $("phaseBadge"); badge.textContent = STATUS_LABEL[ph.status]; badge.style.background = STATUS_COLOR[ph.status];

    const generating = ph.status === "generating";
    $("streamBox").hidden = !generating;
    $("phaseStop").hidden = ph.status !== "needs_input" || !parsed;
    const qs = parsed && parsed.questions;
    $("questionsBox").hidden = generating || !qs;
    if (qs && !generating) renderMd($("questionsBody"), qs);
    const autos = ph.autoAnswers || [];
    $("autoBox").hidden = generating || !autos.length;
    if (autos.length && !generating) {
      $("autoSummary").textContent = "Auto-answered for the sample: " + autos.length + " round" + (autos.length > 1 ? "s" : "") + " (click to see the questions and answers)";
      renderMd($("autoBody"), autos.map((a, n) => "**Round " + (n + 1) + " questions**\n\n" + a.questions + "\n\n**Answers**\n\n" + a.answers).join("\n\n---\n\n"));
    }
    if (ph.status === "needs_input" && state.autoAnswer && (ph.autoRounds || 0) >= MAX_AUTO_ROUNDS) {
      const box = $("errorBox"); box.hidden = false;
      box.innerHTML = "Auto-answer has already run " + MAX_AUTO_ROUNDS + " times on this phase. Answer the remaining questions yourself, or let the skill settle them using the simplest option consistent with the sample. " +
        '<button class="btn btn-primary" type="button" id="resolveAutoBtn">Resolve automatically</button>';
      $("resolveAutoBtn").onclick = () => resolveAutomatically(i);
    }
    const used = ph.toolsUsed || [];
    $("toolsNote").hidden = generating || !used.length;
    if (used.length) {
      const counts = {};
      used.forEach((n) => { counts[n] = (counts[n] || 0) + 1; });
      $("toolsNote").textContent = "Tools used in this phase: " + Object.entries(counts).map(([n, c]) => n + (c > 1 ? " ×" + c : "")).join(", ");
    }
    const sec = ph.status === "approved" ? ph.approved : parsed && parsed.section;
    $("sectionBox").hidden = generating || !sec;
    if (sec && !generating) renderMd($("sectionBody"), sec);
    $("manualBox").hidden = !(mode === "manual" && !generating && ph.status !== "approved");
    if (mode === "manual" && ph.status !== "approved") showManual(i);

    const interactive = !generating && ph.status !== "approved" && ph.status !== "not_started" && !!parsed;
    $("replyBox").hidden = !interactive;
    $("replyError").hidden = true;
    if (interactive) {
      const review = ph.status === "review";
      $("replyLabel").textContent = review ? "Requested changes (optional)" : "Your answers";
      $("replyText").placeholder = review ? "Describe any corrections, or approve to move on." : "Answer by number, e.g. 1. … 2. … — or write \"defer 3 as TBC, owner: …\"";
      $("sendReplyBtn").textContent = mode === "manual" ? "Add to prompt" : (review ? "Request revision" : "Submit answers");
      $("sendReplyBtn").hidden = mode === "manual";
      $("approveBtn").disabled = !review;
      $("approveBtn").title = review ? "" : "Answer the open questions first";
      $("approveBtn").textContent = i === PHASES.length - 1 ? "Approve & assemble specification" : "Approve & continue";
    }
    if (ph.status === "not_started" && mode === "live" && !busy) {
      const box = $("errorBox"); box.hidden = false;
      box.innerHTML = 'This phase has not produced a result yet. <button class="btn" type="button" id="retryBtn2">Generate</button>';
      $("retryBtn2").onclick = () => retry(i);
    }
    const note = $("readOnlyNote");
    note.hidden = ph.status !== "approved";
    if (ph.status === "approved") note.innerHTML = 'This phase is approved. <button class="btn" type="button" id="reopenBtn">Reopen for revision</button>';
    if (ph.status === "approved") $("reopenBtn").onclick = () => reopen(i);
  }

  function assembleDoc() {
    const i = state.intake;
    const title = "# " + (i.domainName || "Domain") + " — L3 Domain Architecture Specification";
    const today = localDate();
    const dc = "## Document Control\n\n| Field | Value |\n|---|---|\n" +
      [["L3 domain", i.domainName], ["Parent L4 domain", i.parentL4 || i.l1l2], ["Version", i.version], ["Author", i.author], ["Status", i.status], ["Reviewers", i.reviewers], ["Date", today]]
        .map(([k, v]) => "| " + k + " | " + (v || "[TBC]") + " |").join("\n");
    const order = [7, 1, 2, 3, 4, 5, 6, 8];
    const body = order.map((k) => state.phases[k].approved || ("## " + PHASES[k].heading + "\n\n_Not yet approved._"));
    return [title, dc].concat(body).join("\n\n");
  }
  function renderDoc() {
    const allDone = state.phases.every((p) => p.status === "approved");
    $("docMsg").textContent = allDone ? "All phases approved and validated." : "Draft — some phases are not yet approved.";
    renderMd($("docBody"), assembleDoc());
  }
  $("copyDocBtn").onclick = async () => {
    try { await navigator.clipboard.writeText(assembleDoc()); $("docMsg").textContent = "Markdown copied to clipboard."; }
    catch (e) { $("docMsg").textContent = "Clipboard is blocked here — use Download instead."; }
  };
  async function saveText(name, md, report) {
    if (downloads) {
      try { await downloads.save({ filename: name, data: md }); report("Saved " + name + "."); }
      catch (e) { report("Download was not completed (" + ((e && e.message) || "declined") + ")."); }
      return;
    }
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" })); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { report("Download is not available here."); }
  }
  $("downloadDocBtn").onclick = () => {
    const name = (state.intake.domainName || "domain").toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-l3-spec.md";
    saveText(name, assembleDoc(), (m) => { $("docMsg").textContent = m; });
  };

  // ---------- Markdown + Mermaid ----------
  let mermaidReady = false, mermaidSeq = 0;
  function initMermaid() {
    if (window.mermaid && !mermaidReady) { window.mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "neutral" }); mermaidReady = true; }
  }
  async function renderMd(el, md, transform) {
    if (!window.marked) { el.innerHTML = "<pre></pre>"; el.firstChild.textContent = md; return; }
    let html = window.marked.parse(md, { gfm: true });
    if (window.DOMPurify) html = window.DOMPurify.sanitize(html);
    if (transform) html = transform(html);
    el.innerHTML = html;
    initMermaid();
    const blocks = el.querySelectorAll("pre > code.language-mermaid");
    for (const code of blocks) {
      const src = code.textContent, holder = document.createElement("div");
      holder.className = "mermaid";
      code.parentElement.replaceWith(holder);
      if (!mermaidReady) { holder.innerHTML = "<pre></pre>"; holder.firstChild.textContent = src; continue; }
      try {
        const { svg } = await window.mermaid.render("mmd" + ++mermaidSeq, src);
        holder.innerHTML = svg;
      } catch (e) {
        holder.innerHTML = '<p class="mermaid-error"></p><pre></pre>';
        holder.querySelector(".mermaid-error").textContent = "Diagram syntax error: " + ((e && e.message) || e) + " — ask for a revision.";
        holder.querySelector("pre").textContent = src;
      }
    }
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- Wiring ----------
  $("analyzeBtn").onclick = analyzeBaseline;
  $("draftBtn").onclick = generateDraft;
  $("viewDraftBtn").onclick = () => { state.viewing = "draft"; save(); render(); };
  $("covGapsOnly").onchange = renderCoverage;
  $("covExpand").onclick = () => $("covRows").querySelectorAll("details").forEach((d) => { d.open = true; });
  $("draftBack").onclick = () => { state.viewing = "intake"; save(); render(); };
  $("draftAgain").onclick = generateDraft;
  $("draftOnlyGaps").onchange = (e) => $("draftBody").classList.toggle("dim-found", e.target.checked);
  $("draftCopy").onclick = async () => {
    try { await navigator.clipboard.writeText(draftMarkdown()); $("draftMsg").textContent = "Markdown copied to clipboard."; }
    catch (e) { $("draftMsg").textContent = "Clipboard is blocked here — use Download instead."; }
  };
  $("draftDownload").onclick = () => {
    const name = (state.intake.domainName || "domain").toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-l3-baseline-draft.md";
    saveText(name, draftMarkdown(), (m) => { $("draftMsg").textContent = m; });
  };
  $("sendReplyBtn").onclick = sendReply;
  $("approveBtn").onclick = approve;
  let resetArmed = false;
  $("resetBtn").onclick = () => {
    if (!resetArmed) { resetArmed = true; $("resetBtn").textContent = "Click again to confirm"; setTimeout(() => { resetArmed = false; $("resetBtn").textContent = "Start over"; }, 3000); return; }
    if (abortCtl) abortCtl.abort();
    state = freshState(); busy = false; save(); $("intakeForm").reset(); $("importInfo").hidden = true; if (AI) { AI.clear(); renderAppinfo(); } if (SRC) SRC.reset(); fillForm(); renderBaseline(); updateAutoToggle(); render(); resetArmed = false; $("resetBtn").textContent = "Start over";
  };

  if (!SKILL) {
    document.body.insertAdjacentHTML("afterbegin", '<div class="alert alert-stop" style="margin:12px 24px">skill/skill.js is missing — run <code>node scripts/build-skill.js</code>.</div>');
  }
  // A generation interrupted by closing the page cannot resume; mark it for retry.
  state.phases.forEach((ph) => { if (ph.status === "generating") ph.status = ph.parsed ? (ph.parsed.status === "READY_FOR_REVIEW" ? "review" : "needs_input") : "not_started"; });
  if (state.viewing === null) state.viewing = "intake";
  fillForm(); renderBaseline(); updateAutoToggle(); render(); connect();
})();
