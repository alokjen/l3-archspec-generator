"""the workspace page inside VS Code with a workspace in a folder on this computer (for example a SharePoint
library synced by OneDrive). The webview HTML is built as the extension builds it; a simulated host keeps the
store, redraws on "switchType" and passes workspace requests to the real vscode-extension/folder.js (tests/vscode-extension/folder-host.js), on a
real folder made from the sample workspace.

    python3 tests/webview-folder-e2e.py
"""
import json, os, subprocess, sys, tempfile, base64, time
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
EXT = os.path.join(HERE, "..", "..", "vscode-extension")
OUT = tempfile.mkdtemp()
OD = os.path.join(OUT, "OneDrive - Harbor Point")
W = os.path.join(OD, "Claims Architecture Workspace")

def html(store, page_type):
    js = """
const fs = require("fs"), path = require("path");
const { buildWebviewHtml } = require(%r);
const media = %r;
const a = JSON.parse(process.argv[1]);
process.stdout.write(buildWebviewHtml({ indexHtml: fs.readFileSync(path.join(media, "web", "index.html"), "utf8"),
  toUri: (rel) => "file://" + path.join(media, rel), cspSource: "file:", nonce: "n0nce", initialStore: a.store, initialType: a.type, label: "Connected via test host" }));
""" % (os.path.join(EXT, "webview-html.js"), os.path.join(EXT, "media"))
    out = subprocess.run(["node", "-e", js, json.dumps({"store": store, "type": page_type})], capture_output=True, text=True, check=True).stdout
    p = os.path.join(OUT, "page.html"); open(p, "w").write(out); return "file://" + p

# The workspace folder, as OneDrive would sync it.
sample = json.loads(open(os.path.join(EXT, "media", "web", "samples", "workspace", "sample-workspace.js")).read().split("window.WS_SAMPLE = ", 1)[1].rstrip(";\n"))
# The sample workspace ships with empty output/ folders; this test covers updating, so it adds the two v1.0 specs
# (tests/page/fixtures/sample-baselines.js) and sets the intake files to version 2.0.
sample["files"] += json.loads(open(os.path.join(HERE, "..", "page", "fixtures", "sample-baselines.js")).read().split("window.WS_SAMPLE_BASELINES = ", 1)[1].rstrip(";\n"))
for _f in sample["files"]:
    if _f["path"].endswith("intake.md"): _f["text"] = _f["text"].replace("- Version: 1.0", "- Version: 2.0")
for f in sample["files"]:
    p = os.path.join(W, *f["path"].split("/")); os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, "wb").write(base64.b64decode(f["base64"]) if "base64" in f else f["text"].encode())
open(os.path.join(W, "Claims Management", "input", "~$claims target state.docx"), "w").write("lock")
def rd(rel): return open(os.path.join(W, *rel.split("/")), encoding="utf8").read()
def ex(rel): return os.path.exists(os.path.join(W, *rel.split("/")))

env = dict(os.environ, PICK_DIR=W, OneDriveCommercial=OD)
helper = subprocess.Popen(["node", os.path.join(HERE, "folder-host.js")], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, env=env)
def folder(m):
    helper.stdin.write(json.dumps(m) + "\n"); helper.stdin.flush(); return json.loads(helper.stdout.readline())

store, state = {}, {"switch": None}
PAGE_KEYS = ["l3spec.product.v1", "l3spec.domain.v1", "l3spec.lastType", "l3spec.ws.session", "l3spec.ws.only", "l3spec.ws.me", "l3spec.ws.ref"]
def host(raw):
    m = json.loads(raw)
    if m["type"] == "store" and m["key"] in PAGE_KEYS: store[m["key"]] = m["value"]
    if m["type"] == "switchType": state["switch"] = m["key"]
    if m["type"] == "ws":
        req = {k: v for k, v in m.items() if k not in ("type", "id")}
        r = folder(req); r.update({"type": "wsDone", "id": m["id"]}); return json.dumps([r])
    return "[]"
HOST = """window.acquireVsCodeApi = () => ({ postMessage: (m) => { window.hostFn(JSON.stringify(m)).then((r) => JSON.parse(r).forEach((x) => window.postMessage(x, "*"))); }, getState: () => null, setState: () => {} });"""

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
    def open_page(t, chosen=True):
        state["switch"] = None
        pg.goto(html(store, t if chosen else None)); pg.wait_for_function("/Connected|Manual/.test((document.getElementById('connStatus') || {}).textContent || '') && !!window.SPEC_WS"); pg.wait_for_timeout(500)
    def follow_switch():
        for _ in range(50):
            if state["switch"]: break
            pg.wait_for_timeout(100)
        t = state["switch"]; open_page(t); return t

    open_page("product", chosen=False)
    ok(pg.evaluate("!!window.SPEC_INTAKE && window.SPEC_INTAKE.stripExamples('_Example (removed before generation):_\\n\\n| a |\\n|---|\\n| x |\\n\\nkept') === 'kept'"), "the page's template-table code is in the VS Code build")
    ok(pg.is_visible("#typeChooser"), "the chooser opens")
    pg.click("#wsChooserBtn")
    ok(pg.is_visible("#wsFolderBtn") and "synced by OneDrive" in pg.inner_text("#wsBody"), "VS Code: 'Open a folder' is offered first, mentioning a OneDrive-synced folder")
    ok(pg.is_hidden("#wsUrl"), "with l3spec.sharepoint.enabled off (the default), there's no SharePoint URL box")
    pg.click("#wsFolderBtn"); pg.wait_for_selector("table.ws-folders")
    box = pg.inner_text("#wsBody")
    ok("Claims Architecture Workspace" in box and "folder synced with SharePoint by OneDrive" in box and "Refresh" in box, "opens the folder and says OneDrive keeps it in step with SharePoint")
    ok("Policy & Claims Operations" in box and "Claims Management" in box and "_shared/AppInfo.xlsx (next to the workspace)" in box, "lists the Domain and Product folders and the shared AppInfo next to the workspace")
    pg.wait_for_timeout(700)
    ok((store.get("l3spec.ws.ref") or {}).get("kind") == "folder" and store["l3spec.ws.ref"]["url"] == W, "the folder is remembered in VS Code's storage")

    pg.click("button[data-load='Policy & Claims Operations']")
    t = follow_switch(); pg.wait_for_selector(".ws-loaded")
    notes = pg.inner_text(".ws-loaded")
    ok(t == "domain" and "Form filled from Policy & Claims Operations/input/intake.md" in notes and "74 applications" in notes and "Latest specification v1.0" in notes, "after the switch the folder reopens by itself and the Domain folder loads")

    pg.evaluate("""() => { const s = window.SPEC_APP.state(); s.started = true; s.phases.forEach((p, i) => { p.status = 'approved'; p.approved = p.approved || '## Section ' + i + '\\n\\nText with [OPEN-01: retention period \u2014 owner: Raj].'; }); s.viewing = 'doc'; window.SPEC_APP.save(); window.SPEC_APP.render(); window.SPEC_WS.onFinished(); }""")
    pg.wait_for_timeout(1200)
    bar = pg.inner_text("#wsDocBar")
    ok("in the workspace folder (OneDrive uploads it to SharePoint)" in bar and "policy-claims-operations-domain-spec-v2.0.md" in bar, "finished: saved into the folder, and it says OneDrive uploads it")
    ok("| Version | 2.0 |" in rd("Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.0.md") and ex("Policy & Claims Operations/output/source-material.md"), "the spec and source-material.md are really in output/ on disk")

    # A colleague's save arrives through OneDrive while you work.
    open(os.path.join(W, "Policy & Claims Operations", "output", "policy-claims-operations-domain-spec-v2.1.md"), "w").write("# colleague")
    open(os.path.join(W, "Policy & Claims Operations", "output", "policy-claims-operations-domain-spec-v2.0-DESKTOP-4F3K2.md"), "w").write("# conflict copy")
    pg.click("#wsSaveBtn"); pg.wait_for_timeout(1200)
    bar = pg.inner_text("#wsDocBar")
    ok("saved v2.1" in bar and "Save as v2.2" in bar, "saving reads the folder again and warns about the colleague's v2.1")
    pg.click("#wsDocBar button:has-text('Save as v2.2')"); pg.wait_for_timeout(1200)
    ok(ex("Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.2.md") and rd("Policy & Claims Operations/output/policy-claims-operations-domain-spec-v2.1.md") == "# colleague", "saved as v2.2; the colleague's file untouched")

    pg.evaluate("window.SPEC_APP.state().viewing = 'intake'; window.SPEC_APP.render()")
    pg.wait_for_selector("#wsSwitch"); pg.click("#wsSwitch")
    pg.wait_for_selector("button[data-load='Claims Management']")
    ok("v2.2" in pg.inner_text("#wsBody") and "DESKTOP" not in pg.inner_text("#wsBody"), "OneDrive's conflict copy is ignored when finding the latest spec")
    pg.click("button[data-load='Claims Management']")
    t = follow_switch(); pg.wait_for_selector(".ws-loaded")
    notes = pg.inner_text(".ws-loaded")
    ok(t == "product" and "Domain context: Policy & Claims Operations specification v2.2" in notes, "Product: the Domain's latest spec in the folder (v2.2) is its context")
    ok("3 documents from input/ added" in notes and pg.evaluate("document.querySelectorAll('#srcDocList li').length") == 3, "Product: its 3 documents are read into Source material (Office lock file left out)")

    open_page("product"); pg.wait_for_selector("#wsSwitch")
    ok("Claims Management" in pg.inner_text("#wsBox") and "saves to Claims Management/output/" in pg.inner_text("#wsBox") and "74 applications" in pg.inner_text("#wsFrom-appinfo"), "after a restart the folder reopens, with the folder and AppInfo loaded")
    pg.click("#wsClose"); pg.wait_for_timeout(800)
    ok(store.get("l3spec.ws.ref") is None, "Close workspace forgets the folder")
    ok(os.path.isdir(W) and ex("../_shared/AppInfo.xlsx") and folder({"op": "sharedAsked"})["result"]["asked"] == 0, "nothing is deleted; the _shared folder next to the workspace was read without asking")
    ok(not errors, "no page errors" + (": " + "; ".join(errors[:3]) if errors else ""))
    b.close()
helper.kill()
print("-- %d passed, %d failed" % (sum(res), len(res) - sum(res)))
sys.exit(0 if all(res) else 1)
