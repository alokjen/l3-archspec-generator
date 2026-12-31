"""DEMO: attachments in the reply box, and C4 diagrams in the skills.

    python3 tests/page/attach-c4-e2e.py
"""
import os, re, json, tempfile, threading, http.server, functools, socketserver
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
def connected(pg):
    pg.wait_for_load_state()
    pg.wait_for_function("!!document.getElementById('connStatus') && document.getElementById('connStatus').textContent.includes('Connected') && !!window.SPEC_WS")
    pg.wait_for_timeout(300)

# The Source material extraction, answered by the simulated model.
EXTRACT = """(() => { const use = window.claude.use; window.__extract = [];
  window.claude.use = async (n) => { const f = await use(n); if (n !== 'sample') return f;
    const g = async (m, o) => { const all = typeof m === 'string' ? m : m.map((x) => x.content).join('\\n\\n');
      if (/^You are reading one document that an enterprise architect uploaded/.test(all)) { window.__extract.push(all); (window.__imgs = window.__imgs || []).push(((o && o.images) || []).map((x) => x.size + ':' + x.type));
        return { text: JSON.stringify({ items: [{ topic: 'integ', text: 'APP07 sends payments to Harbor Bank over SFTP nightly.', where: 'section 3' }, { topic: 'apps', text: 'APP09 Claims Analytics is retired in 2027.', where: 'table 2' }] }) }; }
      return f(m, o); };
    g.limits = async () => window.__noImages ? Object.assign({}, await f.limits(), { images: false }) : f.limits(); return g; }; })();"""

tmp = tempfile.mkdtemp()
small = os.path.join(tmp, "target-integrations.md"); open(small, "w").write("# Target integrations\n\nAPP07 calls PRD-01 for coverage checks over REST through PLT-01.\n")
large = os.path.join(tmp, "workshop-notes.txt"); open(large, "w").write("Workshop notes. " * 4000)
apps = os.path.join(tmp, "apps.csv"); open(apps, "w").write("Application,Owner,Platform,Lifecycle\nHarbor Claims Portal,Ana Ruiz,Azure,Supported\n")
png = os.path.join(tmp, "whiteboard.png"); open(png, "wb").write(b"\x89PNG\r\n\x1a\n0000")
# A real, detailed picture well over the size a request can carry (noise does not compress), and two long notes.
from PIL import Image
from PIL import ImageDraw
im = Image.linear_gradient("L").resize((3000, 2000)).convert("RGB")
noise = Image.frombytes("L", (3000, 2000), bytes(b % 24 for b in os.urandom(3000 * 2000))).convert("RGB")
im = Image.blend(im, noise, 0.35); d = ImageDraw.Draw(im)
for k in range(12): d.rectangle([100 + k * 230, 300 + (k % 3) * 400, 280 + k * 230, 520 + (k % 3) * 400], outline=(20, 40, 160), width=6)
photo = os.path.join(tmp, "whiteboard-photo.png"); im.save(photo)
noisy = os.path.join(tmp, "static.png"); Image.frombytes("RGB", (2400, 1800), os.urandom(2400 * 1800 * 3)).save(noisy)
shot = os.path.join(tmp, "integration-diagram.jpg"); Image.new("RGB", (900, 600), (240, 240, 255)).save(shot, quality=90)
long1 = os.path.join(tmp, "notes-1.txt"); open(long1, "w").write("Decision notes. " * 2400)
long2 = os.path.join(tmp, "notes-2.txt"); open(long2, "w").write("More notes here. " * 2300)

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("L3_CHROME") or None)
    pg = b.new_page(viewport={"width": 1300, "height": 900})
    errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.route(re.compile(r"https://.*"), route); pg.add_init_script(MOCK); pg.add_init_script(WITH_BASELINES); pg.add_init_script(EXTRACT)
    pg.goto(URL); connected(pg)
    pg.click("#wsChooserBtn"); pg.click("#wsSampleBtn"); pg.wait_for_selector("button[data-load='Claims Management']")
    pg.click("button[data-load='Claims Management']"); pg.wait_for_selector(".ws-loaded"); pg.wait_for_timeout(400)

    # ---- Attachments ----
    # Phase 1 is in review: the reply box reads "Requested changes (optional)".
    pg.evaluate("""() => { const A = window.SPEC_APP, s = A.state(); s.started = true;
      s.phases[0].status = 'approved'; s.phases[0].approved = '## Intake Summary\\n\\nConfirmed.';
      const ph = s.phases[1]; ph.base = ''; ph.status = 'review'; ph.turns = [{ role: 'assistant', content: 'STATUS: READY_FOR_REVIEW\\n===SECTION===\\n## 2. Current State Product Area (PRA) Map\\n\\nDraft.' }];
      ph.parsed = { status: 'READY_FOR_REVIEW', questions: '', section: '## 2. Current State Product Area (PRA) Map\\n\\nDraft.' };
      s.viewing = 1; A.save(); A.render(); }""")
    ok(pg.is_visible("#replyAttachBtn") and pg.inner_text("#replyLabel") == "Requested changes (optional)", "the Requested changes box has Attach files")
    ok("saved to the workspace folder's input/" in pg.inner_text(".reply-attach"), "in a workspace, it says the file is also saved to input/")
    pg.set_input_files("#replyFiles", [small, large, apps])
    ok(pg.locator("#replyFileList li").count() == 3, "attached files are listed")
    pg.set_input_files("#replyFiles", [png])
    pg.locator("#replyFileList li").nth(3).locator("button").click()
    ok(pg.locator("#replyFileList li").count() == 3 and "whiteboard.png" not in pg.inner_text("#replyFileList"), "a file can be removed before sending")
    pg.evaluate("window.__prompts.length = 0")
    pg.click("#sendReplyBtn")
    pg.wait_for_function("() => window.SPEC_APP.state().phases[1].turns.length >= 3 && !window.SPEC_APP.busy()", timeout=20000)
    st = pg.evaluate("""() => { const s = window.SPEC_APP.state(), ph = s.phases[1]; return { src: s.intake.sources, field: document.querySelector('#intakeForm [name=sources]').value,
      reply: ph.turns[1].content, files: Object.keys(window.SPEC_APP.state().workspace ? {} : {}) }; }""")
    src = st["src"]
    ok("## Added by the architect" in src and "### From target-integrations.md (attached while reviewing Current State Product Area (PRA) Map" in src and "APP07 calls PRD-01 for coverage checks" in src and "; as written)" in src,
       "a small document is added to Source material as written, under 'Added by the architect', naming the file and the phase")
    ok("### From workshop-notes.txt" in src and "what it states, extracted)" in src and "- [Integrations] APP07 sends payments to Harbor Bank over SFTP nightly. (section 3)" in src and "Workshop notes. Workshop notes." not in src,
       "a large document goes through the Source material extraction; only what it states is added")
    ok(pg.evaluate("window.__extract.length") >= 1 and "workshop-notes.txt" in pg.evaluate("window.__extract[0]"), "the extraction is the same one Build source material uses")
    ok("### From apps.csv" in src and "| Harbor Claims Portal |  | Ana Ruiz | Azure | Supported |" in src, "an application list is added as a table")
    ok(st["field"].strip() == src.strip(), "the Source material field shows the additions")
    ok(st["reply"].startswith("Make the changes the attached files call for.") and "[Attached: target-integrations.md, workshop-notes.txt, apps.csv." in st["reply"] and "work out the requested changes from it" in st["reply"],
       "with no typed note, the reply asks for the changes the files call for, and names them")
    p1 = pg.evaluate("window.__prompts.filter((p) => p.includes('Begin Phase 1')).pop() || ''")
    ok("APP07 calls PRD-01 for coverage checks" in p1 and "[Attached: target-integrations.md" in p1, "the next request carries the attachment in Source material and the reply naming it")
    inputs = pg.evaluate("() => window.SPEC_WS.test.files().filter((p) => p.startsWith('Claims Management/input/'))")
    ok(all(("Claims Management/input/" + n) in inputs for n in ("target-integrations.md", "workshop-notes.txt", "apps.csv")), "the files are saved to the workspace folder's input/: " + repr(inputs))
    ok("saved to input/ as target-integrations.md" in pg.inner_text("#replyAttachMsg"), "the page says where the files were saved")
    # Typed text plus an attachment, and an unreadable file.
    pg.evaluate("""() => { const s = window.SPEC_APP.state(), ph = s.phases[1]; ph.status = 'review'; window.SPEC_APP.render(); }""")
    pg.fill("#replyText", "Use the attached for the integrations.")
    pg.set_input_files("#replyFiles", [small])
    pg.click("#sendReplyBtn")
    pg.wait_for_function("() => !window.SPEC_APP.busy() && window.SPEC_APP.state().phases[1].turns.filter((t) => t.role === 'user').length >= 2", timeout=20000)
    r2 = pg.evaluate("() => { const t = window.SPEC_APP.state().phases[1].turns.filter((t) => t.role === 'user'); return t[t.length - 1].content; }")
    ok(r2.startswith("Use the attached for the integrations.") and "[Attached: target-integrations.md." in r2, "a typed note goes first, then the attachment note")
    inputs = pg.evaluate("() => window.SPEC_WS.test.files().filter((p) => p.startsWith('Claims Management/input/target-integrations'))")
    ok(len(inputs) == 2 and any(re.search(r"target-integrations \(\d{4}-\d{2}-\d{2}\)\.md$", p) for p in inputs), "a name already in input/ is never overwritten: the date is added: " + repr(inputs))
    pg.evaluate("""() => { const s = window.SPEC_APP.state(), ph = s.phases[1]; ph.status = 'review'; window.SPEC_APP.render(); }""")
    n_turns = pg.evaluate("window.SPEC_APP.state().phases[1].turns.length")
    pg.set_input_files("#replyFiles", [png]); pg.click("#sendReplyBtn"); pg.wait_for_timeout(600)
    ok(pg.is_visible("#replyError") and "can't be read" in pg.inner_text("#replyError") and pg.evaluate("window.SPEC_APP.state().phases[1].turns.length") == n_turns, "an unreadable file stops the reply with a clear message; nothing is sent")
    pg.locator("#replyFileList li button").first.click()
    # Pictures: PNG and JPEG are read like a document's pictures, scaled down to fit; the box says to keep files small.
    ok(".png" in pg.get_attribute("#replyFiles", "accept") and ".jpg" in pg.get_attribute("#replyFiles", "accept") and "picture (PNG or JPEG)" in pg.inner_text(".reply-attach"), "Attach files takes PNG and JPEG pictures")
    ok("Keep attachments small." in pg.inner_text(".reply-attach") and "about 240 KiB" in pg.inner_text(".reply-attach") and "stops generation" in pg.inner_text(".reply-attach"), "the box warns that a request over about 240 KiB stops generation")
    pg.evaluate("window.__imgs = []; window.__extract.length = 0")
    pg.evaluate("""() => { const s = window.SPEC_APP.state(), ph = s.phases[1]; ph.status = 'review'; window.SPEC_APP.render(); }""")
    ok(os.path.getsize(photo) > 1024 * 1024, "test photo is %d KiB" % (os.path.getsize(photo) // 1024))
    pg.set_input_files("#replyFiles", [photo, shot]); pg.click("#sendReplyBtn")
    pg.wait_for_function("() => !window.SPEC_APP.busy() && /whiteboard-photo/.test(window.SPEC_APP.state().phases[1].turns.filter((t) => t.role === 'user').pop().content)", timeout=30000)
    imgs = pg.evaluate("window.__imgs")
    sizes = [int(x.split(":")[0]) for call in imgs for x in call]
    ok(len(imgs) == 2 and all(len(c) == 1 for c in imgs) and all(n <= 150 * 1024 for n in sizes), "each picture goes to the extraction, at most 150 KiB: " + repr(imgs))
    ok(any(x.endswith("image/jpeg") for c in imgs for x in c), "a large picture is re-encoded as JPEG to fit")
    src = pg.evaluate("window.SPEC_APP.state().intake.sources")
    ok("### From whiteboard-photo.png" in src and "what the picture shows, extracted)" in src and "### From integration-diagram.jpg" in src, "what a picture shows is added to Source material")
    ok("whiteboard-photo.png" in pg.evaluate("window.__extract[0]") and "[IMAGE IMG-1 whiteboard-photo.png]" in pg.evaluate("window.__extract[0]"), "the extraction names the picture")
    pg.evaluate("""() => { const s = window.SPEC_APP.state(), ph = s.phases[1]; ph.status = 'review'; window.SPEC_APP.render(); }""")
    pg.set_input_files("#replyFiles", [noisy]); pg.click("#sendReplyBtn"); pg.wait_for_timeout(3000)
    ok(pg.is_visible("#replyError") and "too detailed to send even after scaling it down" in pg.inner_text("#replyError"), "a picture that can't be made small enough is refused, with what to do")
    pg.locator("#replyFileList li button").first.click()
    # Too much text for one reply: stopped before anything is added or saved.
    pg.evaluate("""() => { const s = window.SPEC_APP.state(), ph = s.phases[1]; ph.status = 'review'; window.SPEC_APP.render(); }""")
    n_turns = pg.evaluate("window.SPEC_APP.state().phases[1].turns.length"); before = pg.evaluate("window.SPEC_APP.state().intake.sources")
    n_in = pg.evaluate("() => window.SPEC_WS.test.files().filter((p) => p.startsWith('Claims Management/input/')).length")
    pg.set_input_files("#replyFiles", [long1, long2]); pg.click("#sendReplyBtn"); pg.wait_for_timeout(800)
    e = pg.inner_text("#replyError")
    ok(pg.is_visible("#replyError") and "more than one reply can carry" in e and "Nothing was added" in e and "Build source material" in e, "too much attached text stops the reply with a clear message: " + e[:120])
    ok(pg.evaluate("window.SPEC_APP.state().phases[1].turns.length") == n_turns and pg.evaluate("window.SPEC_APP.state().intake.sources") == before
       and pg.evaluate("() => window.SPEC_WS.test.files().filter((p) => p.startsWith('Claims Management/input/')).length") == n_in, "nothing was sent, added to Source material or saved to input/")
    pg.locator("#replyFileList li button").first.click(); pg.locator("#replyFileList li button").first.click()
    # Without image support (copy/paste mode, or a connection that can't send pictures): a clear message.
    pg.evaluate("window.__noImages = true")
    pg.set_input_files("#replyFiles", [shot]); pg.click("#sendReplyBtn"); pg.wait_for_timeout(600)
    ok(pg.is_visible("#replyError") and "can't send pictures" in pg.inner_text("#replyError") and "Describe what it shows" in pg.inner_text("#replyError"), "no image support: says so and asks for a description")
    pg.evaluate("window.__noImages = false"); pg.locator("#replyFileList li button").first.click()
    # Answers box: same control.
    pg.evaluate("""() => { const s = window.SPEC_APP.state(), ph = s.phases[1]; ph.status = 'needs_input'; ph.parsed = { status: 'NEEDS_INPUT', questions: '1. Who owns PRA-01?', section: '' }; window.SPEC_APP.render(); }""")
    ok(pg.inner_text("#replyLabel") == "Your answers" and pg.is_visible("#replyAttachBtn"), "the Your answers box has Attach files too")
    pg.set_input_files("#replyFiles", [apps]); pg.click("#sendReplyBtn")
    pg.wait_for_function("() => !window.SPEC_APP.busy() && /take the answers from it/.test(window.SPEC_APP.state().phases[1].turns.filter((t) => t.role === 'user').pop().content)", timeout=20000)
    ok(pg.evaluate("window.SPEC_APP.state().phases[1].turns.filter((t) => t.role === 'user').pop().content").startswith("The answers are in the attached files."), "answers can come from an attachment alone")

    # ---- C4 diagrams ----
    sk = pg.evaluate("() => { const T = window.SPEC_TEST, o = {}; for (let i = 0; i <= 9; i++) o[i] = T.skillFor(i); o.full = T.skill(); return o; }")
    ok("title: \"Container: PRD-03" in sk["4"] and "<!-- C4 -->" not in sk["4"] and "## Diagram conventions" in sk["4"], "product Phase 4 gets the C4 conventions")
    ok(all("**C4 diagrams:**" not in sk[str(i)] and "the C4 diagram conventions are left out" in sk[str(i)] and "**PRA maps:**" in sk[str(i)] for i in (1, 2, 3, 5, 6, 7, 8)), "other product phases leave out only the C4 conventions, and say so")
    ok("C4 diagrams: `flowchart TB` after the front-matter title" in sk["9"] and "**C4 diagrams:**" in sk["9"] and "title: \"Container" not in sk["9"] and "## Diagram conventions" not in sk["0"], "Validation gets the C4 rules; Intake draws no diagrams and gets none")
    ok("Produce a C4 System Context diagram and a C4 Container diagram of the target state" in sk["4"] and "then the C4 System Context diagram from the Target State Application Landscape, copied unchanged" in sk["8"], "Phase 4 draws both; the Product Overview reuses the System Context diagram")
    ok("never `C4Context` or `C4Container`" in sk["9"] and "The C4 Container diagram holds exactly the target-state applications" in sk["9"], "Validation checks C4 syntax and that the Container diagram matches the target applications")
    c4part = sk["full"][sk["full"].index("**C4 diagrams:**"):]
    blocks = re.findall(r"```mermaid\n(---\ntitle: \"(?:System Context|Container):.*?)```", c4part, re.S)
    ok(len(blocks) == 2 and all("flowchart TB" in b and "C4Context" not in b and "classDef person" in b and "direction" not in b for b in blocks), "the product skill has a System Context and a Container example, drawn as flowcharts with the C4 classes")
    ok("Do not use Mermaid's own C4 diagram types" in sk["full"] and "[Container: <technology>]" in sk["full"] and "No `direction` line inside the subgraph" in sk["full"], "skill: C4 notation as flowcharts; element types in the labels; no direction inside the boundary")
    parsed = pg.evaluate("""async (bs) => { const out = []; for (const b of bs) { try { await window.mermaid.parse(b); out.push('ok'); } catch (e) { out.push(String(e.message || e).slice(0, 120)); } } return out; }""", blocks)
    ok(parsed == ["ok", "ok"], "both examples parse with the page's Mermaid: " + repr(parsed))
    allb = re.findall(r"```mermaid\n(.*?)```", sk["full"], re.S)
    allp = pg.evaluate("""async (bs) => { const out = []; for (const b of bs) { try { await window.mermaid.parse(b); out.push('ok'); } catch (e) { out.push(b.split('\\n')[0] + ': ' + String(e.message || e).slice(0, 80)); } } return out; }""", allb)
    ok(len(allb) >= 8 and all(x == "ok" for x in allp), "every Mermaid example in the product skill parses (%d): %s" % (len(allb), [x for x in allp if x != "ok"]))
    ok("classDef platform" in sk["full"] and "class BANK external" in sk["full"] and "classDef ads" in sk["full"] and "classDef sor" in sk["full"] and "colours included" in sk["9"], "integration, data-flow and data-model diagrams are colour-coded, with legends, and Validation checks the colours")
    lc4 = pg.evaluate("(md) => window.SPEC_TEST.lean(md)", "## 5. Target\n\n```mermaid\n" + blocks[1] + "```\n")
    ok(lc4 == "## 5. Target\n\n```mermaid\n" + blocks[1] + "```\n", "a C4 diagram keeps its styling lines in later phases (its colours are part of the notation)")
    # The Product Overview copies the System Context diagram unchanged, so its request carries it whole.
    m8 = pg.evaluate("""(c4) => { const s = window.SPEC_APP.state(), keep = s.phases.map((p) => ({ status: p.status, approved: p.approved }));
      s.phases.forEach((p, k) => { if (k >= 1 && k <= 7) { p.status = 'approved'; p.approved = k === 4 ? '## 5. Target State Application Landscape\\n\\n```mermaid\\n' + c4 + '```\\n' : '## ' + k + '. S\\n\\nText.'; } });
      const t = JSON.stringify(window.SPEC_TEST.messages(8)); s.phases.forEach((p, k) => Object.assign(p, keep[k])); return t; }""", blocks[0])
    ok("classDef person fill:#08427b" in m8 and "class PRD_03 system" in m8 and "style DOM fill:#ffffff" in m8, "the Product Overview request has the System Context diagram with its colour classes, to copy unchanged")
    # Even when a request must drop the approved sections' diagrams to fit, the C4 diagram stays.
    fb = pg.evaluate("""(c4) => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(), keep = s.phases.map((p) => ({ status: p.status, approved: p.approved, turns: p.turns }));
      const big = '```mermaid\\nflowchart LR\\n' + Array.from({ length: 300 }, (_, r) => '  N' + r + ' -- "flow ' + r + '" --> M' + r).join('\\n') + '\\n```';
      s.phases.forEach((p, k) => { if (k >= 1 && k <= 7) { p.status = 'approved'; p.turns = []; p.approved = k === 4 ? '## 5. Target State Application Landscape\\n\\n' + big + '\\n\\n```mermaid\\n' + c4 + '```\\n' : '## ' + k + '. S\\n\\nText.'; } });
      T.setLimit(Math.round(T.bytes(T.messages(8)) / 1024) - 4);
      let r; try { const f = T.fit(8); const c = f.msgs[0].content, ap = c.slice(c.lastIndexOf('\\n<approved_sections>\\n')); r = { notes: f.notes, keptC4: ap.includes('classDef person') && ap.includes('class PRD_03 system'), bigGone: !ap.includes('N150 -- ') }; } catch (e) { r = { err: e.message }; }
      T.setLimit(240); s.phases.forEach((p, k) => Object.assign(p, keep[k])); return r; }""", blocks[0])
    ok(not fb.get("err") and fb.get("bigGone") and fb.get("keptC4") and any("remaining diagrams in the approved sections" in n for n in fb.get("notes", [])), "the size fallback drops other diagrams but keeps the C4 System Context diagram: " + repr(fb)[:200])
    ok("Restates the table" not in lc4 and "restates the table" not in lc4 and "Creates claims<br/>[REST via PLT-01]" in lc4 and "APP07 Guidewire ClaimCenter" in lc4, "C4 diagrams are never left out of later phases (their relationships carry facts)")
    # Rendered in the document view.
    pg.evaluate("""(c4) => { const s = window.SPEC_APP.state(); s.phases[4].status = 'approved'; s.phases[4].approved = '## 5. Target State Application Landscape\\n\\n```mermaid\\n' + c4 + '```\\n';
      for (let k = 0; k <= 9; k++) if (k !== 4) { s.phases[k].status = 'approved'; s.phases[k].approved = s.phases[k].approved || ('## ' + k + '. Section\\n\\nText.'); } s.viewing = 'doc'; window.SPEC_APP.save(); window.SPEC_APP.render(); }""", blocks[1])
    pg.wait_for_timeout(2500)
    svg = pg.evaluate("() => { const s = [...document.querySelectorAll('#docBody svg')].map((x) => x.textContent).join(' | '); return s; }")
    ok("APP07 Guidewire" in svg and "[Container: SaaS]" in svg and "Claims adjuster" in svg and "PRD-03 Claims Management" in svg, "a C4 Container diagram renders in the document view")
    ok(not pg.query_selector("#docBody .mermaid-error, #docBody .diagram-error"), "with no diagram error")

    # The PRA-to-application mapping example renders with every box the same size, an arrow to each application.
    mapb = [b for b in allb if "PRA_03_APP01" in b]
    ok(len(mapb) == 1, "the skill has one PRA-to-application mapping example")
    pg.evaluate("""(m) => { const s = window.SPEC_APP.state(); s.phases[3].status = 'approved'; s.phases[3].approved = '## 4. Current State Application Landscape\\n\\n```mermaid\\n' + m + '```\\n'; s.viewing = 'doc'; window.SPEC_APP.save(); window.SPEC_APP.render(); }""", mapb[0])
    pg.wait_for_timeout(2500)
    geo = pg.evaluate("""() => { const svg = [...document.querySelectorAll('#docBody svg')].find((x) => x.textContent.includes('Claim Triage'));
      if (!svg) return null; const nodes = [...svg.querySelectorAll('g.node')].map((n) => { const r = n.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), n.textContent]; });
      return { nodes, edges: svg.querySelectorAll('.edgePaths path, path.flowchart-link').length }; }""")
    ok(geo and len(geo["nodes"]) == 6, "the mapping renders 2 PRAs and 4 application boxes (%s)" % (geo and [t for w, h, t in geo["nodes"]]))
    ok(geo and len(set(w for w, h, t in geo["nodes"])) == 1 and len(set(h for w, h, t in geo["nodes"])) == 1, "every box has the same width and height (%s)" % (geo and sorted(set((w, h) for w, h, t in geo["nodes"]))))
    ok(geo and geo["edges"] == 4, "one arrow from each PRA to each application that supports it (%s)" % (geo and geo["edges"]))
    ok(geo and sum(1 for w, h, t in geo["nodes"] if "APP02" in t) == 2, "an application that supports two PRAs appears in both groups")

    # Domain: System Context in the Domain Overview.
    pg.goto(URL + "#domain"); connected(pg)
    if pg.evaluate("window.SPEC_APP.type") != "domain":
        pg.evaluate("() => { window.SPEC_APP.state(); }")
    dk = pg.evaluate("() => { const T = window.SPEC_TEST, o = {}; for (let i = 0; i <= 9; i++) o[i] = T.skillFor(i); o.full = T.skill(); return o; }")
    if pg.evaluate("window.SPEC_APP.type") == "domain":
        ok("title: \"System Context: Policy" in dk["1"] and "Produce a C4 System Context diagram (see Diagram conventions)" in dk["1"] and all("**C4 diagrams:**" not in dk[str(i)] for i in range(2, 9)), "domain: the Domain Overview draws the System Context diagram; other phases leave out the C4 conventions")
        dblocks = re.findall(r"```mermaid\n(---\ntitle: \"System Context:.*?)```", dk["full"], re.S)
        dparsed = pg.evaluate("""async (bs) => { const out = []; for (const b of bs) { try { await window.mermaid.parse(b); out.push('ok'); } catch (e) { out.push(String(e.message || e).slice(0, 120)); } } return out; }""", dblocks)
        dall = re.findall(r"```mermaid\n(.*?)```", dk["full"], re.S)
        dallp = pg.evaluate("""async (bs) => { const out = []; for (const b of bs) { try { await window.mermaid.parse(b); out.push('ok'); } catch (e) { out.push(b.split('\\n')[0] + ': ' + String(e.message || e).slice(0, 80)); } } return out; }""", dall)
        ok(all(x == "ok" for x in dallp) and "class FIN neighbour" in dk["full"], "domain: every Mermaid example parses (%d), and integration diagrams are colour-coded: %s" % (len(dall), [x for x in dallp if x != "ok"]))
        ok(dparsed == ["ok"] and "title: \"Container" not in dk["full"], "domain: its System Context example parses; no Container diagram at Domain level")
    else:
        ok(False, "domain page loaded")
    ok(not errors, "no page errors" + ("" if not errors else ": " + errors[0]))
    b.close()

print("-- %d passed, %d failed" % (res.count(True), res.count(False)))
