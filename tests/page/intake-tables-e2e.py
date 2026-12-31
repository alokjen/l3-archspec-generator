"""DEMO: tables and examples in the intake templates, and the readiness check before Start generation.

    python3 tests/page/intake-tables-e2e.py
"""
import os, re, json, tempfile, threading, http.server, functools, socketserver, subprocess
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
NM = os.path.join(ROOT, "vscode-extension", "node_modules")
LIBS = {"marked.min.js": NM + "/marked/marked.min.js", "purify.min.js": NM + "/dompurify/dist/purify.min.js",
        "mermaid.min.js": NM + "/mermaid/dist/mermaid.min.js", "jszip.min.js": NM + "/jszip/dist/jszip.min.js"}
MOCK = re.search(r'MOCK = r"""(.*?)"""', open(os.path.join(ROOT, "tests/page/domain-e2e.py")).read(), re.S).group(1)

class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(_Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:%d/index.html" % srv.server_address[1]

res = []
def ok(c, m):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + m)
def route(r):
    n = r.request.url.split("/")[-1]
    if n in LIBS and os.path.exists(LIBS[n]): r.fulfill(path=LIBS[n], content_type="application/javascript")
    else: r.abort()

PT = open(os.path.join(ROOT, "templates/product-intake-template.md")).read()
DT = open(os.path.join(ROOT, "templates/domain-intake-template.md")).read()
# Every example value in the templates, so we can check none reaches the form or a request.
EXAMPLES = ["Sarah Patel", "Guidewire ClaimCenter v8", "GALA-1042", "Cloud-first", "Statutory claims reporting", "Wave 1",
            "Elena Ruiz", "IBM FileNet", "GALA-21102", "1.2 million", "RPO 15 minutes"]

# Templates: every table has an example above it; the generated scripts match the .md files.
ok(PT.count("_Example (removed before generation):_") == 15 and DT.count("_Example (removed before generation):_") == 12, "templates: an example above every table (and the principles list)")
for name, rx in [("intake-template.js", "L3_INTAKE_TEMPLATE"), ("domain-intake-template.js", "DOMAIN_INTAKE_TEMPLATE")]:
    js = open(os.path.join(ROOT, "js", name)).read()
    ok(json.loads(js.split(" = ", 1)[1].rstrip().rstrip(";")) == (PT if name.startswith("intake") else DT), "js/%s matches its template" % name)

tmp = tempfile.mkdtemp()
def filled(tpl, pairs):
    for a, b in pairs:
        assert a in tpl, a
        tpl = tpl.replace(a, b, 1)
    return tpl
APPS_EMPTY = "| Application | PRAs supported | Known issues |\n|---|---|---|\n|  |  |  |"
DISP_EMPTY = "| Application | Target PRAs | Target platform | Rationale | Dependencies / sequencing |\n|---|---|---|---|---|\n|  |  |  |  |  |"
product = filled(PT, [
    ("## Product name\n\n<!-- For example: Claims Management -->", "## Product name\n\nMotor Claims"),
    ("<!-- The Domain this Product belongs to, for example: Policy & Claims Operations -->", "Retail Insurance"),
    ("**In scope**\n- \n", "**In scope**\n- Motor claims from FNOL to settlement\n"),
    ("| D1 |  |  |  |\n| D2 |  |  |  |", "| D1 | Faster motor claims | 12 days → 7 days | End of 2027 |\n| D2 |  |  |  |"),
    (APPS_EMPTY, APPS_EMPTY.split("\n|  |")[0] + "\n| MotorClaims Core | Claim Handling | |\n| Photo Intake | | |"),
    ("| Application | Target PRAs | Target platform | Rationale | Dependencies / sequencing |\n|---|---|---|---|---|\n|  |  |  |  |  |",
     "| Application | Target PRAs | Target platform | Rationale | Dependencies / sequencing |\n|---|---|---|---|---|\n| Photo Intake | Damage Assessment | | | |"),
])
pp = os.path.join(tmp, "motor-claims-intake.md"); open(pp, "w").write(product)

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("L3_CHROME") or None)
    pg = b.new_page(viewport={"width": 1300, "height": 900})
    errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.route(re.compile(r"https://.*"), route); pg.add_init_script(MOCK)
    pg.goto(URL + "#product"); pg.wait_for_load_state(); pg.wait_for_timeout(800)
    if pg.is_visible("#typeChooser"): pg.click("[data-type='product']"); pg.wait_for_timeout(400)

    # A fresh form: no Source material yet, so no readiness box.
    ok(pg.is_hidden("#readyBox"), "empty form: no readiness box")
    pg.set_input_files("#intakeInput", pp); pg.wait_for_selector("#importInfo:not([hidden])"); pg.wait_for_timeout(600)
    vals = pg.evaluate("Object.fromEntries([...document.querySelectorAll('#intakeForm [name]')].map(e => [e.name, e.value]))")
    allv = "\n".join(vals.values())
    ok(vals.get("domainName") == "Motor Claims" and vals.get("parentL4") == "Retail Insurance", "the file fills the Product and Domain")
    ok(not any(e in allv for e in EXAMPLES), "no example value reaches the form")
    ok("Example (removed" not in allv and "<!--" not in allv, "no example markers or guidance comments in the form")
    ok("| D1 | Faster motor claims" in vals["drivers"] and "| D2 |" not in vals["drivers"], "drivers: the filled row is kept, the template's blank D2 row removed")
    ok("Out of scope" not in vals["scope"] and "Motor claims from FNOL" in vals["scope"], "scope: an empty Out of scope label is removed")
    src = vals["sources"]
    ok("MotorClaims Core" in src and "|  |  |  |" not in src and "## AI use cases" not in src, "source material: filled tables kept, blank rows and empty topics removed")

    # Readiness: per phase, blank columns and values outside the allowed list.
    pg.wait_for_selector("#readyBox:not([hidden])")
    rb = pg.inner_text("#readyBox")
    ok("Phase 3 · Applications" in rb and "PRAs supported is blank for Photo Intake" in rb and "Owner" not in rb.split("Phase 4")[0], "readiness: Applications need PRAs supported, by application; no attribute columns")
    ok("Phase 4 · Application dispositions" in rb and "Rationale is blank for Photo Intake" in rb and "TIME" not in rb.split("Phase 4 · Application dispositions")[1].split("Phase 5")[0], "readiness: dispositions need target PRAs and rationale, not TIME")
    ok("Not filled in:" in rb and "AI use cases (Phase 6)" in rb and "Product areas (PRAs) (Phase 1)" in rb, "readiness: empty topics listed with their phase")
    ok(rb.index("Phase 3 ·") < rb.index("Phase 4 ·"), "readiness: in phase order")

    # Fixing a gap in the box updates the check.
    box = pg.locator("textarea[name=sources]")
    box.fill(box.input_value().replace("| Photo Intake | Damage Assessment | | |", "| Photo Intake | Damage Assessment | | Works well |")); pg.wait_for_timeout(700)
    ok("Rationale is blank for Photo Intake" not in pg.inner_text("#readyBox"), "readiness updates as the architect types")

    # A blank GALA ID is not a gap: the use case isn't registered yet, and the spec says Not Registered.
    before_ai = box.input_value()
    box.fill(before_ai + "\n\n## AI use cases\n\n| Use case (what it does) | Host application | AI platform | GALA ID | Human oversight | Data used | Status |\n|---|---|---|---|---|---|---|\n"
             "| Triages photos of damage | Photo Intake | Azure OpenAI Service |  | Adjuster confirms every triage | Claim photos | Idea |\n"
             "| Drafts claim letters | MotorClaims Core | Azure OpenAI Service |  |  | Claim notes | Pilot |\n"); pg.wait_for_timeout(700)
    rb2 = pg.inner_text("#readyBox")
    ok("Phase 6 · AI use cases" in rb2 and "Human oversight is blank for Drafts claim letters" in rb2 and "GALA" not in rb2, "readiness: a blank GALA ID is not flagged (Not Registered); other blank AI columns still are")
    box.fill(before_ai); pg.wait_for_timeout(700)
    for t in ("product", "domain"):
        sk = pg.evaluate("(t) => (window.SPEC_SKILLS || {})[t] || ''", t)
        ok("where the architect gives none, write `Not Registered`" in sk and "not an open item, is not asked about, and is not flagged in Validation" in sk and "a use case marked Not Registered is never a validation finding" in sk, "%s skill: a missing GALA ID is written Not Registered, not asked about, left open or flagged in Validation" % t)

    # Examples pasted straight into the Source material box are dropped before generation.
    box.fill(box.input_value() + "\n\n## AI use cases\n\n_Example (removed before generation):_\n\n| Use case (what it does) | Host application | AI platform | GALA ID | Human oversight | Data used | Status |\n|---|---|---|---|---|---|---|\n| Scores each new claim for fraud risk at FNOL | FraudShield | Vendor model | GALA-1042 | SIU | Claim | Pilot |\n\n| Use case (what it does) | Host application | AI platform | GALA ID | Human oversight | Data used | Status |\n|---|---|---|---|---|---|---|\n|  |  |  |  |  |  |  |\n")
    pg.wait_for_timeout(500)
    pg.click("#intakeForm button[type=submit]")
    pg.wait_for_function("window.SPEC_APP.state().started", timeout=20000); pg.wait_for_timeout(1500)
    after = pg.input_value("textarea[name=sources]")
    sent = json.dumps(pg.evaluate("window.SPEC_TEST && window.SPEC_TEST.messages ? window.SPEC_TEST.messages(0) : []"))
    ok("GALA-1042" not in after and "## AI use cases" not in after, "examples pasted into the box are removed when generation starts")
    ok("GALA-1042" not in sent and "Sarah Patel" not in sent and "MotorClaims Core" in sent, "the Intake request has the architect's tables and no examples")
    ok(pg.is_hidden("#readyBox"), "the readiness box goes once generation has started")

    # Domain: the template's examples, blank tables and the readiness list.
    pg2 = b.new_page(viewport={"width": 1300, "height": 900}); pg2.route(re.compile(r"https://.*"), route); pg2.add_init_script(MOCK)
    pg2.goto(URL + "#domain"); pg2.wait_for_load_state(); pg2.wait_for_timeout(800)
    if pg2.is_visible("#typeChooser"): pg2.click("[data-type='domain']"); pg2.wait_for_timeout(400)
    domain = filled(DT, [("<!-- For example: Policy & Claims Operations -->", "Retail Insurance"),
        ("| Principle | Statement | Rationale | Implications for Products |\n|---|---|---|---|\n|  |  |  |  |",
         "| Principle | Statement | Rationale | Implications for Products |\n|---|---|---|---|\n| Buy before build | Prefer vendor products | Cost | |"),
        ("| Platform | Shared capability it provides | Products that use it | Owner | Hosting | TIME | Rationale |\n|---|---|---|---|---|---|---|\n|  |  |  |  |  |  |  |",
         "| Platform | Shared capability it provides | Products that use it | Owner | Hosting | TIME | Rationale |\n|---|---|---|---|---|---|---|\n| Print Hub | Printing | All | Ops | On premises | Retire | Replaced |")])
    dp = os.path.join(tmp, "domain-intake.md"); open(dp, "w").write(domain)
    pg2.set_input_files("#intakeInput", dp); pg2.wait_for_selector("#importInfo:not([hidden])"); pg2.wait_for_timeout(800)
    dsrc = pg2.input_value("textarea[name=sources]")
    ok(not any(e in dsrc for e in EXAMPLES) and "Buy before build" in dsrc and "## Domain context" not in dsrc, "domain: examples and the blank Domain context table removed")
    drb = pg2.inner_text("#readyBox")
    ok("Phase 2 · Domain principles: Implications for Products is blank for Buy before build" in drb and "“Retire” isn't a TIME value" in drb, "domain readiness: blank column and a wrong TIME value")
    ok("Domain context (Phase 1)" in drb and "NFR standards (Phase 8)" in drb, "domain readiness: empty topics")

    # A pasted document (not the template's headings) isn't checked.
    pg2.locator("textarea[name=sources]").fill("# Workshop notes\n\n## 2. Current platforms\n\n| a | b |\n|---|---|\n| x | |\n"); pg2.wait_for_timeout(700)
    ok(pg2.is_hidden("#readyBox"), "a pasted document without the template's headings isn't checked")

    # The samples are filled-in templates: complete, so nothing to flag.
    for t in ["domain", "product"]:
        p3 = b.new_page(viewport={"width": 1300, "height": 900}); p3.route(re.compile(r"https://.*"), route); p3.add_init_script(MOCK)
        p3.goto(URL + "#" + t); p3.wait_for_load_state(); p3.wait_for_timeout(800)
        if p3.is_visible("#typeChooser"): p3.click("[data-type='%s']" % t); p3.wait_for_timeout(400)
        p3.click("#loadSampleBtn"); p3.wait_for_timeout(800)
        v = p3.input_value("textarea[name=sources]"); d = p3.input_value("textarea[name=drivers]")
        first = "## Domain context" if t == "domain" else "## Domain context and principles"
        ok(v.startswith(first) and "| Driver | What needs to change |" in d and p3.is_hidden("#readyBox") and p3.evaluate("window.SPEC_TEST.ready().length") == 0,
           "%s sample: the template's tables, filled in, with nothing for the readiness check to flag" % t)
        p3.close()

    ok(not errors, "no page errors" + (": " + "; ".join(errors) if errors else ""))
    b.close()

print("-- %d passed, %d failed" % (sum(res), len(res) - sum(res)))
