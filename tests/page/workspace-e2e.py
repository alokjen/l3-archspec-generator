"""DEMO: browser test of shared workspaces, with a simulated model (the mock from domain-e2e.py).

Served from a local web server (the workspace is kept in IndexedDB across the reload when the type changes).

    python3 tests/page/workspace-e2e.py
"""
import os, re, sys, io, zipfile, threading, http.server, functools, socketserver, base64, json
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))

# The demo's sample ships with empty output/ folders; these tests cover update mode, so they add the two v1.0 specs
# (tests/page/fixtures/sample-baselines.js) to the sample as the page loads it, with the intake files at version 2.0.
BASELINES = open(os.path.join(ROOT, "tests/page/fixtures/sample-baselines.js")).read()
WITH_BASELINES = BASELINES + """
(() => { let v; Object.defineProperty(window, 'WS_SAMPLE', { configurable: true,
  get: () => v, set: (x) => { v = x; if (x && x.files && !x.files.some((f) => /\\/output\\//.test(f.path))) {
    x.files.push(...window.WS_SAMPLE_BASELINES);   // the update of v1.0, as the sample used to ship
    x.files.forEach((f) => { if (/intake\\.md$/.test(f.path) && f.text) f.text = f.text.replace('- Version: 1.0', '- Version: 2.0'); }); } } }); })();"""

NM = os.path.join(ROOT, "vscode-extension", "node_modules")
LIBS = {
    "marked.min.js": NM + "/marked/marked.min.js",
    "purify.min.js": NM + "/dompurify/dist/purify.min.js",
    "mermaid.min.js": NM + "/mermaid/dist/mermaid.min.js",
    "jszip.min.js": NM + "/jszip/dist/jszip.min.js",
}
src = open(os.path.join(ROOT, "tests/page/domain-e2e.py")).read()
MOCK = re.search(r'MOCK = r"""(.*?)"""', src, re.S).group(1)

class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(_Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:%d/index.html" % srv.server_address[1]

res = []
def ok(c, m):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + m)

def route(r):
    name = r.request.url.split("/")[-1]
    if name in LIBS and os.path.exists(LIBS[name]): r.fulfill(path=LIBS[name], content_type="application/javascript")
    else: r.abort()

def connected(pg, h=None):
    pg.wait_for_load_state()
    pg.wait_for_function("(!%s || location.hash === %s) && !!document.getElementById('connStatus') && document.getElementById('connStatus').textContent.includes('Connected') && !!window.SPEC_WS" % (json.dumps(h), json.dumps(h or "")))
    pg.wait_for_timeout(300)

def run_to_doc(pg):
    for _ in range(100):
        pg.wait_for_timeout(120)
        if pg.is_visible("#docView"): return True
        st = pg.evaluate("document.getElementById('phaseBadge').textContent")
        if st == "Ready for review" and pg.is_enabled("#approveBtn"): pg.click("#approveBtn")
    return pg.is_visible("#docView")

def ws_files(pg):
    return pg.evaluate("""async () => { const db = await new Promise((r) => { const q = indexedDB.open('l3spec-ws', 1); q.onsuccess = () => r(q.result); });
      const ws = await new Promise((r) => { const q = db.transaction('kv').objectStore('kv').get('ws'); q.onsuccess = () => r(q.result); });
      const out = {}; for (const [p, f] of Object.entries(ws.files)) out[p] = { by: f.by, text: /\\.md$/.test(p) ? await f.blob.text() : '' }; return out; }""")

def load(pg, folder):
    if pg.is_visible("#wsSwitch"): pg.click("#wsSwitch"); pg.wait_for_selector("table.ws-folders")
    pg.click("button[data-load='%s']" % folder)

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("L3_CHROME") or None)
    errors = []
    ctx = b.new_context(viewport={"width": 1300, "height": 900}, accept_downloads=True)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.route(re.compile(r"https://.*"), route)
    pg.add_init_script(MOCK); pg.add_init_script(WITH_BASELINES)

    # ---- Opening ----
    pg.goto(URL); connected(pg)
    ok(pg.is_visible("#typeChooser") and pg.is_visible("#wsChooserBtn"), "the chooser offers 'Open a workspace'")
    pg.click("#wsChooserBtn")
    ok(pg.is_hidden("#typeChooser") and pg.is_visible("#wsSampleBtn") and pg.is_hidden("#wsUrl") and pg.is_hidden("#wsFolderBtn"), "workspace box in a browser: sample workspace and zip (no SharePoint URL or folder: those are VS Code only)")
    ok(pg.evaluate("document.body.classList.contains('ws-only')") and pg.is_hidden("#intakeForm") and pg.is_hidden(".tracker") and pg.is_hidden("#sampleBar") and pg.is_hidden("#typeChangeBtn"),
       "workspace-only screen: no form, tracker or sample bar until a folder is loaded")
    ok(pg.inner_text("[data-t=appTitle]") == "Architecture Spec Generator" and "its type (Domain or Product) decides" in pg.inner_text(".topbar .sub"), "workspace-only screen: title doesn't name a type")
    pg.click("#wsBack")
    ok(pg.is_visible("#typeChooser") and not pg.evaluate("document.body.classList.contains('ws-only')"), "'Back to choosing a type' returns to the chooser")
    pg.click("#wsChooserBtn")
    pg.click("#wsSampleBtn"); pg.wait_for_selector("table.ws-folders")
    box = pg.inner_text("#wsBody")
    ok("Policy & Claims Operations" in box and "Claims Management" in box and "Domain" in box and "Product" in box, "sample workspace lists a Domain and a Product folder with their types")
    ok("_shared/AppInfo.xlsx (next to the workspace)" in box and "Raj Mehta" in box and "shared by every workspace" in box and "own _shared" not in box, "the shared AppInfo, next to the workspace, is shown once")
    ok(box.count("v1.0") >= 2 and "opens Domain" not in box and "opens Product" not in box, "latest saved specs v1.0; on the workspace-only screen the buttons just say Load")
    pg.reload(); connected(pg); pg.wait_for_selector("table.ws-folders")
    ok(pg.evaluate("document.body.classList.contains('ws-only')") and pg.is_hidden("#typeChooser"), "workspace-only screen survives a refresh")
    ok("its spec v1.0 is used as context" in box, "the Product row shows its Domain's spec as context")

    # ---- Load the Domain folder (switches type) ----
    load(pg, "Policy & Claims Operations"); connected(pg, "#domain")
    pg.wait_for_selector(".ws-loaded")
    ok(not pg.evaluate("document.body.classList.contains('ws-only')") and pg.is_visible("#intakeForm") and pg.is_visible(".tracker") and "Domain" in pg.inner_text("[data-t=appTitle]"), "loading a folder opens its type's form (Domain)")
    notes = pg.inner_text(".ws-loaded")
    ok("Form filled from Policy & Claims Operations/input/intake.md" in notes, "domain: form filled from intake.md")
    ok(pg.is_hidden("#importInfo") and pg.locator("button:visible", has_text="Start generation").count() == 2 and pg.is_visible("#wsStart"), "one Start generation shortcut, in the workspace summary (plus the form's own button)")
    ok("74 applications" in notes, "domain: AppInfo loaded from _shared (74 applications)")
    ok("Latest specification v1.0" in notes and "existing specification to update" in notes, "domain: latest spec v1.0 is the baseline")
    ok(pg.input_value("[name=domainName]") == "Policy & Claims Operations" and pg.input_value("[name=version]") == "2.0", "domain: name and version 2.0 from intake")
    ok(pg.evaluate("!!window.SPEC_APP.state().baseline && /v1.0/.test(window.SPEC_APP.state().baseline.name)"), "domain: baseline set from output/")
    ok(pg.evaluate("!window.SPEC_APP.state().baseline.otherType") and "looks like a" not in pg.inner_text("#intakeView"), "domain: the earlier 'L4 domain' spec is recognised as a Domain spec")
    ok(pg.is_visible("#wsFrom-appinfo") and pg.is_hidden("#appinfoInput") and "From the workspace: _shared/AppInfo.xlsx" in pg.inner_text("#wsFrom-appinfo") and "74 applications" in pg.inner_text("#wsFrom-appinfo"), "AppInfo section shows the workspace file instead of an upload box")
    ok(pg.is_visible("#wsFrom-spec") and pg.is_hidden("#baselineInput") and "output/policy-claims-operations-domain-spec-v1.0.md" in pg.inner_text("#wsFrom-spec") and pg.is_visible("#analyzeBtn") and pg.is_visible("#draftBtn"), "existing-spec section shows the workspace spec, with Analyze and Draft still there")
    ok("filled from Policy & Claims Operations/input/intake.md" in pg.inner_text("#modeBanner") and "From the existing specification" not in pg.inner_text("#intakeForm"), "banner and field hints say the form came from intake.md")
    ok(pg.is_visible("#wsFrom-intake") and pg.is_hidden("#intakeInput") and "input/intake.md" in pg.inner_text("#wsFrom-intake"), "Markdown-file section shows the workspace's intake.md")
    pg.click("#wsFrom-spec [data-alt]")
    ok(pg.is_visible("#baselineInput") and "numbered from the workspace's latest (v1.0)" in pg.inner_text("#wsFrom-spec"), "'Use a different file' brings the upload back, with the version warning")
    pg.reload(); connected(pg, "#domain"); pg.wait_for_timeout(800)
    ok("74 applications" in pg.inner_text("#wsFrom-appinfo") and pg.evaluate("!!window.SPEC_APP.appinfo()"), "after a refresh, AppInfo is reloaded from the open workspace")
    ok(pg.is_visible("#autoAnswerWrap"), "the sample workspace still counts as the unchanged sample (auto-answer offered)")
    pg.click("button[type=submit]")
    ok(run_to_doc(pg), "domain: runs to the specification")
    pg.wait_for_timeout(600)
    bar = pg.inner_text("#wsDocBar")
    ok("Saved to Policy & Claims Operations/output/" in bar and "policy-claims-operations-domain-spec-v2.0.md" in bar, "domain: saved automatically as v2.0 when Validation was approved")
    f = ws_files(pg)
    ok("Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.0.md" in f and "Policy & Claims Operations/output/source-material.md" in f, "domain: spec and source-material.md written to output/")
    ok("Policy & Claims Operations/output/policy-claims-operations-domain-changes-v2.0.md" in f and "| 1.0 | 2.0 |" in f["Policy & Claims Operations/output/policy-claims-operations-domain-changes-v2.0.md"]["text"] and "policy-claims-operations-domain-changes-v2.0.md" in bar,
       "domain: the full change log is saved next to the spec")
    # Inside VS Code a webview also gets VS Code's default styles (dark theme: near-black quote backgrounds). The
    # document must keep its own colours for its notes and inline code.
    pg.add_style_tag(content="blockquote { background: #222222; border-color: #616161; color: #cccccc; } code { color: #d7ba7d; background: #1e1e1e; }")
    pg.evaluate("""() => { const s = window.SPEC_APP.state(); s.phases[1].approved += '\\n\\nRetention: [OPEN-01: retention period — owner: Raj] (see `NFR-03`).'; window.SPEC_APP.render(); }""")
    pg.wait_for_timeout(400)
    q = pg.evaluate("() => { const e = document.querySelector('#docBody blockquote'), c = document.querySelector('#docBody p code'); return e && c ? [e.textContent, getComputedStyle(e).backgroundColor, getComputedStyle(e).color, getComputedStyle(c).backgroundColor, getComputedStyle(c).color] : null; }")
    ok(q and "Incomplete specification" in q[0] and q[1:] == ["rgb(255, 244, 232)", "rgb(29, 36, 51)", "rgb(238, 241, 246)", "rgb(29, 36, 51)"], "under VS Code's dark-theme defaults the spec's notes and inline code keep dark text on a light background")
    pg.evaluate("""() => { const s = window.SPEC_APP.state(); s.phases[1].approved = s.phases[1].approved.replace(/\\n\\nRetention: \\[OPEN-01[^\\n]*$/, ''); window.SPEC_APP.render(); }""")

    # ---- Load the Product folder: Domain context is the new v2.0 ----
    pg.evaluate("window.SPEC_APP.state().viewing = 'intake'; window.SPEC_APP.render()")
    pg.wait_for_selector("#wsSwitch")
    bartext = pg.inner_text("#wsBox")
    ok("Policy & Claims Operations" in bartext and "saves to Policy & Claims Operations/output/" in bartext and pg.is_hidden("table.ws-folders") and pg.is_hidden("#wsUrl"), "in the form the workspace is a one-line bar: folder, where it saves, no folder list")
    ok(pg.is_hidden("#wsStart") and "Workspace (optional)" not in pg.inner_text("#intakeView"), "no 'Workspace (optional)' section in the form; Start shortcut gone once started")
    pg.click("#wsSwitch")
    ok(pg.evaluate("document.body.classList.contains('ws-only')") and pg.is_hidden("#intakeForm"), "'Switch folder' opens the workspace screen")
    pg.wait_for_selector("button[data-load='Claims Management']")
    ok("its spec v2.0 is used as context" in pg.inner_text("#wsBody"), "the Product row now uses the Domain's v2.0")
    load(pg, "Claims Management"); connected(pg, "#product")
    pg.wait_for_selector(".ws-loaded")
    notes = pg.inner_text(".ws-loaded")
    ok("3 documents from input/ added to Source material" in notes, "product: 3 documents queued for Build source material")
    ok(pg.evaluate("document.querySelectorAll('#srcDocList li').length") == 3, "product: documents listed in Source material step 1")
    pg.wait_for_timeout(400)
    sm = pg.inner_text("#wsFrom-srcsum")
    ok("3 files from Claims Management/input/ (2 documents and an application list with 6 applications)" in sm and "1 needs attention" in sm and "Claims Data Mart" in sm and "no official ID" in sm, "Source material: one summary line, naming the application without an official ID")
    ok(pg.is_hidden("#srcInput") and pg.is_hidden("#srcAppsTbl") and pg.inner_text("#srcBuildBtn").strip() and pg.evaluate("document.getElementById('srcBuildBtn').closest('.step').querySelector('.stepn').textContent") == "1", "steps 1 and 2 are folded away; Build source material becomes step 1")
    pg.click("#wsSrcDetails"); pg.wait_for_timeout(200)
    ok(pg.is_visible("#srcDocList") and pg.is_visible("#srcAppsTbl") and "Hide details" in pg.inner_text("#wsFrom-srcsum"), "'Show details' opens the document list and the Applications table")
    ok("3 documents from Claims Management/input/" in pg.inner_text("#wsFrom-src1") and pg.is_hidden("#srcInput") and pg.is_visible("#srcDocList"), "Source material step 1: the workspace's documents are listed; the upload is behind 'Add another file'")
    ok("Applications from claims-applications.csv" in pg.inner_text("#wsFrom-src2") and pg.is_hidden("#srcPaste") and pg.is_visible("#srcAppsTbl"), "step 2: the application list comes from input/; the table stays, pasting is behind 'Paste rows'")
    ok("Not built yet for this folder" in pg.inner_text("#wsFrom-src3"), "step 3: says the source material isn't built yet for this folder")
    pg.click("#wsFrom-src1 [data-alt]"); pg.click("#wsFrom-src2 [data-alt]")
    ok(pg.is_visible("#srcInput") and pg.is_visible("#srcPaste") and "used for this specification only" in pg.inner_text("#wsFrom-src1"), "'Add another file' and 'Paste rows' bring the upload and paste back")
    ok("Domain context: Policy & Claims Operations specification v2.0" in notes, "product: Domain context is the Domain's latest spec (v2.0)")
    ok("74 applications" in notes, "product: the same shared AppInfo")
    ok(pg.evaluate("!window.SPEC_APP.state().baseline.otherType") and "looks like a" not in pg.inner_text("#intakeView"), "product: the earlier 'L3 domain' spec is recognised as a Product spec (no switch warning)")
    pg.click("button[type=submit]")
    pg.wait_for_timeout(800)
    p0 = pg.evaluate("window.__prompts.filter((p) => /Begin Phase 0/.test(p)).pop() || ''")
    ok('<domain_specification source="shared workspace" folder="Policy & Claims Operations"' in p0 and 'version="2.0"' in p0, "product: the Domain spec goes into the phase prompt")
    ok("shared workspace provides it" in p0, "product skill mentions the workspace's Domain context")
    dom = p0.split("<domain_specification source=", 1)[1].split("</domain_specification>", 1)[0] if "<domain_specification source=" in p0 else ""
    ok("## 2. Domain Principles" in dom and "## 4. Shared Capabilities and Platforms" in dom and "## 8. NFR Standards" in dom and "## 6. Domain Data Strategy" not in dom and "## 7. AI Strategy" not in dom and "```mermaid" not in dom,
       "the Domain context is the parts a Product inherits, without diagrams (no data or AI strategy)")
    ok(len(p0.encode("utf-8")) < 200 * 1024, "a Product phase request stays well under the hosted page's 256 KiB limit (%d KiB)" % (len(p0.encode("utf-8")) // 1024))
    # A very large Domain spec: the request gets the core parts, or none, instead of failing.
    pg.evaluate("window.SPEC_APP.state().domainContext.text = 'x'.repeat(170000)")
    pg.click("#phaseView button:has-text('Approve')") if False else None
    big = pg.evaluate("window.SPEC_TEST && window.SPEC_TEST.base ? window.SPEC_TEST.base(1) : ''")
    ok(not big or ("<domain_specification" in big and "Only the Domain's principles, shared platforms and NFR standards are included" in big and len(big) < 210000), "a very large Domain spec is cut down to its core parts so the request still fits")
    pg.evaluate("window.SPEC_APP.state().domainContext.core = 'y'.repeat(170000)")
    big = pg.evaluate("window.SPEC_TEST && window.SPEC_TEST.base ? window.SPEC_TEST.base(1) : ''")
    ok(not big or ("<domain_specification_note>" in big and "left out of this request" in big), "if even the core parts don't fit, the request says the Domain spec was left out")
    pg.evaluate("delete window.SPEC_APP.state().domainContext.core; window.SPEC_APP.state().domainContext.text = 'Domain context'")
    ok(run_to_doc(pg), "product: runs to the specification")
    pg.wait_for_timeout(600)
    ok("claims-management-spec-v2.0.md" in pg.inner_text("#wsDocBar"), "product: saved as v2.0")

    # ---- A colleague saves a newer version first ----
    pg.evaluate("window.SPEC_APP.state().viewing = 'intake'; window.SPEC_APP.render()")
    pg.wait_for_selector("#wsBox details.ws-loaded"); pg.click("#wsBox details.ws-loaded summary"); pg.click("#wsColleague"); pg.wait_for_timeout(300)
    ok("Claims Management/output/claims-management-spec-v2.1.md" in ws_files(pg), "simulated colleague saved v2.1 (from the bar's 'What was loaded' details)")
    pg.evaluate("window.SPEC_APP.state().viewing = 'doc'; window.SPEC_APP.render()")
    pg.wait_for_selector("#wsSaveBtn"); pg.click("#wsSaveBtn"); pg.wait_for_timeout(400)
    bar = pg.inner_text("#wsDocBar")
    ok("Priya Nair (simulated colleague) saved v2.1" in bar and "after you loaded" in bar and "Save as v2.2" in bar, "saving warns about the colleague's newer version and offers v2.2")
    pg.click("#wsDocBar button:has-text('Save as v2.2')"); pg.wait_for_timeout(500)
    f = ws_files(pg)
    v22 = f.get("Claims Management/output/claims-management-spec-v2.2.md", {}).get("text", "")
    ok("| Version | 2.2 |" in v22 and "Saved to Claims Management/output/" in pg.inner_text("#wsDocBar"), "saved as v2.2, with 2.2 in its Document Control; nothing overwritten")
    ok(f["Claims Management/output/claims-management-spec-v2.0.md"]["text"] != v22, "v2.0 kept as it was")

    # ---- Opening the folder again continues from the latest version ----
    pg.evaluate("window.SPEC_APP.state().viewing = 'intake'; window.SPEC_APP.render()")
    load(pg, "Claims Management"); pg.wait_for_selector("#wsConfirm")
    ok("replaces the Product work you have in this browser" in pg.inner_text("#wsBody"), "loading over work asks first")
    pg.click("#wsConfirm"); pg.wait_for_timeout(1200)
    notes = pg.inner_text(".ws-loaded")
    n22 = len(set(re.findall(r"\[OPEN-(\d+)", v22)))
    want = "2.3" if n22 else "3.0"
    ok("Latest specification v2.2" in notes and pg.input_value("[name=version]") == want and ("next major version" if not n22 else "next minor version") in notes, "next run: baseline v2.2, version %s proposed (v2.2 has %d open items)" % (want, n22))
    ok(pg.evaluate("[window.SPEC_WS.nextVersion('| Status | Draft — incomplete (2 open items) |', '1.0'), window.SPEC_WS.nextVersion('x [OPEN-03: owner] y', '2.1'), window.SPEC_WS.nextVersion('x [TBC: y]', '1.0'), window.SPEC_WS.nextVersion('| Status | Approved |', '2.1')]") == ["1.1", "2.2", "1.1", "3.0"], "version rule matches Analyze baseline: unfinished -> next minor, finished -> next major")
    ok("Source material from Claims Management/output/source-material.md" in notes, "next run: reviewed Source material reused from output/")
    pg.wait_for_timeout(400)
    ok("Up to date: the saved source material" in pg.inner_text("#wsFrom-src3") and not pg.is_visible("#wsRebuild"), "step 3: the saved source material is up to date with input/")
    pg.evaluate("window.SPEC_WS.test.touch('Claims Management/input/claims-target-state-and-decisions.md')")
    load(pg, "Claims Management"); pg.wait_for_selector("#wsConfirm"); pg.click("#wsConfirm"); pg.wait_for_timeout(1500)
    t3 = pg.inner_text("#wsFrom-src3")
    ok("1 document changed or was added since the saved source material was built" in t3 and "claims-target-state-and-decisions.md" in t3 and pg.is_visible("#wsRebuild"), "step 3: a document changed since the build is named, with Build again")

    # ---- A zip downloaded from SharePoint ----
    pg.click("#wsClose"); pg.wait_for_timeout(300)
    ok(pg.is_hidden("#wsBox") and not pg.evaluate("document.body.classList.contains('ws-only')"), "Close workspace in the form's bar: the bar goes, the form stays")
    pg.evaluate("document.getElementById('typeChangeBtn').click()"); pg.click("#wsChooserBtn"); pg.wait_for_selector("#wsSampleBtn")
    sample = json.loads(open(os.path.join(ROOT, "samples/workspace/sample-workspace.js")).read().split("window.WS_SAMPLE = ", 1)[1].rstrip(";\n"))
    # As the sample used to ship: with the two v1.0 specs, and intake files at version 2.0.
    sample["files"] += json.loads(BASELINES.split("window.WS_SAMPLE_BASELINES = ", 1)[1].rstrip(";\n"))
    for f in sample["files"]:
        if f["path"].endswith("intake.md"): f["text"] = f["text"].replace("- Version: 1.0", "- Version: 2.0")
    # The parent folder downloaded from SharePoint: _shared next to two workspaces.
    def make_zip(entries):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            for name, data in entries: z.writestr(name, data)
        zp = os.path.join(ROOT, "tests/page/.ws-test.zip"); open(zp, "wb").write(buf.getvalue()); return zp
    ent = []
    for fl in sample["files"]:
        data = base64.b64decode(fl["base64"]) if "base64" in fl else fl["text"].encode()
        if fl["path"].startswith("../_shared/"):
            ent.append(("Architecture/" + fl["path"][3:], data)); ent.append(("Architecture/Harbor Point Architecture Workspace/Claims Management/input/AppInfo copy.xlsx", data)); appinfo_bytes = data
        else: ent.append(("Architecture/Harbor Point Architecture Workspace/" + fl["path"], data))
    ent.append(("Architecture/Another Workspace/Billing/input/intake.md", b"Type: Product\n"))
    zp = make_zip(ent)
    pg.set_input_files("#wsZip", zp); pg.wait_for_selector("[data-zippick]")
    ok(pg.locator("[data-zippick]").count() == 2 and "2 workspaces" in pg.inner_text("#wsBody"), "zip of the parent folder: asks which workspace")
    pg.click("[data-zippick='Harbor Point Architecture Workspace']"); pg.wait_for_selector("table.ws-folders"); os.remove(zp)
    box = pg.inner_text("#wsBody")
    ok("Harbor Point Architecture Workspace" in box and "zip downloaded from SharePoint" in box and "Billing" not in box, "zip: the chosen workspace opens, the other one isn't listed")
    ok("_shared/AppInfo.xlsx (next to the workspace)" in box, "zip: the _shared folder next to the workspace is used")
    ok("1 AppInfo copy left out" in box, "zip: an AppInfo copy in input/ is flagged")
    load(pg, "Claims Management"); pg.wait_for_selector("#wsConfirm"); pg.click("#wsConfirm"); pg.wait_for_timeout(1200)
    notes = pg.inner_text(".ws-loaded")
    ok("Left out Claims Management/input/AppInfo copy.xlsx" in notes and "uses the shared copy in _shared/" in notes and "AppInfo from _shared/AppInfo.xlsx (next to the workspace)" in notes, "zip: the copy is left out, the shared AppInfo used")
    ok("Domain context: Policy & Claims Operations specification v1.0" in notes, "zip: Domain context from the zip's Domain folder")
    pg.click("button[type=submit]"); ok(run_to_doc(pg), "zip: runs to the specification"); pg.wait_for_timeout(600)
    bar = pg.inner_text("#wsDocBar")
    ok("Ready to upload to Claims Management/output/" in bar and pg.is_visible("#wsDocBar button:has-text('Download claims-management-spec-v2.0.md')"), "zip: saving gives files to upload back to SharePoint")
    with pg.expect_download() as dl:
        pg.click("#wsDocBar button:has-text('Download claims-management-spec-v2.0.md')")
    ok(dl.value.suggested_filename == "claims-management-spec-v2.0.md", "zip: the spec downloads with its version in the name")

    pg.evaluate("window.SPEC_APP.state().viewing = 'intake'; window.SPEC_APP.setBaseline('policy-domain-spec-v2.0.md', '# Policy & Claims Operations — Domain Architecture Specification\\n\\n## 1. Domain Overview\\n'); window.SPEC_APP.render()")
    pg.wait_for_timeout(300)
    ok("looks like a Domain Architecture Specification" in pg.inner_text("#intakeView"), "a current Domain spec loaded into Product is still flagged")
    pg.goto(URL.replace("index.html", "index.html#product")); connected(pg, "#product")
    pg.evaluate("document.getElementById('typeChangeBtn').click()"); pg.click("#wsChooserBtn"); pg.wait_for_selector("#wsClose")
    pg.click("#wsClose"); pg.wait_for_timeout(300)
    ok(pg.is_visible("#typeChooser") and not pg.evaluate("document.body.classList.contains('ws-only')"), "Close workspace on the workspace-only screen returns to the chooser")
    # The earlier layout: _shared inside the workspace. Used, with a note to move it up; with both, the inner one is ignored.
    pg.click("#wsChooserBtn"); pg.wait_for_selector("#wsSampleBtn")
    legacy = [(n.replace("Architecture/Harbor Point Architecture Workspace/", "Old Workspace/").replace("Architecture/_shared/", "Old Workspace/_shared/"), d) for n, d in ent if not n.startswith("Architecture/Another")]
    zp = make_zip(legacy); pg.set_input_files("#wsZip", zp); pg.wait_for_selector("table.ws-folders"); os.remove(zp)
    box = pg.inner_text("#wsBody")
    ok("AppInfo: _shared/AppInfo.xlsx" in box and "(next to the workspace)" not in box and "Move it up, next to the workspace" in box, "earlier layout: the workspace's own _shared is used, with a note to move it up")
    pg.click("#wsClose"); pg.click("#wsChooserBtn"); pg.wait_for_selector("#wsSampleBtn")
    zp = make_zip(legacy + [("_shared/AppInfo.xlsx", appinfo_bytes)]); pg.set_input_files("#wsZip", zp); pg.wait_for_selector("table.ws-folders"); os.remove(zp)
    box = pg.inner_text("#wsBody")
    ok("_shared/AppInfo.xlsx (next to the workspace)" in box and "It's ignored" in box, "both: the _shared next to the workspace wins and the inner one is flagged as ignored")
    pg.click("#wsClose"); pg.wait_for_timeout(300)
    # ---- Large phases stay within the 256 KiB request limit ----
    pg.evaluate("window.SPEC_TEST && window.SPEC_TEST.setLimit && window.SPEC_TEST.setLimit(240)")
    pg.goto(URL.replace("index.html", "index.html#product")); connected(pg, "#product")
    r = pg.evaluate("""() => {
      const s = window.SPEC_APP.state(), M = (n) => '```mermaid\\nflowchart LR\\n' + 'A -- "x" --> B\\n'.repeat(n) + '```';
      const table = (n) => '| App | Note |\\n|---|---|\\n' + '| APP01 | text |\\n'.repeat(n);
      s.intake.domainName = 'Claims Management'; s.started = true;
      for (let k = 0; k < 5; k++) { s.phases[k].status = 'approved'; s.phases[k].approved = '## ' + (k + 1) + '. Section\\n\\n' + table(300) + '\\n\\n' + M(9000); }
      const ph = s.phases[5]; ph.base = window.SPEC_TEST.base(5);
      ph.turns = [];
      for (let r = 0; r < 4; r++) { ph.turns.push({ role: 'assistant', content: 'STATUS: NEEDS_INPUT\\n===QUESTIONS===\\nQuestion ' + r + '\\n===SECTION===\\nDraft ' + r + ' ' + 'x'.repeat(30000) }); ph.turns.push({ role: 'user', content: 'Answer ' + r + ': retention is 7 years.' }); }
      const before = window.SPEC_TEST.bytes([{ content: ph.base }].concat(ph.turns));
      const f = window.SPEC_TEST.fit(5);
      const all = f.msgs.map((m) => m.content).join('\\n');
      return { before, after: window.SPEC_TEST.bytes(f.msgs), notes: f.notes, lastDraft: /Draft 3 /.test(all), oldDraft: /Draft 0 /.test(all), answers: [0, 1, 2, 3].every((k) => all.includes('Answer ' + k + ':') && all.includes('Question ' + k)), mermaid: /```mermaid/.test(f.msgs[0].content.split('<approved_sections>')[1]), tables: (f.msgs[0].content.match(/\\| APP01 \\| text \\|/g) || []).length };
    }""")
    ok(r["before"] > 256 * 1024 and r["after"] <= 240 * 1024, "an oversized Data Strategy request (%d KiB) is brought within the limit (%d KiB)" % (r["before"] // 1024, r["after"] // 1024))
    ok(r["lastDraft"] and not r["oldDraft"] and r["answers"], "earlier drafts are left out; the latest draft and every question and answer are kept")
    ok(not r["mermaid"] and r["tables"] == 1500 and "the remaining diagrams in the approved sections" in r["notes"], "when still too big, the remaining diagrams in approved sections go; their tables are kept in full")
    pg.evaluate("() => { const s = window.SPEC_APP.state(); s.phases[5].fitNotes = ['the remaining diagrams in the approved sections']; s.phases[5].status = 'review'; s.viewing = 5; window.SPEC_APP.render(); }")
    ok("To stay within the 256 KiB request limit, the last request left out the remaining diagrams" in pg.inner_text("#toolsNote"), "the phase says what the last request left out")
    big = pg.evaluate("""() => { const s = window.SPEC_APP.state(); s.phases[0].approved = '| a |\\n|---|\\n' + '| y |\\n'.repeat(60000); s.phases[5].base = window.SPEC_TEST.base(5); s.phases[5].turns = [];
      try { window.SPEC_TEST.fit(5); return 'fitted'; } catch (e) { return e.code + ' ' + e.message; } }""")
    ok(big.startswith("too_large") and "VS Code extension" in big and "Its largest parts: approved sections" in big, "a request that still can't fit stops with a clear message instead of the 256 KiB error")
    shipped = json.loads(open(os.path.join(ROOT, "samples/workspace/sample-workspace.js")).read().split("window.WS_SAMPLE = ", 1)[1].rstrip(";\n"))
    ok(not [f for f in shipped["files"] if "/output/" in f["path"]] and all("- Version: 1.0" in f["text"] for f in shipped["files"] if f["path"].endswith("intake.md")),
       "the demo's sample ships with empty output/ folders and version 1.0 intake files")
    # The sample as shipped: a folder starts a new spec.
    c9 = b.new_context(viewport={"width": 1300, "height": 900}); p9 = c9.new_page()
    p9.route(re.compile(r"https://.*"), route); p9.add_init_script(MOCK)
    p9.goto(URL); connected(p9)
    p9.click("#wsChooserBtn"); p9.click("#wsSampleBtn"); p9.wait_for_selector("button[data-load='Claims Management']")
    p9.click("button[data-load='Claims Management']"); p9.wait_for_selector(".ws-loaded"); p9.wait_for_timeout(400)
    st9 = p9.evaluate("() => { const s = window.SPEC_APP.state(); return { baseline: !!s.baseline, version: document.querySelector('#intakeForm [name=version]').value, domain: !!s.domainContext }; }")
    ok(not st9["baseline"] and st9["version"] == "1.0" and not st9["domain"], "as shipped, the sample's Product folder starts a new spec: no existing spec, version 1.0, no Domain spec yet: " + repr(st9))
    # A spec started outside a workspace: no bar in the form; "Save to a workspace…" in the document view.
    p9.click("#wsClose"); p9.wait_for_timeout(300)
    ok(p9.is_hidden("#wsBox") and p9.is_visible("#intakeForm"), "no workspace: the form has no workspace section or bar")
    p9.click("button[type=submit]"); ok(run_to_doc(p9), "started without a workspace: runs to the specification"); p9.wait_for_timeout(500)
    ok(p9.is_visible("#wsSaveToBtn") and "isn't in a workspace" in p9.inner_text("#wsDocBar"), "the document view offers 'Save to a workspace…'")
    p9.click("#wsSaveToBtn"); p9.wait_for_selector("#wsSampleBtn")
    ok(p9.evaluate("document.body.classList.contains('ws-only')") and "Open the workspace to save this Product specification to" in p9.inner_text("#wsBody") and p9.is_visible("#wsToForm"), "it opens the workspace screen in save mode, with Back to the specification")
    p9.click("#wsSampleBtn"); p9.wait_for_selector("button[data-saveto='Claims Management']")
    ok(p9.locator("button[data-saveto]").count() == 1 and "Domain folder" in p9.inner_text("table.ws-folders"), "only folders of this type offer 'Save here'")
    p9.click("button[data-saveto='Claims Management']"); p9.wait_for_timeout(800)
    f9 = ws_files(p9)
    ok("Claims Management/output/claims-management-spec-v1.0.md" in f9 and not p9.evaluate("document.body.classList.contains('ws-only')") and "Saved to Claims Management/output/" in p9.inner_text("#wsDocBar"), "'Save here' saves it to that folder's output/ and returns to the document")
    c9.close()
    ok(not errors, "no page errors" + (": " + "; ".join(errors[:3]) if errors else ""))
    b.close()

print("-- %d passed, %d failed" % (sum(res), len(res) - sum(res)))
sys.exit(0 if all(res) else 1)
