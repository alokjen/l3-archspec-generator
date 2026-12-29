"""Browser test of the Domain / Product chooser and the Domain specification type, with a simulated model.

Same set-up as open-items-e2e.py: opens index.html from disk, serves the CDN libraries from
vscode-extension/node_modules (run `npm ci` there first), and replaces window.claude with a mock.

    python3 tests/page/domain-e2e.py
"""
import os, re, sys, tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
NM = os.path.join(ROOT, "vscode-extension", "node_modules")
LIBS = {
    "marked.min.js": NM + "/marked/marked.min.js",
    "purify.min.js": NM + "/dompurify/dist/purify.min.js",
    "mermaid.min.js": NM + "/mermaid/dist/mermaid.min.js",
}
URL = "file://" + ROOT + "/index.html"

# The carry-over check reloads the page several times. Pages opened from disk sometimes start with storage that
# reads as empty for a moment after a reload (a browser quirk of file:// pages, not of the hosted page or VS Code),
# so that part is served from a small local web server instead.
import threading, http.server, functools, socketserver
class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
_srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(_Quiet, directory=ROOT))
threading.Thread(target=_srv.serve_forever, daemon=True).start()
HTTP_URL = "http://127.0.0.1:%d/index.html" % _srv.server_address[1]

# A generic mock: answers every phase with the heading the protocol asks for. Phase 8 (NFR standards) asks a
# question first so open items can be tried; with window.__findings, validation reports a finding.
MOCK = r"""
window.__prompts = [];
const last = (m) => typeof m === "string" ? m : m[m.length - 1].content;
const first = (m) => typeof m === "string" ? m : m[0].content;
const phaseOf = (m) => { const x = first(m).match(/Begin Phase (\d)/); return x ? Number(x[1]) : -1; };
const reply = (status, q, sec) => "STATUS: " + status + "\n===QUESTIONS===\n" + (q || "None") + "\n===SECTION===\n" + sec;
async function sample(messages, opts) {
  const all = typeof messages === "string" ? messages : messages.map((x) => x.content).join("\n\n");
  window.__prompts.push(all);
  const p = phaseOf(messages), l = last(messages);
  const head = (first(messages).match(/starting with the heading '## ([^']+)'/) || [])[1] || "Section";
  const isDomain = /Begin Phase 9/.test(all) || /this specification covers one Domain/.test(all);
  const valid = 9;
  let text;
  if (/Match each of its sections below to the phase/.test(all)) {
    text = "{}";   // no mapping: the page matches sections by title
  } else if (/You are preparing one part of the Validation phase/.test(all)) {
    // Validation's comparison step: one row per pair of sections, an AI Strategy row where it is new.
    const v = all.match(/\(version ([^,]+), in <baseline_part>\) and the same section of the new version \(([^,]+), approved/) || [0, "?", "?"];
    const secs = [...all.matchAll(/<pair section="([^"]+)">\n<baseline_part>\n([\s\S]*?)\n<\/baseline_part>/g)];
    text = "===ROWS===\n" + secs.map((m) => "| " + v[1] + " | " + v[2] + " | " + m[1] + " | " + (/^\(No corresponding section/.test(m[2]) ? "Added | New section" : "Updated | Carried forward and aligned to current standards") + " | " + (/^\(No corresponding section/.test(m[2]) ? "architect" : "standards alignment") + " |").join("\n") + "\n===CARRY_FORWARD===\nNone";
  } else if (/^Write a short summary of the most significant changes/.test(all)) {
    text = "The update carries the existing specification forward and adds the AI Strategy.";
  } else if (/^These are the changes from version/.test(all)) {
    text = "===ROWS===\n" + (all.match(/^\|.*\|$/gm) || []).filter((r) => !/^\| Previous version/.test(r)).join("\n") + "\n===SUMMARY===\nThe update carries the existing specification forward and adds the AI Strategy.";
  } else if (/You are running one part of the Validation phase/.test(all)) {
    text = "===ROWS===\n| Diagrams | Pass | |";
  } else if (/BASELINE DRAFT MODE/.test(all)) {
    text = "Drafted from the baseline only. [Not in baseline: something the baseline lacks] [Vague: stated qualitatively]";
  } else if (/You are analysing an existing/.test(all)) {
    text = JSON.stringify({ areas: [], form: {} });
  } else if (/chooses to continue with open items/.test(l)) {
    const n = Number(l.match(/numbering from OPEN-(\d+)/)[1]);
    text = reply("READY_FOR_REVIEW", "None", "## " + head + "\n\n| NFR ID | Standard | Target |\n|---|---|---|\n| NFR-01 | Availability | [OPEN-" + String(n).padStart(2, "0") + ": Availability target for customer-facing services — owner: Elena Ruiz] |");
  } else if (isDomain && p === 8 && typeof messages !== "string" && messages.length === 1 && window.__askNfr) {
    text = reply("NEEDS_INPUT", "1. What is the availability target for customer-facing services?", "## " + head + "\n\nPartial.");
  } else if (p === valid && window.__findings && !/continue with the validation findings/.test(l)) {
    text = reply("NEEDS_INPUT", "1. Section 4: PLT-04 is missing from the platform diagram. Reopen Phase 4.", "");
  } else if (!isDomain && p === 8) {
    const cls = "\n  classDef enhanced fill:#fff4d6,stroke:#c99a1a\n  classDef new fill:#e3f4e1,stroke:#3c8a36\n  classDef absent fill:#ffffff,stroke:#9ca3af,stroke-dasharray:4 3,color:#6b7280\n";
    text = reply("READY_FOR_REVIEW", "None", "## " + head + "\n\nOverview.\n\n```mermaid\n%%{init: {\"flowchart\": {\"wrappingWidth\": 300}}}%%\nflowchart LR\n  subgraph CUR[\"Current state\"]\n    direction TB\n    C01[\"<b>First notice of loss (PRA-01)</b><br/>Phone and email only\"]\n    C02[\"<b>Customer self-service (PRA-10)</b><br/>Not delivered\"]\n  end\n  subgraph TGT[\"Target state\"]\n    direction TB\n    T01[\"<b>First notice of loss (PRA-01)</b><br/>Digital FNOL in APP08\"]\n    T02[\"<b>Customer self-service (PRA-10)</b><br/>Track claims in APP08\"]\n  end\n  C01 --> T01\n  C02 --> T02" + cls + "  class C01,T01 enhanced\n  class T02 new\n  class C02 absent\n```\n\nRetained (blue), Enhanced (amber), New (green).");
  } else if (p === valid) {
    const vm = first(messages).match(/\*\*Previous version:\*\* ([^ ·]+) · \*\*New version:\*\* ([^']+)'/);
    const chg = vm && /baseline_specification/.test(all) ? "## 9. Changes Since Previous Version\n\n**Previous version:** " + vm[1] + " · **New version:** " + vm[2] + "\n\n| Previous version | New version | Section | Change | Description | Source |\n|---|---|---|---|---|---|\n| " + vm[1] + " | " + vm[2] + " | 7. AI Strategy | Added | New section | architect |\n\n" : "";
    const fail = /continue with the validation findings/.test(l) ? "\n| Platforms in diagram | Fail | Add PLT-04 to the platform diagram |" : "";
    text = reply("READY_FOR_REVIEW", "None", chg + "## Appendix A: Glossary\n\nGALA: AI use case register.\n\n## Appendix B: Open Items & Assumptions\n\nNo open items.\n\n## Appendix C: Validation Results\n\n| Check | Result | Notes |\n|---|---|---|\n| Open items | Pass (none) | |" + fail);
  } else {
    text = reply("READY_FOR_REVIEW", "None", "## " + head + "\n\nContent for phase " + p + ".");
  }
  if (opts && opts.onText) opts.onText({ text });
  return { text };
}
sample.limits = async () => ({ images: true });
window.claude = { use: async (n) => n === "sample" ? sample : (n === "downloads" ? null : null) };
"""

res = []
def ok(c, m):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + m)

def route(r):
    name = r.request.url.split("/")[-1]
    if name in LIBS: r.fulfill(path=LIBS[name], content_type="application/javascript")
    else: r.abort()

def run_to_doc(pg, on_input=None):
    for _ in range(80):
        pg.wait_for_timeout(120)
        if pg.is_visible("#docView"): return True
        st = pg.evaluate("document.getElementById('phaseBadge').textContent")
        if st == "Ready for review" and pg.is_enabled("#approveBtn"): pg.click("#approveBtn")
        elif st == "Needs your input" and on_input: on_input()
    return pg.is_visible("#docView")

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("L3_CHROME") or None)
    missing = [p for p in LIBS.values() if not os.path.exists(p)]
    if missing: sys.exit("Run npm ci in vscode-extension first (missing " + missing[0] + ")")
    errors = []
    ctx = b.new_context(viewport={"width": 1300, "height": 900})
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.route(re.compile(r"https://.*"), route)
    pg.add_init_script(MOCK)

    # ---- The chooser ----
    pg.goto(URL)
    pg.wait_for_function("document.getElementById('connStatus').textContent.includes('Connected')")
    ok(pg.is_visible("#typeChooser") and "What are you specifying?" in pg.inner_text("#typeChooser"), "page opens with 'What are you specifying?'")
    ch = pg.inner_text("#typeChooser")
    ok("Domain" in ch and "Product" in ch and "shared platforms" in ch and "Product Areas (PRAs)" in ch, "chooser explains Domain and Product")
    pg.click(".chooser-opt[data-type=domain]")
    pg.wait_for_timeout(400); pg.wait_for_load_state(); pg.wait_for_function("location.hash === \'#domain\' && !!document.getElementById(\'connStatus\') && document.getElementById(\'connStatus\').textContent.includes(\'Connected\')")
    ok(pg.is_hidden("#typeChooser"), "choosing Domain opens the form (#domain)")
    ok("Architecture Spec Generator: Domain" in pg.inner_text("h1") and "domain-architecture-spec" in pg.inner_text(".sub"), "header shows the Domain generator and skill")

    # ---- Domain form ----
    form = pg.inner_text("#intakeForm")
    ok("Domain name" in form and pg.is_hidden("#parentField") and "Product name" not in form, "form asks for the Domain name only (no parent)")
    ok("domain owner" in form and "Source material and domain knowledge" in form and "Neighbouring Domains".lower() in form.lower(), "domain labels: stakeholders, source material, scope hint")
    ok([p["short"] for p in pg.evaluate("window.SPEC_TYPE.phases")] == ["Intake", "Domain overview", "Principles", "Products & capabilities", "Shared platforms", "Integrations", "Data strategy", "AI strategy", "NFR standards", "Validation"], "ten domain phases in order")
    tr = pg.inner_text(".tracker")
    ok("AI strategy" in tr and "Shared platforms" in tr and "Current PRAs" not in tr, "tracker shows the domain phases")
    pg.click("button[type=submit]")
    err = pg.inner_text("#intakeError")
    ok("Domain name" in err and "Scope boundary" in err and "Business drivers" in err and "Product" not in err, "required: Domain name, scope and drivers")

    # ---- Run the sample ----
    pg.click("#loadSampleBtn")
    ok(pg.input_value("input[name=domainName]") == "Policy & Claims Operations" and "GALA-20417" in pg.input_value("textarea[name=sources]"), "domain sample loaded (with AI use cases)")
    ok(pg.is_visible("#autoAnswerWrap"), "auto-answer offered for the unchanged domain sample")
    pg.uncheck("#autoAnswerChk")
    pg.evaluate("window.__askNfr = true")
    pg.click("button[type=submit]")
    pg.wait_for_function("window.__prompts.some(p => p.includes('Begin Phase 0'))")
    q0 = pg.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 0'))[0]")
    ok("### Phase 0: Intake" in q0.split("<skill>")[1].split("</skill>")[0] and "### Phase 7:" not in q0.split("<skill>")[1], "domain Intake request: the skill's shared parts and Phase 0")
    skill = pg.evaluate("window.SPEC_SKILLS.domain")  # the whole skill (the Intake request carries only its part)
    proto = q0.split("<tool_protocol>")[1].split("</tool_protocol>")[0]
    ctxb = q0.split("<architect_context>")[1].split("</architect_context>")[0]
    ok('name: "domain-architecture-spec"' in skill and "# Domain Architecture Specification" in skill and "### Phase 7: AI Strategy" in skill, "domain skill sent")
    ok("GALA ID | Human oversight | Data used | Status" in skill, "skill asks for the AI use case table columns")
    ok("Classification (source) | Published to ADS" in skill and "Every data entity has YES or NO under Published to ADS" in skill and "| Claim | Guidewire ClaimCenter, moving to ClaimCenter Cloud | Claims Management | Recoveries & Subrogation, Finance | YES |" in pg.input_value("textarea[name=sources]"), "domain data ownership table has Published to ADS (YES / NO); sample supplies it")
    ok("Phase 1: Current State Product Area" not in skill and "Executive Summary" not in skill, "no product phases or Executive Summary in the domain skill")
    ok("this specification covers one Domain" in proto and "DCAP" in proto, "protocol describes the Domain spec")
    ok("### Domain name (the Domain this specification covers)\nPolicy & Claims Operations" in ctxb and "Product name" not in ctxb, "context names the Domain")
    ok("Intake Summary' covering the Domain," in proto, "intake rule names the Domain")

    # Phase 8 asks; continue with open items there.
    for _ in range(60):
        pg.wait_for_timeout(120)
        eb = pg.evaluate("document.getElementById('phaseEyebrow').textContent")
        st = pg.evaluate("document.getElementById('phaseBadge').textContent")
        if eb.startswith("Phase 8") and st == "Needs your input": break
        if st == "Ready for review" and pg.is_enabled("#approveBtn"): pg.click("#approveBtn")
    ok(pg.evaluate("document.getElementById('phaseEyebrow').textContent").startswith("Phase 8 of 9") and pg.is_visible("#continueOpenBtn"), "Phase 8 (NFR standards) offers Continue with open items")
    p8 = pg.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 8'))[0]")
    ok("OPEN ITEMS: the architect may continue with open items in this phase" in p8, "Phase 8 is told it may raise open items")
    p7 = pg.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 7'))[0]")
    ok("## 7. AI Strategy" in p7, "Phase 7 writes the AI Strategy section")
    pg.click("#continueOpenBtn")
    pg.wait_for_function("document.getElementById('phaseBadge').textContent === 'Ready for review'")
    pg.click("#approveBtn")
    pg.wait_for_function("document.getElementById('phaseEyebrow').textContent.startsWith('Phase 9')")
    pg.wait_for_function("document.getElementById('phaseBadge').textContent === 'Ready for review'")
    p9 = pg.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 9'))[0]")
    ok("Self-validation phase against the approved sections" in p9 and "Appendix B" in p9, "validation rule sent for Phase 9")
    ok(pg.is_hidden("#continueOpenBtn") or pg.inner_text("#continueOpenBtn") == "Continue with validation findings", "Phase 9 offers no open items button")
    pg.click("#approveBtn")
    pg.wait_for_selector("#docView:not([hidden])")
    doc = pg.inner_text("#docBody")
    ok(pg.inner_text("#docView h2") == "Domain Architecture Specification", "deliverable heading is Domain Architecture Specification")
    with pg.expect_download() as dl:
        pg.click("#downloadDocBtn")
    md = open(dl.value.path()).read()
    name = dl.value.suggested_filename
    ok(md.startswith("# Policy & Claims Operations — Domain Architecture Specification"), "document title")
    ok("| Domain | Policy & Claims Operations |" in md and "| Product |" not in md, "Document Control has the Domain row, no Product row")
    order = [md.find("## " + h) for h in ["1. Domain Overview", "2. Domain Principles", "3. Products and Capabilities", "4. Shared Capabilities and Platforms", "5. Cross-Product Integrations", "6. Domain Data Strategy", "7. AI Strategy", "8. NFR Standards", "Appendix A"]]
    ok(all(x >= 0 for x in order) and order == sorted(order), "sections in order 1 to 8, then appendices")
    ok("Draft — incomplete (1 open item)" in md and "Incomplete specification" in md and "OPEN-01" in md, "open item from Phase 8 shows in status, banner and section")
    ok("Changes Since Previous Version" not in md, "no Changes Since Previous Version section without a baseline")
    ok(name == "policy-claims-operations-domain-architecture-spec.md", "download name: " + name)
    ok("Approved with open items (1)" in pg.inner_text(".tracker"), "tracker: NFR standards approved with open items")
    ok("Validation is being regenerated" in pg.evaluate("document.querySelector('#openPanel').innerText") or pg.is_visible("#openPanel"), "open items panel shown")

    # ---- Switching type keeps each type's work ----
    pg.click("#typeChangeBtn")
    ok(pg.is_visible("#typeChooser") and "In progress: Policy & Claims Operations" in pg.inner_text(".chooser-opt[data-type=domain]"), "chooser shows the domain work in progress")
    pg.click(".chooser-opt[data-type=product]")
    pg.wait_for_timeout(400); pg.wait_for_load_state(); pg.wait_for_function("location.hash === \'#product\' && !!document.getElementById(\'connStatus\') && document.getElementById(\'connStatus\').textContent.includes(\'Connected\')")
    ok("Architecture Spec Generator: Product" in pg.inner_text("h1") and pg.is_visible("#parentField") and pg.input_value("input[name=domainName]") == "", "Product type: own form, empty, with Domain field")
    pg.click("#loadSampleBtn"); pg.click("button[type=submit]")
    ok(run_to_doc(pg, lambda: (pg.fill("#replyText", "1. Seven years."), pg.click("#sendReplyBtn"))), "product run completes")
    p7p = pg.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 8') && p.includes('covers one Product'))[0]")
    p6p = pg.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 6') && p.includes('covers one Product'))[0]")
    ok("## 7. AI Strategy" in p6p and "AI use case ID | Use case (what it does) | Host application | AI platform | GALA ID | Human oversight | Data used | Status" in p6p and "GALA-21102" in p6p, "product Phase 6 is the AI Strategy, with the use case table and the sample's AI use cases")
    ok("Phase 7 — Non-Functional Requirements" in pg.evaluate("window.SPEC_TYPE.phases[7].title") and pg.evaluate("window.SPEC_TYPE.phases.length") == 10, "product phases: AI Strategy, then NFRs (7), Product Overview (8), Validation (9)")
    pdoc = pg.inner_text("#docBody")
    rows = pg.evaluate("""(() => { const svg = [...document.querySelectorAll('#docBody .mermaid svg')].find(x => x.textContent.includes('Current state')); if (!svg) return null;
      const box = (id) => { const n = [...svg.querySelectorAll('g.node')].find(g => g.id.includes('-' + id + '-')); return n ? n.getBoundingClientRect() : null; };
      const [c1, t1, c2, t2] = ['C01', 'T01', 'C02', 'T02'].map(box); if (!c1 || !t1 || !c2 || !t2) return null;
      const mid = (r) => r.top + r.height / 2;
      return { aligned: Math.abs(mid(c1) - mid(t1)) < 3 && Math.abs(mid(c2) - mid(t2)) < 3, leftRight: c1.right < t1.left, ordered: mid(c1) < mid(c2) }; })()""")
    ok(rows and rows["aligned"] and rows["leftRight"] and rows["ordered"], "current to target diagram renders in the page: current on the left, each row level with its target: " + str(rows))
    ok(pdoc.find("6. Product Data Strategy") < pdoc.find("7. AI Strategy") < pdoc.find("8. Non-Functional Requirements") < pdoc.find("Appendix A") and "Changes Since Previous Version" not in pdoc, "product document: AI Strategy after data, NFRs 8, no section 9 without a baseline")
    ok("Write the Product Overview ONLY from the approved sections" in p7p and "colour-coded by TIME disposition" in p7p and "one row per table row" in p7p and "coloured by the PRA's approved change type" in p7p and "Both diagrams are required" in p7p and "'### 1.3 Current to target state' (the current to target table; directly under it, inside 1.3 and with no heading of its own" in p7p and "'### 1.5 Risks, dependencies and open items'" in p7p, "product Phase 8: Product Overview with table, application diagram and a required current to target diagram coloured by PRA change type")
    pskill = pg.evaluate("window.SPEC_SKILLS.product")  # the whole skill (a phase request carries only its part)
    ok(p7p.split("<skill>")[1].split("</skill>")[0].count("### Phase ") == 2 and "### Phase 8: Product Overview (write last)" in p7p, "product Phase 8 request: the skill's shared parts with Phase 0 and Phase 8")
    ok("Entity | Target system of record | Key attributes | Published to ADS | Notes" in pskill and '"Published to ADS" is YES or NO for every entity' in pskill and "every entity has YES or NO under Published to ADS" in pskill, "product skill: key entities table has Published to ADS (YES / NO), checked in validation")
    ok("| Claim | APP07 ClaimCenter Cloud | Claim number, loss date, cause of loss, status | YES |" in pg.evaluate("JSON.stringify(window.L3_SAMPLE)").replace("\\n", "\n") or "Published to ADS" in pg.evaluate("JSON.stringify(window.L3_SAMPLE)"), "product sample supplies Published to ADS")
    ok("- **1.3 Current to target state**: in this order:" in pskill and "directly under the table, the current to target state diagram (not a sub-section of its own)" in pskill and "- **1.4 Application changes**:" in pskill, "product skill: fixed sub-sections 1.1 to 1.5, diagram inside 1.3")
    ok("**Current to target state diagram (Product Overview):**" in pskill and "classDef absent" in pskill and "Workflow diagram" not in pskill, "product skill: current to target state diagram, one row per table row")
    ok("### Phase 8: Product Overview (write last)" in pskill and "### Phase 6: AI Strategy" in pskill and "Appendix D" not in pskill and "Executive Summary" not in pskill, "product skill: Product Overview replaces the Executive Summary")
    pmd = pg.inner_text("#docBody")
    ok(pmd.find("1. Product Overview") < pmd.find("2. Current State Product Area (PRA) Map"), "Product Overview opens the product document")
    pg.click("#typeChangeBtn"); pg.click(".chooser-opt[data-type=domain]")
    pg.wait_for_timeout(400); pg.wait_for_load_state(); pg.wait_for_function("location.hash === \'#domain\' && !!document.getElementById(\'connStatus\') && document.getElementById(\'connStatus\').textContent.includes(\'Connected\')")
    ok(pg.is_visible("#docView") and "Policy & Claims Operations — Domain Architecture Specification" in pg.inner_text("#docBody"), "switching back to Domain: its specification is still there")
    # Product update with the sample baseline (v1.0): section 9 with both versions.
    pg.goto(URL + "#product"); pg.wait_for_function("!!document.getElementById('connStatus') && document.getElementById('connStatus').textContent.includes('Connected')")
    pg.click("#resetBtn"); pg.click("#resetBtn")
    pg.click("#loadSampleBtn"); pg.click("#sampleBaselineBtn")
    pg.wait_for_selector("#baselineInfo:not([hidden])")
    pg.uncheck("#autoAnswerChk") if pg.is_visible("#autoAnswerWrap") else None
    pg.click("button[type=submit]")
    ok(run_to_doc(pg, lambda: (pg.fill("#replyText", "1. Seven years."), pg.click("#sendReplyBtn"))), "product update run completes")
    p9u = pg.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 9') && p.includes('covers one Product')).pop()")
    newv = pg.input_value("input[name=version]")
    c9u = pg.evaluate("window.__prompts.filter(p => p.includes('You are preparing one part of the Validation phase')).pop() || ''")
    ok("version 1.0, in <baseline_part>" in c9u and "(" + newv + ", approved by the architect" in c9u and "Previous version | New version | Section" in c9u and "Do not write section 9" in p9u, "product update: the comparison step is told the previous (1.0) and new (" + newv + ") versions; the page writes section 9")
    udoc = pg.inner_text("#docBody")
    ok(udoc.find("8. Non-Functional Requirements") < udoc.find("9. Changes Since Previous Version") < udoc.find("Appendix A") and "Previous version: 1.0" in udoc and "7. AI Strategy" in udoc.split("9. Changes Since Previous Version")[1].split("Appendix A")[0] and "adds the AI Strategy" in udoc, "product document: section 9 after NFRs, before the appendices, with the versions, the condensed rows and the summary")
    ok(pg.is_visible("#downloadLogBtn"), "product update: the full change log can be downloaded")
    pg.goto(URL + "#domain"); pg.wait_for_function("!!document.getElementById('connStatus') && document.getElementById('connStatus').textContent.includes('Connected')")

    # ---- Uploads ----
    pg.click("#resetBtn"); pg.click("#resetBtn")
    pp = os.path.join(tempfile.mkdtemp(), "product.md")
    open(pp, "w").write("# Claims Management — Product Architecture Specification\n\n## Document Control\n\n| Field | Value |\n|---|---|\n| Product | Claims Management |\n| Domain | Policy & Claims Operations |\n")
    pg.set_input_files("#baselineInput", pp)
    pg.wait_for_selector("#baselineInfo:not([hidden])")
    info = pg.inner_text("#baselineInfo")
    ok("This looks like a Product Architecture Specification." in info and pg.is_visible(".type-mismatch button"), "product spec uploaded as Domain: offers Switch to Product")
    pg.click("#resetBtn"); pg.click("#resetBtn")
    dp = os.path.join(tempfile.mkdtemp(), "domain.md")
    open(dp, "w").write("# Policy & Claims Operations — Domain Architecture Specification\n\n## Document Control\n\n| Field | Value |\n|---|---|\n| Domain | Policy & Claims Operations |\n| Version | 1.0 |\n\n## 1. Domain Overview\n\nText.\n")
    pg.set_input_files("#baselineInput", dp)
    pg.wait_for_selector("#baselineInfo:not([hidden])")
    ok(pg.input_value("input[name=domainName]") == "Policy & Claims Operations" and "Filled in from the baseline: Domain" in pg.inner_text("#baselineInfo") and pg.query_selector(".type-mismatch") is None, "domain spec: Domain name filled, no mismatch")
    ok(pg.is_visible("#draftBtn"), "baseline draft offered for Domain")
    pg.evaluate("window.__askNfr = false")
    pg.click("button[type=submit]")
    ok(run_to_doc(pg), "update run completes")
    p9b = pg.evaluate("window.__prompts.filter(p => p.includes('Begin Phase 9')).pop()")
    c9b = pg.evaluate("window.__prompts.filter(p => p.includes('You are preparing one part of the Validation phase')).pop() || ''")
    ok("version 1.0, in <baseline_part>" in c9b and "Do not write section 9" in p9b and "**Previous version:** 1.0 · **New version:**" in pg.evaluate("window.SPEC_APP.state().phases[9].approved"), "update mode: section 9 is written by the page from the comparison, from version 1.0")
    md2 = pg.inner_text("#docBody")
    ok(md2.find("9. Changes Since Previous Version") > md2.find("8. NFR Standards") and md2.find("9. Changes Since Previous Version") < md2.find("Appendix A"), "Changes Since Previous Version is section 9, before the appendices")
    usk = p9b.split("<skill>")[1].split("</skill>")[0]
    ok("record the conversion once in section 9, Changes Since Previous Version" in usk and "Appendix D" not in usk, "domain skill records changes in section 9, not Appendix D")

    # ---- Template and Markdown import ----
    pg.click("#resetBtn"); pg.click("#resetBtn")
    tpl = pg.evaluate("window.DOMAIN_INTAKE_TEMPLATE")
    ok("## Domain name" in tpl and "## AI use cases" in tpl and "<!-- Phase 7." in tpl and "## Product name" not in tpl, "domain template headings")
    ip = os.path.join(tempfile.mkdtemp(), "intake.md")
    open(ip, "w").write("## Domain name\n\nMoney Movement\n\n## Scope boundary\n\nIn scope: payments.\n\n## Source material and domain knowledge\n\n### AI use cases\n\nAI-01 something.\n")
    pg.set_input_files("#intakeInput", ip)
    pg.wait_for_selector("#importInfo:not([hidden])")
    ok(pg.input_value("input[name=domainName]") == "Money Movement" and "AI-01 something." in pg.input_value("textarea[name=sources]"), "Markdown intake fills the Domain name and source material")
    cov = pg.evaluate("window.SPEC_TYPE.coverage.map(a => a.id)")
    ok("ai" in cov and "platforms" in cov and "curapp" not in cov, "domain coverage areas include AI and platforms")
    ok(pg.evaluate("window.SPEC_TYPE.topics.map(t => t.id)").count("ai") == 1, "source builder has an AI use cases topic")

    # ---- Baseline draft, for both types ----
    def run_draft(page):
        page.click("#draftBtn")
        page.wait_for_function("/Draft ready/.test(document.getElementById('draftMsg').textContent)", timeout=60000)
        return page.evaluate("window.__prompts.filter(p => p.includes('BASELINE DRAFT MODE'))")
    d1 = ctx.new_page(); d1.route(re.compile(r"https://.*"), route); d1.add_init_script(MOCK)
    d1.goto(URL + "#domain"); d1.wait_for_function("/Connected|Manual/.test((document.getElementById('connStatus') || {}).textContent || '')")
    d1.click("#resetBtn"); d1.click("#resetBtn")
    d1.click("#loadSampleBtn"); d1.click("#sampleBaselineBtn")
    d1.wait_for_selector("#baselineInfo:not([hidden])")
    ok(d1.input_value("input[name=domainName]") == "Policy & Claims Operations" and d1.input_value("input[name=version]") == "2.0" and d1.query_selector(".type-mismatch") is None, "domain sample baseline: Domain name kept, version 2.0, recognised as a domain spec")
    ok(d1.is_visible("#draftBtn") and d1.is_enabled("#draftBtn"), "Domain offers Generate draft from baseline")
    dp = run_draft(d1)
    titles = [re.search(r"Now write: ([^.]+)\.", x).group(1) for x in dp]
    ok(titles == ["Domain Overview", "Domain Principles", "Products and Capabilities", "Shared Capabilities and Platforms", "Cross-Product Integrations", "Domain Data Strategy", "AI Strategy", "NFR Standards", "Appendices A–B: glossary and gaps"], "domain draft: one call per section, Domain Overview first: " + str(titles))
    ok(all('Domain "Policy & Claims Operations".' in x and 'Product "' not in x for x in dp) and "PRD-01, DCAP-01, PLT-01" in dp[0] and "Summarise Products" in dp[0], "domain draft prompts: the Domain, the domain ID rule, summarise Products")
    ok("# Domain Architecture Specification" in dp[0] and "Do not summarise the rest of the draft" in dp[0] and "Appendix B: Gaps and Vague Items" in dp[-1], "domain draft uses the domain skill; overview from the baseline only; gaps appendix last")
    dtext = d1.inner_text("#draftBody")
    pos = [dtext.find(h) for h in ["1. Domain Overview", "2. Domain Principles", "3. Products and Capabilities", "4. Shared Capabilities and Platforms", "5. Cross-Product Integrations", "6. Domain Data Strategy", "7. AI Strategy", "8. NFR Standards", "Appendix A", "Appendix C"]]
    ok(dtext.startswith("Policy & Claims Operations — Domain Architecture Specification (baseline draft)") and all(x >= 0 for x in pos) and pos == sorted(pos), "domain draft document: title and sections 1 to 8 in order, then appendices")
    ok("Domain\tPolicy & Claims Operations" in dtext and "Product\t" not in dtext and d1.query_selector("#draftBody .gm-missing") is not None, "domain draft: Document Control has the Domain, gaps highlighted")
    d1.close()
    p1 = ctx.new_page(); p1.route(re.compile(r"https://.*"), route); p1.add_init_script(MOCK)
    p1.goto(URL + "#product"); p1.wait_for_function("/Connected|Manual/.test((document.getElementById('connStatus') || {}).textContent || '')")
    p1.click("#resetBtn"); p1.click("#resetBtn")
    p1.click("#loadSampleBtn"); p1.click("#sampleBaselineBtn"); p1.wait_for_selector("#baselineInfo:not([hidden])")
    pp_ = run_draft(p1)
    pt = [re.search(r"Now write: ([^.]+)\.", x).group(1) for x in pp_]
    ptext = p1.inner_text("#draftBody")
    ok(len(pp_) == 9 and pt[-2] == "Product Overview (from what was found)" and 'Product "Claims Management", Domain "Policy & Claims Operations".' in pp_[0] and "Keep the baseline's PRA, NFR and use case IDs" in pp_[0], "product draft unchanged: 9 calls, Product Overview written last, product ID rule")
    ok(ptext.startswith("Claims Management — Product Architecture Specification (baseline draft)") and ptext.find("1. Product Overview") < ptext.find("2. Current State Product Area (PRA) Map") < ptext.find("8. Non-Functional Requirements"), "product draft document: Product Overview first")
    p1.close()

    # Bookmark straight to a type skips the chooser.
    p2 = ctx.new_page(); p2.route(re.compile(r"https://.*"), route); p2.add_init_script(MOCK)
    p2.goto(URL + "#product")
    p2.wait_for_function("document.getElementById('connStatus').textContent.includes('Connected')")
    ok(p2.is_hidden("#typeChooser") and "Architecture Spec Generator: Product" in p2.inner_text("h1"), "#product opens the Product type directly")
    p2.close()

    # Work saved by the earlier single-type form carries over into Product, once.
    c3 = b.new_context(); p3 = c3.new_page(); p3.route(re.compile(r"https://.*"), route); p3.add_init_script(MOCK)
    p3.add_init_script("""if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1');
      localStorage.setItem('l3spec.state.v1', JSON.stringify({ intake: { domainName: 'Claims Management', parentL4: 'Policy & Claims Operations', scope: 'In scope: claims.', drivers: 'D1. Faster.' },
        phases: [{ approved: '## Intake Summary' }, { approved: '## 2. Old section' }, {}, {}, {}, {}, {}, { approved: '## 1. Executive Summary\\n\\nOld summary.' }, {}] })); }""")
    p3.goto(HTTP_URL + "#product"); p3.wait_for_function("/Connected|Manual/.test((document.getElementById('connStatus') || {}).textContent || '')"); p3.wait_for_timeout(300)
    ok(p3.input_value("input[name=domainName]") == "Claims Management" and p3.is_visible("#carriedNote") and "2 approved sections" in p3.inner_text("#carriedNote"), "browser: earlier single-type work carried into Product, with its draft offered")
    with p3.expect_download() as d3: p3.click("#carriedDraftBtn")
    draft = open(d3.value.path()).read()
    ok(draft.find("Executive Summary") < draft.find("Old section") and "earlier draft (not validated)" in draft and "Intake Summary" not in draft, "earlier draft downloads in the earlier document order")
    ok(p3.evaluate("JSON.parse(localStorage.getItem('l3spec.state.v1')).intake.domainName") == "Claims Management", "the earlier saved work is left in place")
    p3.reload(); p3.wait_for_function("/Connected|Manual/.test((document.getElementById('connStatus') || {}).textContent || '')"); p3.wait_for_timeout(300)
    p3.click("#resetBtn"); p3.click("#resetBtn"); p3.reload(); p3.wait_for_function("/Connected|Manual/.test((document.getElementById('connStatus') || {}).textContent || '')"); p3.wait_for_timeout(300)
    ok(p3.input_value("input[name=domainName]") == "", "after Start over and a reload, the form shows no old values")
    st3 = p3.evaluate("JSON.parse(localStorage.getItem('l3spec.product.v1'))")
    ok(not (st3.get("intake") or {}).get("domainName") and not st3.get("carried") and p3.is_hidden("#carriedNote"), "after Start over, earlier work is not carried over again: " + str((st3.get("intake"), st3.get("carried"))))
    c3.close()

    ok(not errors, "no page errors: " + "; ".join(errors[:3]))
    b.close()
print("--", sum(res), "passed,", len(res) - sum(res), "failed")
sys.exit(0 if all(res) else 1)
