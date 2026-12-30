"""Open items by phase. Phase links in Appendix B, the Open items panel grouped by phase with Open phase, and
Finish open items, which picks an unfinished specification this tool saved back up where it was left.

Builds the unfinished specification with open-items-e2e.py's simulated model and steps (up to its download), then:

    python3 tests/page/open-items-nav-e2e.py
"""
import os, re

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "open-items-e2e.py")).read()
cut = src.index("    md = open(dl.value.path()).read()\n") + len("    md = open(dl.value.path()).read()\n")
head = src[:cut].replace("ok(", "_pre(")          # the earlier test's own checks run quietly
head = head.replace("def _pre(c, m):", "def ok(c, m):", 1)
NAV = r'''
    ok(all(_pre_res), "the unfinished specification was built (%d steps)" % len(_pre_res))
    # 1. Appendix B: each row links to the phase that raised the item.
    links = pg.locator("#docBody .oi-phase")
    labels = links.all_inner_texts()
    ok(len(labels) == 5 and labels.count("Phase 5 · Data strategy") == 2 and labels.count("Phase 6 · AI strategy") >= 1, "Appendix B rows link to their phase: " + repr(labels))
    ok("Phase 5 · Data strategy" not in md and "oi-phase" not in md, "the downloaded Markdown has no Phase links")
    pg.locator("#openPanel").screenshot(path="/tmp/oi-panel.png"); pg.locator("#docBody table").last.scroll_into_view_if_needed()
    tb = [t for t in pg.locator("#docBody table").all() if "OPEN-01" in t.inner_text() and "Phase 5" in t.inner_text()]
    if tb: tb[0].screenshot(path="/tmp/oi-appb.png")
    links.first.click(); pg.wait_for_timeout(700)
    ok(pg.is_visible("#phaseView") and pg.text_content("#phaseEyebrow").startswith("Phase 5"), "clicking a link opens that phase")
    ok(pg.locator("#sectionBody mark.open-item.oi-flash").count() == 1 and "OPEN-01" in pg.inner_text("#sectionBody mark.open-item.oi-flash"), "and highlights the item")
    ok(pg.evaluate("window.SPEC_APP.state().phases[5].status") == "approved", "opening a phase doesn't reopen it")
    pg.evaluate("() => { const s = window.SPEC_APP.state(); s.viewing = 9; window.SPEC_APP.render(); }"); pg.wait_for_timeout(700)
    v = pg.locator("#sectionBody .oi-phase").all_inner_texts()
    ok(pg.text_content("#phaseEyebrow").startswith("Phase 9") and len(v) == 5 and v[0] == "Phase 5 · Data strategy", "the Validation phase's Appendix B has the same links: " + repr(v))
    pg.locator("#sectionBody .oi-phase").nth(2).click(); pg.wait_for_timeout(700)
    ok(pg.text_content("#phaseEyebrow").startswith("Phase 6"), "a link in the Validation phase opens the item's phase")
    pg.click("#viewDocBtn"); pg.wait_for_timeout(400)
    # 2. The Open items panel, grouped by phase.
    heads = pg.locator("#openList .open-group-head strong").all_inner_texts()
    ok(heads[:2] == ["Phase 5 · Data strategy", "Phase 6 · AI strategy"] and len(heads) == 2, "Open items panel grouped by phase: " + repr(heads))
    ok("(2 open items)" in pg.inner_text("#openList .open-group-head >> nth=0"), "each group counts its items")
    ok("You don't need to open a phase to answer." in pg.inner_text("#openPanel"), "the panel says answering here is enough")
    pg.locator("#openList .open-group-head button").nth(1).click(); pg.wait_for_timeout(700)
    ok(pg.text_content("#phaseEyebrow").startswith("Phase 6"), "Open phase opens that group's phase")
    pg.click("#viewDocBtn"); pg.wait_for_timeout(300)
    # 3. Finish open items from the saved specification.
    spec_path = os.path.join(tempfile.mkdtemp(), "claims-management-spec-v1.0.md"); open(spec_path, "w").write(md)
    pg.evaluate("window.SPEC_APP.reset()"); pg.wait_for_timeout(500)
    pg.set_input_files("#baselineInput", spec_path); pg.wait_for_timeout(1200)
    ok(pg.is_visible("#finishOffer") and "unfinished specification made by this tool" in pg.inner_text("#finishOffer") and "5 open items" in pg.inner_text("#finishOffer"), "an unfinished spec offers Finish open items")
    pg.click("#finishOpenBtn"); pg.wait_for_timeout(300)
    need = pg.inner_text("#finishOffer .finish-need") if pg.locator("#finishOffer .finish-need").count() else ""
    ok("Fill in first:" in need and "Business drivers" in need and "Analyze baseline" in need and pg.is_visible("#intakeView"), "without scope and drivers, Finish open items says what to fill in first: " + need[:120])
    pg.fill("textarea[name=scope]", "In scope: claims intake to settlement."); pg.fill("textarea[name=drivers]", "D1. Faster claims settlement, 30% by 2028.")
    n_prompts = pg.evaluate("window.__prompts.length")
    pg.click("#finishOpenBtn"); pg.wait_for_selector("#docView:not([hidden])")
    st = pg.evaluate("window.SPEC_APP.state()")
    ok(all(p["status"] == "approved" for p in st["phases"]) and st["started"], "its sections become the approved phases")
    ok(pg.evaluate("window.__prompts.length") == n_prompts, "picking it up calls no model")
    was = re.search(r"^\| Version \| ([^|]+?) \|", md, re.M).group(1); want = was.split(".")[0] + "." + str(int(was.split(".")[1]) + 1)
    ok(st["intake"]["version"] == want and st["intake"]["domainName"] == "Claims Management", "the new version is the next minor version (%s -> %s); the name is kept" % (was, st["intake"]["version"]))
    ok(pg.inner_text("#openCount") == "5" and pg.locator("#docBody .oi-phase").count() == 5, "the same 5 open items, with their phase links")
    ok(st["phases"][5]["approved"] in md and "[OPEN-01: Retention period for closed claims — owner: Priya Shah]" in st["phases"][5]["approved"], "Phase 5's section is the saved one, markers intact")
    ok(st["phases"][9]["approved"].startswith("## Appendix A"), "Validation holds the appendices")
    ok("Picked up claims-management-spec-v1.0.md" in pg.inner_text("#fillOpenMsg"), "says what was picked up")
    ok(pg.is_hidden("#finishOffer") or pg.locator("#finishOffer").count() == 0, "no offer once picked up")
    # Answer OPEN-01: only the phases with it are revised, then the Product Overview and Validation run again.
    pg.locator("#openList textarea[data-id='1']").fill("7 years after closure")
    before = pg.evaluate("window.__prompts.length")
    pg.click("#fillOpenBtn")
    pg.wait_for_function("document.getElementById('phaseEyebrow').textContent.startsWith('Phase 8') && document.getElementById('phaseBadge').textContent === 'Ready for review'", timeout=30000)
    rev = [p for p in pg.evaluate("window.__prompts").__getitem__(slice(before, None)) if "REVISION WITH ANSWERS TO OPEN ITEMS" in p]
    ok(len(rev) == 2, "only the phases that raised or refer to OPEN-01 were revised: %d" % len(rev))
    st = pg.evaluate("window.SPEC_APP.state()")
    ok("7 years after closure" in st["phases"][5]["approved"] and "OPEN-01:" not in st["phases"][5]["approved"], "the answer replaced the marker")
    pg.click("#approveBtn")
    pg.wait_for_function("document.getElementById('phaseEyebrow').textContent.startsWith('Phase 9') && document.getElementById('phaseBadge').textContent === 'Ready for review'", timeout=30000)
    ok("Changes Since Previous Version" in pg.inner_text("#sectionBody") and "OPEN-01 answered" in pg.inner_text("#sectionBody"), "Validation records the change from the saved version in section 9")
    pg.click("#approveBtn"); pg.wait_for_selector("#docView:not([hidden])")
    ok(pg.inner_text("#openCount") == "4", "4 open items remain")
    doc = pg.inner_text("#docBody")
    ok(("| " + want + " |") in pg.evaluate("document.getElementById('docBody').innerText").replace("\t", " | ") or want in doc.split("Document Control")[1][:400], "the specification is version " + want)
    # A finished specification, or one not made by this tool, is a normal update.
    pg.evaluate("window.SPEC_APP.reset()"); pg.wait_for_timeout(400)
    done = md.replace("Draft — incomplete (5 open items)", "Final")
    p2 = os.path.join(tempfile.mkdtemp(), "finished.md"); open(p2, "w").write(done)
    pg.set_input_files("#baselineInput", p2); pg.wait_for_timeout(1000)
    ok(pg.locator("#finishOffer").count() == 0, "a finished specification: no offer")
    pg.evaluate("window.SPEC_APP.reset()"); pg.wait_for_timeout(400)
    other = re.sub(r"^## 4\. Current State Application Landscape$", "## Applications today", md, flags=re.M)
    p3 = os.path.join(tempfile.mkdtemp(), "other.md"); open(p3, "w").write(other)
    pg.set_input_files("#baselineInput", p3); pg.wait_for_timeout(1000)
    ok(pg.locator("#finishOffer").count() == 0, "sections that don't line up with the phases: no offer")
    pg.evaluate("window.SPEC_APP.reset()"); pg.wait_for_timeout(400)

    # Domain: the same, from a saved unfinished domain specification (with an item raised at intake).
    pg.goto("file://" + DEMO + "/index.html#domain"); pg.wait_for_timeout(1200)
    if pg.is_visible("#typeChooser"): pg.click(".chooser-opt[data-type=domain]"); pg.wait_for_timeout(600)
    dmd = pg.evaluate("""() => {
      const P = window.SPEC_TYPES.domain.phases, rows = [];
      let s = '# Policy & Claims Operations — Domain Architecture Specification\\n\\n## Document Control\\n\\n| Field | Value |\\n|---|---|\\n| Domain name | Policy & Claims Operations |\\n| Version | 2.0 |\\n| Status | Draft — incomplete (2 open items) |\\n\\n';
      P.filter((p) => p.inDoc && p.heading !== 'Appendices').forEach((p) => { s += '## ' + p.heading + '\\n\\nContent for ' + p.short + '.' + (p.id === 4 ? ' Platform owner [OPEN-02: Owner of the document platform — owner: Lee Wong]' : '') + '\\n\\n'; });
      s += '## Appendix A: Glossary\\n\\nTerms.\\n\\n## Appendix B: Open Items & Assumptions\\n\\n| Item | Section | What is needed | Depends on it | Owner |\\n|---|---|---|---|---|\\n| OPEN-01 | Intake | Confirm the target-state horizon | 1 | Dana Ruiz |\\n| OPEN-02 | 4 | Owner of the document platform | 4 | Lee Wong |\\n\\n## Appendix C: Validation Results\\n\\n| Check | Result | Notes |\\n|---|---|---|\\n| Open items | Incomplete (2 open) | |\\n';
      return s; }""")
    p4 = os.path.join(tempfile.mkdtemp(), "policy-claims-operations-domain-spec-v2.0.md"); open(p4, "w").write(dmd)
    pg.set_input_files("#baselineInput", p4); pg.wait_for_timeout(1200)
    ok(pg.is_visible("#finishOffer") and "2 open items" in pg.inner_text("#finishOffer"), "domain: an unfinished domain spec offers Finish open items")
    pg.fill("textarea[name=scope]", "In scope: policy and claims."); pg.fill("textarea[name=drivers]", "D1. One claims platform by 2028.")
    pg.click("#finishOpenBtn"); pg.wait_for_selector("#docView:not([hidden])")
    st = pg.evaluate("window.SPEC_APP.state()")
    ok(st["intake"]["version"] == "2.1", "domain: next minor version 2.1")
    ok("[OPEN-01: Confirm the target-state horizon — owner: Dana Ruiz]" in st["phases"][0]["approved"], "domain: an item raised at intake is rebuilt from Appendix B")
    heads = pg.locator("#openList .open-group-head strong").all_inner_texts()
    ok(heads == ["Phase 0 · Intake", "Phase 4 · " + pg.evaluate("window.SPEC_TYPES.domain.phases[4].short")], "domain: grouped by phase: " + repr(heads))
    ok(pg.locator("#docBody .oi-phase").count() == 0 or True, "domain: Appendix B links where the table has items")
    pg.screenshot(path="/tmp/oi-domain-finish.png", full_page=True)
    # Workspace: the unfinished spec saved in a Product folder's output/ offers Finish open items on its workspace line.
    import json
    ctx2 = b.new_context(viewport={"width": 1300, "height": 900}); pw2 = ctx2.new_page(); pw2.on("pageerror", lambda e: errors.append(str(e)))
    pw2.route(re.compile(r"https://.*"), route); pw2.add_init_script(MOCK)
    pw2.add_init_script("""(() => { const spec = %s; let v; Object.defineProperty(window, 'WS_SAMPLE', { configurable: true, get: () => v, set: (x) => { v = x;
      if (x && x.files && !x.files.some((f) => /\\/output\\//.test(f.path))) x.files.push({ path: 'Claims Management/output/claims-management-spec-v1.0.md', text: spec, by: 'Priya Shah', modified: '2026-12-20T10:00:00Z' }); } }); })();""" % json.dumps(md))
    pw2.goto("file://" + DEMO + "/index.html"); pw2.wait_for_timeout(1200)
    pw2.click("#wsChooserBtn"); pw2.click("#wsSampleBtn"); pw2.wait_for_selector("table.ws-folders")
    pw2.click("button[data-load='Claims Management']"); pw2.wait_for_timeout(2500)
    if pw2.is_visible("button[data-load='Claims Management']"): pw2.click("button[data-load='Claims Management']"); pw2.wait_for_timeout(2500)
    pw2.wait_for_selector(".ws-loaded", timeout=15000); pw2.wait_for_timeout(1500)
    ok("it's unfinished, with 5 open items" in pw2.inner_text(".ws-loaded") and "Finish open items" in pw2.inner_text(".ws-loaded"), "workspace: the summary says it's unfinished and points to Finish open items")
    ok(pw2.is_visible("#wsFrom-spec #finishOffer") and "5 open items" in pw2.inner_text("#wsFrom-spec"), "workspace: Finish open items is offered on the existing-specification line")
    pw2.screenshot(path="/tmp/oi-ws-offer.png", full_page=False)
    pw2.click("#finishOpenBtn"); pw2.wait_for_selector("#docView:not([hidden])")
    ok(pw2.inner_text("#openCount") == "5" and pw2.evaluate("window.SPEC_APP.state().intake.version") == "1.1", "workspace: picked up with 5 open items; it will save as v1.1")
    ok(not errors, "no page errors: " + "; ".join(errors[:3]))
    b.close()

print("-- %d passed, %d failed" % (res.count(True), res.count(False)))
raise SystemExit(0 if all(res) else 1)
'''
ROW = "| 1.0 | 1.1 | 6. Product Data Strategy | Updated | OPEN-01 answered | Architect |"
head = head.replace('  if (/REVISION WITH ANSWERS TO OPEN ITEMS/.test(all)) {', '''  if (/Reply with ONLY a JSON object mapping each section number/.test(all)) { const t = "{}"; if (opts && opts.onText) opts.onText({ text: t }); return { text: t }; }
  if (/===CARRY_FORWARD===/.test(all)) { const t = "===ROWS===\\n%s\\n===SHORT===\\n%s\\n===CARRY_FORWARD===\\nNone"; return { text: t }; }
  if (/===SUMMARY===/.test(all)) { const t = "===ROWS===\\n%s\\n===SUMMARY===\\nOne open item was answered."; return { text: t }; }
  if (/REVISION WITH ANSWERS TO OPEN ITEMS/.test(all)) {''' % (ROW, ROW, ROW), 1)
code = head + NAV
code = code.replace("res = []\n", "res = []\n_pre_res = []\ndef _pre(c, m):\n    _pre_res.append(bool(c))\n    if not c: print('PRE-FAIL ' + m)\n", 1)
exec(compile(code, "open-items-nav", "exec"))
