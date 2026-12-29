"""Browser test of the page's open items and validation findings, with a simulated model.

Opens index.html from disk, serves the CDN libraries from vscode-extension/node_modules (run `npm ci` there
first), and installs window.claude.use("sample") returning a mock that answers in the skill's reply format.
No real model is called. Needs Python with Playwright (pip install playwright; playwright install chromium),
or set L3_CHROME to a Chrome/Chromium executable.

    python3 tests/page/open-items-e2e.py
"""
import os, re, sys, tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEMO = ROOT
NM = os.path.join(ROOT, "vscode-extension", "node_modules")
KEY = "l3spec.product.v1"
GAPS = [r"^## NFR targets[\s\S]*?(?=^## )", r"^\*\*Retention and archival\*\*[\s\S]*?(?=^## )", r"^\| Wave \| Dates[\s\S]*?(?=^\*\*Decisions)"]
LIBS = {
    "marked.min.js": NM + "/marked/marked.min.js",
    "purify.min.js": NM + "/dompurify/dist/purify.min.js",
    "mermaid.min.js": NM + "/mermaid/dist/mermaid.min.js",
}

MOCK = r"""
window.__prompts = [];
const last = (m) => typeof m === "string" ? m : m[m.length - 1].content;
const first = (m) => typeof m === "string" ? m : m[0].content;
const phaseOf = (m) => { const x = first(m).match(/Begin Phase (\d)/); return x ? Number(x[1]) : -1; };
const HEAD = { 0: "Intake Summary", 1: "2. Current State Product Area (PRA) Map", 2: "3. Target State Product Area (PRA) Map",
  3: "4. Current State Application Landscape", 4: "5. Target State Application Landscape", 5: "6. Product Data Strategy",
  6: "7. AI Strategy", 7: "8. Non-Functional Requirements", 8: "1. Product Overview" };
const reply = (status, q, sec) => "STATUS: " + status + "\n===QUESTIONS===\n" + (q || "None") + "\n===SECTION===\n" + sec;
async function sample(messages, opts) {
  const all = typeof messages === "string" ? messages : messages.map((x) => x.content).join("\n\n");
  window.__prompts.push(all);
  const p = phaseOf(messages), l = last(messages);
  let text;
  if (/You are analysing an existing (L3 domain|product) architecture specification/.test(all)) {
    const t = JSON.stringify({ areas: [], form: { scope: "Claims intake to settlement", drivers: "Faster settlement", stakeholders: "Sarah Patel", version: "1.0", status: "Draft — incomplete (2 open items)", author: "EA", reviewers: "Board" } });
    if (opts && opts.onText) opts.onText({ text: t });
    return { text: t };
  }
  if (/REVISION WITH ANSWERS TO OPEN ITEMS/.test(all)) {
    let sec = all.match(/<section_approved_earlier>\n([\s\S]*?)\n<\/section_approved_earlier>/)[1];
    const ans = all.match(/- OPEN-(\d+) \([^)]*\): (.*)/g) || [];
    ans.forEach((a) => { const m = a.match(/- OPEN-(\d+) \([^)]*\): (.*)/); sec = sec.replace(new RegExp("\\[OPEN-" + m[1] + ":[^\\]]*\\]"), m[2]).replace(new RegExp("depends on OPEN-" + m[1]), "uses " + m[2]); });
    text = reply("READY_FOR_REVIEW", "None", sec);
  } else if (/chooses to continue with open items/.test(l)) {
    const n = Number(l.match(/numbering from OPEN-(\d+)/)[1]);
    const pad = (x) => String(x).padStart(2, "0");
    const owner = /owner: Priya/.test(l) ? " — owner: Priya Shah" : "";
    if (p === 5) text = reply("READY_FOR_REVIEW", "None", "## " + HEAD[5] + "\n\n| Entity | Retention |\n|---|---|\n| Claim | [OPEN-" + pad(n) + ": Retention period for closed claims" + owner + "] |\n| Payment | [OPEN-" + pad(n + 1) + ": Retention period for claim payments] |\n\nArchiving approach depends on OPEN-" + pad(n) + ".");
    else if (p === 6) text = reply("READY_FOR_REVIEW", "None", "## " + HEAD[6] + "\n\n| NFR ID | Category | Requirement | Measurable target |\n|---|---|---|---|\n| NFR-01 | Availability | Claims intake availability | [OPEN-" + pad(n) + ": Availability target for claims intake] |\n| NFR-02 | Performance | FNOL response time | [OPEN-" + pad(n + 1) + ": Response time target for FNOL] |\n| NFR-03 | Data | Recovery point | [OPEN-" + pad(n + 2) + ": RPO for the claims platform] |\n\nThe archive service level depends on OPEN-01.\n\n```mermaid\nflowchart LR\n  A[\"Claims intake\"] --> B[\"OPEN-" + pad(n) + "\"]\n```");
    else text = reply("READY_FOR_REVIEW", "None", "## " + HEAD[p] + "\n\nKnown content. [OPEN-" + pad(n) + ": Something for phase " + p + "]");
  } else if ((p === 5 || p === 6) && typeof messages !== "string" && messages.length === 1) {
    text = reply("NEEDS_INPUT", "1. What is the retention period?\n2. What is the target? (related to OPEN-01)", "## " + HEAD[p] + "\n\nPartial draft.");
  } else if (p === 8) {
    text = reply("READY_FOR_REVIEW", "None", "## " + HEAD[8] + "\n\n**Specification status:** incomplete.\n\nPayments retention depends on OPEN-02. Also see OPEN-99.");
  } else if (p === 9 && window.__p8findings && !/continue with the validation findings/.test(l)) {
    text = reply("NEEDS_INPUT", "1. Section 4: application ID APP03 in the diagram differs from the table (APP3). Reopen Phase 3 to correct it.\n2. Section 3: CAP-04 has no change type. Reopen Phase 2.", "");
  } else if (p === 9 && /continue with the validation findings/.test(l)) {
    text = reply("READY_FOR_REVIEW", "None", "## Appendix A: Glossary\n\nTerms.\n\n## Appendix B: Open Items & Assumptions\n\nItems.\n\n## Appendix C: Validation Results\n\n| Check | Result | Notes |\n|---|---|---|\n| Open items | Incomplete (3 open) | |\n| Application IDs consistent | Fail | Section 4: use APP03 in the diagram, as in the table |\n| Every capability has a change type | ❌ Failed | Section 3: give CAP-04 a change type |\n| Mermaid syntax | Pass | |");
  } else if (p === 9) {
    const items = (all.match(/\[OPEN-\d+:[^\]]*\]/g) || []);
    const uniq = Array.from(new Set(items.map((x) => x.match(/OPEN-\d+/)[0])));
    text = reply("READY_FOR_REVIEW", "None", "## Appendix A: Glossary\n\nTerms.\n\n## Appendix B: Open Items & Assumptions\n\n" + (uniq.length ? "| Item | Section |\n|---|---|\n" + uniq.map((u) => "| " + u + " | x |").join("\n") : "No open items.") + "\n\n## Appendix C: Validation Results\n\n| Check | Result | Notes |\n|---|---|---|\n| Open items | " + (uniq.length ? "Incomplete (" + uniq.length + " open)" : "Pass (none)") + " | |");
  } else if (p === 4 && /These open items from earlier phases/.test(all)) {
    text = reply("READY_FOR_REVIEW", "None", "## " + HEAD[4] + "\n\nApplications.");
  } else {
    text = reply("READY_FOR_REVIEW", "None", "## " + HEAD[p] + "\n\nContent for phase " + p + ".");
  }
  if (opts && opts.onText) opts.onText({ text });
  return { text };
}
sample.limits = async () => ({ images: true });
window.claude = { use: async (n) => n === "sample" ? sample : null };
"""

res = []
def ok(c, m):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + m)

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("L3_CHROME") or None)
    missing = [p for p in LIBS.values() if not os.path.exists(p)]
    if missing: sys.exit("Run npm ci in vscode-extension first (missing " + missing[0] + ")")
    pg = b.new_page(viewport={"width": 1300, "height": 900})
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    def route(r):
        name = r.request.url.split("/")[-1]
        if name in LIBS: r.fulfill(path=LIBS[name], content_type="application/javascript")
        else: r.abort()
    pg.route(re.compile(r"https://.*"), route)
    pg.add_init_script(MOCK)
    pg.goto("file://" + DEMO + "/index.html#product")
    pg.wait_for_function("document.getElementById('connStatus').textContent.includes('Connected')")
    # The sample without its NFRs, retention periods and transition plan, so Phases 5 and 6 ask about them.
    def load_gaps():
        pg.click("#loadSampleBtn")
        if pg.inner_text("#loadSampleBtn") != "Load sample data": pg.click("#loadSampleBtn")
        pg.evaluate("""(res) => { const t = document.querySelector('textarea[name=sources]'); let v = t.value;
          res.forEach((r) => { v = v.replace(new RegExp(r, 'm'), ''); }); t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); }""", GAPS)
    load_gaps()
    src = pg.input_value("textarea[name=sources]")
    ok("## NFR targets" not in src and "Retention and archival" not in src and "| Phase 1 | 2027-04-01" not in src and "## Applications" in src and "**Decisions already made**" in src, "sample with gaps drops NFRs, retention and transition plan only")
    ok(pg.is_hidden("#autoAnswerWrap"), "auto-answer is off for the sample with gaps")

    # Required fields still required.
    pg.fill("textarea[name=drivers]", "")
    pg.click("button[type=submit]")
    ok(pg.is_visible("#intakeError") and "Business drivers" in pg.inner_text("#intakeError"), "business drivers still required before starting")
    load_gaps()
    pg.click("button[type=submit]")

    def approve_until(phase):
        for _ in range(20):
            pg.wait_for_function("!document.querySelector('#streamBox') || document.getElementById('streamBox').hidden")
            eyebrow = pg.inner_text("#phaseEyebrow")
            n = int(re.search(r"phase (\d)", eyebrow, re.I).group(1))
            if n == phase: return
            pg.click("#approveBtn")
    approve_until(5)
    ok(pg.is_visible("#phaseStop") and "Continue with open items" in pg.inner_text("#phaseStopText"), "phase 5 paused, stop text offers continuing with open items")
    ok(pg.is_visible("#continueOpenBtn") and pg.is_disabled("#approveBtn"), "Continue with open items shown, Approve disabled")
    pg.screenshot(path="/tmp/shot-phase.png", full_page=True)
    pg.click("#sendReplyBtn")
    ok("Continue with open items" in pg.inner_text("#replyError"), "empty answer points to Continue with open items")
    pg.fill("#replyText", "1. owner: Priya")
    pg.click("#continueOpenBtn")
    pg.wait_for_function("document.getElementById('phaseBadge').textContent === 'Ready for review'")
    last = pg.evaluate("window.__prompts[window.__prompts.length-1]")
    ok("numbering from OPEN-01" in last and "1. owner: Priya" in last, "continue message carries the answers and starts numbering at OPEN-01")
    ok(pg.locator("#sectionBody mark.open-item").count() == 2, "section draft highlights both open items")
    pg.click("#approveBtn")
    pg.wait_for_function("document.getElementById('phaseEyebrow').textContent.startsWith('Phase 6')")
    trk = pg.inner_text(".tracker")
    ok("Approved with open items (2)" in trk, "tracker shows phase 5 approved with open items (2)")
    ok(pg.locator(".tracker .num.s-open").count() == 1, "amber tracker marker for phase 5")
    pg.locator(".tracker").screenshot(path="/tmp/shot-tracker.png")
    # Phase 6 prompt lists the earlier items and the next number.
    p6 = pg.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 6'))[0]")
    ok("say nothing about open items in it" in p6, "phases are told not to say a section has no open items")
    ok("OPEN-01 (Data strategy)" in p6 and "owner: Priya Shah" in p6 and "from OPEN-03 upward" in p6, "phase 6 is told the earlier open items and numbers from OPEN-03")
    pg.wait_for_function("document.getElementById('phaseBadge').textContent === 'Needs your input'")
    ok("related to OPEN-01 (Retention period for closed claims)" in pg.inner_text("#questionsBody"), "questions box shows the description of a referenced item")
    pg.click("#continueOpenBtn")
    pg.wait_for_function("document.getElementById('phaseBadge').textContent === 'Ready for review'")
    ok(pg.locator("#sectionBody .mermaid svg").count() == 1, "mermaid diagram with an OPEN label still renders")
    sb = pg.inner_text("#sectionBody")
    ok("depends on OPEN-01 (Retention period for closed claims)" in sb, "phase 6 draft: reference to an earlier item shows its description")
    ok("OPEN-03 (" not in sb, "item described in the same section is not repeated")
    pg.click("#approveBtn")
    # Phase 7 (NFRs) has nothing missing in the mock: approve it.
    pg.wait_for_function("document.getElementById('phaseEyebrow').textContent.startsWith('Phase 7') && document.getElementById('phaseBadge').textContent === 'Ready for review'")
    pg.click("#approveBtn")
    # Phase 8 (Product Overview): no continue button; told about open items.
    pg.wait_for_function("document.getElementById('phaseEyebrow').textContent.startsWith('Phase 8') && document.getElementById('phaseBadge').textContent === 'Ready for review'")
    p7 = pg.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 8'))[0]")
    ok("Specification status" in p7 and "5 open items" in p7, "phase 7 told to state the specification status (5 open items)")
    pg.click("#approveBtn")
    pg.wait_for_function("document.getElementById('phaseEyebrow').textContent.startsWith('Phase 9') && document.getElementById('phaseBadge').textContent === 'Ready for review'")
    p8 = pg.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 9'))[0]")
    ok("Item | Section | What is needed | Depends on it | Owner" in p8 and "Incomplete (N open)" in p8, "phase 8 told to list open items in Appendix B and report them")
    pg.click("#approveBtn")
    pg.wait_for_selector("#docView:not([hidden])")
    doc = pg.inner_text("#docBody")
    ok("Draft — incomplete (5 open items)" in doc, "document control status: Draft — incomplete (5 open items)")
    ok("Incomplete specification." in doc and "6. Product Data Strategy" in doc.split("Incomplete specification.")[1][:300], "banner names the incomplete sections")
    ok(pg.locator("#docBody mark.open-item").count() >= 5, "open items highlighted in the document")
    ok("Archiving approach depends on OPEN-01." in doc, "reference in the section that describes the item is left as it is")
    ok("The archive service level depends on OPEN-01 (Retention period for closed claims)." in doc, "reference in another section gets the description")
    ok("depends on OPEN-02 (Retention period for claim payments)" in doc and "OPEN-99 (not described in this specification: ask for a revision)" in doc, "executive summary: reference described; unknown number flagged")
    md = pg.evaluate("(() => { let out=''; const o=navigator.clipboard; return out; })()")
    ok(pg.locator("#docBody .open-ref").count() >= 6, "references to open items highlighted, including Appendix B: " + str(pg.locator("#docBody .open-ref").count()))
    ok(pg.is_visible("#openPanel") and pg.inner_text("#openCount") == "5", "Open items panel lists 5 items")
    with pg.expect_download() as dl:
        pg.click("#downloadDocBtn")
    md = open(dl.value.path()).read()
    ok("| Status | Draft — incomplete (5 open items) |" in md and "[OPEN-01: Retention period for closed claims — owner: Priya Shah]" in md and "depends on OPEN-01 (Retention period for closed claims)" in md and "> **Incomplete specification.**" in md, "downloaded Markdown keeps markers, descriptions, status and banner")
    pg.screenshot(path="/tmp/shot-doc.png", full_page=False)
    pg.evaluate("document.getElementById('openPanel').open = false")
    pg.locator("#docBody").screenshot(path="/tmp/shot-body.png")
    pg.evaluate("document.getElementById('openPanel').open = true")
    ok("owner: Priya Shah".lower() in pg.inner_text("#openList").lower() or "Owner: Priya Shah" in pg.inner_text("#openList"), "panel shows the owner")

    # Fill two items.
    pg.fill("#openList textarea[data-id='1']", "7 years after closure")
    pg.fill("#openList textarea[data-id='4']", "800 ms at the 95th percentile")
    n_before = len(pg.evaluate("window.__prompts"))
    pg.click("#fillOpenBtn")
    pg.wait_for_function("document.getElementById('phaseEyebrow').textContent.startsWith('Phase 8') && document.getElementById('phaseBadge').textContent === 'Ready for review'")
    revs = pg.evaluate("window.__prompts.filter(p => p.includes('REVISION WITH ANSWERS'))")
    ok(len(revs) == 2 and "Begin Phase 5" in revs[0] and "Begin Phase 6" in revs[1], "only phases 5 and 6 revised")
    trk = pg.inner_text(".tracker")
    ok("Approved with open items (1)" in trk and "Approved with open items (2)" in trk, "counts updated: phase 5 has 1, phase 6 has 2")
    p6b = pg.evaluate("window.__prompts.filter(p => p.includes('REVISION WITH ANSWERS') && p.includes('Begin Phase 6'))[0]")
    ok("from OPEN-06 upward" in p6b, "numbers are never reused after answering (next is OPEN-06)")
    pg.evaluate("window.__p8findings = true")
    pg.click("#approveBtn")
    pg.wait_for_function("document.getElementById('phaseEyebrow').textContent.startsWith('Phase 9') && document.getElementById('phaseBadge').textContent === 'Needs your input'")
    ok(pg.is_visible("#continueOpenBtn") and pg.inner_text("#continueOpenBtn") == "Continue with validation findings" and "Continue with validation findings" in pg.inner_text("#phaseStopText"), "phase 8 with errors offers Continue with validation findings")
    pg.click("#continueOpenBtn")
    pg.wait_for_function("document.getElementById('phaseBadge').textContent === 'Ready for review'")
    pg.click("#approveBtn")
    pg.wait_for_selector("#docView:not([hidden])")
    doc = pg.inner_text("#docBody")
    ok("Draft — incomplete (3 open items, 2 validation findings)" in doc, "status counts open items and validation findings")
    ok("Validation findings to correct." in doc and "use APP03 in the diagram" in doc.split("1. Product Overview")[0] and "give CAP-04 a change type" in doc.split("1. Product Overview")[0], "banner lists both findings")
    ok("Approved with findings (2)" in pg.inner_text(".tracker") and pg.locator(".tracker .num.s-open").count() == 3, "tracker: validation approved with findings (2), amber")
    ok("2 validation findings to correct" in pg.inner_text("#docMsg"), "document message mentions the findings")
    ok("Draft — incomplete (3 open items" in doc and "7 years after closure" in doc and "OPEN-01" not in doc and "OPEN-04" not in doc, "document now has 3 open items and the answers")
    ok("uses 7 years after closure" in doc, "content that depended on the answered item was updated")

    # Download text keeps markers.

    # Reopening a phase to correct a finding resets validation, so the findings go until it runs again.
    pg.evaluate("window.__p8findings = false")
    pg.click(".tracker li:nth-child(4) button")
    pg.click("#reopenBtn")
    ok("Not started" in pg.inner_text(".tracker").split("Validation")[1][:40], "reopening a phase resets validation")
    pg.click("#approveBtn")
    pg.wait_for_function("document.getElementById('phaseEyebrow').textContent.startsWith('Phase 8') && document.getElementById('phaseBadge').textContent === 'Ready for review'")
    pg.click("#approveBtn")
    pg.wait_for_function("document.getElementById('phaseEyebrow').textContent.startsWith('Phase 9') && document.getElementById('phaseBadge').textContent === 'Ready for review'")
    pg.click("#approveBtn")
    pg.wait_for_selector("#docView:not([hidden])")
    doc = pg.inner_text("#docBody")
    ok("Draft — incomplete (3 open items)" in doc and "validation finding" not in doc.split("1. Product Overview")[0], "after correcting and re-validating, the findings are gone")

    # Reload: state persists.
    pg.reload(); pg.wait_for_function("document.getElementById('connStatus').textContent.includes('Connected')")
    ok("Approved with open items (1)" in pg.inner_text(".tracker"), "work and open items survive a reload")

    # Baseline with open items: upload a spec containing OPEN and TBC markers.
    pg.click("#resetBtn"); pg.click("#resetBtn")
    path = os.path.join(tempfile.mkdtemp(), "spec-with-open.md")
    open(path, "w").write("# Claims Management — L3 Domain Architecture Specification\n\n## Document Control\n\n| Field | Value |\n|---|---|\n| L3 domain | Claims Management |\n| Parent L4 domain | Policy & Claims Operations |\n| Version | 1.0 |\n| Status | Draft — incomplete (2 open items, 1 validation finding) |\n\n## 7. Non-Functional Requirements\n\n| NFR-01 | [OPEN-03: Availability target] |\n| NFR-02 | [TBC: RPO] |\n\n## Appendix C: Validation Results\n\n| Check | Result | Notes |\n|---|---|---|\n| Application IDs consistent | Fail | Section 4: use APP03 in the diagram |\n")
    pg.set_input_files("#baselineInput", path)
    pg.wait_for_selector("#baselineInfo:not([hidden])")
    ok("this specification has 2 open items" in pg.inner_text("#baselineInfo"), "uploaded specification: open items counted (OPEN and TBC)")
    pg.click("#analyzeBtn")
    pg.wait_for_function("document.querySelector('#intakeForm').elements.version.value !== ''")
    ok(pg.input_value("input[name=version]") == "1.1", "unfinished draft 1.0 is proposed as version 1.1 (got " + pg.input_value("input[name=version]") + ")")
    cov = pg.evaluate("window.__prompts.filter(p => p.includes('You are analysing an existing'))[0]")
    ok("Count it as missing for that area" in cov and "validation appendix" in cov, "baseline analysis counts open items and Fail findings as gaps")
    pg.click("#draftBtn")
    pg.wait_for_function("window.__prompts.some(p => p.includes('BASELINE DRAFT MODE'))")
    dr = pg.evaluate("window.__prompts.filter(p => p.includes('BASELINE DRAFT MODE'))[0]")
    ok("keep each marker exactly as written" in dr, "baseline draft keeps open item markers")
    pg.wait_for_function("!document.getElementById('draftBtn').disabled", timeout=60000)
    pg.click("#tracker li:first-child button") if pg.locator("#tracker li:first-child button").count() else None
    pg.evaluate("document.querySelector('.tracker li button').click()")
    pg.click("button[type=submit]")
    pg.wait_for_function("window.__prompts.some(p => p.includes('Begin Phase 0'))")
    p0 = pg.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 0')).pop()")
    ok("treat each as an open item" in p0 and "from OPEN-04 upward" in p0, "update mode: told to treat baseline markers as open items; new numbers after OPEN-03")
    pg.wait_for_function("document.getElementById('phaseBadge').textContent === 'Ready for review'")
    pg.click("#approveBtn")
    pg.wait_for_function("window.__prompts.some(p => p.includes('Begin Phase 1'))")
    p1 = pg.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 1')).pop()")
    ok("records findings marked Fail" in p1, "update mode: phases are told about the baseline's unresolved validation findings")

    # Regression: a full run with no open items looks as before.
    pg.click("#resetBtn"); pg.click("#resetBtn")
    pg.click("#loadSampleBtn")
    pg.click("button[type=submit]")
    for _ in range(40):
        pg.wait_for_timeout(150)
        if pg.is_visible("#docView"): break
        st = pg.evaluate("document.getElementById('phaseBadge').textContent")
        if st == "Ready for review" and pg.is_enabled("#approveBtn"): pg.click("#approveBtn")
        elif st == "Needs your input" and pg.is_visible("#replyBox"):
            pg.fill("#replyText", "1. Seven years. 2. 99.9%."); pg.click("#sendReplyBtn")
    pg.wait_for_selector("#docView:not([hidden])")
    doc = pg.inner_text("#docBody")
    ok("incomplete" not in doc.lower().split("1. product overview")[0] and "Incomplete specification" not in doc and pg.is_hidden("#openPanel") and "No open items." in doc, "full run without open items: no banner, no panel, status from the form, 'No open items.'")
    ok(pg.locator(".tracker .num.s-open").count() == 0 and "open items" not in pg.inner_text(".tracker").lower().replace("approved with open items\n","").split("approved\nnot started")[0].replace("approved with open items",""), "no amber phases")

    # Saved work from before open items: [TBC] markers become numbered open items.
    pg.evaluate("""() => { const k = 'l3spec.product.v1'; const s = JSON.parse(localStorage.getItem(k));
      s.phases[3].approved = '## 4. Current State Application Landscape\\n\\n| App | Owner |\\n|---|---|\\n| ClaimCenter | [TBC: Owner of ClaimCenter — owner: Jane] |\\n| Portal | [TBC: Owner of ClaimCenter — owner: Jane] |\\n| Batch | [TBC] |';
      localStorage.setItem(k, JSON.stringify(s)); }""")
    pg.reload(); pg.wait_for_function("document.getElementById('connStatus').textContent.includes('Connected')")
    mig = pg.evaluate("JSON.parse(localStorage.getItem('l3spec.product.v1')).phases[3].approved")
    ok("[OPEN-01: Owner of ClaimCenter — owner: Jane]" in mig and mig.count("[OPEN-01:") == 2 and "[OPEN-02: information to be confirmed]" in mig and "TBC" not in mig, "saved [TBC] markers converted to numbered open items (same text, same number)")
    ok("Approved with open items (2)" in pg.inner_text(".tracker"), "converted items count as open items")

    # Copy/paste mode: Continue with open items adds to the prompt.
    mp = b.new_page()
    mp.route(re.compile(r"https://.*"), route)
    mp.goto("file://" + DEMO + "/index.html#product")
    mp.wait_for_function("document.getElementById('connStatus').textContent.includes('Manual')", timeout=10000)
    mp.click("#loadSampleBtn"); mp.click("button[type=submit]")
    mp.fill("#manualResponse", "STATUS: NEEDS_INPUT\n===QUESTIONS===\n1. Who owns it?\n===SECTION===\n## Intake Summary\n\nDraft.")
    mp.click("#useManualBtn")
    ok(mp.is_visible("#continueOpenBtn"), "copy/paste mode: Continue with open items offered")
    mp.click("#continueOpenBtn")
    ok("continue with open items" in mp.inner_text("#copyPromptMsg"), "copy/paste mode: confirms it was added to the prompt")
    mp.close()

    # ---- The new capability model: Domain, Product, PRAs ----
    ctx = b.new_context(); np = ctx.new_page(); np.route(re.compile(r"https://.*"), route); np.add_init_script(MOCK)
    np.on("pageerror", lambda e: errors.append(str(e)))
    np.goto("file://" + DEMO + "/index.html#product")
    np.wait_for_function("document.getElementById('connStatus').textContent.includes('Connected')")
    form = np.inner_text("#intakeForm")
    ok("Product name" in form and "Domain" in form and "L3 domain" not in form and "L4 domain" not in form and "L2" not in form, "form shows Product name and Domain, no L4 / L3 / L2")
    ok("Architecture Spec Generator: Product" in np.inner_text("h1") and np.title() == "Architecture Spec Generator: Product", "page title is Architecture Spec Generator: Product")
    np.click("#loadSampleBtn"); np.click("button[type=submit]")
    np.wait_for_function("window.__prompts.some(p => p.includes('Begin Phase 0'))")
    q0 = np.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 0'))[0]")
    proto = q0.split("<tool_protocol>")[1].split("</tool_protocol>")[0]
    ctxb = q0.split("<architect_context>")[1].split("</architect_context>")[0]
    ok("## Domain, Product and Product Area hierarchy" in q0 and "PRA-01, PRA-02" in q0, "skill sent with the hierarchy and PRA IDs")
    ok("this specification covers one Product" in proto and "Product Areas (PRAs)" in proto and "L3 domain" not in proto.replace("never L4 domain, L3 domain or L2 capability", ""), "phase protocol uses Domain, Product and PRAs only")
    ok("### Product name (the Product this specification covers)\nClaims Management" in ctxb and "### Domain (the parent of the Product)\nPolicy & Claims Operations" in ctxb, "context labels the Product and Domain")
    ok("| First Notice of Loss | Capture of a new loss" in ctxb and "| CAP-" not in ctxb and "CAP-01 becoming PRA-01" in ctxb, "sample source material is the template's tables, by name (one note maps CAP-01 to PRA-01)")
    for _ in range(40):
        np.wait_for_timeout(150)
        if np.is_visible("#docView"): break
        st = np.evaluate("document.getElementById('phaseBadge').textContent")
        if st == "Ready for review" and np.is_enabled("#approveBtn"): np.click("#approveBtn")
        elif st == "Needs your input" and np.is_visible("#replyBox"):
            np.fill("#replyText", "1. Seven years. 2. 99.9%."); np.click("#sendReplyBtn")
    np.wait_for_selector("#docView:not([hidden])")
    with np.expect_download() as dl:
        np.click("#downloadDocBtn")
    md = open(dl.value.path()).read()
    ok(md.startswith("# Claims Management — Product Architecture Specification") and "| Product | Claims Management |" in md and "| Domain | Policy & Claims Operations |" in md, "document title and Document Control use Product and Domain")
    ok("2. Current State Product Area (PRA) Map" in np.inner_text(".tracker") or "Current PRAs" in np.inner_text(".tracker"), "tracker uses PRA phase names")
    # Uploading a specification in the earlier terms fills Product and Domain.
    np.click("#resetBtn"); np.click("#resetBtn")
    oldp = os.path.join(tempfile.mkdtemp(), "old-terms.md")
    open(oldp, "w").write("# Claims Management — L3 Domain Architecture Specification\n\n## Document Control\n\n| Field | Value |\n|---|---|\n| L3 domain | Claims Management |\n| Parent L4 domain | Policy & Claims Operations |\n\n## 2. Current State Business Capability Map\n\n| CAP-01 | First Notice of Loss |\n")
    np.set_input_files("#baselineInput", oldp)
    np.wait_for_selector("#baselineInfo:not([hidden])")
    ok(np.input_value("input[name=domainName]") == "Claims Management" and np.input_value("input[name=parentL4]") == "Policy & Claims Operations" and "Filled in from the baseline: Product and Domain" in np.inner_text("#baselineInfo"), "earlier-terms spec: Product and Domain filled from L3 / L4 fields")
    np.click("button[type=submit]")
    np.wait_for_function("window.__prompts.filter(p => p.includes('Begin Phase 0')).length >= 2")
    q0b = np.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 0')).pop()")
    ok("CAP-03 becomes PRA-03" in q0b and "Earlier terms" in q0b, "update mode: skill tells Claude to convert earlier terms and CAP IDs")
    # A specification in the new terms.
    np.click("#resetBtn"); np.click("#resetBtn")
    newp = os.path.join(tempfile.mkdtemp(), "new-terms.md")
    open(newp, "w").write("# Payments Hub — Product Architecture Specification\n\n## Document Control\n\n| Field | Value |\n|---|---|\n| Product | Payments Hub |\n| Domain | Money Movement |\n")
    np.set_input_files("#baselineInput", newp)
    np.wait_for_selector("#baselineInfo:not([hidden])")
    try: np.wait_for_function("document.querySelector('input[name=domainName]').value === 'Payments Hub'", timeout=5000)   # the previous baseline's info box may still be showing
    except Exception: pass
    ok(np.input_value("input[name=domainName]") == "Payments Hub" and np.input_value("input[name=parentL4]") == "Money Movement", "new-terms spec: Product and Domain filled")
    np.click("#resetBtn"); np.click("#resetBtn")
    np.set_input_files("#baselineInput", os.path.join(tempfile.mkdtemp(), "x.md") if False else newp)
    np.click("#resetBtn"); np.click("#resetBtn")
    # Filling the form from Markdown: new and earlier headings.
    for heads, name in ((("## Product name", "## Domain"), "new"), (("## L3 domain name", "## Parent L4 domain"), "earlier")):
        np.click("#resetBtn"); np.click("#resetBtn")
        ip = os.path.join(tempfile.mkdtemp(), "intake.md")
        open(ip, "w").write(heads[0] + "\n\nCards\n\n" + heads[1] + "\n\nConsumer Banking\n\n## Scope boundary\n\nIn scope: cards.\n")
        np.set_input_files("#intakeInput", ip)
        np.wait_for_selector("#importInfo:not([hidden])")
        ok(np.input_value("input[name=domainName]") == "Cards" and np.input_value("input[name=parentL4]") == "Consumer Banking", "Markdown intake with " + name + " headings fills Product and Domain")
    tpl = np.evaluate("window.L3_INTAKE_TEMPLATE")
    ok("## Product name" in tpl and "## Domain\n" in tpl and "## Product areas (PRAs)" in tpl and "L3" not in tpl and "L4" not in tpl, "downloadable template uses the new headings")
    ctx.close()

    ok(not errors, "no page errors: " + "; ".join(errors[:3]))
    b.close()
print("--", sum(res), "passed,", len(res) - sum(res), "failed")
sys.exit(0 if all(res) else 1)
