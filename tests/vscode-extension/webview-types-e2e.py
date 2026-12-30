"""The page inside VS Code: Domain / Product chooser, per-type saved work and carrying over earlier work.

Builds the webview HTML exactly as the extension does (vscode-extension/webview-html.js, from media/web, so run
`node build.js` in vscode-extension first), loads it in Chromium with a simulated VS Code host that keeps the
store messages and redraws the page on "switchType", as extension.js does.

    python3 tests/vscode-extension/webview-types-e2e.py
"""
import json, os, re, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
EXT = os.path.join(ROOT, "vscode-extension")
if not os.path.exists(os.path.join(EXT, "media", "web", "js", "types.js")):
    sys.exit("Run node build.js in vscode-extension first.")
OUT = tempfile.mkdtemp()

def html(store, page_type):
    """The webview HTML for a saved store and type, built by the extension's own webview-html.js."""
    js = """
const fs = require("fs"), path = require("path");
const { buildWebviewHtml } = require(%r);
const media = %r;
const a = JSON.parse(process.argv[1]);
process.stdout.write(buildWebviewHtml({
  indexHtml: fs.readFileSync(path.join(media, "web", "index.html"), "utf8"),
  toUri: (rel) => "file://" + path.join(media, rel), cspSource: "file:", nonce: "n0nce",
  initialStore: a.store, initialType: a.type, label: "Connected via test host" }));
""" % (os.path.join(EXT, "webview-html.js"), os.path.join(EXT, "media"))
    out = subprocess.run(["node", "-e", js, json.dumps({"store": store, "type": page_type})], capture_output=True, text=True, check=True).stdout
    p = os.path.join(OUT, "page.html"); open(p, "w").write(out); return "file://" + p

# The simulated host: acquireVsCodeApi records messages; the test plays the extension's part.
HOST = """
window.__msgs = [];
window.acquireVsCodeApi = () => ({ postMessage: (m) => window.__msgs.push(JSON.parse(JSON.stringify(m))), getState: () => null, setState: () => {} });
"""
PAGE_KEYS = ["l3spec.product.v1", "l3spec.domain.v1", "l3spec.lastType", "l3spec.state.v1.carried"]

res = []
def ok(c, m):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + m)

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("L3_CHROME") or None)
    pg = b.new_page(viewport={"width": 1300, "height": 900})
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.add_init_script(HOST)
    store = {}
    def host_messages():
        """Apply the page's messages as extension.js does; return the requested type switch, if any."""
        sw = None
        for m in pg.evaluate("window.__msgs.splice(0)"):
            if m["type"] == "store" and m["key"] in PAGE_KEYS: store[m["key"]] = m["value"]
            if m["type"] == "switchType": sw = m["key"]
        return sw
    def open_page(t):
        pg.goto(html(store, t)); pg.wait_for_function("/Connected|Manual/.test((document.getElementById('connStatus') || {}).textContent || '')"); pg.wait_for_timeout(300)

    # Earlier work from the single-type form (as kept under l3spec.pageState), with an approved section.
    legacy = {"intake": {"domainName": "Claims Management", "parentL4": "Policy & Claims Operations", "scope": "In scope: claims.", "drivers": "D1. Faster claims."},
              "baseline": None, "src": None, "started": True, "current": 3,
              "phases": [{"status": "approved", "approved": "## Intake Summary"}, {"status": "approved", "approved": "## 2. Current State Business Capability Map\n\nOld content."}] + [{"status": "not_started", "approved": ""}] * 7}
    store["l3spec.state.v1"] = legacy

    open_page(None)
    ok(pg.is_visible("#typeChooser"), "VS Code: the page opens on the Domain / Product chooser")
    pg.click(".chooser-opt[data-type=product]")
    pg.wait_for_timeout(200)
    sw = host_messages()
    ok(sw == "product" and store.get("l3spec.lastType") == "product", "choosing Product asks the extension to redraw on Product, and saves the choice")
    open_page(sw)
    ok(pg.is_hidden("#typeChooser") and "Architecture Spec Generator: Product" in pg.inner_text("h1"), "redrawn on Product, no chooser")
    ok(pg.input_value("input[name=domainName]") == "Claims Management" and pg.input_value("input[name=parentL4]") == "Policy & Claims Operations" and pg.input_value("textarea[name=scope]") == "In scope: claims.", "earlier work carried over: the form")
    ok(pg.locator("#carriedNote").count() == 0, "carried over without a notice")
    pg.wait_for_timeout(500); host_messages()
    ok(store.get("l3spec.product.v1", {}).get("intake", {}).get("domainName") == "Claims Management" and store.get("l3spec.state.v1.carried") is True, "carried work saved under the Product key; the earlier copy is marked carried, not changed")
    ok(store["l3spec.state.v1"] == legacy, "the earlier saved work itself is untouched")

    # Switch to Domain: the product work is flushed before the redraw.
    pg.fill("textarea[name=drivers]", "D1. Faster claims.\nD2. Edited just before switching.")
    pg.dispatch_event("textarea[name=drivers]", "input"); pg.dispatch_event("textarea[name=drivers]", "change")
    pg.click("#typeChangeBtn")
    ok("In progress: Claims Management" in pg.inner_text(".chooser-opt[data-type=product]"), "chooser shows the product work in progress")
    pg.click(".chooser-opt[data-type=domain]"); pg.wait_for_timeout(200)
    sw = host_messages()
    ok(sw == "domain" and "Edited just before switching" in store["l3spec.product.v1"]["intake"].get("drivers", ""), "switching saves pending work before asking for the redraw")
    open_page(sw)
    ok("Architecture Spec Generator: Domain" in pg.inner_text("h1") and pg.is_hidden("#parentField") and pg.input_value("input[name=domainName]") == "", "redrawn on Domain: its own, empty form")
    ok(not store.get("l3spec.domain.v1", {}).get("carried"), "earlier work isn't carried into Domain")
    pg.click("#loadSampleBtn"); pg.wait_for_timeout(500); host_messages()
    ok(store.get("l3spec.domain.v1", {}).get("intake", {}).get("domainName") == "Policy & Claims Operations", "domain work saved under its own key")

    # Back to Product: its work is still there, and nothing is carried again.
    pg.click("#typeChangeBtn"); pg.click(".chooser-opt[data-type=product]"); pg.wait_for_timeout(200)
    open_page(host_messages())
    ok(pg.input_value("input[name=domainName]") == "Claims Management" and "Edited just before switching" in pg.input_value("textarea[name=drivers]") and pg.is_hidden("#carriedNote"), "back on Product: its work is kept, not carried over again")
    # The request limit comes from the extension (the model's input limit), not the hosted page's 256 KiB.
    open_page("product")
    lim = [m for m in pg.evaluate("window.__msgs") if m["type"] == "limits"]
    ok(len(lim) >= 1, "the page asks the extension for the request limit")
    pg.evaluate("(id) => window.postMessage({ type: 'limitsDone', id, images: true, maxRequestBytes: 552000, limitFrom: 'Claude Code, 200,000 tokens' }, '*')", lim[-1]["id"] if lim else 0)
    pg.wait_for_timeout(300)
    note = pg.text_content(".reply-attach .attach-limit") or ""
    ok("about 530 KiB (Claude Code, 200,000 tokens)" in note and "Keep attachments small." in note, "the Attach files note shows the model's limit: " + note[:120])
    ok(not errors, "no page errors: " + "; ".join(errors[:3]))
    b.close()
print("--", sum(res), "passed,", len(res) - sum(res), "failed")
sys.exit(0 if all(res) else 1)
