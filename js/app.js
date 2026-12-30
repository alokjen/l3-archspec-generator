/* Architecture Spec Generator (Domain and Product)
 * Drives the domain or product architecture specification skill (skill/skill.js -> window.SPEC_SKILLS, type from js/types.js)
 * one phase at a time, with a hard stop whenever input is missing.
 */
(function () {
  "use strict";

  const T = window.SPEC_TYPE;               // js/types.js: Domain or Product
  const PHASES = T.phases;
  const SKILL = (window.SPEC_SKILLS || {})[T.key] || "";
  const STORE_KEY = T.storeKey;
  const LEGACY_KEY = "l3spec.state.v1";      // the earlier single-type form's saved work
  const LAST_OPEN = T.lastOpen;              // last phase that can raise open items
  const SUMMARY = T.summary;                 // phase written last from the approved sections (null: none)
  const VALID = T.valid;                     // validation phase
  const TAIL = [SUMMARY, VALID].filter((k) => k != null); // phases that depend on every section
  const VALIDATION_RULE = "Run every check of the skill's " + PHASES[VALID].title.replace(/^Phase \d+ — /, "") + " phase against the approved sections. SECTION must contain these headings: '## Appendix A: Glossary', '## Appendix B: Open Items & Assumptions' and '## Appendix C: Validation Results' (table: Check | Result | Notes). Appendix B lists every open item [OPEN-nn] found in the approved sections, in number order, as a table: Item | Section | What is needed | Depends on it | Owner (write 'Not assigned' when no owner is given); if there are none, write 'No open items.' Keep each item's number. Open items are not check failures: complete every check the known content allows, and add the row 'Open items' with Result 'Incomplete (N open)' or 'Pass (none)'. Also check that every reference to an open item (OPEN-nn) names an item described somewhere in the specification. Do not create open items in this phase. If a check finds an error in approved content (not missing data), use NEEDS_INPUT and state the exact correction in QUESTIONS so the architect can reopen that phase; the architect may instead choose to continue with the findings unresolved.";
  const $ = (id) => document.getElementById(id);
  // The reply box (Your answers / Requested changes) is a small Word-like editor that reads and writes Markdown
  // through .value, like the textarea it replaced (js/rich-text.js).
  if (window.SPEC_RICH && document.getElementById("replyText")) window.SPEC_RICH.attach(document.getElementById("replyText"), document.getElementById("replyTools"));

  // A hint's "More" shows the rest of it; "More options" opens by itself once one of its fields
  // has a value, unless the architect closed it.
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".more-btn"); if (!b) return;
    const m = b.nextElementSibling; if (!m || !m.classList.contains("more")) return;
    e.preventDefault();
    if (!b.dataset.label) b.dataset.label = b.textContent;
    m.hidden = !m.hidden; b.textContent = m.hidden ? b.dataset.label : "Less";
  });
  function syncMoreOpts() {
    const mo = document.getElementById("moreOpts"), f = document.getElementById("intakeForm");
    if (!mo || mo.dataset.closed || mo.open) return;
    if (["frameworks", "version", "author", "status", "reviewers"].some((n) => (f.elements[n].value || "").trim())) { mo.open = true; mo.dataset.auto = "1"; }
  }
  document.getElementById("moreOpts").addEventListener("toggle", (e) => { const mo = e.target; if (!mo.open) mo.dataset.closed = "1"; });
  // ---------- Specification type: labels, and the Domain / Product chooser ----------
  (function applyType() {
    document.title = T.text.appTitle;
    document.querySelectorAll("[data-t]").forEach((el) => { const v = T.text[el.dataset.t]; if (v != null) el.innerHTML = v; });
    const f = document.getElementById("intakeForm");
    f.elements.domainName.placeholder = T.fields.domainName.placeholder;
    if (!T.fields.parentL4) { const pf = $("parentField"); pf.hidden = true; pf.parentNode.classList.add("single"); }
    document.querySelectorAll("[data-blurb]").forEach((el) => { el.textContent = window.SPEC_TYPES[el.dataset.blurb].blurb; });
    const showSaved = () => document.querySelectorAll("[data-saved]").forEach((el) => {
      const t = window.SPEC_TYPES[el.dataset.saved];
      const s = window.SPEC_STORE.get(t.storeKey);
      const name = s && s.intake && s.intake.domainName;
      const done = s && s.phases ? s.phases.filter((p) => p.status === "approved").length : 0;
      el.textContent = name ? "In progress: " + name + (s.started ? " (" + done + " of " + t.phases.length + " phases approved)" : " (not started)") : "";
    });
    showSaved();
    document.querySelectorAll(".chooser-opt").forEach((b) => {
      b.classList.toggle("current", window.SPEC_TYPE_CHOSEN && b.dataset.type === T.key);
      b.onclick = () => { if (window.SPEC_TYPE_CHOSEN && b.dataset.type === T.key) { $("typeChooser").hidden = true; return; } window.SPEC_SWITCH(b.dataset.type); };
    });
    $("typeChangeBtn").onclick = () => { showSaved(); $("typeChooser").hidden = false; $("chooserClose").hidden = false; };
    $("chooserClose").onclick = () => { $("typeChooser").hidden = true; };
    $("typeChooser").hidden = !!window.SPEC_TYPE_CHOSEN;
  })();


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
  let state = load() || carryOverEarlierWork() || freshState();
  if (state.carried && !load()) save();
  // Work saved by the earlier, single-type form (9 phases, under "l3spec.state.v1") is a Product specification.
  // Its form, source material and baseline carry over; its sections don't, because the phases changed. The old
  // copy is left untouched.
  function carryOverEarlierWork() {
    if (T.key !== "product") return null;
    const old = window.SPEC_STORE.get(LEGACY_KEY);
    if (!old || !old.intake || window.SPEC_STORE.get(LEGACY_KEY + ".carried")) return null;
    window.SPEC_STORE.set(LEGACY_KEY + ".carried", true);
    const s = freshState();
    s.intake = old.intake; s.baseline = old.baseline || null; s.src = old.src || null;
    s.carried = true;   // saved once below; the earlier sections are not carried (the phases changed)
    return s;
  }
  // Work saved before open items existed marks deferred points as [TBC: …]: give each an open item number.
  (function migrateTbc() {
    let n = 0;
    state.phases.forEach((ph, k) => { if (k <= LAST_OPEN) [ph.approved, ph.parsed && ph.parsed.section].forEach((t) => { ((t || "").match(/OPEN-(\d+)/g) || []).forEach((x) => { n = Math.max(n, Number(x.slice(5))); }); }); });
    n = Math.max(n, state.openMax || 0);
    const map = new Map();
    const conv = (t) => (t || "").replace(/\[TBC(?::\s*([^\]]*))?\]/g, (m0, body) => {
      const key = (body || "").trim();
      if (!map.has(key)) map.set(key, ++n);
      return "[OPEN-" + String(map.get(key)).padStart(2, "0") + ": " + (key || "information to be confirmed") + "]";
    });
    let changed = false;
    state.phases.forEach((ph, k) => {
      if (k > LAST_OPEN) return;
      if (ph.approved && /\[TBC\b/.test(ph.approved)) { ph.approved = conv(ph.approved); changed = true; }
      if (ph.parsed && /\[TBC\b/.test(ph.parsed.section || "")) { ph.parsed.section = conv(ph.parsed.section); changed = true; }
    });
    if (changed) { state.openMax = n; save(); }
  })();
  // File attachments are switched off on the form for now. Drop any kept from earlier work so nothing
  // is sent that the architect can't see. To bring them back, restore the "Attach text files" control in index.html.
  const ATTACHMENTS_ENABLED = false;
  if (!ATTACHMENTS_ENABLED && state.files.length) { state.files = []; save(); }
  let sample = null, downloads = null, mode = "connecting"; // connecting | live | manual
  let SRC = null;            // Source material builder (js/sources.js), created below
  let busy = false, abortCtl = null;

  function load() {
    const s = window.SPEC_STORE.get(STORE_KEY);
    return s && s.phases && s.phases.length === PHASES.length ? s : null;
  }
  function save() { window.SPEC_STORE.set(STORE_KEY, state); }

  // ---------- Claude connection ----------
  async function connect() {
    for (let i = 0; i < 15 && !(window.claude && window.claude.use); i++) await sleep(200);
    if (window.claude && window.claude.use) {
      try { sample = await window.claude.use("sample"); } catch (e) { sample = null; }
      try { downloads = await window.claude.use("downloads"); } catch (e) { downloads = null; }
    }
    mode = sample ? "live" : "manual";
    applyHostLimits();   // in VS Code: the model's request limit (does not hold up the page)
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
  const NAME_FIELDS = Object.keys(T.fields).filter((k) => T.fields[k]);
  const REQUIRED = NAME_FIELDS.map((k) => [k, T.fields[k].label]).concat([
    ["scope", "Scope boundary"],
    ["drivers", "Business drivers"],
  ]);
  const meaningful = (v) => (v || "").replace(/\s+/g, " ").trim().length >= 3;

  function readForm() {
    const fd = new FormData($("intakeForm"));
    const o = {}; for (const [k, v] of fd.entries()) o[k] = String(v).trim();
    return o;
  }
  function fillForm() {
    const f = $("intakeForm");
    Object.entries(state.intake).forEach(([k, v]) => { if (f.elements[k]) f.elements[k].value = v; });
    syncMoreOpts();
    renderFiles();
  }
  function validateIntake(o) {
    const missing = [];
    document.querySelectorAll("#intakeForm .invalid").forEach((el) => el.classList.remove("invalid"));
    // With a baseline specification, only the Product and Domain are required: the baseline covers the rest.
    const required = state.baseline ? REQUIRED.filter(([k]) => NAME_FIELDS.includes(k)) : REQUIRED;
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
      (missing.length ? "<br>Not found in the baseline, please enter: " + esc(missing.join(" and ")) + "." : "") +
      (baselineOpenCount() ? "<br><strong>Open items:</strong> this specification has " + baselineOpenCount() + " open item" + (baselineOpenCount() === 1 ? "" : "s") + ". Each phase asks about the ones in its section first; any you can't answer yet stay open with the same number." : "") + "</span>";
    if (state.baseline.otherType) {
      const other = window.SPEC_TYPES[state.baseline.otherType];
      const w = document.createElement("div"); w.className = "type-mismatch";
      w.innerHTML = "<strong>This looks like a " + esc(other.docTitle) + ".</strong> You are writing a " + esc(T.docTitle) + ". To update it, switch to " + esc(other.name) + " and upload it there (your work here stays saved). ";
      const sw = document.createElement("button"); sw.type = "button"; sw.className = "btn"; sw.textContent = "Switch to " + other.name;
      sw.onclick = () => window.SPEC_SWITCH(other.key);
      w.appendChild(sw); info.appendChild(w);
    }
    const fo = finishOffer(); if (fo) info.appendChild(fo);
    const b = document.createElement("button"); b.type = "button"; b.className = "btn btn-ghost"; b.textContent = "Remove";
    b.onclick = () => { state.baseline = null; baselineImages = []; save(); renderBaseline(); updateAutoToggle(); };
    info.appendChild(b);
    renderBaselineTools();
  }
  // Find the Product and Domain names in a baseline specification (also in the earlier L3 / L4 terms).
  function clean(v) { return (v || "").replace(/[*_`]/g, "").replace(/\s+/g, " ").trim(); }
  function extractDomains(text) {
    const pick = (patterns) => {
      for (const re of patterns) { const m = text.match(re); const v = m && clean(m[1]); if (v && v.length < 100) return v; }
      return "";
    };
    const l4 = pick([
      /^\|\s*\**\s*(?:Parent\s+)?Domain(?:\s+name)?\s*\**\s*\|\s*([^|\n]+?)\s*\|/im,   // | Domain | X |
      /^\**\s*(?:Parent\s+)?Domain(?:\s+name)?\**\s*[:\u2013\u2014]\s*\**\s*([^\n|]+)/im,     // Domain: X
      /within the ([^.,;\n()]+?) Domain\b/,                                          // ... within the X Domain
      /^\|\s*\**\s*Parent\s+L4\s+domain\s*\**\s*\|\s*([^|\n]+?)\s*\|/im,   // | Parent L4 domain | X |
      /^\|\s*\**\s*L4\s+domain\s*\**\s*\|\s*([^|\n]+?)\s*\|/im,             // | L4 domain | X |
      /Parent\s+L4\s+domain\**\s*[:\u2013\u2014-]\s*\**\s*([^\n|]+)/i,       // Parent L4 domain: X
      /within the ([^.,;\n()]+?) L4 domain/i,                                    // ... within the X L4 domain
      /parent L4(?: domain)?[,:]?\s+([A-Z][^.,;\n()]+?)(?:[.,;\n(]|$)/,          // parent L4 domain X
    ]);
    const tableL3 = pick([
      /^\|\s*\**\s*Product(?:\s+name)?\s*\**\s*\|\s*([^|\n]+?)\s*\|/im,   // | Product | X |
      /^\**\s*Product(?:\s+name)?\**\s*[:\u2013\u2014]\s*\**\s*([^\n|]+)/im,     // Product: X
      /^\|\s*\**\s*L3\s+domain(?:\s+name)?\s*\**\s*\|\s*([^|\n]+?)\s*\|/im,   // | L3 domain | X |
      /L3\s+domain(?:\s+name)?\**\s*[:\u2013\u2014-]\s*\**\s*([^\n|]+)/i,          // L3 domain: X
    ]);
    const h1 = (text.match(/^#\s+(.+)$/m) || [])[1];
    let fromTitle = h1 ? clean(h1.split(/\s+[\u2014\u2013-]\s+|:\s+|\s+L3\b|\s+Product\s+Architecture\b/i)[0]) : "";
    // A generic title ("L3 Architecture Specification") is not a Product name: leave it for the architect.
    if (/^l[34]\b|\b(architecture|specification|spec)\b/i.test(fromTitle)) fromTitle = "";
    const l3 = tableL3 || fromTitle;
    // A domain specification is named in its title ("X — Domain Architecture Specification") or its Domain row.
    const domTitle = h1 && /domain architecture specification/i.test(h1) ? clean(h1.split(/\s+[\u2014\u2013-]\s+|:\s+|\s+Domain\s+Architecture\b/i)[0]) : "";
    return { l3: l3.length < 100 ? l3 : "", l4, domain: l4 || domTitle };
  }
  // Which kind of specification a document is: "domain", "product" (also the earlier L3 domain specifications) or "".
  function detectType(text) {
    const h1 = ((text || "").match(/^#\s+(.+)$/m) || [])[1] || "";
    // Earlier specifications: an "L3 domain" is now a Product and an "L4 domain" a Domain, so check those first.
    if (/\bL4\b/i.test(h1) && /domain architecture specification/i.test(h1)) return "domain";
    if (/product architecture specification|\bL3\b/i.test(h1)) return "product";
    if (/domain architecture specification/i.test(h1)) return "domain";
    const head = (text || "").slice(0, 3000);
    if (/domain architecture specification/i.test(head) && !/product architecture specification/i.test(head)) return "domain";
    if (/product architecture specification|\bL3\b[^\n]*architecture specification|current state (product area|business capability) map/i.test(head + (text || "").slice(0, 20000))) return "product";
    return "";
  }
  function setBaseline(name, text, converted, images) {
    baselineImages = images || [];
    state.baseline = { name, text, converted: converted || null, filled: [], missing: [], imageIds: baselineImages.map((x) => x.id), imageReads: {}, coverage: null, additions: {}, draft: null };
    // Pre-fill the Product and Domain names from the baseline, without overwriting what the architect typed.
    const f = $("intakeForm");
    const found = extractDomains(text);
    state.baseline.otherType = (detectType(text) && detectType(text) !== T.key) ? detectType(text) : "";
    (T.key === "domain" ? [["domainName", found.domain, "Domain"]] : [["domainName", found.l3, "Product"], ["parentL4", found.l4, "Domain"]]).forEach(([field, value, label]) => {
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
  const IMPORT_FIELDS = [].concat(T.key === "domain" ? [
    [/^((the )?domain( name)?|l4 domain( name)?)$/, "domainName", "Domain name"],
  ] : [
    [/^(the )?(product( name)?|l3 domain( name)?)$/, "domainName", "Product name"],
    [/^((parent )?domain( name)?|(parent )?l4 domain( name)?)$/, "parentL4", "Domain"],
  ]).concat([
    [/^scope( boundary)?\b/, "scope", "Scope boundary"],
    [/^(business )?drivers?\b|^strategic objectives\b/, "drivers", "Business drivers"],
    [/^stakeholders?\b/, "stakeholders", "Stakeholders"],
    [/^(additional )?conventions\b|^frameworks\b/, "frameworks", "Additional conventions"],
    [/^document (control|metadata)\b|^metadata$/, "_meta", "Document control"],
    [/^source material\b|^sources?$|^(domain|product) knowledge\b/, "sources", "Source material"],
  ]);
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
    if (window.SPEC_INTAKE) text = window.SPEC_INTAKE.stripExamples(text);   // the templates' example tables
    const out = { fields: {}, extra: [] };
    const lines = text.split("\n");
    let cur = null, buf = [], inFence = false;
    const flush = () => {
      if (!cur) return;
      let value = cleanValue(buf.join("\n"));
      if (window.SPEC_INTAKE && cur.key !== "_meta") value = window.SPEC_INTAKE.stripEmpty(value);   // the templates' blank rows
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
        "To use it as source material instead, paste its contents into <strong>Source material and product knowledge</strong>.</span>";
      return;
    }
    const f = $("intakeForm");
    keys.forEach((k) => { if (f.elements[k]) { f.elements[k].value = parsed.fields[k]; f.elements[k].classList.remove("invalid"); } });
    syncMoreOpts();
    state.intake = readForm();
    $("intakeError").hidden = true;
    save(); updateAutoToggle(); renderReady();
    const labels = { version: "Version", author: "Author", status: "Status", reviewers: "Reviewers" };
    IMPORT_FIELDS.forEach(([, k, label]) => { labels[k] = label; });
    const filled = keys.map((k) => labels[k] || k);
    const required = state.baseline ? REQUIRED.filter(([k]) => NAME_FIELDS.includes(k)) : REQUIRED;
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
    if (!window[T.templateVar]) return;
    saveText(T.templateName, window[T.templateVar], (m) => { const info = $("importInfo"); info.hidden = false; info.textContent = m; });
  };

  // ---------- Baseline: diagrams read from images, coverage analysis, baseline draft ----------
  // Pictures collected from the uploaded file (kept in memory only: they are too large to save).
  let baselineImages = [];
  let baselineBusy = false;

  const COVERAGE_AREAS = T.coverage;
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
      "You are analysing an existing " + T.specLower + (T.key === "product" ? " (or one written in the earlier L3 domain terms)" : "") + " that an enterprise architect uploaded as a baseline, for the skill below.",
      "<skill>\n" + SKILL + "\n</skill>",
      "Task: report what the baseline actually contains for each area below, so the architect can see its coverage before generating. Do NOT generate any specification content, do NOT infer or complete anything, and do not use outside knowledge.",
      "Status per area: found (everything the area needs is stated), partial (some of it is stated), vague (stated only approximately or qualitatively, e.g. \"high availability\" or \"most claims\"), missing (nothing stated).",
      "Content marked [DIAGRAM …] was rebuilt from the document's diagrams and counts as found; say so in diagram_note (for one read from an image, add that it needs verifying). Content in [Diagram only …] or [Image …] markers was not readable: mention it in diagram_note and treat what it may contain as missing.",
      "Open items: content marked [OPEN-nn: …] (or [TBC: …] in older specifications) is not known yet. Count it as missing for that area, never as found, and list each one in gaps with its number, for example \"OPEN-04: response time target for FNOL\". A validation result marked Fail in the baseline's validation appendix is a correction still to make: list it in gaps of the area concerned.",
      "Areas (id: name — what it needs):",
      COVERAGE_AREAS.map((a) => "- " + a.id + ": " + a.area + " — " + a.detail).join("\n"),
      "Also copy these form values from the baseline, so the form can be filled from it: scope (in scope and out of scope), drivers (business drivers or objectives, one per line, with the target-state horizon if stated), stakeholders (" + T.owner + ", sponsor and consumers, one per line), version, status, author, reviewers. Copy them as stated, as plain text without Markdown tables; use an empty string for anything the baseline doesn't state. Never invent or complete them.",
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
    const ver = val("version"), m = ver.match(/^v?(\d+)(?:\.(\d+))?(?:\.\d+)*$/i);
    // Finishing an incomplete draft (it still has open items or validation findings) is a minor version; anything else the next major.
    const unfinished = baselineOpenCount() > 0 || /incomplete/i.test(val("status"));
    if (m && !f.elements.version.value.trim()) { f.elements.version.value = unfinished ? m[1] + "." + ((+m[2] || 0) + 1) : (+m[1] + 1) + ".0"; pre.version = f.elements.version.value; pre.versionWas = ver; }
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
  const DRAFT = T.draft;                  // js/types.js: the type's sections, ID rule and per-section instructions
  const DRAFT_SECTIONS = DRAFT.sections;
  const DRAFT_RULES = [
    "BASELINE DRAFT MODE. You are writing one section of a draft that shows what an existing specification already contains, in this skill's structure. It is not the validated specification.",
    "- Use ONLY the content of <baseline_specification>. Do not ask questions, do not propose anything, do not use MCP tools or outside knowledge, and never infer, complete or correct facts.",
    "- Keep the skill's section headings, table columns and conventions. " + DRAFT.idRule,
    "- Application IDs: never number applications yourself (no APP01). If the appinfo_lookup tool is available (the architect's AppInfo spreadsheet), look up every application by name or by any ID the baseline gives. One match with an app_id: use that app_id, marked once in the cell as [From AppInfo: <app_id_from>], and if the baseline gave a different ID add (baseline: <its ID>). Several matches: keep the baseline's ID if any, else write [Vague: several AppInfo matches: <app_id application_name, …>]. Not found, or app_id is null: keep the baseline's ID if it gives one, else write [Not in baseline: application ID]. Without the tool: keep the baseline's ID if any, else write [Not in baseline: application ID].",
    "- Mark every gap in place, never leaving a cell empty: [Not in baseline: <what is missing>]. Keep approximate or qualitative content as written and flag it: [Vague: <why>].",
    "- Open items in the baseline ([OPEN-nn: …], or [TBC: …] in older specifications) are still unknown: keep each marker exactly as written, with its number, where it belongs (a [TBC] stays as it is). Count them as Missing in the gaps appendix. Keep any validation finding the baseline recorded as Fail, and list it in the gaps appendix as a correction still to make.",
    "- Keep non-standard values as stated and flag them, e.g. a disposition 'Replace' stays 'Replace [Vague: not a TIME disposition]'.",
    "- Content from a [DIAGRAM …] block: use it and mark its source once where used, e.g. [From diagram: slide 8, converted from PowerPoint shapes] or [From diagram: page 3, read from an image: verify]. Reproduce such diagrams as Mermaid without adding or removing nodes, edges or labels.",
    "- Content in [Diagram only …] or [Image …] markers was not readable: write [Diagram only: <where and what it seems to be, from its surrounding text only>].",
    "- Draw the skill's other diagrams only where the baseline's content fully supports them; otherwise write [Not drawn: <why>]. Mermaid must be valid and must never contain these bracket markers.",
    "- Reply with only the Markdown for this section, starting with its heading. No preamble.",
  ].join("\n");
  function draftPrompt(sec, done) {
    const extra = DRAFT.extra[sec.id] || "Write section " + sec.heading.replace(/^## /, "") + " as the skill's Phase " + sec.phase + " defines it, from the baseline only.";
    return [
      "<skill>\n" + SKILL + "\n</skill>",
      DRAFT_RULES,
      NAME_FIELDS.map((k) => T.fields[k].doc + " \"" + (state.intake[k] || "[Not in baseline]") + "\"").join(", ") + ".",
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
      NAME_FIELDS.map((k) => [T.fields[k].doc, i[k] || "[Not in baseline]"]).concat([["Baseline document", src],
        ["Status", "Baseline draft: not validated, not for approval"], ["Date", (d.at || localDate()) + " (date of this draft)"]])
        .map(([k, v]) => "| " + k + " | " + String(v).replace(/\|/g, "/") + " |").join("\n");
    const head = "# " + (i.domainName || T.name) + " — " + T.docTitle + " (baseline draft)\n\n" +
      "> **Baseline draft: not validated, not for approval.** Generated only from " + src + ". Gaps are marked [Not in baseline: …], unclear content [Vague: …], " +
      "content converted from the baseline's diagrams [From diagram: …], and diagrams that couldn't be read [Diagram only: …]. Nothing was inferred, and no MCP tools were used." +
      (d.appinfoUsed ? " Application IDs were looked up in the architect's AppInfo spreadsheet and are marked [From AppInfo: …]." : "");
    const body = DRAFT.order.map((id) => d.sections[id] || (DRAFT_SECTIONS.find((s) => s.id === id).heading + "\n\n_Not generated._"));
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
    renderReady();   // the readiness check skips what AppInfo gives
    if (SRC) SRC.render();   // application IDs in the Applications table come from AppInfo
    const info = AI && AI.info();
    const box = $("appinfoInfo");
    box.classList.remove("ai-error");
    box.hidden = !info;
    if (!info) { box.innerHTML = ""; return; }
    box.innerHTML = '<div class="appinfo-top"><span><strong>AppInfo loaded:</strong> ' + esc(info.name) +
      (info.sheet ? " · sheet <strong>" + esc(info.sheet) + "</strong>" + (info.otherSheets.length ? " (other sheets ignored: " + esc(info.otherSheets.join(", ")) + ")" : "") : "") +
      " · <strong>" + info.rows.toLocaleString() + "</strong> applications</span></div>" +
      '<button type="button" class="linkish more-btn">Columns used</button><div class="more" hidden><div class="appinfo-cols"><span class="ok">✓ distributed_id</span><span class="ok">✓ mainframe_id</span><span class="ok">✓ Dist (MF) ID</span><span class="ok">✓ application_name</span>' +
      (info.extraColumns ? '<span class="hint" style="margin:0">' + info.extraColumns + " other columns not used</span>" : "") + "</div>" +
      '<p class="hint" style="margin:6px 0 0">Application attributes taken from the same row as the App ID: ' + (info.attrColumns && info.attrColumns.length ? "<strong>" + esc(info.attrColumns.join(", ")) + "</strong>" : "none found") +
      (info.attrColumns && info.attrColumns.length < 10 ? '. Not in this file: ' + esc(["tech_mgr", "lifecycle", "software_type", "deploy_cur_src_bam", "deploy_cur_mapped", "time_disposition", "data_classification", "TRPC(RPO)", "TRTC(RTO)", "champion"].filter((c) => !(info.attrColumns || []).includes(c)).join(", ")) + " (those come from your input, or you're asked)" : "") + ".</p>" +
      '<p class="hint" style="margin:6px 0 0">App ID used: <strong>mainframe_id</strong> or <strong>Dist (MF) ID</strong>, whichever has a value; <strong>Dist (MF) ID</strong> when they differ. If neither has a value, the application has no official ID and you\'re asked for it. In memory for this session only.' +
      (live() ? "" : " The model can only search it when connected to Claude (not in copy/paste mode).") + "</p></div>";
    const b = document.createElement("button"); b.type = "button"; b.className = "btn btn-ghost"; b.textContent = "Remove";
    b.onclick = () => { AI.clear(); renderAppinfo(); };
    box.querySelector(".appinfo-top").appendChild(b);
  }
  if (AI) {
    $("appinfoInput").addEventListener("change", async (e) => {
      const file = e.target.files[0]; e.target.value = "";
      if (!file) return;
      const box = $("appinfoInfo"); box.hidden = false; box.textContent = "Reading " + file.name + "…";
      try { await AI.load(file); renderAppinfo(); }
      catch (err) { AI.clear(); renderAppinfo(); box.hidden = false; box.classList.add("ai-error"); box.textContent = "Couldn't use " + file.name + ": " + ((err && err.message) || err); }
    });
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
  const SAMPLE = window[T.sampleVar];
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
    save(); renderFiles(); updateAutoToggle(); syncMoreOpts();
    loadSampleAppinfo();
    const msg = $("sampleMsg");
    msg.hidden = false;
    msg.innerHTML = "<strong>Sample loaded:</strong> " + esc(SAMPLE.title) + ". All fields are filled, including the source material box. " +
      "If a phase still asks questions, the auto-answer option above answers them for you; you still approve each phase to continue. " +
      "Click <strong>Start generation</strong> to begin. Clear the Domain first if you want to see the required-field check.";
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
  // The sample's AppInfo, as an architect would upload theirs (Phase 3 takes application attributes from it). AppInfo
  // is kept in memory only, so it is loaded again after a reload while the unchanged sample is on the form.
  function loadSampleAppinfo() {
    if (!AI || !SAMPLE || !SAMPLE.appinfo || AI.info()) return Promise.resolve();
    const bytes = Uint8Array.from(atob(SAMPLE.appinfo.base64), (c) => c.charCodeAt(0));
    return AI.load(new File([bytes], SAMPLE.appinfo.name)).then(renderAppinfo).catch(() => {});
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

  let readyTimer = null;
  $("intakeForm").addEventListener("input", () => { state.intake = readForm(); save(); updateAutoToggle(); renderBaseTags(); clearTimeout(readyTimer); readyTimer = setTimeout(renderReady, 400); });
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
    const files = state.files, baseline = state.baseline, src = state.src, workspace = state.workspace, domainContext = state.domainContext;
    state = freshState(); state.intake = o; state.files = files; state.baseline = baseline; state.src = src; state.started = true;
    if (workspace) state.workspace = workspace;          // where this form came from, and its Domain context
    if (domainContext) state.domainContext = domainContext;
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
    NAME_FIELDS.forEach((k) => add(T.fields[k].ctx, k === "parentL4" ? (i.parentL4 || i.l1l2) : i[k])); add("Scope boundary", i.scope);
    add("Business drivers, objectives, horizon", i.drivers); add("Stakeholders", i.stakeholders);
    add("Frameworks / conventions", i.frameworks);
    const meta = ["version", "author", "status", "reviewers"].filter((k) => meaningful(i[k])).map((k) => k + ": " + i[k]);
    meta.push("date: " + localDate() + " (date of this generation run; use it as the Document Control date)");
    L.push("### Document metadata\n" + meta.join("\n"));
    L.push("### Output format\nMarkdown document with tables and embedded Mermaid diagrams, assembled by the tool.");
    add(T.sourcesLabel, i.sources);
    const extraAdds = additionsBlock();
    if (extraAdds) L.push("### Architect additions to the baseline, by area (these take precedence over the baseline)\n\n" + extraAdds);
    state.files.forEach((f) => { if (meaningful(f.text)) L.push("### Attached file: " + f.name + "\n```\n" + f.text + "\n```"); });
    return L.join("\n\n");
  }

  // the Domain's latest specification, from the Domain folder of the shared workspace.
  // Requests must stay within the hosted page's limit (256 KiB). If the rest of the request is already large, a
  // shorter Domain context (principles, shared platforms, NFR standards) is sent, or none, and the phase says so.
  const DOMAIN_BUDGET = 200000;   // characters for the whole request, leaving room for the conversation
  let domainLevel = "full";
  function domainContextBlock(rest) {
    const d = T.key === "product" && state.domainContext;
    if (!d || !d.text) return "";
    const size = (rest || 0);
    let body = d.text; domainLevel = "full";
    if (size + body.length > DOMAIN_BUDGET && d.core) { body = d.core; domainLevel = "core"; }
    if (size + body.length > DOMAIN_BUDGET) { domainLevel = "none"; return "<domain_specification_note>The Domain's specification (" + d.folder.replace(/[<>]/g, "") + " v" + (d.version || "") + ") was left out of this request to keep it within size limits. Ask the architect where this section depends on the Domain's principles, platforms or standards.</domain_specification_note>"; }
    return "<domain_specification source=\"shared workspace\" folder=\"" + d.folder.replace(/"/g, "") + "\" file=\"" + d.file.replace(/"/g, "") + "\" version=\"" + (d.version || "") + "\">\n" +
      "The latest domain architecture specification of this Product's Domain, from the Domain's folder in the shared workspace. It is supplied material: use it as the Domain context, as the skill says (inherit the Domain's principles, standards and shared platforms as constraints, and treat sibling Products as neighbouring products). Do not specify the Domain or other Products from it. Where it conflicts with the architect's input, ask.\n\n" +
      (domainLevel === "core" ? "Only the Domain's principles, shared platforms and NFR standards are included here, to keep this request within size limits.\n\n" : "") +
      body + "\n</domain_specification>";
  }

  // ---------- Open items ----------
  // Unfinished information is marked [OPEN-nn: what is needed — owner: name] where it belongs (skill core rule 5).
  const OPEN_RE = /\[OPEN-(\d+):\s*([^\]]*?)\s*\]/g;
  const pad = (n) => String(n).padStart(2, "0");
  function openItemsIn(md) {
    const out = []; let m;
    const re = new RegExp(OPEN_RE.source, "g");
    while ((m = re.exec(md || ""))) {
      const parts = m[2].split(/\s+[—–-]\s*owner:\s*/i);
      out.push({ id: Number(m[1]), text: parts[0].trim(), owner: (parts[1] || "").trim() });
    }
    return out;
  }
  // Open items across the approved sections of the phases that raise them (Phases 0 to LAST_OPEN), by number, with where each was raised and which phases depend on it.
  function allOpenItems() {
    const map = new Map();
    for (let k = 0; k <= LAST_OPEN; k++) {
      const md = state.phases[k].approved || "";
      openItemsIn(md).forEach((it) => { if (!map.has(it.id)) map.set(it.id, Object.assign({ phase: k, refs: [] }, it)); });
    }
    for (let k = 0; k <= LAST_OPEN; k++) {
      const md = state.phases[k].approved || "";
      map.forEach((it) => { if (k !== it.phase && new RegExp("OPEN-0*" + it.id + "\\b").test(md) && !it.refs.includes(k)) it.refs.push(k); });
    }
    return Array.from(map.values()).sort((a, b) => a.id - b.id);
  }
  function baselineOpenCount() {
    const t = (state.baseline && state.baseline.text) || "";
    return new Set((t.match(/\[OPEN-\d+:/g) || [])).size + (t.match(/\[TBC\b/g) || []).length;
  }
  // The next number never reuses one that was ever given out, including numbers already answered.
  function nextOpenNumber() {
    let max = state.openMax || 0;
    const scan = (md) => { const re = /OPEN-(\d+)/g; let m; while ((m = re.exec(md || ""))) max = Math.max(max, Number(m[1])); };
    // Only Phases 0 to LAST_OPEN raise open items; the summary and validation only refer to them.
    state.phases.forEach((ph, k) => { if (k > LAST_OPEN) return; scan(ph.approved); if (ph.parsed) scan(ph.parsed.section); });
    if (state.baseline) scan(state.baseline.text);
    return max + 1;
  }
  function openItemsRule(p) {
    if (p.id > LAST_OPEN) return "";
    const items = allOpenItems().filter((it) => it.phase < p.id);
    return "OPEN ITEMS: the architect may continue with open items in this phase (skill core rule 5). Number any new open item from OPEN-" + pad(nextOpenNumber()) + " upward. In Mermaid diagrams use only the item number in a quoted label, for example \"OPEN-07\". If this section has no open items, say nothing about open items in it: no line such as 'This section has no open items'." +
      (items.length ? " These open items from earlier phases are still unknown: never assume or fill them, and do not ask about them again; where this phase's content depends on one, say so with the item's short description (for example 'depends on OPEN-07 (retention period for closed claims)') or raise a new open item that cites it. Ask only about what this phase needs that is not already an open item.\n" +
        items.map((it) => "- OPEN-" + pad(it.id) + " (" + PHASES[it.phase].short + "): " + it.text + (it.owner ? " — owner: " + it.owner : "")).join("\n") : "");
  }
  function continueOpenMessage(answers) {
    return "The architect chooses to continue with open items. " +
      (answers ? "Their answers to some of the questions:\n" + answers + "\n\n" : "They have no further answers for now. ") +
      "Write this phase's section now from everything that is known. For every question that is still unanswered, do not assume or propose a value: write an open item marker at the exact place in the section where the information belongs, in the form [OPEN-nn: <what is needed> — owner: <name, only if the architect gave one>], numbering from OPEN-" + pad(nextOpenNumber()) + " upward with no gaps or reuse. A table cell that cannot be filled holds only its marker. Where other content in this section depends on an open item, say so with the item's short description (for example 'depends on OPEN-07 (retention period for closed claims)') instead of deciding it. Do not add any statement that a part of the section has no open items. Then reply with STATUS: READY_FOR_REVIEW and QUESTIONS None.";
  }
  function continueWithOpen() {
    const i = state.viewing, ph = state.phases[i];
    const txt = $("replyText").value.trim();
    ph.turns.push({ role: "user", content: i === VALID ? continueFindingsMessage(txt) : continueOpenMessage(txt) });
    $("replyText").value = "";
    save();
    if (mode === "live") generate(i); else { render(); showManual(i); $("copyPromptMsg").textContent = "Added to the prompt: continue with " + (i === VALID ? "validation findings" : "open items") + ". Copy the prompt now."; }
  }
  // Distinct items raised in a phase (one item can be marked in several places).
  const openIds = (md) => Array.from(new Set(openItemsIn(md).map((it) => it.id))).sort((a, b) => a - b);
  function openCount(i) { return i <= LAST_OPEN ? openIds(state.phases[i].approved).length : 0; }
  // Validation findings the architect chose to leave unresolved: rows of Appendix C whose Result is Fail.
  function findingsIn(md) {
    const c = (md || "").split(/^## Appendix C[^\n]*$/m)[1] || "";
    return c.split("\n").filter((l) => /^\s*\|/.test(l)).map((l) => l.split("|").slice(1, -1).map((x) => x.trim()))
      .filter((cells) => cells.length >= 2 && /^[^a-z]*fail(ed)?[^a-z]*$/i.test(cells[1])).map((cells) => ({ check: cells[0].replace(/\*/g, ""), notes: cells.slice(2).join(" ").replace(/\*/g, "") }));
  }
  const findingCount = () => findingsIn(state.phases[VALID].approved).length;
  function continueFindingsMessage(answers) {
    return "The architect chooses to continue with the validation findings unresolved, to correct them later. " +
      (answers ? "Their answers to some of the questions:\n" + answers + "\n\n" : "") +
      "Produce the three appendices now. In Appendix C, record each finding that is still unresolved as its own row with Result exactly 'Fail' and, in Notes, the section concerned and the exact correction needed. Do not change any approved section. Then reply with STATUS: READY_FOR_REVIEW and QUESTIONS None.";
  }
  // Shows [OPEN-nn: …] markers as highlighted tags, and "OPEN-nn" references in a lighter style.
  function markOpen(html) {
    return html.replace(/\[OPEN-(\d+):([^\]<]*)\]/g, (m0, n, t) => '<mark class="open-item">OPEN-' + n + ':' + t + "</mark>")
      .replace(/(?<!open-item">)(?<![\w-])OPEN-\d+(?![\w:])( \([^()<]*\))?/g, (m0) => '<span class="open-ref">' + m0 + "</span>");
  }
  // A reference such as "depends on OPEN-04" gets the item's description, so the architect sees what is missing on the spot:
  // "depends on OPEN-04 (Response time target for FNOL)". Not added where the item is described in the same section,
  // where the reference already has a description in brackets, or inside code blocks (Mermaid labels).
  function describeRefs(md) {
    if (!md || !/OPEN-\d/.test(md)) return md;
    const known = new Map();
    const add = (it) => { if (!known.has(it.id)) known.set(it.id, it.text); };
    allOpenItems().forEach(add);
    state.phases.forEach((ph, k) => { if (k <= LAST_OPEN && ph.parsed) openItemsIn(ph.parsed.section).forEach(add); });
    if (state.baseline) openItemsIn(state.baseline.text).forEach(add);
    const here = new Set(openItemsIn(md).map((it) => it.id));
    const answered = state.openAnswered || {};
    return md.split(/(```[\s\S]*?```)/).map((part, k) => k % 2 ? part : part.replace(/(?<![\w\[-])OPEN-(\d+)(?![\w:])(?!\s*\()/g, (m0, n) => {
      const id = Number(n);
      if (here.has(id)) return m0;
      if (known.has(id)) return m0 + " (" + known.get(id).replace(/[()]/g, "") + ")";
      if (answered[id]) return m0 + " (answered: " + answered[id].replace(/[()]/g, "") + ")";
      return m0 + " (not described in this specification: ask for a revision)";
    })).join("");
  }

  function approvedBlock(upTo, full) {
    const parts = [];
    for (let k = 0; k < upTo; k++) if (state.phases[k].approved) parts.push(full ? state.phases[k].approved : leanSection(state.phases[k].approved));
    if (!parts.length) return "(none yet)";
    const note = !full && parts.some((t) => t.includes(DIAGRAM_NOTE)) ? "Diagrams that only restate a table in the same section are shown as '" + DIAGRAM_NOTE + "', and styling lines are left out of the other diagrams. The tables carry the same content, and the finished document keeps every diagram as approved.\n\n" : "";
    return note + parts.join("\n\n---\n\n");
  }

  // ---------- Lean phase requests ----------
  // Each phase is sent only what it can use, so requests stay small (and faster) without losing information:
  // the skill's shared rules plus this phase's instructions, and the approved sections without the diagrams that
  // only restate their tables. Intake and Validation get the whole skill; Validation also gets every diagram,
  // because it checks them. SPEC_TEST.setLean(false) restores the full requests, for comparison in tests.
  let LEAN = true;   // tests can turn the lean requests off (SPEC_TEST.setLean) to compare both ways
  const DIAGRAM_NOTE = "[Diagram: restates the table above]";
  const STYLE_LINE = /^\s*(classDef|class|style|linkStyle)\s/;
  const KEEP_KINDS = /^\s*(erDiagram|gantt|sequenceDiagram|stateDiagram|timeline|journey|mindmap|quadrantChart|pie)\b/m;
  // A flowchart only restates its tables when its edges carry no labels: a PRA map, or a PRA-to-application or
  // platform-to-product mapping. Integration and data-flow diagrams label their edges (what is exchanged, how),
  // which a table may not say, so they are kept, without their styling lines. Other kinds are always kept.
  function diagramOnlyRestates(body) {
    if (KEEP_KINDS.test(body) || !/^\s*(flowchart|graph)\b/m.test(body)) return false;
    return !body.split("\n").some((l) => /--\s*"[^"]*"\s*-?->|-->\s*\|[^|]*\||-\.\s*"[^"]*"\s*\.->|-\.->\s*\|[^|]*\||==\s*"[^"]*"\s*==>|==>\s*\|/.test(l) || /--\s+[^-">|][^>]*-->/.test(l));
  }
  // A C4 diagram (a flowchart in C4 notation) keeps its styling lines: its colour classes are part of the notation,
  // and the Product Overview copies the System Context diagram unchanged from the approved section.
  const C4_DIAGRAM = /^\s*classDef\s+(person|system|container|external)\b/m;
  function leanSection(md) {
    return md.replace(/```mermaid\n([\s\S]*?)```/g, (m, body) => diagramOnlyRestates(body) ? DIAGRAM_NOTE
      : C4_DIAGRAM.test(body) ? m
      : "```mermaid\n" + body.split("\n").filter((l) => !STYLE_LINE.test(l)).join("\n") + "```");
  }
  // The skill, split at its '## ' sections and, inside Workflow and Updating, at its '### ' sections.
  function skillFor(p) {
    if (!LEAN) return SKILL;
    if (p.id === 0) return intakeSkill();
    if (p.id === VALID) return validationSkill();
    const out = [], lines = SKILL.split("\n");
    let top = "", sub = "", keep = true;
    const keepSub = (t, h) => {
      if (t === "Workflow") return new RegExp("^### Phase (0|" + p.id + "):").test(h) || (!!state.baseline && /^### Changes Since Previous Version/.test(h));
      if (/^Updating an existing specification/.test(t)) return /^### Source material built/.test(h);
      return true;
    };
    for (const l of lines) {
      if (/^## /.test(l)) { top = l.slice(3).trim(); sub = ""; keep = true; out.push(l); continue; }
      if (/^### /.test(l)) { sub = l; keep = keepSub(top, l); }
      else if (!sub && /^Updating an existing specification/.test(top) && !state.baseline) { continue; } // the update rules apply only with a baseline
      if (keep) out.push(l);
    }
    const c4 = (T.c4Phases || []).includes(p.id);
    let text = out.join("\n").replace(/\n{3,}/g, "\n\n");
    text = c4 ? text.replace(/<!-- \/?C4 -->\n?/g, "") : text.replace(/<!-- C4 -->[\s\S]*?<!-- \/C4 -->\n?/, "");
    return "This is the part of the skill that applies to " + p.title + ". The Workflow shows Phase 0 for context and this phase" + (c4 ? "" : "; the C4 diagram conventions are left out because this phase draws no C4 diagram") +
      (state.baseline ? "" : "; the rules for updating an existing specification are left out because none was supplied") +
      ". The other phases' instructions are left out: they apply in their own steps. Everything else is the complete skill.\n\n" + text;
  }
  // The existing specification: a section whose updated version the architect has already approved is left out
  // (that version, in <approved_sections>, carries forward everything still valid from it). Sections are matched
  // by their title; any that can't be matched, Document Control, and every later section stay. Intake and
  // Validation get the whole existing specification (Validation checks nothing was dropped).
  const normTitle = (t) => " " + t.toLowerCase().replace(/^[#\s]*(appendix\s+\w+:?)?\s*\d+(\.\d+)*\.?\s*/, "")
    .replace(/\((pra|l\d)\)/g, "").replace(/\s+/g, " ").replace(/(business )?capability map|product area map/g, "pra map").replace(/executive summary|(product|domain) overview/g, "overview")
    .replace(/(product|domain) data strategy/g, "data strategy").replace(/non-functional requirements|nfr standards|nfrs/g, "nfr").replace(/l\d domains and capabilities/g, "products and capabilities")
    .replace(/^shared platforms$/, "shared capabilities and platforms").replace(/^(cross-product )?integrations$/, "cross-product integrations").replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim() + " ";
  // The existing specification in units: each '## ' section, or, where it has '### ' sub-sections, its opening
  // text and each sub-section. Each unit is matched to the phase whose section it is.
  function baselineUnits(text) {
    const units = [];
    text.split(/\n(?=## )/).forEach((sec) => {
      const h = sec.match(/^## (.+)/);
      if (!h || !/\n### /.test(sec)) { units.push({ head: h ? h[1].trim() : "", level: h ? 2 : 0, text: sec }); return; }
      const subs = sec.split(/\n(?=### )/);
      units.push({ head: h[1].trim(), level: 2, text: subs[0], intro: true });
      subs.slice(1).forEach((t) => units.push({ head: t.match(/^### (.+)/)[1].trim(), level: 3, text: t, parent: h[1].trim() }));
    });
    return units;
  }
  // Mapping the existing specification's headings to phases: one small request per existing specification (only
  // headings and their first lines), kept with it. Title matching is the fallback (copy/paste mode, or a heading
  // the request didn't map).
  // "m2": maps that list every phase of a mixed section (earlier maps are redone once).
  const mapKey = () => state.baseline ? "m2:" + state.baseline.name + ":" + baselineText().length : "";
  async function mapBaseline(signal) {
    const b = state.baseline;
    if (!b || !live() || (b.sectionMap && b.sectionMap.key === mapKey())) return;
    const units = baselineUnits(baselineText()).filter((u) => u.head);
    if (!units.length) return;
    const list = units.map((u, n) => (n + 1) + ". " + (u.level === 3 ? u.parent + " › " : "") + u.head + " — " + u.text.replace(/^#+ .*\n/, "").replace(/```[\s\S]*?```/g, "[diagram]").replace(/\s+/g, " ").trim().slice(0, 160)).join("\n");
    const phases = PHASES.filter((p) => p.id > 0 && p.id !== VALID).map((p) => p.id + ": " + p.heading.replace(/^\d+\.\s*/, "") + " — " + p.needs).join("\n");
    $("streamText").textContent = "Matching the existing specification's sections to the phases (once)…";
    let res;
    try { res = await sample([{ role: "user", content: "An enterprise architect is updating an existing " + T.key + " architecture specification. Match each of its sections below to the phase of the new specification that covers the same content. Old terms map to new ones (business capabilities or L2 capabilities are PRAs; an executive summary is the overview; as-is is current state, to-be is target state). Use 0 for a section that is no phase's content (document control, appendices, glossary, open items, change history). For a section that holds the content of several phases, give a list of those phases, for example [4, 5].\n\nPhases:\n" + phases + "\n\nSections (number. heading — first words):\n" + list +
      "\n\nReply with ONLY a JSON object mapping each section number to a phase number or a list of phase numbers, for example {\"1\": 0, \"2\": 1, \"3\": [4, 5]}." }], { modelTier: "default", cache: false, hostTools: false, signal }); }
    catch (e) { if (signal && signal.aborted) throw e; res = { text: "" }; }   // never blocks the phase: titles are matched instead
    let obj = {}; try { obj = extractJson(res.text || "") || {}; } catch (e) { obj = {}; }
    const map = {};
    // Only what the reply actually maps is kept; anything else falls back to title matching.
    const okPhase = (v) => PHASES.some((p) => p.id === v && v > 0 && v !== VALID);
    units.forEach((u, n) => { const raw = obj[n + 1] ?? obj[String(n + 1)], key = (u.level === 3 ? u.parent + " › " : "") + u.head;
      if (Array.isArray(raw)) { const l = [...new Set(raw.map((x) => parseInt(x, 10)).filter(okPhase))].sort((a, z) => a - z); if (l.length === 1) map[key] = l[0]; else if (l.length) map[key] = l; return; }
      const v = parseInt(raw, 10); if (v === 0) map[key] = 0; else if (okPhase(v)) map[key] = v; });
    b.sectionMap = { key: mapKey(), map }; save();
  }
  // All the phases a unit belongs to (several for a section that mixes phases).
  function unitPhases(u) {
    const m = state.baseline && state.baseline.sectionMap && state.baseline.sectionMap.key === mapKey() ? state.baseline.sectionMap.map : null;
    const key = (u.level === 3 ? u.parent + " › " : "") + u.head;
    if (m && Array.isArray(m[key])) return m[key];
    const k = unitPhase(u); return k > 0 ? [k] : [];
  }
  function unitPhase(u) {
    const m = state.baseline && state.baseline.sectionMap && state.baseline.sectionMap.key === mapKey() ? state.baseline.sectionMap.map : null;
    const key = (u.level === 3 ? u.parent + " › " : "") + u.head;
    if (m && key in m) return Array.isArray(m[key]) ? -1 : (m[key] || -1);
    return baselinePhaseOf(u.head);
  }
  function baselinePhaseOf(title) {
    const t = normTitle(title);
    if (t.trim().length < 3) return -1;
    const hits = PHASES.filter((p) => p.id > 0 && p.id !== VALID && normTitle(p.heading) === t);
    return hits.length === 1 ? hits[0].id : -1;
  }
  function baselineFor(i) {
    const full = baselineText();
    if (!LEAN || i === VALID) return full;
    // Diagrams that only restate a table in their section are replaced by a note (as in approved sections).
    const lean = leanSection(full);
    const text = lean === full ? full : "Diagrams that only restate a table in the same section are shown as '" + DIAGRAM_NOTE + "', and styling lines are left out of the other diagrams; neither holds content the tables don't.\n\n" + lean;
    if (i === 0) return text;
    if (i === T.summary) {
      // The overview is written from the approved sections: only its own section of the existing specification
      // and Document Control are sent (Validation gets all of it).
      const units = baselineUnits(text), left = [];
      const keep = units.filter((u) => !u.head || /^document control/i.test(u.level === 3 ? u.parent : u.head) || unitPhase(u) === i || (u.intro && units.some((v) => v.parent === u.head && unitPhase(v) === i)));
      units.forEach((u) => { if (!keep.includes(u) && u.head && !u.intro) left.push(u.head); });
      return keep.map((u) => u.text).join("\n") + (left.length ? "\n\n[Left out of this request: " + left.join("; ") + ". Their updated versions are in <approved_sections>, which the " + PHASES[i].title.replace(/^Phase \d+ — /, "") + " is written from; the Validation phase checks them against the existing specification.]" : "");
    }
    const done = (k) => k >= 1 && k < i && state.phases[k].status === "approved" && !!state.phases[k].approved;
    return baselineUnits(text).map((u) => {
      const hd = (u.level === 3 ? "### " : "## ") + u.head;
      const app = appendixKind(u);
      // Document Control: phases 1–8 don't write it, so only its first table goes (Validation gets all of it).
      if (u.level === 3 && /^document control/i.test(u.parent || "")) return hd + "\n\n[Left out of this request: Validation writes Document Control and gets all of it.]\n";
      if (/^document control/i.test(u.head) && u.level === 2 && u.text.length > 2500) {
        const lines = u.text.split("\n"), out = [];
        let seenTable = false;
        for (const l of lines) { if (/^\|/.test(l)) seenTable = true; else if (seenTable && l.trim() && !/^\|/.test(l)) break; out.push(l); if (out.join("\n").length > 2500) break; }
        return out.join("\n").trim() + "\n\n[The rest of Document Control (revision history, approvals and the like) is left out of this request: Validation writes Document Control and gets all of it.]\n";
      }
      if (app === "drop") return hd + "\n\n[Left out of this request: Validation writes this appendix new, and gets the existing specification's version.]\n";
      if (app === "fails") { const rows = u.text.split("\n").filter((l) => /^\|/.test(l)); const head = rows.slice(0, 2), fails = rows.slice(2).filter((l) => /\|\s*[*_`]*\s*(?:❌|✗|✘|⛔)?\s*(?:fail(?:ed|s|ure)?|not met|non-compliant)\b[^|]*\|/i.test(l) || /\|\s*(?:❌|✗|✘)\s*[^|]*\|/.test(l));
        return hd + "\n\n" + (fails.length ? "Only the checks that failed in the existing specification (the passes are left out of this request):\n\n" + head.concat(fails).join("\n") : "[No failed checks in the existing specification's validation results; the passes are left out of this request.]") + "\n"; }
      const ks = unitPhases(u);
      // A section for later phases only: each later phase gets it in full in its own step.
      if (u.head && ks.length && ks.every((k) => k > i && k !== VALID) && !(u.intro && u.text.replace(/^## .*\n/, "").trim().length < 400))
        return hd + "\n\n[Left out of this request: it belongs to " + ks.map((k) => PHASES[k].title).join(" and ") + ", which get" + (ks.length > 1 ? "" : "s") + " it in full.]\n";
      if (!u.head || u.intro && u.text.replace(/^## .*\n/, "").trim().length < 400 || !ks.length || !ks.every(done)) return u.text;
      return hd + "\n\n[Left out of this request: its updated version, approved in " + ks.map((k) => PHASES[k].title).join(" and ") + ", is in <approved_sections>. The Validation phase checks it against this section.]\n";
    }).join("\n");
  }
  // Appendices of the existing specification in phases 1–8: the glossary and the change history are rewritten by
  // Validation (which gets them); of the validation results only the failed checks matter; open items stay.
  function appendixKind(u) {
    const h = (u.level === 3 ? u.parent + " " : "") + u.head;
    if (/glossary|changes since previous version|change history|revision history|version history|change log/i.test(h) && !/document control/i.test(h)) return "drop";
    if (/validation results/i.test(h)) return "fails";
    return "";
  }
  // Fallback only: the existing specification's sections for later phases (each is sent in full in its own phase).
  function dropLaterBaseline(content, i) {
    const a = content.indexOf("<baseline_specification file="), z = content.indexOf("</baseline_specification>", a);
    if (a < 0 || z < a) return { content, left: [] };
    const open = content.indexOf(">", a) + 1, inner = content.slice(open, z), left = [];
    const out = baselineUnits(inner.replace(/^\n/, "")).map((u) => {
      const ks = unitPhases(u);
      if (!u.head || !ks.length || ks.some((k) => k <= i || k === VALID) || /\[Left out of this request/.test(u.text)) return u.text;
      left.push(u.head);
      return (u.level === 3 ? "### " : "## ") + u.head + "\n\n[Left out of this request to keep it within size limits: it belongs to " + ks.map((k) => PHASES[k].title).join(" and ") + ", which get" + (ks.length > 1 ? "" : "s") + " it in full.]\n";
    }).join("\n");
    return { content: content.slice(0, open) + "\n" + out + content.slice(z), left };
  }
  // Intake gets the shared rules and its own instructions: not the other phases' instructions, the diagram
  // conventions (it draws none), section 9's rules or the "Baseline draft" instructions (a separate task).
  function intakeSkill() {
    const out = []; let top = "", drop = false;
    for (const l of SKILL.split("\n")) {
      if (/^## /.test(l)) { top = l; drop = /^## Diagram conventions/.test(l); }
      else if (/^### /.test(l)) drop = /^## Diagram conventions/.test(top) || (/^## Workflow/.test(top) && !/^### Phase 0:/.test(l)) || /^### Baseline draft/.test(l);
      if (!drop) out.push(l);
    }
    return "This is the part of the skill that applies to " + PHASES[0].title + ". Left out because Intake doesn't use them: the other phases' instructions (they apply in their own steps), the diagram conventions, the rules for section 9 and the 'Baseline draft' instructions. Everything else is the complete skill.\n\n" + out.join("\n").replace(/<!-- \/?C4 -->\n?/g, "").replace(/\n{3,}/g, "\n\n");
  }
  // Validation gets the whole skill except the Intake instructions and the "Baseline draft" instructions (a
  // separate task), and, once section 9's comparison was done in its own step, the rules for updating.
  function validationSkill() {
    const pre = !!state.phases[VALID].changeLog, out = [];
    let top = "", drop = false;
    for (const l of SKILL.split("\n")) {
      if (/^## /.test(l)) { top = l; drop = pre && /^## Updating an existing specification/.test(l); if (drop) continue; }
      else if (/^### /.test(l)) drop = /^### (Phase 0:|Baseline draft)/.test(l) || (pre && /^## Updating an existing specification/.test(top) && !/^### Source material built/.test(l));
      if (!drop) out.push(l);
    }
    // The C4 rules stay; their two example diagrams go (Validation checks against the rules).
    const text = out.join("\n").replace(/<!-- C4 -->[\s\S]*?<!-- \/C4 -->/, (blk) => blk.replace(/For example:\n\n```mermaid\n[\s\S]*?```\n?/g, "").replace(/<!-- \/?C4 -->\n?/g, ""));
    return "This is the skill for " + PHASES[VALID].title + ". Left out because this phase doesn't use them: the Intake instructions, the 'Baseline draft' instructions and the example C4 diagrams (their rules are kept)" +
      (pre ? ", and the rules for updating an existing specification (the comparison with it was done in a separate step, given below)" : "") + ". Everything else is the complete skill.\n\n" + text;
  }
  // Earlier rounds of this phase: their questions stay (the architect's answers refer to them), but their drafts
  // are replaced by a note, because each new draft supersedes the last. The latest draft is always sent in full,
  // and the page still shows every draft.
  function leanTurns(turns, i) {
    if (!LEAN) return turns;
    let last = -1; turns.forEach((t, k) => { if (t.role === "assistant") last = k; });
    return turns.map((t, k) => {
      if (t.role === "assistant" && k === last && i === VALID) {
        // Validation's latest reply: Appendix C (the results being answered) stays; the glossary and the open items
        // list are rebuilt from the approved sections every round.
        return { role: "assistant", content: String(t.content).replace(/(## Appendix (A|B)[^\n]*\n)[\s\S]*?(?=\n## |$)/g, "$1\n[Left out of this request: rebuilt from the approved sections in this round.]\n") };
      }
      if (t.role === "assistant" && k === last) { const si = String(t.content).indexOf("===SECTION==="); return si < 0 ? t : { role: "assistant", content: t.content.slice(0, si + 13) + leanSection(t.content.slice(si + 13)) }; }
      if (t.role !== "assistant") return t;
      const si = String(t.content).indexOf("===SECTION===");
      return si < 0 ? t : { role: "assistant", content: t.content.slice(0, si + 13) + "\n[Earlier draft left out: the latest draft, further below, supersedes it.]" };
    });
  }

  // The baseline's version: as it was before the form proposed the next one, else from its Document Control.
  function baselineVersion() {
    if (!state.baseline) return "";
    const pre = state.baseline.prefill || {};
    if (pre.versionWas) return pre.versionWas;
    const m = state.baseline.text.match(/^\s*(?:[-*+]\s*|\|\s*)?\**\s*version\s*\**\s*[:|]\s*([^|\n]+?)\s*\|?\s*$/im);
    return m ? m[1].replace(/[*`]/g, "").trim() : "";
  }
  function phaseRules(p) {
    const extra = p.id === 0 ? T.intakeRule
      : p.id === SUMMARY ? T.summaryRule(allOpenItems().length)
      : p.id === VALID ? VALIDATION_RULE : "";
    return [
      "<tool_protocol>",
      "You are executing " + p.title + " ONLY. Do not draft any other phase.",
      "Address the architect directly; they cannot see this protocol.",
      T.protocol,
      "Reply in EXACTLY this format, with nothing before the STATUS line:",
      "STATUS: NEEDS_INPUT or READY_FOR_REVIEW",
      "===QUESTIONS===",
      "<numbered clarifying questions grouped by topic, offering options where helpful; or the single word None>",
      "===SECTION===",
      "<Markdown for this section starting with the heading '## " + p.heading + "'>",
      "",
      "Use NEEDS_INPUT whenever information this phase requires is missing, ambiguous or contradictory, or when a proposal needs the architect's confirmation. Include any draft that the supplied facts support and leave gaps visible; if the context contains nothing relevant to this phase, leave SECTION empty and ask.",
      "Use READY_FOR_REVIEW only when no open questions remain apart from items the architect chose to leave open, which must appear as open item markers [OPEN-nn: <what is needed> — owner: <name if given>] (skill core rule 5).",
      openItemsRule(p),
      "Put diagrams in ```mermaid fenced blocks that follow the skill's diagram conventions and are syntactically valid.",
      "If tools are available to you (for example MCP tools for Knowledge OS, AppInfo or the enterprise NFR standards), use them as the skill requires: where the skill makes a tool the first source (Knowledge OS for current-state application data and data classification, Knowledge OS and then the AppInfo lookup for application IDs, the enterprise NFR standards for NFRs), use the tool first; otherwise use tools to look up what the architect has not supplied. Cite the tool as the source. Never call a tool to change or create anything. If no suitable tool is available, ask the architect. If a tool returns an error or does not respond within 2 minutes, do not call it again in this step: fall back to the architect's input for that data and note in the section that the tool was unavailable; where the architect's input does not provide the data, reply with STATUS: NEEDS_INPUT and ask for it rather than assuming.",
      extra,
      state.baseline && p.id === VALID && state.phases[VALID].changeLog ? "UPDATE MODE: the architect supplied an existing specification. It was compared with the approved sections in a separate step; section 9, Changes Since Previous Version, is written by the tool from that comparison and added before the appendices. Do not write section 9: SECTION starts with '## Appendix A: Glossary'. Use <changes_since_previous_version> for the update-mode checks." :
      state.baseline ? "UPDATE MODE: the architect supplied an existing specification in <baseline_specification>. Follow the skill's 'Updating an existing specification' rules: start from the baseline's section that corresponds to this phase, carry forward what is still valid, apply the source precedence (MCP tools where the skill makes them first, then the architect's new input, then the baseline), keep baseline IDs, and never drop baseline content silently. The baseline may be incomplete" + (state.baseline.converted ? ", and here it was converted to text from a " + state.baseline.converted.kind + ": layout, diagrams, images and charts were not read" : "") + ". Use only what it actually states. Where it is missing, vague, ambiguous or contradictory for anything this phase needs, or where something is only referenced in a diagram, ask the architect (NEEDS_INPUT); never infer from slide or page titles alone, layout, or content you cannot see. [DIAGRAM …] blocks were rebuilt from the baseline's diagrams: use them as baseline content, cite the slide or page, and ask the architect to confirm anything read from an image or any unlabelled connection before relying on it. [Diagram only …] means a diagram could not be read. Draw this specification's own diagrams from its tables, not by copying the baseline's." + (baselineOpenCount() ? " The baseline marks unfinished information as [OPEN-nn: …] (or [TBC: …] in older specifications): treat each as an open item, ask about the ones that belong to this phase first, and keep their numbers (a [TBC] item gets the next free number)." : "") +
        (/\|\s*\**fail\**\s*\|/i.test(state.baseline.text) && p.id >= 1 && p.id <= LAST_OPEN ? " The baseline's validation appendix records findings marked Fail: corrections that were left for later. Where one concerns this section, propose the recorded correction and ask the architect to confirm it (NEEDS_INPUT), then apply it." : "") + (state.baseline.prefill && state.baseline.prefill.drivers != null ? " The Business drivers field was filled from the baseline and then edited by the architect: a baseline driver that is no longer in it was deleted on purpose, so record it as Retired in the change log without asking." : "") + (p.id === VALID ? " " + T.changeLog.rule(baselineVersion(), state.intake.version) : "") : "",
      T.key === "product" && live() && !(AI && AI.info()) && p.id >= 3 && p.id <= 4 ? "NO APPINFO: the architect has not loaded their AppInfo spreadsheet in this session. If no Knowledge OS tool is available either, ask the architect first (NEEDS_INPUT) to load AppInfo in the form's AppInfo section and then reply here, before asking for any application's attributes; only if they say they can't, ask for the attributes." : "",
      AI && AI.info() && live() ? "APPINFO: the architect uploaded their AppInfo spreadsheet (" + AI.info().rows.toLocaleString() + " applications). Use the appinfo_lookup tool for every application whose App ID you need and that Knowledge OS did not provide, by name or by any ID you have, following the skill's Application IDs standard. When the App ID comes from AppInfo, take that application's attributes from the same row (the lookup returns them as attributes): Owner, Platform / Hosting, Build type, Lifecycle status, TIME disposition, Data classification, RPO, RTO and Champion app, as the skill's current-state application landscape says. It returns app_id already chosen by the rule; when app_id is null the application has no official ID, so ask the architect for it; when several rows match, ask which one is meant." : "",
      state.autoAnswer ? "TEST RUN with fictional sample data: use NEEDS_INPUT only when a fact the section requires is completely missing. For edge cases, timing nuances, cross-references between sections and wording choices, choose the simplest reading consistent with the source material and earlier answers, state it in the section as a confirmed decision, and do not ask about it." : "",
      "</tool_protocol>",
    ].join("\n");
  }

  const enc = new TextEncoder();
  let baseParts = {};
  function buildBase(i) {
    const p = PHASES[i];
    const named = [
      ["", "You are running the skill below inside a web tool used by an enterprise architect. Follow it exactly, especially the core rules: never assume, separate facts from proposals, and stop to ask when information is missing."],
      ["skill", "<skill>\n" + skillFor(p) + "\n</skill>"],
      ["instructions", phaseRules(p)],
      ["Source material and form", "<architect_context>\n" + (LEAN && i === T.summary ? formBlock() + "\n\n(The Source material is left out of this request: the " + PHASES[i].title.replace(/^Phase \d+ — /, "") + " is written only from the approved sections and introduces no new facts.)" : contextBlock()) + "\n</architect_context>"],
      ["", "\u0000DOMAIN\u0000"],
      ["change log", i === VALID && state.phases[i].changeLog ? changeLogBlock(state.phases[i].changeLog) : ""],
      ["existing specification", state.baseline && !(i === VALID && state.phases[i].changeLog) ? "<baseline_specification file=\"" + state.baseline.name.replace(/"/g, "") + "\"" + (state.baseline.converted ? " format=\"" + state.baseline.converted.kind + " converted to text\"" : "") + ">\n" + baselineFor(i) + "\n</baseline_specification>" : ""],
      ["existing specification", state.baseline && state.baseline.coverage && i === 0 ? "<baseline_coverage analyzed=\"" + (state.baseline.coverageAt || "") + "\">\nThe architect already reviewed this analysis of the baseline's coverage. In the intake summary, show it as the Baseline coverage table (updated for the architect's additions) instead of analysing the baseline again.\n\n" + coverageTable() + "\n</baseline_coverage>" : ""],
      ["approved sections", "<approved_sections>\n" + (i === VALID && state.phases[i].diagramChecks ? approvedNoDiagrams() : approvedBlock(i, !LEAN || i === VALID)) + "\n</approved_sections>"],
      ["diagram checks", i === VALID && state.phases[i].diagramChecks ? diagramChecksBlock(state.phases[i].diagramChecks) : ""],
      ["", "Begin " + p.title + " now."],
    ];
    const base = named.map((x) => x[1]).join("\n\n");
    // the Domain context goes where the placeholder is, sized to what the rest leaves room for.
    const rest = base.length - "\u0000DOMAIN\u0000".length;
    const dc = domainContextBlock(rest);
    baseParts = {};
    named.concat([["Domain context", dc || ""]]).forEach(([n, t]) => { if (n) baseParts[n] = (baseParts[n] || 0) + enc.encode(t).length; });
    return dc ? base.replace("\u0000DOMAIN\u0000", dc) : base.replace("\n\n\u0000DOMAIN\u0000", "");
  }

  function messagesFor(i) {
    const ph = state.phases[i];
    // Built fresh for every request, so a phase started before a change to the page still gets the current rules.
    ph.base = buildBase(i);
    return [{ role: "user", content: ph.base }].concat(leanTurns(ph.turns, i));
  }

  // keep a phase request within the hosted page's limit (256 KiB of text per request; a little is kept spare).
  // Large phases (Data Strategy carries both application landscapes) and several rounds of questions could pass it.
  // In order, until it fits: earlier drafts of this section (your answers are always kept), diagrams in the
  // approved sections and in the existing specification (their tables say the same), and the Domain context.
  // Up to 250 KiB of text per request. If the hosted page still rejects a request as too large (it may count a
  // request differently), the page retries once at 232 KiB and keeps that limit for the session.
  // 254 KiB, stepping down to 244 and then 232 KiB if the hosted page rejects a request as too large.
  let REQUEST_LIMIT = 254 * 1024, retriedTight = false;
  const LIMIT_STEPS = [244 * 1024, 232 * 1024];
  // In VS Code there is no 256 KiB limit: the request limit comes from the model (GitHub Copilot reports its
  // input limit; Claude Code's models take 200,000 tokens), counted at 3 bytes per token, with room for the reply.
  let LIMIT_FROM = "";
  async function applyHostLimits() {
    if (HOSTED || !sample || typeof sample.limits !== "function") return renderAttachLimit();
    try {
      const L = await sample.limits();
      if (L && L.maxRequestBytes >= 32 * 1024) { REQUEST_LIMIT = Math.floor(L.maxRequestBytes); LIMIT_FROM = L.limitFrom || "the model's input limit"; }
    } catch (e) { /* keep the default */ }
    renderAttachLimit();
  }
  function renderAttachLimit() {
    const k = $("attachLimitKiB"), f = $("attachLimitFrom"); if (!k) return;
    k.textContent = HOSTED || !LIMIT_FROM ? "240" : String(Math.floor(REQUEST_LIMIT / 1024 / 10) * 10);
    f.textContent = HOSTED || !LIMIT_FROM ? "" : " (" + LIMIT_FROM + ")";
  }
  const bytesOf = (msgs) => msgs.reduce((n, m) => n + enc.encode(String(m.content)).length, 0);
  const NO_DIAGRAM = "[Diagram left out to keep this request within size limits: the tables say the same.]";
  // The real block: "<tag>" or "<tag attr…>" at the start of a line (notes and instructions mention the tag too).
  function stripDiagrams(text, tag) {
    const re = new RegExp("(\\n<" + tag + "(?: [^>]*)?>\\n)([\\s\\S]*?)(</" + tag + ">)");
    // The approved sections keep their C4 diagrams: they are small, and the Product Overview copies the System Context
    // diagram unchanged.
    return text.replace(re, (m, a, body, b) => a + body.replace(/```mermaid\n?([\s\S]*?)```/g, (d, inner) => tag === "approved_sections" && C4_DIAGRAM.test(inner) ? d : NO_DIAGRAM) + b);
  }
  function trimSourceTopics(text, i) {
    const left = [];
    const parts = text.split(/\n(?=## )/);
    const out = parts.map((sec) => {
      const h = sec.match(/^## (.+)/);
      if (!h) return sec;
      const t = (T.topics || []).find((x) => x.title.toLowerCase() === h[1].trim().toLowerCase());
      if (!t || t.phase < 1 || t.phase >= i || state.phases[t.phase].status !== "approved") return sec;
      const body = sec.slice(h[0].length).trim();
      if (!body) return sec;
      left.push(t.title);
      return "## " + h[1].trim() + "\n\n[Left out to keep this request within size limits: what this topic says is in the approved " + PHASES[t.phase].title.replace(/^Phase \d+ — /, "") + " section.]";
    });
    return { text: out.join("\n"), left };
  }
  // ---------- Validation in two steps (update mode, when one request would be too big) ----------
  // Step 1 compares the existing specification with the approved sections and writes section 9 plus findings on
  // carried-forward content. It is sent the existing specification in full apart from diagrams that only restate
  // a table, the approved sections in the same form (changes show in tables and text), and the skill's rules for
  // updating and for section 9. Step 2 is the usual Validation request, with step 1's result instead of the
  // existing specification. The result is kept for this Validation run (answers to its questions reuse it); it
  // is prepared again whenever Validation starts again.
  function skillParts(tops, subs) {
    const out = []; let keep = false, inSub = false;
    for (const l of SKILL.split("\n")) {
      if (/^## /.test(l)) { keep = tops.some((t) => l.startsWith("## " + t)); inSub = false; }
      else if (/^### /.test(l)) { inSub = true; keep = subs.some((t) => l.startsWith("### " + t)) || (keep && !/^### (Source material|Baseline draft|Phase )/.test(l) && !subs.length); }
      if (keep) out.push(l);
    }
    return out.join("\n");
  }
  // The existing specification and the approved sections, paired by section (matched by title, as above).
  // A baseline section with no match goes with the two approved sections it shares most IDs and terms with
  // (Validation then checks any "dropped" finding against every approved section). Document Control and the
  // appendices are left out: Validation writes them new.
  function changeUnits() { return changeUnitsFor(PHASES.filter((p) => p.id !== 0 && p.id !== VALID && state.phases[p.id].approved).map((p) => p.id), true); }
  function changeUnitsFor(ids, withUnmatched) {
    const secs = baselineUnits(baselineText()).filter((u) => u.head && !(u.intro && u.text.replace(/^## .*\n/, "").trim().length < 400) && !/^(document control|appendix)/i.test(u.level === 3 ? u.parent : u.head));
    const units = [], used = new Set();
    for (const p of PHASES) {
      if (p.id === 0 || p.id === VALID || !state.phases[p.id].approved) continue;
      const old = secs.filter((u) => unitPhase(u) === p.id);
      if (!ids.includes(p.id)) { old.forEach((u) => used.add(u)); continue; }
      old.forEach((u) => used.add(u));
      units.push({ phase: p.id, heading: p.heading, old: old.map((u) => leanSection(u.text)).join("\n\n"), now: leanSection(state.phases[p.id].approved) });
    }
    const words = (t) => new Set((t.toLowerCase().match(/[a-z]+-?\d+|[a-z]{5,}/g) || []));
    const approved = PHASES.filter((p) => p.id > 0 && p.id !== VALID && state.phases[p.id].approved);
    if (withUnmatched) secs.filter((u) => !used.has(u)).forEach((su) => {
      const t = su.text, w = words(t);
      const listed = unitPhases(su).filter((k) => state.phases[k].approved).map((k) => PHASES[k]);   // a section that mixes phases
      const best = listed.length > 1 ? listed : approved.map((p) => { const a = words(state.phases[p.id].approved); let n = 0; w.forEach((x) => { if (a.has(x)) n++; }); return { p, n }; })
        .sort((a, z) => z.n - a.n).slice(0, 2).filter((x) => x.n > 0).map((x) => x.p);
      units.push({ heading: (su.level === 3 ? su.parent + " › " : "") + su.head + (unitPhases(su).length > 1 ? " (covers " + unitPhases(su).map((k) => PHASES[k].heading).join(" and ") + ")" : " (no section of that name in the new version)"), old: leanSection(t),
        now: best.length ? best.map((p) => leanSection(state.phases[p.id].approved)).join("\n\n---\n\n") : "(No approved section shares its content.)", unmatched: true });
    });
    return units;
  }
  function changeLogRules() {
    return skillParts(["Core rules", "Enterprise architecture standards", "Domain, Product and Product Area hierarchy", "Updating an existing specification", "Tone"], []) + "\n\n" +
      skillParts([], ["Changes Since Previous Version"]);
  }
  function changeLogMessages(units) {
    const v = [baselineVersion() || "the baseline's version", state.intake.version || "this specification's version"];
    const pairs = units.map((u, k) => "<pair section=\"" + u.heading.replace(/"/g, "") + "\">\n<baseline_part>\n" + (u.old || "(No corresponding section in the existing specification.)") + "\n</baseline_part>\n<new_part>\n" + u.now + "\n</new_part>\n</pair>").join("\n\n");
    const base = [
      "You are preparing one part of the Validation phase of the " + T.skillName + " skill, inside a web tool used by an enterprise architect: the rows of section 9, Changes Since Previous Version, for the sections given here. Other steps cover the other sections and the other checks; do only this part.",
      "<skill_rules>\n" + changeLogRules() + "\n</skill_rules>",
      "<architect_form>\n" + formBlock() + "\n</architect_form>",
      "Each pair below holds a section of the existing specification (version " + v[0] + ", in <baseline_part>) and the same section of the new version (" + v[1] + ", approved by the architect, in <new_part>). Diagrams that only restate a table are shown as '" + DIAGRAM_NOTE + "', and styling lines are left out of the others; neither holds content the tables don't.",
      pairs,
      "TASK: for each pair, list every change from the baseline part to the new part, including term and ID conversions, as rows of this table: Previous version | New version | Section | Change (Added / Updated / Removed) | Description | Source (architect, MCP tool name, or standards alignment). Use " + v[0] + " and " + v[1] + " as the versions. Then give the same changes shortened for section 9: at most one row per section and change type (Added, Updated, Removed), combining every change of that type in that section into one row whose Description names each item affected, briefly, with its ID where it has one; drop nothing. Then list every piece of baseline content that the new part dropped without it being a recorded change, and every baseline ID that changed, each with its section; write None if there are none. Never assume: where something can't be decided from the material, say so in the findings.",
      "Reply in EXACTLY this format, with nothing before the first marker:\n===ROWS===\n<every change: table rows only, one per line, starting with '|', no header row>\n===SHORT===\n<the shortened rows for section 9, same columns, no header row>\n===CARRY_FORWARD===\n<findings, one per line, or None>",
    ].join("\n\n");
    return [{ role: "user", content: base }];
  }
  // The form only (no Source material): enough to name sources; the approved sections cite their own sources.
  function formBlock() { return contextBlock().split("\n### " + T.sourcesLabel + "\n")[0]; }
  // Pairs are packed into as few requests as fit, sent at the same time.
  function changeLogBatches(units) {
    units = units || changeUnits(); const groups = [];
    let cur = [];
    for (const u of units) {
      if (bytesOf(changeLogMessages([u])) > REQUEST_LIMIT) {
        const e = new Error("The " + u.heading + " section and its earlier version are too large together for one request (" + Math.round(bytesOf(changeLogMessages([u])) / 1024) + " KiB, over the 256 KiB limit). Run this specification in the VS Code extension.");
        e.code = "too_large"; throw e;
      }
      if (cur.length && bytesOf(changeLogMessages(cur.concat([u]))) > REQUEST_LIMIT * 0.7) { groups.push(cur); cur = []; }
      cur.push(u);
    }
    if (cur.length) groups.push(cur);
    return groups;
  }
  const tableRows = (t) => t.split("\n").map((l) => l.trim()).filter((l) => /^\|/.test(l) && !/^\|\s*-{3}/.test(l) && !/^\|\s*Previous version\s*\|/i.test(l));
  async function compareUnits(units, signal) {
    const res = await sample(changeLogMessages(units), { modelTier: "complex", cache: false, hostTools: false, signal });
    const t = res.text || "", a = t.indexOf("===ROWS==="), m = t.indexOf("===SHORT==="), b = t.indexOf("===CARRY_FORWARD===");
    if (a < 0 || b < a) throw new Error("The step that compares the existing specification with the approved sections did not come back in the expected format. Retry to run it again.");
    const rows = tableRows(t.slice(a + 10, m > a && m < b ? m : b));
    const short = m > a && m < b ? tableRows(t.slice(m + 11, b)) : [];
    return { rows, short: short.length ? short : rows, findings: t.slice(b + 19).split("\n").map((l) => l.trim()).filter((l) => l && !/^none\.?$/i.test(l)) };
  }
  // Each approved section is compared in the background as soon as it's approved (update mode); Validation then
  // only compares what's missing or changed. Results are kept with the existing specification, keyed by the
  // approved text, so a reopened and changed section is compared again.
  const strHash = (t) => { let h = 5381; for (let k = 0; k < t.length; k++) h = ((h << 5) + h + t.charCodeAt(k)) | 0; return (h >>> 0).toString(36) + ":" + t.length; };
  const cmpKey = (id) => strHash(state.phases[id].approved || "") + "|" + mapKey() + "|" + (baselineVersion() || "") + "|" + (state.intake.version || "");
  const inflight = {};
  function compareSoon(id) {
    if (!state.baseline || !LEAN || mode !== "live" || id === 0 || id === VALID || inflight[id]) return;
    const key = cmpKey(id), units = changeUnitsFor([id], false);
    if (state.baseline.cmp && state.baseline.cmp[id] && state.baseline.cmp[id].key === key) return;   // already compared
    if (!units.length || bytesOf(changeLogMessages(units)) > REQUEST_LIMIT) return;
    inflight[id] = (async () => {
      try { await mapBaseline(); const r = await compareUnits(changeUnitsFor([id], false), null);
        if (state.phases[id].status === "approved" && cmpKey(id) === key) { state.baseline.cmp = state.baseline.cmp || {}; state.baseline.cmp[id] = Object.assign({ key }, r); save(); } }
      catch (e) { /* Validation compares it instead */ }
      finally { delete inflight[id]; }
    })();
  }
  async function prepareChangeLog(signal) {
    const ids = PHASES.filter((p) => p.id !== 0 && p.id !== VALID && state.phases[p.id].approved).map((p) => p.id);
    for (const id of ids) if (inflight[id]) await inflight[id];   // a background comparison still running
    const cache = (state.baseline && state.baseline.cmp) || {};
    const reuse = ids.filter((id) => cache[id] && cache[id].key === cmpKey(id)), todo = ids.filter((id) => !reuse.includes(id));
    // Unmatched baseline sections need every approved section to be known, so they're always compared here.
    const units = changeUnitsFor(todo, true);
    const groups = units.length ? changeLogBatches(units) : [];
    let done = 0;
    $("streamText").textContent = reuse.length ? reuse.length + " section" + (reuse.length > 1 ? "s were" : " was") + " already compared in the background." : "";
    const results = await Promise.all(groups.map(async (g) => {
      const r = await compareUnits(g, signal);
      done++; $("streamText").textContent = (reuse.length ? reuse.length + " compared earlier; " : "") + "compared " + done + " of " + groups.length + " group" + (groups.length > 1 ? "s" : "") + " now.";
      if (g.length === 1 && g[0].phase != null) { state.baseline.cmp = state.baseline.cmp || {}; state.baseline.cmp[g[0].phase] = Object.assign({ key: cmpKey(g[0].phase) }, r); }
      return r;
    }));
    const all = reuse.map((id) => cache[id]).concat(results);
    return { rows: all.flatMap((r) => r.short), allRows: all.flatMap((r) => r.rows), findings: all.flatMap((r) => r.findings), summary: null, condensed: 2,
      requests: groups.length, reused: reuse.length, at: localDate() };
  }
  // The summary of changes, written from the short rows while Validation runs.
  async function writeSummary(rows, signal) {
    const res = await sample([{ role: "user", content: "Write a short summary of the most significant changes from version " + (baselineVersion() || "the previous version") + " to version " + (state.intake.version || "the new version") + " of a " + T.key + " architecture specification, from these change rows (Previous version | New version | Section | Change | Description | Source):\n\n" + rows.join("\n") +
      "\n\nWrite 2 to 5 sentences of plain prose, formal and declarative, in the third person, using only what these rows say. No heading, no list, no table." }], { modelTier: "default", cache: false, hostTools: false, signal });
    return (res.text || "").trim();
  }

  // Condense the comparison's rows (like changes in a section become one row that names every item) and write
  // the summary. One small request over the rows; nothing is dropped.
  async function condenseChanges(rows, signal) {
    $("streamText").textContent = "Condensing the changes and writing their summary…";
    const res = await sample([{ role: "user", content: "These are the changes from version " + (baselineVersion() || "the previous version") + " to version " + (state.intake.version || "the new version") + " of a " + T.key + " architecture specification, one per row (Previous version | New version | Section | Change | Description | Source):\n\n" + rows.join("\n") +
      "\n\nTASK 1: shorten these rows for section 9, Changes Since Previous Version: at most one row per section and change type (Added, Updated, Removed). Combine every change of that type in that section into one row whose Description names each item affected, briefly, with its ID where it has one (for example 'PRA IDs CAP-01 to CAP-09 converted to PRA-01 to PRA-09; APP04 Smart Communications added'). Drop nothing: every change above must be named in a row. Keep the same columns and versions; where combined changes have different sources, name each source." +
      "\nTASK 2: write a short summary of the most significant changes, in 2 to 5 sentences of plain prose, formal and declarative, in the third person, using only what the rows say." +
      "\n\nReply in EXACTLY this format, with nothing before the first marker:\n===ROWS===\n<the condensed rows, one per line, starting with '|', no header row>\n===SUMMARY===\n<the summary>" }],
      { modelTier: "complex", cache: false, hostTools: false, signal });
    const t = res.text || "", a = t.indexOf("===ROWS==="), b = t.indexOf("===SUMMARY===");
    if (a < 0 || b < a) throw new Error("Condensing the changes for section 9 did not come back in the expected format. Retry to run it again.");
    const out = t.slice(a + 10, b).split("\n").map((l) => l.trim()).filter((l) => /^\|/.test(l) && !/^\|\s*-{3}/.test(l));
    return { rows: out.length ? out : rows, summary: t.slice(b + 13).trim() };
  }

  function changeLogBlock(c) {
    const removed = c.rows.filter((r) => /^\|[^|]*\|[^|]*\|[^|]*\|\s*removed\s*\|/i.test(r));
    return "<changes_since_previous_version prepared=\"in a separate step that compared each section of the existing specification (" + state.baseline.name.replace(/[<>"]/g, "") + ") with the same approved section\">\n" +
      "The existing specification is not in this request: together with the approved sections it was too large. A separate step compared it with the approved sections, section by section, and found " + (c.allRows || c.rows).length + " changes; the tool writes them into section 9 (like changes combined). For the update-mode checks (every change recorded in section 9, no baseline content dropped without being recorded, carried-forward IDs kept), use the findings below: each one is a Fail unless the approved sections show the content elsewhere. For each change marked Removed below, check the approved sections: if its content moved to another section, add a Fail row to Appendix C saying so, with the section it moved to and that it should be recorded as Updated there. Do not try to re-derive the baseline.\n\n" +
      "Findings on carried-forward content:\n" + (c.findings.length ? c.findings.map((f) => "- " + f).join("\n") : "None") +
      "\n\nChanges marked Removed:\n" + (removed.length ? "| Previous version | New version | Section | Change | Description | Source |\n|---|---|---|---|---|---|\n" + removed.join("\n") : "None") + "\n</changes_since_previous_version>";
  }
  // Section 9, written by the page from the comparison's rows, in document order, and the summary.
  function section9(c) {
    const rows = inDocOrder(c.rows);
    const all = c.allRows || c.rows;
    return "## " + T.changeLog.heading + "\n\n**Previous version:** " + (baselineVersion() || "[not known]") + " · **New version:** " + (state.intake.version || "[not known]") + "\n\n" +
      "| Previous version | New version | Section | Change | Description | Source |\n|---|---|---|---|---|---|\n" + rows.join("\n") + "\n\n" +
      (all.length > rows.length ? "The full change log, one row per change (" + all.length + " changes), is kept in `" + changeLogFileName() + "`.\n\n" : "") + (c.summary || "");
  }
  function inDocOrder(rows) {
    const order = (T.docOrder || []).map((k) => PHASES[k].heading.replace(/^\d+\.\s*/, "").toLowerCase());
    const pos = (r) => { const sec = (r.split("|")[3] || "").replace(/^\s*\d+\.\s*/, "").trim().toLowerCase(); const k = order.findIndex((h) => sec.startsWith(h) || h.startsWith(sec)); return k < 0 ? order.length : k; };
    return rows.map((r, k) => ({ r, k, p: pos(r) })).sort((a, z) => a.p - z.p || a.k - z.k).map((x) => x.r);
  }
  // The full change log, one row per change, kept next to the specification.
  function changeLogFileName() { return (state.intake.domainName || T.key).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + (T.key === "domain" ? "domain-" : "") + "changes-v" + ((state.intake.version || "").trim() || "draft") + ".md"; }
  function changeLogFile() {
    const c = state.phases[VALID] && state.phases[VALID].changeLog;
    if (!c || !state.phases[VALID].approved) return null;
    const all = inDocOrder(c.allRows || c.rows);
    return { name: changeLogFileName(), text: "# " + (state.intake.domainName || "") + ": full change log\n\n**Previous version:** " + (baselineVersion() || "[not known]") + " · **New version:** " + (state.intake.version || "[not known]") + "\n\n" +
      "Every change from the previous version, one row per change, found by comparing each section of " + state.baseline.name + " with the approved sections. Section 9 of the specification summarises them.\n\n" +
      "| Previous version | New version | Section | Change | Description | Source |\n|---|---|---|---|---|---|\n" + all.join("\n") + "\n" };
  }


  // ---------- Diagram checks in their own step (Validation, when one request would be too big) ----------
  // Each approved section with diagrams is checked on its own: the section in full (diagrams and their tables),
  // and, where its diagrams use IDs its own text doesn't define (for example an overview diagram), the tables of
  // the sections that define them. Validation then gets the results instead of the diagrams.
  const FENCE = /```mermaid\n[\s\S]*?```/g;
  const ID_RE = /\b(PRA|PRD|DCAP|PLT|DP|INT|AI|NFR)-\d+\b|\bAPP\d+\b/g;
  const noDiagrams = (md) => { let n = 0; return md.replace(FENCE, () => "[Diagram " + (++n) + " of this section: checked in a separate step, see <diagram_checks>]"); };
  function approvedNoDiagrams() {
    const parts = [];
    for (let k = 0; k < VALID; k++) if (state.phases[k].approved) parts.push(noDiagrams(state.phases[k].approved));
    return "The diagrams of these sections were checked in a separate step, each with its section's tables; see <diagram_checks>. The finished document keeps every diagram as approved.\n\n" + parts.join("\n\n---\n\n");
  }
  function diagramUnits() {
    const ph = PHASES.filter((p) => p.id > 0 && p.id !== VALID && state.phases[p.id].approved);
    return ph.filter((p) => state.phases[p.id].approved.includes("```mermaid")).map((p) => {
      const md = state.phases[p.id].approved, text = md.replace(FENCE, "");
      const used = new Set((md.match(FENCE) || []).join("\n").match(ID_RE) || []);
      const missing = [...used].filter((id) => !text.includes(id));
      const related = ph.filter((q) => q.id !== p.id && missing.some((id) => state.phases[q.id].approved.replace(FENCE, "").includes(id)));
      return { phase: p, md, related: related.map((q) => noDiagrams(state.phases[q.id].approved)) };
    });
  }
  function diagramMessages(units) {
    const rules = skillParts(["Diagram conventions", "Enterprise architecture standards"], []) + "\n\n" +
      skillParts([], ["Phase 9:"].concat(units.map((u) => "Phase " + u.phase.id + ":")));
    const body = units.map((u) => "<section_to_check heading=\"" + u.phase.heading.replace(/"/g, "") + "\">\n" + u.md + "\n</section_to_check>" +
      (u.related.length ? "\n<related_tables for=\"" + u.phase.heading.replace(/"/g, "") + "\">\nOther approved sections whose IDs this section's diagrams use (their diagrams left out):\n\n" + u.related.join("\n\n---\n\n") + "\n</related_tables>" : "")).join("\n\n");
    return [{ role: "user", content: [
      "You are running one part of the Validation phase of the " + T.skillName + " skill, inside a web tool used by an enterprise architect: the checks of the diagrams in the sections below. Other steps run the other checks; do only this part.",
      "<skill_rules>\n" + rules + "\n</skill_rules>", body,
      "TASK: for each section, check: every diagram its phase requires is present; every Mermaid block is syntactically valid (the Diagrams checks of Phase 9); and every diagram matches the tables exactly (IDs, names, links, and colours by change type or TIME disposition, using the related tables where given, and the other diagram rules of Phase 9 that apply to this section). Never assume: a diagram that can't be checked against a table is reported as such.",
      "Reply in EXACTLY this format, with nothing before the marker:\n===ROWS===\n<rows of a Check | Result | Notes table, one per line, starting with '|', no header row; name the section and the diagram in Check; Result is Pass or Fail; for a Fail, Notes gives the exact correction>",
    ].join("\n\n") }];
  }
  const diagKey = (u) => strHash(u.md + "\u0000" + u.related.join("\u0000"));
  const diagInflight = {};
  async function checkDiagramUnits(units, signal) {
    const res = await sample(diagramMessages(units), { modelTier: "complex", cache: false, hostTools: false, signal });
    const t = res.text || "", a = t.indexOf("===ROWS===");
    if (a < 0) throw new Error("The diagram checks did not come back in the expected format. Retry to run them again.");
    return t.slice(a + 10).split("\n").map((l) => l.trim()).filter((l) => /^\|/.test(l) && !/^\|\s*-{3}/.test(l));
  }
  // Large specs only: each approved section's diagrams are checked in the background, so Validation can reuse them.
  function diagramsSoon(id) {
    if (!LEAN || mode !== "live" || diagInflight[id]) return;
    const u = diagramUnits().find((x) => x.phase.id === id);
    if (!u || bytesOf(diagramMessages([u])) > REQUEST_LIMIT) return;
    const key = diagKey(u);
    state.diagCache = state.diagCache || {};
    if (state.diagCache[id] && state.diagCache[id].key === key) return;
    diagInflight[id] = (async () => {
      try { const rows = await checkDiagramUnits([u], null); const now = diagramUnits().find((x) => x.phase.id === id);
        if (now && diagKey(now) === key) { state.diagCache[id] = { key, rows }; save(); } }
      catch (e) { /* Validation checks it instead */ }
      finally { delete diagInflight[id]; }
    })();
  }
  async function checkDiagrams(signal) {
    for (const id of Object.keys(diagInflight)) await diagInflight[id];
    const all = diagramUnits(), cache = state.diagCache || {};
    const reused = all.filter((u) => cache[u.phase.id] && cache[u.phase.id].key === diagKey(u));
    const units = all.filter((u) => !reused.includes(u)), groups = [];
    let cur = [];
    for (const u of units) {
      if (bytesOf(diagramMessages([u])) > REQUEST_LIMIT) { const e = new Error("The diagrams of " + u.phase.heading + " can't be checked in one request: the section and its related tables are " + Math.round(bytesOf(diagramMessages([u])) / 1024) + " KiB. Run this specification in the VS Code extension."); e.code = "too_large"; throw e; }
      if (cur.length && bytesOf(diagramMessages(cur.concat([u]))) > REQUEST_LIMIT * 0.6) { groups.push(cur); cur = []; }
      cur.push(u);
    }
    if (cur.length) groups.push(cur);
    let done = 0;
    const rows = await Promise.all(groups.map(async (g) => {
      const r = await checkDiagramUnits(g, signal);
      done++; $("streamText").textContent = (reused.length ? reused.length + " checked earlier; " : "") + "checked the diagrams of " + done + " of " + groups.length + " group" + (groups.length > 1 ? "s" : "") + " now.";
      if (g.length === 1) { state.diagCache = state.diagCache || {}; state.diagCache[g[0].phase.id] = { key: diagKey(g[0]), rows: r }; }
      return r;
    }));
    return { rows: reused.flatMap((u) => cache[u.phase.id].rows).concat(rows.flat()), requests: groups.length, reused: reused.length, sections: all.map((u) => u.phase.heading), at: localDate() };
  }
  // ---------- Size estimate for the hosted page ----------
  // Validation is the largest request: the skill, the form and Source material, every approved section, the change
  // log and the instructions. Sections not yet approved are estimated from the existing specification's matching
  // sections, or from the average approved section.
  const HOSTED = !window.L3_HOST_STORE;
  function projectedValidationKiB() {
    const kib = (t) => enc.encode(t || "").length / 1024;
    const content = PHASES.filter((p) => p.id > 0 && p.id !== VALID);
    const approved = content.filter((p) => state.phases[p.id].approved);
    const avg = approved.length ? approved.reduce((n, p) => n + kib(state.phases[p.id].approved), 0) / approved.length : 15;
    const units = state.baseline ? baselineUnits(baselineText()) : [];
    const est = (p) => { if (state.phases[p.id].approved) return kib(state.phases[p.id].approved);
      const own = units.filter((u) => unitPhases(u).includes(p.id)).reduce((n, u) => n + kib(u.text), 0);
      return own > 0 ? own : avg; };
    // Before anything is approved, a new version is assumed to be about the size of the existing one.
    const sections = !approved.length && state.baseline ? kib(baselineText()) : content.reduce((n, p) => n + est(p), 0);
    return Math.round(kib(validationSkill()) + kib(contextBlock()) + sections + (state.baseline ? sections * 0.15 : 0) + 6);
  }
  function sizeWarning() {
    if (!HOSTED || mode !== "live") return "";
    const k = projectedValidationKiB();
    if (k < 236) return "";
    return "<strong>This specification looks large for this page.</strong> Validation will need a request of about " + k + " KiB (" +
      (PHASES.some((p) => p.id > 0 && state.phases[p.id].approved) ? "estimated from the sections approved so far" : "estimated from " + (state.baseline ? "the existing specification and " : "") + "the Source material") +
      "). This page can send at most 256 KiB in one request, so later phases may need extra steps or fail. For a specification this size, the VS Code extension is the better route: it runs the same steps without this limit.";
  }

  function diagramChecksBlock(c) {
    return "<diagram_checks sections=\"" + c.sections.join("; ").replace(/"/g, "") + "\">\nThe diagrams of the approved sections were checked in a separate step, each section with its own tables (and the tables of sections whose IDs its diagrams use). Use these results as the Diagrams checks, and for the diagram parts of the other checks (for example the Product Overview's diagrams, and IDs and names identical across tables and diagrams); include them in Appendix C. A Fail is an error in approved content: handle it as the rule above says for errors.\n\n| Check | Result | Notes |\n|---|---|---|\n" + (c.rows.join("\n") || "(no rows)") + "\n</diagram_checks>";
  }
  // What a request is made of, largest first (shown when it can't fit, and to tests).
  function requestParts(msgs) {
    // Sizes as built (before any fallback trimming), plus this phase's rounds.
    const parts = Object.entries(baseParts).concat([["this phase's questions, answers and latest draft", bytesOf(msgs.slice(1))]]);
    return parts.filter((p) => p[1]).map(([name, n]) => ({ name, kib: Math.round(n / 1024) })).sort((a, z) => z.kib - a.kib);
  }
  function fitMessages(i) {
    let msgs = messagesFor(i).map((m) => Object.assign({}, m));
    const notes = [];
    const fits = () => bytesOf(msgs) <= REQUEST_LIMIT;
    if (fits()) return { msgs, notes };
    const apIn = (c) => { const a = c.lastIndexOf("\n<approved_sections>\n"), z = c.lastIndexOf("</approved_sections>"); return a >= 0 && z > a ? c.slice(a, z) : ""; };
    if (/```mermaid/.test(apIn(msgs[0].content))) {
      msgs[0].content = stripDiagrams(msgs[0].content, "approved_sections");
      notes.push("the remaining diagrams in the approved sections");
      if (fits()) return { msgs, notes };
    }
    msgs[0].content = stripDiagrams(msgs[0].content, "baseline_specification");
    notes.push("diagrams in the existing specification");
    if (fits()) return { msgs, notes };
    const d = state.domainContext;
    if (d && /<domain_specification source=/.test(msgs[0].content)) {
      msgs[0].content = msgs[0].content.replace(/<domain_specification source=[\s\S]*?<\/domain_specification>/, d.core && !/Only the Domain's principles/.test(msgs[0].content)
        ? "<domain_specification source=\"shared workspace\" version=\"" + (d.version || "") + "\">\nOnly the Domain's principles, shared platforms and NFR standards are included here, to keep this request within size limits.\n\n" + d.core + "\n</domain_specification>"
        : "<domain_specification_note>The Domain's specification was left out of this request to keep it within size limits. Ask the architect where this section depends on the Domain's principles, platforms or standards.</domain_specification_note>");
      notes.push("most of the Domain context");
      if (fits()) return { msgs, notes };
    }
    // Then: the existing specification's sections for later phases.
    if (state.baseline && i > 0 && i < VALID) {
      const d = dropLaterBaseline(msgs[0].content, i);
      if (d.left.length) { msgs[0].content = d.content; notes.push("the existing specification's sections for later phases (" + d.left.join(", ") + "; each is used in full in its own phase)"); if (fits()) return { msgs, notes }; }
    }
    // Last step: Source material topics of phases already approved (their facts are in those approved sections).
    // This phase's topics, later phases' topics, the Domain context topic and the architect's own notes stay.
    const src = state.intake.sources || "", trimmed = trimSourceTopics(src, i);
    if (trimmed.text !== src && msgs[0].content.includes(src)) {
      msgs[0].content = msgs[0].content.replace(src, () => trimmed.text);
      notes.push("the Source material topics of approved phases (" + trimmed.left.join(", ") + "; their facts are in those approved sections)");
      if (fits()) return { msgs, notes };
    }
    // Very last step: the latest draft of this section (its questions and the architect's answers stay).
    let lastA = -1; msgs.forEach((m, k) => { if (k > 0 && m.role === "assistant") lastA = k; });
    if (lastA > 0) { const c = String(msgs[lastA].content), si = c.indexOf("===SECTION===");
      if (si >= 0 && c.length - si > 200) { msgs[lastA] = { role: "assistant", content: c.slice(0, si + 13) + "\n[The latest draft is left out of this request to keep it within size limits: write the section again from the material, the questions above and the architect's answers.]" };
        notes.push("the latest draft of this section (its questions and your answers are kept; the section is written again from them)"); if (fits()) return { msgs, notes }; } }
    const kib = Math.round(bytesOf(msgs) / 1024), top = requestParts(msgs).slice(0, 4).map((p) => p.name + " " + p.kib + " KiB").join(", ");
    let blTop = "";
    { const c = msgs[0].content, a = c.indexOf("<baseline_specification file="), z = c.indexOf("</baseline_specification>", a);
      if (a >= 0 && z > a) { const kept = baselineUnits(c.slice(c.indexOf(">", a) + 1, z).replace(/^\n/, "")).filter((u) => u.head && !/\[Left out of this request/.test(u.text))
          .map((u) => ({ u, kib: enc.encode(u.text).length / 1024 })).sort((x, y) => y.kib - x.kib).slice(0, 3);
        const label = (u) => { const ks = unitPhases(u); return ks.length ? ks.map((k) => "Phase " + k).join(" and ") : "no phase"; };
        if (kept.length) blTop = " The largest sections of the existing specification it still sends: " + kept.map((x) => "'" + x.u.head + "' " + Math.max(1, Math.round(x.kib)) + " KiB (" + label(x.u) + ")").join(", ") + "."; } }
    const e = new Error("This phase's request is " + kib + " KiB even after leaving out diagrams, over the page's limit of " + Math.round(REQUEST_LIMIT / 1024) + " KiB per request (" + (HOSTED || !LIMIT_FROM ? "the hosted page allows 256 KiB; a little room is kept for how the request is sent" : "from " + LIMIT_FROM) + "). Its largest parts: " + top + "." + blTop + (notes.length ? " Already left out: " + notes.join("; ") + "." : "") + " Shorten the largest one you can (for example remove from Source material what the existing specification already says)," + (HOSTED ? " or run this specification in the VS Code extension" : " or choose a model with a larger input limit ('Architecture Spec Generator: Choose model')") + ".");
    e.code = "too_large"; throw e;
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
    ph.autoAnswers = []; ph.autoRounds = 0; ph.toolsUsed = []; ph.changeLog = null; ph.diagramChecks = null;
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
      ph.timings = []; const lap = (step, from) => ph.timings.push({ step, ms: Date.now() - from });
      if (i === VALID && state.baseline && LEAN && !ph.changeLog) {
        $("streamLabel").textContent = "Step 1 of 2: comparing each section of the existing specification with the approved section, for section 9…";
        const tc = Date.now();
        ph.changeLog = await prepareChangeLog(abortCtl.signal);
        lap("comparison with the existing specification" + (ph.changeLog.reused ? " (" + ph.changeLog.reused + " section" + (ph.changeLog.reused > 1 ? "s" : "") + " compared earlier, in the background)" : ""), tc);
        save();
        $("streamLabel").textContent = "Step 2 of 2: running the validation checks…";
        $("streamText").textContent = "";
      }
      if (state.baseline && LEAN && i > 0) await mapBaseline(abortCtl.signal);
      if (ph.changeLog && ph.changeLog.condensed !== 2) {   // 2: at most one row per section and change type
        const all = ph.changeLog.allRows || ph.changeLog.rows, tq = Date.now(), c = await condenseChanges(all, abortCtl.signal); lap("condensing section 9", tq);
        Object.assign(ph.changeLog, { rows: c.rows, allRows: all, summary: c.summary, condensed: 2 }); save();
      }
      if (i === VALID && LEAN && !ph.diagramChecks && bytesOf(messagesFor(i)) > REQUEST_LIMIT && diagramUnits().length) {
        $("streamLabel").textContent = "Checking the diagrams, section by section…";
        const td = Date.now(); ph.diagramChecks = await checkDiagrams(abortCtl.signal);
        lap("diagram checks" + (ph.diagramChecks.reused ? " (" + ph.diagramChecks.reused + " section" + (ph.diagramChecks.reused > 1 ? "s" : "") + " checked earlier, in the background)" : ""), td);
        save();
        $("streamLabel").textContent = "Running the other validation checks…";
        $("streamText").textContent = "";
      }
      const fit = fitMessages(i);
      if (ph.diagramChecks) fit.notes.unshift("the diagrams from the approved sections, because with them the request was over the limit: they were checked first, section by section with their tables (" + ph.diagramChecks.requests + " request" + (ph.diagramChecks.requests > 1 ? "s" : "") + "), and those results were used");
      if (ph.changeLog) fit.notes.unshift("the existing specification, because together with the approved sections it was over the limit: for section 9 and the check of carried-forward content, each of its sections was compared with the same approved section first (" + ph.changeLog.requests + " request" + (ph.changeLog.requests > 1 ? "s" : "") + ")");
      ph.fitNotes = fit.notes;
      // Section 9's summary is written while Validation runs.
      const tsum = Date.now(), sumP = i === VALID && ph.changeLog && ph.changeLog.summary == null && ph.changeLog.rows.length
        ? writeSummary(ph.changeLog.rows, abortCtl.signal).then((t) => { lap("summary of changes (at the same time)", tsum); return t; }, () => "") : null;
      const tmain = Date.now();
      const res = await sample(fit.msgs, Object.assign(tools ? { tools } : { cache: false }, {
        modelTier: "complex", signal: abortCtl.signal,
        onText: ({ text }) => { $("streamText").textContent = text; const pre = $("streamText"); pre.scrollTop = pre.scrollHeight; },
      }));
      if (res.toolsUsed && res.toolsUsed.length) ph.toolsUsed = (ph.toolsUsed || []).concat(res.toolsUsed.filter((n) => n !== "AppInfo lookup"));
      lap(i === VALID ? "validation checks" : "this phase", tmain);
      if (sumP) { ph.changeLog.summary = await sumP; save(); }
      accept(i, res.text);
    } catch (err) {
      busy = false;
      // The hosted page rejected the request as too large: retry once with a tighter limit, kept for the session.
      const nextLimit = LIMIT_STEPS.find((l) => l < REQUEST_LIMIT);
      if (nextLimit && err && err.code !== "too_large" && /256\s*KiB|exceed/i.test((err && err.message) || "")) {
        retriedTight = true; REQUEST_LIMIT = nextLimit;
        return generate(i);
      }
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
    if (i === VALID && ph.changeLog && !ph.parsed.malformed && ph.parsed.section && !/^## 9\./m.test(ph.parsed.section)) ph.parsed.section = section9(ph.changeLog) + "\n\n" + ph.parsed.section;
    ph.status = ph.parsed.status === "READY_FOR_REVIEW" ? "review" : "needs_input";
    save(); render();
    if (ph.status === "needs_input" && state.autoAnswer && mode === "live" && !ph.parsed.malformed &&
        ph.parsed.questions && (ph.autoRounds || 0) < MAX_AUTO_ROUNDS) autoAnswer(i);
  }

  // ---------- Auto-answer (sample testing only) ----------
  const MAX_AUTO_ROUNDS = 3;
  const RESOLVE_NOTE = "Owner instruction for this test run: if these answers raise any further minor point, resolve it yourself with the simplest option consistent with the source material and earlier answers, record it in the section as a confirmed decision, and return READY_FOR_REVIEW instead of asking again.";
  const RESOLVE_ALL = "Owner instruction for this test run: resolve every open question above yourself, choosing the simplest option consistent with the source material and earlier answers. Record each choice in the section as a confirmed decision, do not leave any open item, and return READY_FOR_REVIEW.";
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
      "You are answering on behalf of " + ((SAMPLE && SAMPLE.persona) || "Sarah Patel, product owner") + " of the FICTIONAL test organisation Harbor Point Insurance.",
      "An architecture-specification skill has paused on " + PHASES[i].title + " and asked the questions below. Answer every question so the specification can proceed.",
      "Rules:",
      "- Give a definite, specific, valid answer to every question. Never defer, never leave anything open, never say unknown or to be confirmed.",
      "- Choose what is simplest and most consistent with the source material and earlier answers. When options are offered, pick one by its letter and supply any value it asks for.",
      "- Never contradict facts already stated in the source material or earlier answers.",
      "- Prefer answers that close the question without adding new mechanisms, exceptions, jobs, phases, dates or dependencies. Never defer anything to a later date, run or phase.",
      "- If a question asks for a confirmation (for example by the Domain architecture board or the " + T.owner + "), state that it is confirmed.",
      "- Output only a numbered list whose numbers match the questions. No preamble.",
      "<source_material>\n" + (state.intake.sources || "") + "\n</source_material>",
      SAMPLE && SAMPLE.ownerFacts ? "<product_owner_knowledge>\nWhat you know that isn't in the source material (use it to answer; never contradict it):\n" + SAMPLE.ownerFacts + "\n</product_owner_knowledge>" : "",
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
      ph.turns.push({ role: "user", content: "Answers from the " + T.owner + ":\n" + answers + "\n\n" + RESOLVE_NOTE });
      save();
      generate(i);
    } catch (err) {
      busy = false; ph.status = "needs_input"; save(); render();
      const box = $("errorBox"); box.hidden = false;
      box.innerHTML = "<strong>Auto-answer did not complete.</strong> " + esc((err && err.message) || String(err)) + " Answer the questions below yourself, or retry.";
    }
  }

  // ---------- Attachments in the reply box ----------
  // Each file is read like Source material, added to the Source material under "Added by the architect" (so later
  // phases and Validation can trace facts to it), and named in the reply. A file over ATTACH_INLINE characters, or
  // with pictures, goes through the Source material extraction first (one call per part). In a workspace, the
  // file is also saved to the folder's input/.
  const ATTACH_INLINE = 40000;
  // What one reply's attachments may add to the Source material. The Source material goes with every later
  // request, so a larger addition would push those requests over the limit and stop generation.
  // In VS Code the request limit comes from the model, so the budget grows with it (never below 48 KiB).
  const attachTotalMax = () => HOSTED ? 48 * 1024 : Math.max(48 * 1024, Math.round(REQUEST_LIMIT * 0.19));
  let replyFiles = [];
  function renderReplyFiles() {
    $("replyFileList").innerHTML = replyFiles.map((f, k) => "<li>" + esc(f.name) + ' <button type="button" data-k="' + k + '" title="Remove" aria-label="Remove ' + esc(f.name) + '">×</button></li>').join("");
    $("replyFileList").querySelectorAll("button").forEach((b) => { b.onclick = () => { replyFiles.splice(+b.dataset.k, 1); renderReplyFiles(); }; });
    document.body.classList.toggle("has-ws", !!state.workspace);
  }
  $("replyAttachBtn").onclick = () => $("replyFiles").click();
  $("replyFiles").onchange = () => { replyFiles = replyFiles.concat(Array.from($("replyFiles").files)); $("replyFiles").value = ""; renderReplyFiles(); };
  function appsTable(list) {
    return "| Application | ID | Owner | Platform | Lifecycle |\n|---|---|---|---|---|\n" + list.map((a) => "| " + [a.name, a.givenId || "", a.owner || "", a.platform || "", a.lifecycle || ""].map((x) => String(x).replace(/\|/g, "/")).join(" | ") + " |").join("\n");
  }
  async function readAttachments(files, i) {
    const msg = (t) => { $("replyAttachMsg").hidden = !t; $("replyAttachMsg").textContent = t || ""; };
    const out = [], when = localDate();
    for (const f of files) {
      msg("Reading " + f.name + "…");
      const r = await SRC.readFile(f);
      if (r.picture && !(await imagesSupported()))
        throw new Error(f.name + " is a picture, and " + (live() ? "this connection can't send pictures to the model" : "pictures can only be read when connected to Claude (not in copy/paste mode)") + ". Describe what it shows in your reply instead.");
      let text, how;
      if (r.apps) { text = appsTable(r.apps.apps); how = "application list"; }
      else if ((r.text || "").length <= ATTACH_INLINE && !(r.images || []).length) { text = r.text.trim(); how = "as written"; }
      else {
        if (mode !== "live") throw new Error(f.name + " is too large to attach in copy/paste mode (" + Math.round(r.text.length / 1000) + "k characters" + ((r.images || []).length ? ", with pictures" : "") + "). Add it to Source material and build it there instead.");
        msg("Reading " + f.name + ": pulling out what it states, like Build source material (one model call per part)…");
        text = await SRC.extractDoc(f.name, r.kind || "document", r.text || "", r.images || []);
        how = r.picture ? "what the picture shows, extracted" : "what it states, extracted";
        if (!text.trim()) throw new Error("Nothing could be read from " + f.name + ".");
      }
      out.push({ name: f.name, text, how, saved: null, file: f });
    }
    const added = out.reduce((n, a) => n + new Blob([a.text]).size, 0);
    const ATTACH_TOTAL_MAX = attachTotalMax();
    if (added > ATTACH_TOTAL_MAX) {
      msg("");
      throw new Error("The attached files add " + Math.round(added / 1024) + " KiB of text, more than one reply can carry (" + Math.round(ATTACH_TOTAL_MAX / 1024) + " KiB): every later request would go over the limit and generation would stop. Nothing was added. Attach fewer or shorter files, or add long documents with Build source material on the form.");
    }
    if (state.workspace && window.SPEC_WS && window.SPEC_WS.saveInput) {
      for (const a of out) {
        msg("Saving " + a.name + " to the workspace's input/…");
        try { a.saved = await window.SPEC_WS.saveInput(a.file); } catch (e) { a.saved = { error: (e && e.message) || String(e) }; }
      }
    }
    // Add to Source material, under the architect's own heading (never overwritten by Build source material).
    let src = (state.intake.sources || "").replace(/\s+$/, "");
    if (!/^## Added by the architect\s*$/m.test(src)) src += (src ? "\n\n" : "") + "## Added by the architect";
    out.forEach((a) => { src += "\n\n### From " + a.name + " (attached while reviewing " + PHASES[i].title.replace(/^Phase \d+ — /, "") + ", " + when + "; " + a.how + ")\n\n" + a.text; });
    const fld = $("intakeForm").elements.sources; if (fld) fld.value = src + "\n";
    state.intake = readForm(); save(); if (SRC) SRC.render();
    msg("");
    return out;
  }

  // The architect uploaded AppInfo after this phase began (for example when the phase asked for it): say so once.
  function appinfoNowLoaded(ph) {
    if (!AI || !AI.info() || !live() || ph.appinfoNoted || /APPINFO: the architect uploaded/.test(ph.base || "")) return "";
    ph.appinfoNoted = true;
    return "\n\n(The architect has now loaded their AppInfo spreadsheet: " + AI.info().rows.toLocaleString() + " applications. Use the appinfo_lookup tool for App IDs and, for an App ID from AppInfo, the application's attributes from the same row.)";
  }
  async function sendReply() {
    const i = state.viewing, ph = state.phases[i];
    const txt = $("replyText").value.trim();
    const err = $("replyError");
    if (!txt && !replyFiles.length) {
      err.hidden = false;
      err.textContent = ph.status === "needs_input"
        ? (i <= LAST_OPEN ? "Answer the questions above, or choose Continue with open items to leave the rest open and finish them later." : i === VALID ? "Reopen the phase concerned to correct it, or choose Continue with validation findings to record them and correct them later." : "Please answer the questions above before the skill can continue.")
        : "Describe the changes you want, or choose Approve & continue.";
      return;
    }
    err.hidden = true;
    let content = txt;
    if (replyFiles.length) {
      $("sendReplyBtn").disabled = $("replyAttachBtn").disabled = true;
      let got;
      try { got = await readAttachments(replyFiles.slice(), i); }
      catch (e) { err.hidden = false; err.textContent = (e && e.message) || String(e); $("replyAttachMsg").hidden = true; return; }
      finally { $("sendReplyBtn").disabled = $("replyAttachBtn").disabled = false; }
      const review = ph.status === "review";
      content = (txt || (review ? "Make the changes the attached files call for." : "The answers are in the attached files.")) +
        "\n\n[Attached: " + got.map((a) => a.name).join(", ") + ". What they say was added to the Source material in <architect_context>, under 'Added by the architect', in the sub-sections 'From <file name>'. Use it for this reply" + (review ? ": work out the requested changes from it" : ": take the answers from it") + ", and treat it as source material like the rest (it may also answer questions of later phases).]";
      const ws = got.filter((a) => a.saved);
      if (ws.length) $("replyAttachMsg").hidden = false, $("replyAttachMsg").textContent = ws.map((a) => a.saved.error ? a.name + " was not saved to the workspace: " + a.saved.error : a.name + " saved to input/ as " + a.saved.name).join(". ") + ".";
      replyFiles = []; renderReplyFiles();
    }
    ph.turns.push({ role: "user", content: content + appinfoNowLoaded(ph) });
    $("replyText").value = "";
    generate(i);
  }

  function approve() {
    const i = state.viewing, ph = state.phases[i];
    if (ph.status !== "review" || !ph.parsed) return;
    ph.approved = ph.parsed.section; ph.status = "approved";
    if (i !== VALID) {
      // update mode compares sections with the existing spec in the background: this one, and any approved
      // earlier that hasn't been compared yet. For large specs, diagrams are checked in the background too.
      PHASES.forEach((p) => { if (p.id > 0 && p.id !== VALID && state.phases[p.id].approved) compareSoon(p.id); });
      if (HOSTED && projectedValidationKiB() > REQUEST_LIMIT / 1024) PHASES.forEach((p) => { if (p.id > 0 && p.id !== VALID && state.phases[p.id].approved) diagramsSoon(p.id); });
    }
    state.openMax = Math.max(state.openMax || 0, nextOpenNumber() - 1);
    const next = PHASES.findIndex((p, k) => state.phases[k].status !== "approved");
    save();
    if (next === -1) { state.viewing = "doc"; save(); render(); if (window.SPEC_WS) window.SPEC_WS.onFinished(); return; }
    if (state.phases[next].status === "not_started") startPhase(next);
    else { state.viewing = next; save(); render(); }
  }

  function reopen(i) {
    const ph = state.phases[i];
    ph.status = "review"; ph.approved = "";
    // The summary written last (if any) and validation depend on every section — reset them.
    if (i <= LAST_OPEN) TAIL.forEach((k) => { if (k !== i) state.phases[k] = { status: "not_started", base: "", turns: [], parsed: null, approved: "" }; });
    state.current = Math.min(state.current, Math.max(i, TAIL[0]));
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
  const amber = (i) => state.phases[i].status === "approved" && (openCount(i) || (i === VALID && findingCount()));
  const statusLabel = (i) => state.phases[i].status !== "approved" ? STATUS_LABEL[state.phases[i].status]
    : openCount(i) ? "Approved with open items (" + openCount(i) + ")"
    : i === VALID && findingCount() ? "Approved with findings (" + findingCount() + ")" : STATUS_LABEL.approved;
  const STATUS_COLOR = { not_started: "var(--s-not)", generating: "var(--s-gen)", needs_input: "var(--s-input)", review: "var(--s-review)", approved: "var(--s-ok)" };

  // what the template tables still leave open, per phase, shown above Start generation (js/intake-tables.js).
  // For the readiness check: an application with an official ID in the loaded AppInfo, and the attributes it gives.
  function appinfoSource(name) {
    if (!AI || !AI.info() || !name) return null;
    const r = AI.lookup(name);
    return r && r.total_matches === 1 && r.matches[0].app_id ? r.matches[0].attributes : null;
  }
  function renderReady() {
    const box = $("readyBox");
    if (!box || !window.SPEC_INTAKE) return;
    const f = readForm(), items = state.started ? [] : window.SPEC_INTAKE.readiness(T.key, f.sources || "", !!state.baseline, appinfoSource);
    box.hidden = !items.length;
    if (!items.length) return;
    const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const empty = items.filter((x) => x.kind === "empty"), gaps = items.filter((x) => x.kind === "gaps");
    box.innerHTML = "<strong>Before you start: what the phases will still ask about</strong>" +
      '<p class="hint" style="margin:4px 0 6px">From the tables in Source material. Fill these in now to get fewer questions and open items, or start anyway: each phase asks.</p>' +
      (gaps.length ? "<ul>" + gaps.map((x) => "<li><strong>Phase " + x.phase + " · " + esc(x.topic) + ":</strong> " + esc(x.msg) + "</li>").join("") + "</ul>" : "") +
      (empty.length ? '<p style="margin:4px 0 0">Not filled in: ' + empty.map((x) => esc(x.topic) + " (Phase " + x.phase + ")").join(", ") + ".</p>" : "");
  }
  function render() {
    renderReady();
    syncMoreOpts();
    document.body.classList.toggle("has-ws", !!state.workspace);   // workspace wording in the reply box
    { const w = sizeWarning(); ["sizeWarnIntake", "sizeWarnPhase"].forEach((id) => { const el = $(id); if (el) { el.hidden = !w; el.innerHTML = w; } }); }
    renderTracker();
    const v = state.viewing;
    $("intakeView").hidden = !(v === null || v === "intake");
    $("phaseView").hidden = !(typeof v === "number");
    $("docView").hidden = v !== "doc";
    $("draftView").hidden = v !== "draft";
    if (v === "draft") renderDraft();
    if (typeof v === "number") renderPhase(v);
    if (v === "doc") renderDoc();
    if (window.SPEC_WS) window.SPEC_WS.renderDoc(v === "doc");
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
      b.innerHTML = '<span class="num s-' + ph.status + (amber(i) ? " s-open" : "") + '">' + (ph.status === "approved" ? "✓" : i) + '</span><span class="lbl">' +
        esc(p.short) + "<small>" + statusLabel(i) + "</small></span>";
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
    const badge = $("phaseBadge"); badge.textContent = statusLabel(i); badge.style.background = amber(i) ? "var(--s-open)" : STATUS_COLOR[ph.status];

    const generating = ph.status === "generating";
    $("streamBox").hidden = !generating;
    $("phaseStop").hidden = ph.status !== "needs_input" || !parsed;
    $("phaseStopText").textContent = i <= LAST_OPEN
      ? "Answer the questions below, or choose Continue with open items: the skill finishes this phase with what it has, marks each unanswered point as an open item where it belongs, and you can complete them later."
      : i === VALID ? "Validation found errors in approved sections. Reopen the phase named in each finding to correct it (validation then runs again), or choose Continue with validation findings: the specification is assembled with each finding recorded as Fail in Appendix C, to correct later."
      : "The skill will not continue until you answer the questions below.";
    const qs = parsed && parsed.questions;
    $("questionsBox").hidden = generating || !qs;
    if (qs && !generating) renderMd($("questionsBody"), describeRefs(qs), markOpen);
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
    const used = ph.toolsUsed || [], fitNotes = ph.fitNotes || [];
    $("toolsNote").hidden = generating || (!used.length && !fitNotes.length && !(ph.timings || []).length);
    const counts = {};
    used.forEach((n) => { counts[n] = (counts[n] || 0) + 1; });
    $("toolsNote").textContent = [used.length ? "Tools used in this phase: " + Object.entries(counts).map(([n, c]) => n + (c > 1 ? " ×" + c : "")).join(", ") + "." : "",
      fitNotes.length ? "To stay within the 256 KiB request limit, the last request left out " + fitNotes.join(", ") + "." : "",
      (ph.timings || []).length ? "Time taken: " + ph.timings.map((t) => t.step + " " + Math.floor(t.ms / 60000) + ":" + String(Math.round(t.ms / 1000) % 60).padStart(2, "0")).join("; ") + "." : ""].filter(Boolean).join(" ");
    const sec = ph.status === "approved" ? ph.approved : parsed && parsed.section;
    $("sectionBox").hidden = generating || !sec;
    if (sec && !generating) renderMd($("sectionBody"), i === VALID ? sec : describeRefs(sec), markOpen).then(() => { if (i === VALID) linkAppendixB($("sectionBody")); });
    $("manualBox").hidden = !(mode === "manual" && !generating && ph.status !== "approved");
    if (mode === "manual" && ph.status !== "approved") showManual(i);

    const interactive = !generating && ph.status !== "approved" && ph.status !== "not_started" && !!parsed;
    $("replyBox").hidden = !interactive;
    $("replyError").hidden = true;
    if (interactive) {
      const review = ph.status === "review";
      $("replyLabel").textContent = review ? "Requested changes (optional)" : "Your answers";
      $("replyText").placeholder = review ? "Describe any corrections, or approve to move on." : (i <= LAST_OPEN ? "Answer by number, e.g. 1. … 2. … — answer what you can and choose Continue with open items for the rest (add \"owner: …\" to name who will supply one)" : "Answer by number, e.g. 1. … 2. …");
      $("continueOpenBtn").hidden = review || i === SUMMARY;
      $("continueOpenBtn").textContent = i === VALID ? "Continue with validation findings" : "Continue with open items";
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
    if (ph.status === "approved") note.innerHTML = (i === VALID && findingCount()
      ? "Validation is approved with " + findingCount() + " finding" + (findingCount() === 1 ? "" : "s") + " to correct (recorded as Fail in Appendix C). Reopen the phase named in each finding to correct it; validation then runs again. "
      : openCount(i)
      ? "This phase is approved with " + openCount(i) + " open item" + (openCount(i) === 1 ? "" : "s") + " (" + openIds(ph.approved).map((id) => "OPEN-" + pad(id)).join(", ") + "). Complete them later from the specification's <strong>Open items</strong> panel, or reopen the phase. "
      : "This phase is approved. ") + '<button class="btn" type="button" id="reopenBtn">Reopen for revision</button>';
    if (ph.status === "approved") $("reopenBtn").onclick = () => reopen(i);
  }

  function assembleDoc() {
    const i = state.intake;
    const open = allOpenItems(), finds = findingsIn(state.phases[VALID].approved);
    const title = "# " + (i.domainName || T.name) + " — " + T.docTitle;
    const today = localDate();
    const dc = "## Document Control\n\n| Field | Value |\n|---|---|\n" +
      NAME_FIELDS.map((k) => [T.fields[k].doc, k === "parentL4" ? (i.parentL4 || i.l1l2) : i[k]]).concat([["Version", i.version], ["Author", i.author], ["Status", open.length || finds.length ? "Draft — incomplete (" + [open.length ? open.length + " open item" + (open.length === 1 ? "" : "s") : "", finds.length ? finds.length + " validation finding" + (finds.length === 1 ? "" : "s") : ""].filter(Boolean).join(", ") + ")" : i.status], ["Reviewers", i.reviewers], ["Date", today]])
        .map(([k, v]) => "| " + k + " | " + (v || "Not provided") + " |").join("\n");
    const order = T.docOrder;
    const body = order.map((k) => state.phases[k].approved ? (k === VALID ? state.phases[k].approved : describeRefs(state.phases[k].approved)) : ("## " + PHASES[k].heading + "\n\n_Not yet approved._"));
    const where = Array.from(new Set(open.map((it) => it.phase === 0 ? "Intake (see Appendix B)" : PHASES[it.phase].heading)));
    const banner = open.length ? "> **Incomplete specification.** " + open.length + " open item" + (open.length === 1 ? " remains" : "s remain") + ", in: " + where.join("; ") + ". Each is marked `OPEN-nn` where the information belongs, and Appendix B lists them all." : "";
    const fbanner = finds.length ? "> **Validation findings to correct.** " + finds.map((f) => f.check + (f.notes ? ": " + f.notes : "")).join("; ") + ". They are recorded as Fail in Appendix C; reopen the phase concerned to correct each one." : "";
    return [title, dc, banner, fbanner].filter(Boolean).concat(body).join("\n\n");
  }
  function renderDoc() {
    $("downloadLogBtn").hidden = !changeLogFile();
    const allDone = state.phases.every((p) => p.status === "approved");
    const n = allOpenItems().length;
    $("docMsg").textContent = (allDone ? "All phases approved and validated." : "Draft — some phases are not yet approved.") +
      (n ? " The specification is incomplete: " + n + " open item" + (n === 1 ? "" : "s") + " (see Open items below and Appendix B)." : "") +
      (findingCount() ? " " + findingCount() + " validation finding" + (findingCount() === 1 ? "" : "s") + " to correct (see Appendix C)." : "");
    renderOpenPanel();
    renderMd($("docBody"), assembleDoc(), markOpen).then(() => linkAppendixB($("docBody")));
  }

  // ---------- Fill open items ----------
  // Every open item links to the phase that raised it (worked out from where its [OPEN-nn: …] marker is), in
  // Appendix B and in the Open items panel, which groups the items by phase.
  const phaseLabel = (k) => "Phase " + k + " · " + PHASES[k].short;
  function goToOpenItem(k, id) {
    if (busy) return;
    state.viewing = k; save(); render();
    setTimeout(() => {
      const m = Array.from($("phaseView").querySelectorAll("mark.open-item")).find((x) => new RegExp("OPEN-0*" + id + "\\b").test(x.textContent));
      if (m) { m.scrollIntoView({ block: "center" }); m.classList.add("oi-flash"); setTimeout(() => m.classList.remove("oi-flash"), 2600); }
      else $("phaseView").scrollIntoView({ block: "start" });
    }, 350);
  }
  function linkAppendixB(el) {
    const items = new Map(allOpenItems().map((it) => [it.id, it]));
    el.querySelectorAll("table tr").forEach((tr) => {
      const c = tr.cells; if (!c || c.length < 2 || c[0].tagName !== "TD") return;
      const m = (c[0].textContent || "").match(/^\s*\[?OPEN-0*(\d+)\b/); if (!m) return;
      const it = items.get(Number(m[1])); if (!it) return;
      const a = document.createElement("button"); a.type = "button"; a.className = "linkish oi-phase"; a.textContent = phaseLabel(it.phase);
      a.title = "Open " + PHASES[it.phase].title + " at OPEN-" + pad(it.id);
      a.onclick = () => goToOpenItem(it.phase, it.id);
      c[1].appendChild(document.createElement("br")); c[1].appendChild(a);
    });
  }
  // Finish open items. A specification this tool produced and saved unfinished ("Draft — incomplete" in its
  // Document Control, every section under the type's own heading) is loaded section by section as the approved
  // phases, so the session is as it was when it was saved: the Open items panel answers the items and revises only
  // the phases they're in, then the tail phases. Anything else, or a finished specification, is a normal update.
  function unfinishedSpec(text) {
    if (!text) return null;
    const st = text.match(/^\|\s*Status\s*\|\s*([^|\n]+)\|/im);
    if (!st || !/draft\s*[—–-]\s*incomplete/i.test(st[1])) return null;
    const lines = text.split("\n"), at = (re) => lines.findIndex((l) => re.test(l.trim()));
    const body = PHASES.filter((p) => p.inDoc && p.id !== VALID);
    const heads = body.map((p) => ({ k: p.id, at: lines.findIndex((l) => l.trim() === "## " + p.heading) }));
    if (heads.some((h) => h.at < 0)) return null;
    const aAt = at(/^##\s+Appendix A\b/), bAt = at(/^##\s+Appendix B\b/), cAt = at(new RegExp("^##\\s+" + T.changeLog.heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*$"));
    if (aAt < 0 || bAt < 0) return null;
    const vAt = cAt >= 0 && cAt < aAt ? cAt : aAt;
    const stops = heads.map((h) => h.at).concat([vAt]).sort((a, b) => a - b);
    const sections = {};
    for (const h of heads) {
      const end = stops.find((s) => s > h.at); if (end == null) return null;
      sections[h.k] = lines.slice(h.at, end).join("\n").trim();
      if (/_Not yet approved\._/.test(sections[h.k])) return null;
    }
    sections[VALID] = lines.slice(vAt).join("\n").trim();
    // Items raised at intake have no section of their own: rebuild them from Appendix B's rows.
    const marked = new Set(); Object.keys(sections).forEach((k) => { if (Number(k) !== VALID) openItemsIn(sections[k]).forEach((it) => marked.add(it.id)); });
    const appB = lines.slice(bAt, lines.findIndex((l, n) => n > bAt && /^##\s/.test(l.trim())) >>> 0 || undefined);
    const intake = [], ids = new Set(marked);
    appB.forEach((l) => {
      const c = l.split("|").slice(1, -1).map((x) => x.trim()); const m = c[0] && c[0].match(/^\[?OPEN-0*(\d+)\b/);
      if (!m) return; const id = Number(m[1]); ids.add(id);
      if (!marked.has(id)) intake.push("- [OPEN-" + pad(id) + ": " + (c[2] || "see Appendix B") + (c[4] && !/^(none|—|-)?$/i.test(c[4]) ? " — owner: " + c[4] : "") + "]");
    });
    const version = ((text.match(/^\|\s*Version\s*\|\s*([^|\n]+?)\s*\|/im) || [])[1] || "").replace(/[*`]/g, "").trim();
    return { sections, intake, version, open: ids.size };
  }
  function finishOffer() {
    const u = state.baseline && !state.started && unfinishedSpec(state.baseline.text);
    if (!u) return null;
    const w = document.createElement("div"); w.className = "finish-offer"; w.id = "finishOffer";
    w.innerHTML = "<strong>This is an unfinished specification made by this tool</strong> (" + (u.version ? "version " + esc(u.version) + ", " : "") + u.open + " open item" + (u.open === 1 ? "" : "s") + "). " +
      "<strong>Finish open items</strong> picks up where it was left: its sections become the approved phases, you answer the open items, and only the phases they're in are revised, then " + esc(TAIL.map((k) => PHASES[k].short).join(" and ")) + ". Or start generation for a full update.";
    const fb = document.createElement("button"); fb.type = "button"; fb.className = "btn btn-primary"; fb.id = "finishOpenBtn"; fb.textContent = "Finish open items";
    fb.onclick = finishOpenItemsFromSpec; w.appendChild(fb);
    return w;
  }
  const nextMinor = (v) => { const m = String(v || "").match(/(\d+)\.(\d+)/); return m ? m[1] + "." + (Number(m[2]) + 1) : ""; };
  function finishOpenItemsFromSpec() {
    const b = state.baseline, u = b && unfinishedSpec(b.text);
    if (!u || busy) return;
    // The Product Overview and Validation run again after the answers, from the form's scope and drivers: they must
    // be there (a workspace's intake.md fills them; otherwise Analyze baseline or the architect).
    const o = readForm(), need = REQUIRED.filter(([k]) => !meaningful(o[k]));
    document.querySelectorAll("#intakeForm .invalid").forEach((el) => el.classList.remove("invalid"));
    if (need.length) {
      need.forEach(([k]) => $("intakeForm").elements[k].classList.add("invalid"));
      const fo = $("finishOffer"); let p = fo && fo.querySelector(".finish-need");
      if (fo && !p) { p = document.createElement("p"); p.className = "finish-need"; fo.insertBefore(p, $("finishOpenBtn")); }
      if (p) p.innerHTML = "<strong>Fill in first:</strong> " + esc(need.map(([, l]) => l).join(", ")) + ". " + esc(TAIL.map((k) => PHASES[k].short).join(" and ")) + " run again after your answers and use them. <strong>Analyze baseline</strong> fills them from the specification, or type them; then click Finish open items again.";
      return;
    }
    state.intake = Object.assign({}, state.intake, o);
    PHASES.forEach((p) => {
      const t = p.id === 0
        ? "## Intake Summary\n\nCarried over from " + b.name + (u.version ? " (version " + u.version + ")" : "") + ", saved unfinished; its sections are the approved phases. " +
          (u.intake.length ? "Open items raised at intake:\n\n" + u.intake.join("\n") : "No open items were raised at intake.")
        : u.sections[p.id];
      state.phases[p.id] = { status: "approved", base: "", turns: [], parsed: { status: "READY_FOR_REVIEW", section: t, questions: "" }, approved: t, fromSpec: true };
    });
    // In a workspace the version is already set from the folder's saved versions (the next minor one).
    if (u.version) { b.prefill = Object.assign({}, b.prefill || {}, { versionWas: u.version }); if (!state.workspace) state.intake.version = nextMinor(u.version) || state.intake.version; }
    state.intake.status = "Draft";
    // Section 9 compares with the saved specification: its sections are unchanged, so only revised phases are compared.
    b.cmp = {}; PHASES.forEach((p) => { if (p.id && p.id !== VALID) b.cmp[p.id] = { key: cmpKey(p.id), rows: [], short: [], findings: [] }; });
    state.finishing = { from: b.name, version: u.version, at: localDate() };
    state.started = true; state.current = VALID; state.viewing = "doc";
    save(); fillForm(); render();
    const msg = $("fillOpenMsg"); msg.hidden = false; msg.className = "alert alert-info";
    msg.innerHTML = "<strong>Picked up " + esc(b.name) + (u.version ? " (version " + esc(u.version) + ")" : "") + ".</strong> Its sections are the approved phases. Answer the open items you can below, then click <strong>Update specification</strong>. The new version will be " + esc(state.intake.version || "the next minor version") + ".";
  }
  let fillBusy = false;
  function renderOpenPanel() {
    const items = allOpenItems(), box = $("openPanel");
    box.hidden = !items.length && !fillBusy;
    if (!items.length) return;
    $("openCount").textContent = items.length;
    const list = $("openList"); list.innerHTML = "";
    let group = null;
    items.slice().sort((a, b) => a.phase - b.phase || a.id - b.id).forEach((it) => {
      if (!group || group.phase !== it.phase) {
        const n = items.filter((x) => x.phase === it.phase).length;
        group = { phase: it.phase, el: document.createElement("div") }; group.el.className = "open-group";
        const h = document.createElement("div"); h.className = "open-group-head";
        h.innerHTML = "<strong>" + esc(phaseLabel(it.phase)) + "</strong> <span class=\"muted\">(" + n + " open item" + (n === 1 ? "" : "s") + ")</span> ";
        const b = document.createElement("button"); b.type = "button"; b.className = "btn btn-ghost btn-sm"; b.textContent = "Open phase";
        const first = it.id; b.onclick = () => goToOpenItem(it.phase, first); b.disabled = fillBusy;
        h.appendChild(b); group.el.appendChild(h); list.appendChild(group.el);
      }
      const row = document.createElement("div"); row.className = "open-row";
      row.innerHTML = '<div class="open-head"><mark class="open-item">OPEN-' + pad(it.id) + '</mark> <span>' + esc(it.text) + "</span></div>" +
        '<div class="hint">' + (it.refs.length ? "Also referred to in " + esc(it.refs.map((k) => "Phase " + k + " · " + PHASES[k].short).join(", ")) + " · " : "") +
        (it.owner ? "Owner: " + esc(it.owner) : "No owner") + "</div>";
      const ta = document.createElement("textarea"); ta.rows = 2; ta.dataset.id = it.id;
      ta.placeholder = "Answer, when you have it (leave empty to keep it open)";
      ta.value = (state.openDrafts || {})[it.id] || "";
      ta.oninput = () => { state.openDrafts = state.openDrafts || {}; state.openDrafts[it.id] = ta.value; save(); };
      ta.disabled = fillBusy;
      row.appendChild(ta); group.el.appendChild(row);
    });
    $("fillOpenBtn").disabled = fillBusy || busy || !live();
    $("fillOpenNote").textContent = live() ? "" : "Updating the specification needs a Claude connection (not available in copy/paste mode). You can reopen a phase and answer there instead.";
  }
  async function fillOpenItems() {
    const answers = {};
    $("openList").querySelectorAll("textarea").forEach((ta) => { if (ta.value.trim()) answers[ta.dataset.id] = ta.value.trim(); });
    const ids = Object.keys(answers).map(Number);
    const msg = $("fillOpenMsg");
    if (!ids.length) { msg.hidden = false; msg.className = "alert alert-stop"; msg.textContent = "Type an answer for at least one open item."; return; }
    const items = allOpenItems().filter((it) => ids.includes(it.id));
    // Revise the phase that raised each answered item and every phase that refers to it, in order.
    const phases = Array.from(new Set(items.flatMap((it) => [it.phase].concat(it.refs)))).sort((a, b) => a - b);
    const answerText = items.map((it) => "- OPEN-" + pad(it.id) + " (" + it.text + "): " + answers[it.id]).join("\n");
    fillBusy = true; busy = true; msg.hidden = false; msg.className = "alert alert-info"; renderOpenPanel(); renderTracker();
    const done = [];
    try {
      for (const k of phases) {
        msg.textContent = "Updating " + PHASES[k].title + "…";
        const prompt = buildBase(k) + "\n\n<section_approved_earlier>\n" + state.phases[k].approved + "\n</section_approved_earlier>\n\n" +
          "REVISION WITH ANSWERS TO OPEN ITEMS. The section above was approved earlier with open items. The architect has now supplied these answers:\n" + answerText + "\n\n" +
          "Return the same section, updated: replace each answered open item marker with the architect's answer, and update content that said it depended on an answered item. Keep every other open item exactly as it is, with its number. Change nothing else, and do not ask questions. If an answer is unclear or contradicts the approved sections, keep that item open with the same number and add ' — answer received but unclear: <reason>' inside its marker. Reply with STATUS: READY_FOR_REVIEW, QUESTIONS None, and the full updated SECTION.";
        const res = await sample(prompt, { modelTier: "complex", cache: false, hostTools: false });
        const parsed = parse(res.text);
        if (parsed.malformed || !parsed.section) throw new Error("The update of " + PHASES[k].title + " did not come back in the expected format; nothing in that phase was changed.");
        const ph = state.phases[k];
        ph.approved = parsed.section; ph.parsed = Object.assign({}, ph.parsed || {}, { status: "READY_FOR_REVIEW", section: parsed.section, questions: "" });
        ph.revisions = (ph.revisions || []).concat([{ at: localDate(), answered: ids.filter((id) => items.find((it) => it.id === id && (it.phase === k || it.refs.includes(k)))) }]);
        done.push(k); save();
      }
      state.openAnswered = state.openAnswered || {};
      ids.forEach((id) => { if (state.openDrafts) delete state.openDrafts[id]; state.openAnswered[id] = answers[id]; });
      // The summary written last (if any) and validation reflect every section: run them again.
      TAIL.forEach((k) => { state.phases[k] = { status: "not_started", base: "", turns: [], parsed: null, approved: "" }; });
      fillBusy = false; busy = false; save();
      msg.className = "alert alert-info";
      msg.innerHTML = "<strong>Updated:</strong> " + esc(done.map((k) => PHASES[k].short).join(", ")) + ". " + TAIL.map((k) => PHASES[k].short).join(" and ") + (TAIL.length > 1 ? " are" : " is") + " being regenerated; review and approve " + (TAIL.length > 1 ? "them" : "it") + " to finish." ;
      startPhase(TAIL[0]);
    } catch (err) {
      fillBusy = false; busy = false; save();
      msg.className = "alert alert-stop";
      msg.textContent = ((err && err.message) || String(err)) + (done.length ? " Already updated: " + done.map((k) => PHASES[k].short).join(", ") + "." : "");
      renderOpenPanel(); renderTracker();
    }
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
  $("downloadLogBtn").onclick = () => { const f = changeLogFile(); if (f) saveText(f.name, f.text, (m) => { $("docMsg").textContent = m; }); };
  $("downloadDocBtn").onclick = () => {
    const name = (state.intake.domainName || T.key).toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + T.fileSlug + ".md";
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
  $("continueOpenBtn").onclick = continueWithOpen;
  $("fillOpenBtn").onclick = fillOpenItems;
  let resetArmed = false;
  $("resetBtn").onclick = () => {
    if (!resetArmed) { resetArmed = true; $("resetBtn").textContent = "Click again to confirm"; setTimeout(() => { resetArmed = false; $("resetBtn").textContent = "Start over"; }, 3000); return; }
    if (abortCtl) abortCtl.abort();
    state = freshState(); busy = false; save(); $("intakeForm").reset(); $("importInfo").hidden = true; if (AI) { AI.clear(); renderAppinfo(); } if (SRC) SRC.reset(); { const mo = $("moreOpts"); mo.open = false; delete mo.dataset.closed; delete mo.dataset.auto; } fillForm(); renderBaseline(); updateAutoToggle(); render(); resetArmed = false; $("resetBtn").textContent = "Start over";
  };

  if (!SKILL) {
    document.body.insertAdjacentHTML("afterbegin", '<div class="alert alert-stop" style="margin:12px 24px">skill/skill.js is missing — run <code>node scripts/build-skill.js</code>.</div>');
  }
  // A generation interrupted by closing the page cannot resume; mark it for retry.
  state.phases.forEach((ph) => { if (ph.status === "generating") ph.status = ph.parsed ? (ph.parsed.status === "READY_FOR_REVIEW" ? "review" : "needs_input") : "not_started"; });
  if (state.viewing === null) state.viewing = "intake";
  // what js/workspace.js uses to fill the form, load files and save the specification.
  window.SPEC_APP = {
    type: T.key, typeName: T.name, fileSlug: T.fileSlug, changeLogFile: () => changeLogFile(),
    state: () => state, busy: () => busy || baselineBusy,
    started: () => state.started || !!state.baseline || formHasInput(),
    reset() {
      if (abortCtl) abortCtl.abort();
      state = freshState(); busy = false; save(); $("intakeForm").reset(); $("importInfo").hidden = true; $("sampleMsg").hidden = true;
      if (AI) { AI.clear(); renderAppinfo(); } if (SRC) SRC.reset(); fillForm(); renderBaseline(); updateAutoToggle(); render();
    },
    parseIntake, importIntake,
    setBaseline(name, text) { setBaseline(name, text, null, []); },
    finishOffer: () => finishOffer(), unfinished: (t) => unfinishedSpec(t),
    async loadAppinfo(file) { await AI.load(file); renderAppinfo(); },
    appinfo: () => AI && AI.info(),
    addSourceDocs: (files) => SRC.addFiles(files),
    setField(k, v) { const f = $("intakeForm"); if (f.elements[k]) { f.elements[k].value = v; f.elements[k].classList.remove("invalid"); } state.intake = readForm(); save(); updateAutoToggle(); if (SRC) SRC.render(); },
    field: (k) => ($("intakeForm").elements[k] || {}).value || "",
    setDomainContext(d) { state.domainContext = d || null; save(); },
    finished: () => state.phases.every((p) => p.status === "approved"),
    openCount: () => allOpenItems().length,
    assembleDoc, save, render,
  };
  window.SPEC_TEST = { base: (i) => buildBase(i), fit: (i) => fitMessages(i), bytes: (m) => bytesOf(m), messages: (i) => messagesFor(i),
    setLean: (v) => { LEAN = !!v; }, ready: () => { renderReady(); return window.SPEC_INTAKE ? window.SPEC_INTAKE.readiness(T.key, readForm().sources || "", !!state.baseline, appinfoSource) : []; }, projected: () => projectedValidationKiB(), sizeWarning: () => sizeWarning(), diagramsSoon: (id) => diagramsSoon(id), checkDiagrams: () => checkDiagrams(null), diagInflight: () => Object.keys(diagInflight).length, limit: () => REQUEST_LIMIT, setLimit: (kib) => { REQUEST_LIMIT = kib * 1024; retriedTight = false; }, mapBaseline: () => mapBaseline(), baselineUnits: (t) => baselineUnits(t), intakeSkill: () => intakeSkill(), diagramUnits: () => diagramUnits().map((u) => ({ heading: u.phase.heading, related: u.related.length })), diagramMessages: () => diagramMessages(diagramUnits()), validationSkill: () => validationSkill(), compareSoon: (id) => compareSoon(id), unitsFor: (ids, u) => changeUnitsFor(ids, u).map((x) => x.heading), inflight: () => Object.keys(inflight).length, changeLogBatches: () => changeLogBatches().map((g) => ({ sections: g.map((u) => u.heading), kib: bytesOf(changeLogMessages(g)) / 1024 })), start: (i) => startPhase(i), generate: (i) => generate(i), section9: () => section9(window.SPEC_APP.state().phases[VALID].changeLog), changeLogFile: () => changeLogFile(), parts: (i) => requestParts(messagesFor(i)), baselineFor: (i) => baselineFor(i), baselinePhaseOf: (t) => baselinePhaseOf(t), skillFor: (i) => skillFor(PHASES[i]), lean: (md) => leanSection(md), skill: () => SKILL, VALID };   // tests only: the request a phase would send
  fillForm(); renderBaseline(); updateAutoToggle(); render(); connect();
  if (state.autoAnswer || isUnmodifiedSample(readForm())) loadSampleAppinfo();
})();
