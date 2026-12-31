"""Application attributes from AppInfo: read with the App ID, used by the phases and by the readiness check.

    python3 tests/page/appinfo-attrs-e2e.py
"""
import os, re, json, threading, http.server, functools, socketserver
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
APPINFO = os.path.join(ROOT, "samples/workspace/AppInfo.xlsx")
res = []
def ok(c, m):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + m)
def route(r):
    n = r.request.url.split("/")[-1]
    if n in LIBS and os.path.exists(LIBS[n]): r.fulfill(path=LIBS[n], content_type="application/javascript")
    else: r.abort()

skill = open(os.path.join(ROOT, "skill/dist/product-architecture-spec/SKILL.md")).read()
ok("| TIME disposition | Data classification (source) | RPO | RTO | Champion app | Known issues." in skill, "skill: the inventory table has TIME disposition, RPO, RTO and Champion app")
ok(all(c in skill for c in ["`tech_mgr`", "`lifecycle`", "`software_type`", "`deploy_cur_src_bam` and `deploy_cur_mapped`", "`time_disposition`", "`data_classification`", "`TRPC(RPO)`", "`TRTC(RTO)`", "`champion`"]), "skill: every AppInfo column is named for its attribute")
ok("Application attributes come from the same source as the App ID" in skill and "use the source's value and list each difference" in skill and "use the architect's input if it gives one; otherwise ask" in skill, "skill: same source as the App ID; source wins, differences listed; blanks use the architect's input, else ask")
ok("probably not in the CMDB" in skill and "stop and ask the architect only for the ones it doesn't" in skill and "use the attributes the architect's input already gives" in skill and "this includes new target applications" in skill, "skill: an application not in Knowledge OS or AppInfo (new target ones too) pauses and asks for its attributes")
ok("first ask the architect to load their AppInfo spreadsheet" in skill and "Only if they say they can't, ask for every application's attributes" in skill, "skill: with neither source, Phase 3 asks to load AppInfo first")
ok("New target applications are not in Knowledge OS or AppInfo: take their attributes" in skill and "ask the architect only for those still missing" in skill, "skill: Phase 4 asks for new target applications' attributes")
ok("use it as the starting disposition without asking" in skill and "Invest (architect; AppInfo: Tolerate)" in skill, "skill: Phase 4 starts from the TIME disposition in Knowledge OS or AppInfo, and the architect may set a different target one (both shown)")
ok("The target-state disposition can differ from the application's current disposition in AppInfo or Knowledge OS" in skill and "Directly under the table, add this note" in skill, "skill: a note under the dispositions table says the target-state disposition can differ")
ok("unless the architect set a different target-state disposition, which then shows both (not a finding)" in skill, "skill: Validation accepts an architect's different target disposition")
ok("Application data classification: the same source as the App ID" in skill and "`data_classification` column" in skill, "skill: data classification standard follows the App ID's source")
tpl = open(os.path.join(ROOT, "templates/product-intake-template.md")).read()
ok("| Application | PRAs supported | Known issues |" in tpl and "| Champion app |" not in tpl and "probably not in the CMDB" in tpl, "template: Applications has no attribute columns, and says the phases ask for apps not in the CMDB")
ok("| Application | Target PRAs | Target platform | Rationale |" in tpl and "TIME disposition isn't entered here" in tpl, "template: dispositions have no TIME column; it comes from the source or Phase 4 asks")
ok("The intake does not carry TIME" in skill and "use the disposition the architect's input states if it does; otherwise propose one only as a proposal" in skill, "skill: Phase 4 proposes TIME for applications not in the CMDB and asks")

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("L3_CHROME") or None)
    pg = b.new_page(viewport={"width": 1300, "height": 900})
    errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.route(re.compile(r"https://.*"), route); pg.add_init_script(MOCK)
    pg.goto(URL + "#product"); pg.wait_for_load_state(); pg.wait_for_timeout(800)
    if pg.is_visible("#typeChooser"): pg.click("[data-type='product']"); pg.wait_for_timeout(400)

    # Readiness: Applications need only PRAs; no attribute columns are checked.
    rows = ("| Application | PRAs supported | Known issues |\n|---|---|---|\n"
            "| Guidewire ClaimCenter v8 | Claim Triage & Assignment | |\n| FNOL Call Centre Desktop | | |\n| Claims Data Mart | Claims Reporting | |\n\n"
            "## Application dispositions\n\n| Application | Target PRAs | Target platform | Rationale | Dependencies / sequencing |\n|---|---|---|---|---|\n"
            "| Guidewire ClaimCenter v8 | Claim Triage & Assignment | | Vendor support ends | |\n| Claims Data Mart | Claims Reporting | | | |\n")
    pg.locator("textarea[name=sources]").fill("## Applications\n\n" + rows); pg.wait_for_timeout(700)
    r0 = pg.evaluate("window.SPEC_TEST.ready()")
    apps = next((x["msg"] for x in r0 if x["topic"] == "Applications"), "")
    ok("PRAs supported is blank for FNOL Call Centre Desktop" in apps and "Owner" not in apps and "RPO" not in apps, "readiness: Applications only need PRAs supported; attributes aren't asked for in the intake")
    pg.locator("textarea[name=sources]").fill("## Integrations\n\n| From | To | What flows | Pattern | Frequency | State |\n|---|---|---|---|---|---|\n| Claims Portal | Guidewire ClaimCenter Cloud | FNOL | | Real time | Soon |\n"); pg.wait_for_timeout(700)
    integ = next((x["msg"] for x in pg.evaluate("window.SPEC_TEST.ready()") if x["topic"] == "Integrations"), "")
    ok("Pattern is blank for Claims Portal" in integ and "isn't a State value" in integ, "readiness still checks Integrations (blank Pattern, State outside Current / Target / Both)")
    pg.locator("textarea[name=sources]").fill("## Applications\n\n" + rows); pg.wait_for_timeout(700)
    disp = next((x["msg"] for x in r0 if x["topic"] == "Application dispositions"), "")
    ok("Rationale is blank for Claims Data Mart" in disp and "TIME" not in disp, "readiness: dispositions need target PRAs and rationale; TIME isn't asked for in the intake")

    # Load AppInfo: the panel lists the attribute columns.
    pg.set_input_files("#appinfoInput", APPINFO); pg.wait_for_selector("#appinfoInfo:not([hidden])"); pg.wait_for_timeout(800)
    ok(pg.is_hidden("#appinfoInfo .appinfo-cols") and "74" in pg.inner_text("#appinfoInfo .appinfo-top"), "AppInfo panel: one line, with the columns behind 'Columns used'")
    pg.click("#appinfoInfo .more-btn")
    panel = pg.inner_text("#appinfoInfo")
    ok("tech_mgr, lifecycle, software_type, deploy_cur_src_bam, deploy_cur_mapped, time_disposition, data_classification, TRPC(RPO), TRTC(RTO), champion" in panel, "AppInfo panel: lists the attribute columns read")

    look = lambda q: pg.evaluate("(q) => window.L3_APPINFO.lookup(q)", q)
    m = look("Guidewire ClaimCenter v8")["matches"][0]
    a = m.get("attributes") or {}
    ok(m["app_id"] == "CLM8" and a.get("owner") == "Raj Mehta, Claims IT Manager" and a.get("build_type") == "Vendor" and a.get("time_disposition") == "Migrate"
       and a.get("data_classification") == "Restricted" and a.get("rpo") == "1 hour" and a.get("rto") == "8 hours" and a.get("champion_app") == "No"
       and a.get("lifecycle_status", "").startswith("Standard vendor support ends"), "lookup: the App ID's row gives every attribute (owner from tech_mgr, TIME, RPO, RTO, champion…)")
    ok(a.get("platform_hosting") == "On premises, Oracle DB", "lookup: Platform / hosting joins deploy_cur_src_bam and deploy_cur_mapped with a comma")
    ok((look("DocGen Classic")["matches"][0].get("attributes") or {}).get("platform_hosting") == "On premises", "lookup: the same value in both deployment columns is shown once")
    ok((look("Smart Communications")["matches"][0].get("attributes") or {}).get("platform_hosting") == "SaaS", "lookup: one blank deployment column: only the other")
    ok((look("FNOL Call Centre Desktop")["matches"][0].get("attributes") or {}).get("owner") is None, "lookup: a blank tech_mgr is null (the architect's input is used, or asked)")
    dm = look("Claims Data Mart")["matches"][0]
    ok(dm["app_id"] is None and "attributes" not in dm, "lookup: no official ID, so AppInfo isn't the source: no attributes")
    # A .csv export with the attribute columns first (column 0) is read the same way.
    csvp = os.path.join(ROOT, "tests/page/.appinfo-attrs.csv")
    open(csvp, "w").write("tech_mgr,TRPC(RPO),distributed_id,mainframe_id,Dist (MF) ID,application_name,champion\nAda Lane,2 hours,D-1,CSV1,,CSV Test App,Yes\n")
    pg.set_input_files("#appinfoInput", csvp); pg.wait_for_timeout(800); os.remove(csvp)
    ca = (look("CSV Test App")["matches"][0].get("attributes") or {})
    # An AppInfo with the column name this page used before (TRTC(RPO)) is still read.
    open(csvp, "w").write("tech_mgr,TRTC(RPO),distributed_id,mainframe_id,Dist (MF) ID,application_name\nBo Old,3 hours,D-2,OLD1,,Old Header App\n")
    pg.set_input_files("#appinfoInput", csvp); pg.wait_for_timeout(800)
    oa = (look("Old Header App")["matches"][0].get("attributes") or {}); os.remove(csvp)
    ok(oa.get("rpo") == "3 hours", "the older column name TRTC(RPO) is still read as RPO")
    ok(ca.get("owner") == "Ada Lane" and ca.get("rpo") == "2 hours" and ca.get("champion_app") == "Yes" and ca.get("build_type") is None, "a .csv AppInfo gives the attributes too, including from its first column; a missing column is null")
    pg.set_input_files("#appinfoInput", APPINFO); pg.wait_for_timeout(800)
    tool = pg.evaluate("window.L3_APPINFO.tool().description")
    ok("tech_mgr" in tool and "RPO from TRPC(RPO)" in tool and "null means blank" in tool, "the lookup tool tells the model about the attributes")

    # The phases are told to take the attributes from the App ID's row.
    pg.locator("textarea[name=sources]").fill("")
    pg.click("#loadSampleBtn"); pg.wait_for_timeout(500)
    pg.set_input_files("#appinfoInput", APPINFO); pg.wait_for_timeout(800)
    pg.click("#intakeForm button[type=submit]"); pg.wait_for_function("window.SPEC_APP.state().started", timeout=20000); pg.wait_for_timeout(1500)
    sent = json.dumps(pg.evaluate("window.SPEC_TEST.messages(0)"))
    ok("take that application's attributes from the same row" in sent, "phase requests: with AppInfo loaded, take each application's attributes from the App ID's row")
    ok("NO APPINFO" not in json.dumps(pg.evaluate("window.SPEC_TEST.base(3)")), "phase 3 with AppInfo loaded: no ask-to-load rule")
    pg.evaluate("window.L3_APPINFO.clear()")
    b3 = json.dumps(pg.evaluate("window.SPEC_TEST.base(3)"))
    ok("NO APPINFO" in b3 and "ask the architect first (NEEDS_INPUT) to load AppInfo" in b3, "phase 3 without AppInfo: ask the architect to load it first")
    ok("NO APPINFO" not in json.dumps(pg.evaluate("window.SPEC_TEST.base(5)")), "the ask-to-load rule is only for Phases 3 and 4")

    # The sample: no attribute columns; Load sample data also loads the sample AppInfo; the owner's answers for
    # applications not in the CMDB go only to auto-answer.
    p2 = b.new_page(); p2.route(re.compile(r"https://.*"), route); p2.add_init_script(MOCK)
    p2.goto(URL + "#product"); p2.wait_for_timeout(800)
    if p2.is_visible("#typeChooser"): p2.click("[data-type='product']"); p2.wait_for_timeout(400)
    p2.click("#loadSampleBtn"); p2.wait_for_timeout(1200)
    src = p2.input_value("textarea[name=sources]")
    ok("| Application | Target PRAs | Target platform |" in src and "| Application | PRAs supported | Known issues |" in src and "Champion app" not in src and "Raj Mehta, Claims IT Manager | On premises" not in src, "sample: applications have no attribute columns")
    ok(p2.evaluate("window.L3_APPINFO.info() && window.L3_APPINFO.info().rows") and p2.is_visible("#appinfoInfo"), "Load sample data also loads the sample AppInfo")
    ok(p2.evaluate("window.SPEC_TEST.ready().length") == 0, "sample: with its AppInfo loaded, readiness flags nothing")
    p2.reload(); p2.wait_for_timeout(1500)
    ok(p2.evaluate("!!(window.L3_APPINFO.info() && window.L3_APPINFO.info().rows)"), "after a reload with the unchanged sample on the form, the sample AppInfo is loaded again (AppInfo is kept in memory only)")
    owner = p2.evaluate("window.L3_SAMPLE.ownerFacts") or ""
    ok("Claims Lakehouse" in owner and "15 minutes" in owner and "| Migrate (to the Claims Lakehouse) |" in owner and "Claims Lakehouse | Claims Reporting | None yet" in src and "Azure Databricks" not in src.split("## Integrations")[0].split("## Applications")[1],
       "sample: the owner's answers for applications not in the CMDB are kept for auto-answer, not put in the form")
    ok("<product_owner_knowledge>" in open(os.path.join(ROOT, "js/app.js")).read(), "auto-answer is given the owner's answers")
    # The sample workspace: intake.md has no attribute columns, and with its AppInfo nothing is flagged.
    p3 = b.new_page(viewport={"width": 1300, "height": 900}); p3.route(re.compile(r"https://.*"), route); p3.add_init_script(MOCK)
    p3.goto(URL + "#product"); p3.wait_for_timeout(800)
    if not p3.is_visible("#wsChooserBtn"): p3.evaluate("document.getElementById('typeChangeBtn').click()")
    p3.click("#wsChooserBtn"); p3.click("#wsSampleBtn"); p3.wait_for_selector("button[data-load='Claims Management']")
    p3.click("button[data-load='Claims Management']"); p3.wait_for_selector("#wsSwitch", timeout=20000); p3.wait_for_timeout(1500)
    s3 = p3.input_value("textarea[name=sources]")
    ok("| Application | PRAs supported | Known issues |" in s3 and "Champion app" not in s3, "workspace intake.md: applications have no attribute columns")
    ok(p3.evaluate("window.SPEC_TEST.ready().length") == 0 and p3.is_hidden("#readyBox"), "workspace: with its AppInfo loaded, the readiness check finds nothing missing")
    ok(not errors, "no page errors" + (": " + "; ".join(errors) if errors else ""))
    b.close()
print("-- %d passed, %d failed" % (sum(res), len(res) - sum(res)))
