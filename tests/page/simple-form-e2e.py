"""The simpler form, for both types. One "Start with what you have" box, short hints with "More", three
Source material steps, auto-answer in the sample bar, and a closed "More options".

    python3 tests/page/simple-form-e2e.py            (screenshots go to /tmp/simple-form-*.png)
"""
import os, re, threading, http.server, functools, socketserver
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

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("L3_CHROME") or None)
    for kind in ("product", "domain"):
        ctx = b.new_context(viewport={"width": 1300, "height": 900}); pg = ctx.new_page()
        errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.route(re.compile(r"https://.*"), route); pg.add_init_script(MOCK)
        pg.goto(URL + "#" + kind); pg.wait_for_load_state(); pg.wait_for_timeout(800)
        if pg.is_visible("#typeChooser"): pg.click("[data-type='%s']" % kind); pg.wait_for_timeout(400)
        K = kind + ": "

        # Removed: the carried-over notice, the lookup box, the greyed-out chips.
        ok(pg.locator("#carriedNote, #appinfoTry, #appinfoQ, .later, .chip-off").count() == 0, K + "no carried-over notice, lookup box or greyed-out chips")
        # One upload box with three rows, in order.
        legends = [t.strip() for t in pg.locator("#intakeView legend").all_inner_texts()]
        ok("Start with what you have (all optional)" in legends and not any(l.startswith(("AppInfo spreadsheet", "Start from an existing", "Fill the form")) for l in legends), K + "one 'Start with what you have' box instead of three")
        ok(pg.locator("#startBox .upl > h3").all_inner_texts() == ["AppInfo spreadsheet", "Filled-in intake.md", "Existing specification"], K + "its rows: AppInfo, intake.md, existing specification (last, as its coverage panel grows)")
        ok(pg.is_visible("#appinfoInput") and pg.is_visible("#baselineInput") and pg.is_visible("#intakeInput") and pg.is_visible("#templateBtn"), K + "all three uploads and Download template are visible")
        ok(pg.is_hidden("#startBox .diag-how table"), K + "the diagram table is behind 'How diagrams are converted'")
        # Short hints: the rest is behind More.
        spec_hint = pg.locator("#uplSpec > p.hint")
        short = spec_hint.inner_text()
        ok(("existing %s specification" % kind) in short and "Analyze baseline" not in short, K + "existing-specification hint is one line: " + short[:90])
        spec_hint.locator(".more-btn").click()
        ok("Analyze baseline" in spec_hint.inner_text() and spec_hint.locator(".more-btn").inner_text() == "Less", K + "More shows the rest of the hint, and becomes Less")
        spec_hint.locator(".more-btn").click()
        ok("Analyze baseline" not in spec_hint.inner_text() and spec_hint.locator(".more-btn").inner_text() == "More", K + "Less hides it again")
        long_ = [t for t in pg.locator("#intakeView p.hint:visible, #intakeView label > .hint:visible").all_inner_texts() if len(t) >= 170]
        ok(not long_, K + "every visible hint is short " + str([t[:80] for t in long_]))
        # Source material: three steps, paste behind a link.
        ok(pg.locator(".src-area .step:visible .stepn").all_inner_texts() == ["1", "2", "3"], K + "Source material has three steps")
        ok(pg.is_hidden("#srcPaste") and pg.is_visible("#srcPasteLink"), K + "pasting is behind 'Paste application rows from Excel'")
        pg.click("#srcPasteLink"); ok(pg.is_visible("#srcPaste"), K + "the link opens the paste box")
        pg.fill("#srcPaste", "Application\tOwner\nClaimCenter\tJane"); pg.click("#srcPasteBtn"); pg.wait_for_timeout(300)
        ok(pg.is_visible("#srcAppsTbl") and "ClaimCenter" in pg.inner_text("#srcAppsTbl"), K + "pasted rows still reach the Applications table")
        # More options: closed on a fresh form.
        ok(not pg.evaluate("document.getElementById('moreOpts').open") and pg.is_hidden("input[name=version]") and pg.is_hidden("input[name=frameworks]"), K + "More options is closed on a fresh form")
        ok(pg.is_visible("#autoAnswerWrap") is False and pg.locator("#sampleBar #autoAnswerWrap").count() == 1, K + "auto-answer lives in the sample bar (hidden until the sample is loaded)")
        ok(pg.is_hidden("#parentField") == (kind == "domain"), K + ("Domain field hidden" if kind == "domain" else "Domain field shown"))
        pg.screenshot(path="/tmp/simple-form-%s-empty.png" % kind, full_page=True)
        # The sample: More options opens by itself; auto-answer shows in the sample bar.
        pg.click("#srcPasteLink")
        pg.click("#loadSampleBtn"); pg.click("#loadSampleBtn"); pg.wait_for_timeout(600)   # twice: the form has pasted rows
        ok(pg.evaluate("document.getElementById('moreOpts').open") and pg.is_visible("input[name=version]"), K + "loading the sample opens More options (it has document control values)")
        ok(pg.is_visible("#sampleBar #autoAnswerWrap"), K + "auto-answer shows in the sample bar for the unchanged sample")
        pg.screenshot(path="/tmp/simple-form-%s-sample.png" % kind, full_page=True)
        pg.click("#moreOpts > summary"); pg.wait_for_timeout(100)
        pg.evaluate("document.querySelector('input[name=author]').value = 'A. Architect'"); pg.click("#srcPasteLink"); pg.wait_for_timeout(300)
        ok(not pg.evaluate("document.getElementById('moreOpts').open"), K + "once closed by the architect, More options stays closed")
        ok(pg.evaluate("window.SPEC_APP.state().intake.author") == "A. Architect" or pg.input_value("input[name=author]") == "A. Architect", K + "a field inside a closed More options keeps its value")
        pg.click("#resetBtn"); pg.click("#resetBtn"); pg.wait_for_timeout(600)
        ok(not pg.evaluate("document.getElementById('moreOpts').open"), K + "Start over closes More options")
        pg.click("#loadSampleBtn"); pg.wait_for_timeout(600)
        ok(pg.evaluate("document.getElementById('moreOpts').open"), K + "after Start over, the sample opens More options again")
        ok(not errors, K + "no page errors: " + "; ".join(errors[:3]))
        ctx.close()
    b.close()

print("-- %d passed, %d failed" % (res.count(True), res.count(False)))
raise SystemExit(0 if all(res) else 1)
