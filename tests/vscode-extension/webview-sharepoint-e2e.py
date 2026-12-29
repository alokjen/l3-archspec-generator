"""the workspace page inside VS Code with a SharePoint workspace.

Builds the webview HTML as the extension does (vscode-extension/webview-html.js, from vscode-extension/media; run `node build.js` in
vscode-extension/ first) and loads it in Chromium. A simulated host plays extension.js: it keeps the store, redraws the page on
"switchType", and answers the SharePoint requests ("ws") from a simulated SharePoint folder made from the sample
workspace, as vscode-extension/sharepoint.js would.

    python3 tests/webview-sharepoint-e2e.py
"""
import json, os, re, subprocess, sys, tempfile, base64
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
EXT = os.path.join(HERE, "..", "..", "vscode-extension")
OUT = tempfile.mkdtemp()
SP_URL = "https://harborpoint.sharepoint.com/sites/Architecture/Shared Documents/Claims Workspace"
ME = "priya.nair@harborpoint.example"

def html(store, page_type, sp=True):
    js = """
const fs = require("fs"), path = require("path");
const { buildWebviewHtml } = require(%r);
const media = %r;
const a = JSON.parse(process.argv[1]);
process.stdout.write(buildWebviewHtml({
  indexHtml: fs.readFileSync(path.join(media, "web", "index.html"), "utf8"),
  toUri: (rel) => "file://" + path.join(media, rel), cspSource: "file:", nonce: "n0nce",
  initialStore: a.store, initialType: a.type, label: "Connected via test host", sharepoint: a.sp }));
""" % (os.path.join(EXT, "webview-html.js"), os.path.join(EXT, "media"))
    out = subprocess.run(["node", "-e", js, json.dumps({"store": store, "type": page_type, "sp": sp})], capture_output=True, text=True, check=True).stdout
    p = os.path.join(OUT, "page.html"); open(p, "w").write(out); return "file://" + p

# ---- The simulated SharePoint folder (from the sample workspace) ----
sample = json.loads(open(os.path.join(EXT, "media", "web", "samples", "workspace", "sample-workspace.js")).read().split("window.WS_SAMPLE = ", 1)[1].rstrip(";\n"))
# The sample workspace ships with empty output/ folders; this test covers updating, so it adds the two v1.0 specs
# (tests/page/fixtures/sample-baselines.js) and sets the intake files to version 2.0.
sample["files"] += json.loads(open(os.path.join(HERE, "..", "page", "fixtures", "sample-baselines.js")).read().split("window.WS_SAMPLE_BASELINES = ", 1)[1].rstrip(";\n"))
for _f in sample["files"]:
    if _f["path"].endswith("intake.md"): _f["text"] = _f["text"].replace("- Version: 1.0", "- Version: 2.0")
SP = {}
for n, f in enumerate(sample["files"]):
    SP[f["path"]] = {"id": "F%d" % n, "data": base64.b64decode(f["base64"]) if "base64" in f else f["text"].encode(), "modified": f["modified"], "by": f["by"]}
hidden = set()          # files the next listing doesn't show yet (a colleague saving at the same moment)
signin_fails = [False]
reads = []
def meta():
    return {p: {"id": f["id"], "size": len(f["data"]), "modified": f["modified"], "by": f["by"]} for p, f in SP.items() if p not in hidden}
def ws_op(m):
    op = m["op"]
    if signin_fails[0]: return {"ok": False, "code": "signin", "message": "Signing in to Microsoft 365 didn't work: AADSTS65001 consent required. Ask IT ..."}
    if op == "open":
        if m["url"].rstrip("/") != SP_URL: return {"ok": False, "status": 404, "message": "The folder wasn't found (404)."}
        return {"ok": True, "result": {"name": "Claims Workspace", "url": SP_URL, "files": meta(), "user": ME}}
    if op == "list": return {"ok": True, "result": {"files": meta()}}
    if op == "read":
        p = next(p for p, f in SP.items() if f["id"] == m["fileId"]); reads.append(p)
        return {"ok": True, "result": {"data": base64.b64encode(SP[p]["data"]).decode()}}
    if op == "write":
        p = m["path"]
        if p in SP and not m["overwrite"]:
            hidden.discard(p); return {"ok": False, "code": "exists", "status": 409, "message": "A file with that name already exists."}
        SP[p] = {"id": "W%d" % len(SP), "data": m["data"].encode(), "modified": "2026-12-22T09:00:00Z", "by": "Priya Nair"}
        return {"ok": True, "result": {"id": SP[p]["id"], "modified": SP[p]["modified"], "by": "Priya Nair"}}

store, state = {}, {"switch": None}
PAGE_KEYS = ["l3spec.product.v1", "l3spec.domain.v1", "l3spec.lastType", "l3spec.ws.session", "l3spec.ws.only", "l3spec.ws.me", "l3spec.ws.ref"]
def host(raw):
    m = json.loads(raw)
    if m["type"] == "store" and m["key"] in PAGE_KEYS: store[m["key"]] = m["value"]
    if m["type"] == "switchType": state["switch"] = m["key"]
    if m["type"] == "ws":
        r = ws_op(m); r.update({"type": "wsDone", "id": m["id"]}); return json.dumps([r])
    return "[]"
HOST = """
window.acquireVsCodeApi = () => ({ postMessage: (m) => { window.hostFn(JSON.stringify(m)).then((r) => JSON.parse(r).forEach((x) => window.postMessage(x, "*"))); }, getState: () => null, setState: () => {} });
"""

res = []
def ok(c, m):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + m)

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("L3_CHROME") or None)
    pg = b.new_page(viewport={"width": 1300, "height": 900})
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.expose_function("hostFn", host)
    pg.add_init_script(HOST)
    def open_page(t):
        state["switch"] = None
        pg.goto(html(store, t)); pg.wait_for_function("/Connected|Manual/.test((document.getElementById('connStatus') || {}).textContent || '') && !!window.SPEC_WS"); pg.wait_for_timeout(500)
    def follow_switch():
        for _ in range(50):
            if state["switch"]: break
            pg.wait_for_timeout(100)
        t = state["switch"]; open_page(t); return t
    def spfile(p): return SP.get(p, {}).get("data", b"").decode("utf8", "replace")

    open_page("product")
    ok(pg.is_hidden("#wsBox"), "VS Code page: no workspace section in the form until a workspace is open")
    pg.evaluate("document.getElementById('typeChangeBtn').click()"); pg.click("#wsChooserBtn")
    ok(pg.is_visible("#wsUrl") and pg.evaluate("!!window.L3_HOST_WS"), "VS Code page: the SharePoint URL box is live (the extension provides SharePoint access)")
    pg.fill("#wsUrl", SP_URL + "/Nope"); pg.click("#wsUrlBtn"); pg.wait_for_timeout(500)
    ok("wasn't found (404)" in pg.inner_text("#wsBody"), "a wrong URL shows the extension's explanation")
    signin_fails[0] = True
    pg.fill("#wsUrl", SP_URL); pg.click("#wsUrlBtn"); pg.wait_for_timeout(500)
    ok("AADSTS65001" in pg.inner_text("#wsBody") and pg.is_visible("#wsSampleBtn"), "a refused sign-in is shown, and the sample and zip routes stay available")
    signin_fails[0] = False
    pg.click("#wsUrlBtn"); pg.wait_for_selector("table.ws-folders")
    box = pg.inner_text("#wsBody")
    ok("Claims Workspace" in box and "SharePoint · signed in as " + ME in box and "Refresh" in box and "Your name" not in box, "opens the SharePoint folder; shows who is signed in (no name box)")
    ok("Claims Management" in box and "Policy & Claims Operations" in box and "_shared/AppInfo.xlsx" in box, "lists the Domain and Product folders and the shared AppInfo")
    pg.wait_for_timeout(700)
    ok((store.get("l3spec.ws.ref") or {}).get("url") == SP_URL, "the workspace URL is kept in VS Code's storage")
    ok(not reads[:-2] or all(p.endswith("intake.md") for p in reads), "listing reads only the intake files (to know each folder's type)")

    # ---- Load the Domain folder: the page redraws on Domain and carries on ----
    pg.click("button[data-load='Policy & Claims Operations']")
    t = follow_switch()
    pg.wait_for_selector(".ws-loaded")
    notes = pg.inner_text(".ws-loaded")
    ok(t == "domain" and "Form filled from Policy & Claims Operations/input/intake.md" in notes and "74 applications" in notes and "Latest specification v1.0" in notes,
       "after the redraw the workspace reopens without asking and the Domain folder loads (form, AppInfo, latest spec)")
    ok("../_shared/AppInfo.xlsx" in reads and "Policy & Claims Operations/output/policy-claims-operations-domain-spec-v1.0.md" in reads, "AppInfo and the latest spec are read from SharePoint when loaded")
    ok(pg.input_value("[name=domainName]") == "Policy & Claims Operations" and pg.is_visible("#wsFrom-appinfo"), "Domain form filled; sections show the workspace's files")

    # ---- Save when finished ----
    pg.evaluate("""() => { const s = window.SPEC_APP.state(); s.started = true; s.phases.forEach((p, i) => { p.status = 'approved'; p.approved = p.approved || '## Section ' + i + '\\n\\nText.'; }); s.viewing = 'doc'; window.SPEC_APP.save(); window.SPEC_APP.render(); window.SPEC_WS.onFinished(); }""")
    pg.wait_for_timeout(1200)
    bar = pg.inner_text("#wsDocBar")
    ok("Saved to Policy & Claims Operations/output/ on SharePoint" in bar and "policy-claims-operations-domain-spec-v2.0.md" in bar, "finished: saved to SharePoint as v2.0")
    ok("| Version | 2.0 |" in spfile("Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.0.md") and "Policy & Claims Operations/output/source-material.md" in SP, "the spec (with 2.0 in Document Control) and source-material.md are in output/")

    # ---- A colleague saved v2.1 meanwhile ----
    SP["Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.1.md"] = {"id": "C1", "data": b"# colleague", "modified": "2026-12-22T10:00:00Z", "by": "Raj Mehta"}
    pg.click("#wsSaveBtn"); pg.wait_for_timeout(1200)
    bar = pg.inner_text("#wsDocBar")
    ok("Raj Mehta saved v2.1" in bar and "Save as v2.2" in bar, "saving again lists SharePoint first and warns about the colleague's v2.1")
    pg.click("#wsDocBar button:has-text('Save as v2.2')"); pg.wait_for_timeout(1200)
    ok("Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.2.md" in SP and spfile("Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.1.md") == "# colleague", "saved as v2.2; the colleague's v2.1 untouched")

    # ---- Both save the same version at the same moment: SharePoint refuses the second ----
    SP["Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.3.md"] = {"id": "C2", "data": b"# race", "modified": "2026-12-22T10:05:00Z", "by": "Raj Mehta"}
    hidden.add("Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.3.md")
    pg.evaluate("window.SPEC_APP.setField('version', '2.3')"); pg.click("#wsSaveBtn"); pg.wait_for_timeout(1500)
    bar = pg.inner_text("#wsDocBar")
    ok(spfile("Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.3.md") == "# race" and "Raj Mehta saved v2.3" in bar and "Save as v2.4" in bar, "a save refused because the name was just taken offers the next version; nothing overwritten")

    # ---- The Product folder: Domain context and documents from SharePoint ----
    pg.evaluate("window.SPEC_APP.state().viewing = 'intake'; window.SPEC_APP.render()")
    pg.wait_for_selector("#wsSwitch"); pg.click("#wsSwitch")
    pg.wait_for_selector("button[data-load='Claims Management']")
    pg.click("button[data-load='Claims Management']")
    t = follow_switch(); pg.wait_for_selector(".ws-loaded")
    notes = pg.inner_text(".ws-loaded")
    ok(t == "product" and "Domain context: Policy & Claims Operations specification v2.3" in notes, "Product: the Domain's latest spec on SharePoint (v2.3) is its context")
    ok("3 documents from input/ added" in notes and pg.evaluate("document.querySelectorAll('#srcDocList li').length") == 3 and sum(1 for p in reads if p.startswith("Claims Management/input/") and not p.endswith("intake.md")) == 3, "Product: its 3 documents are read from SharePoint into Source material")

    # ---- VS Code restarted: the workspace reopens without signing in again ----
    open_page("product"); pg.wait_for_selector("#wsSwitch")
    ok("signed in as " + ME in pg.inner_text("#wsBox") and "Claims Management" in pg.inner_text("#wsBox") and "saves to Claims Management/output/" in pg.inner_text("#wsBox"), "after a restart the SharePoint workspace reopens quietly, with the folder still loaded")
    ok("74 applications" in pg.inner_text("#wsFrom-appinfo"), "after a restart AppInfo is read again from SharePoint")
    pg.click("#wsClose"); pg.wait_for_timeout(800)
    ok(store.get("l3spec.ws.ref") is None and pg.is_hidden("#wsBox"), "Close workspace forgets the SharePoint URL")

    ok(not errors, "no page errors" + (": " + "; ".join(errors[:3]) if errors else ""))
    b.close()

print("-- %d passed, %d failed" % (sum(res), len(res) - sum(res)))
sys.exit(0 if all(res) else 1)
