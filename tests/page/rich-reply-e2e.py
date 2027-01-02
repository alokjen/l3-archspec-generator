"""The reply box (Your answers / Requested changes) is a small Word-like editor: numbering, bullets, indent and
outdent from the toolbar or the keyboard, lists pasted from Word kept, and the reply sent to Claude as Markdown.
Both types. Simulated model (the mock from domain-e2e.py).

    python3 tests/page/rich-reply-e2e.py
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
md = lambda pg: pg.evaluate("document.getElementById('replyText').value")

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("L3_CHROME") or None)
    for kind in ("product", "domain"):
        K = kind + ": "
        ctx = b.new_context(viewport={"width": 1300, "height": 900}); pg = ctx.new_page()
        errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.route(re.compile(r"https://.*"), route); pg.add_init_script(MOCK)
        pg.goto(URL + "#" + kind); pg.wait_for_load_state(); pg.wait_for_timeout(800)
        if pg.is_visible("#typeChooser"): pg.click("[data-type='%s']" % kind); pg.wait_for_timeout(400)
        pg.click("#loadSampleBtn"); pg.wait_for_timeout(600)
        if pg.is_checked("#autoAnswer") if pg.locator("#autoAnswer").count() else False: pg.uncheck("#autoAnswer")
        pg.click("button[type=submit]")
        pg.wait_for_selector("#replyBox:not([hidden])", timeout=20000); pg.wait_for_timeout(400)

        ok(pg.is_visible("#replyTools") and pg.locator("#replyTools button").count() == 6, K + "the reply box has the formatting toolbar")
        ok(pg.evaluate("document.getElementById('replyText').isContentEditable") and pg.get_attribute("#replyText", "data-placeholder"), K + "the reply box is an editor with its placeholder")
        # Keyboard: "1. " starts numbering, Tab nests, Shift+Tab goes back, "- " starts bullets.
        pg.click("#replyText")
        pg.keyboard.type("1. Seven years"); pg.keyboard.press("Enter"); pg.keyboard.press("Tab"); pg.keyboard.type("for claims")
        pg.keyboard.press("Enter"); pg.keyboard.press("Shift+Tab"); pg.keyboard.type("99.9%")
        ok(md(pg) == "1. Seven years\n   1. for claims\n2. 99.9%", K + "typing makes numbered items with a sub-item: " + repr(md(pg)))
        pg.evaluate("document.getElementById('replyText').value = ''")
        pg.click("#replyText"); pg.keyboard.type("- one"); pg.keyboard.press("Enter"); pg.keyboard.type("two")
        ok(md(pg) == "- one\n- two", K + "typing '- ' makes bullets")
        # Toolbar.
        pg.evaluate("document.getElementById('replyText').value = ''")
        pg.click("#replyText"); pg.keyboard.type("alpha")
        pg.click("#replyTools [data-cmd=insertOrderedList]"); pg.keyboard.press("Enter"); pg.keyboard.type("beta")
        pg.click("#replyTools [data-cmd=indent]")
        ok(md(pg) == "1. alpha\n   1. beta", K + "the toolbar's Numbering and Increase indent work: " + repr(md(pg)))
        # Paste from Word (HTML lists) keeps the structure; other text comes in plain.
        pg.evaluate("document.getElementById('replyText').value = ''"); pg.click("#replyText")
        pg.evaluate("""() => { const dt = new DataTransfer(); dt.setData('text/html', '<ol><li style="color:red">Use <b>APP07</b><ul><li>for claims</li></ul></li><li>Keep APP06</li></ol>'); dt.setData('text/plain', 'x');
          document.getElementById('replyText').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }""")
        ok(md(pg) == "1. Use **APP07**\n   - for claims\n2. Keep APP06", K + "a list pasted from Word keeps its structure (no styles): " + repr(md(pg)))
        ok("style" not in pg.inner_html("#replyText"), K + "pasted styles are dropped")
        # In VS Code, paste runs as the browser's paste command, and an editing command inside it is refused: simulated
        # here by refusing insertText / insertHTML. The pasted text and lists still go in.
        PASTE = """(d) => { const orig = document.execCommand; document.execCommand = function (c) { return (c === 'insertText' || c === 'insertHTML') ? false : orig.apply(document, arguments); };
          try { const dt = new DataTransfer(); for (const k in d) dt.setData(k, d[k]);
            document.getElementById('replyText').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }
          finally { document.execCommand = orig; } }"""
        pg.evaluate("document.getElementById('replyText').value = ''"); pg.click("#replyText"); pg.keyboard.type("Keep ")
        pg.evaluate(PASTE, {"text/plain": "APP06 until 2028\nthen retire it"})
        ok(md(pg) == "Keep APP06 until 2028\nthen retire it", K + "VS Code: plain text pasted from another file goes in, where the caret is: " + repr(md(pg)))
        pg.keyboard.type(".")
        ok(md(pg).endswith("retire it."), K + "VS Code: the caret ends after the pasted text")
        pg.evaluate("document.getElementById('replyText').value = ''"); pg.click("#replyText")
        pg.evaluate(PASTE, {"text/html": "<ol><li>Use APP07</li><li>Keep APP06</li></ol>", "text/plain": "x"})
        ok(md(pg) == "1. Use APP07\n2. Keep APP06", K + "VS Code: a pasted list keeps its structure: " + repr(md(pg)))
        pg.evaluate("document.getElementById('replyText').value = ''"); pg.click("#replyText")
        pg.evaluate(PASTE, {"text/html": "<div>Rich <b>text</b> only</div>"})
        ok(md(pg) == "Rich text only", K + "a clipboard with only formatted text comes in as plain text: " + repr(md(pg)))
        # Sending: the reply goes to Claude as Markdown, and the box is emptied.
        pg.evaluate("document.getElementById('replyText').value = ''"); pg.click("#replyText")
        pg.keyboard.type("1. Seven years"); pg.keyboard.press("Enter"); pg.keyboard.press("Tab"); pg.keyboard.type("for claims")
        pg.click("#sendReplyBtn"); pg.wait_for_timeout(1500)
        last = pg.evaluate("window.__prompts[window.__prompts.length - 1]")
        ok("1. Seven years\n   1. for claims" in last, K + "the reply is sent as a Markdown list")
        ok(md(pg) == "" and pg.evaluate("document.getElementById('replyText').innerHTML") == "", K + "the box is emptied after sending")
        # Setting .value (as the page does) shows the Markdown formatted.
        pg.evaluate("document.getElementById('replyText').value = '1. a\\n2. b'")
        ok(pg.locator("#replyText ol li").count() == 2, K + "setting the value shows it as a list")
        pg.evaluate("document.getElementById('replyText').value = ''")
        pg.screenshot(path="/tmp/rich-reply-%s.png" % kind, full_page=True)
        ok(not errors, K + "no page errors " + str(errors[:2]))
        ctx.close()
    b.close()
print("\n-- %d passed, %d failed" % (sum(res), len(res) - sum(res)))
