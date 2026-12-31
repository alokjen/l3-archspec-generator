"""DEMO: lean phase requests. Checks that each phase's request leaves out nothing the model can use, and measures
request sizes before and after, with the Harbor Point sample workspace and a large Product spec.

    python3 tests/page/lean-requests-e2e.py
"""
import os, re, json, threading, http.server, functools, socketserver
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
SPEC = json.load(open(os.path.join(ROOT, "tests/page/fixtures/large-spec.json")))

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
def connected(pg, h=None):
    pg.wait_for_load_state()
    pg.wait_for_function("(!%s || location.hash === %s) && !!document.getElementById('connStatus') && document.getElementById('connStatus').textContent.includes('Connected') && !!window.SPEC_WS" % (json.dumps(h), json.dumps(h or "")))
    pg.wait_for_timeout(300)

def sections(md):
    """Split a skill into its '## ' and '### ' sections: {heading: text}."""
    out, cur = {}, "(top)"
    for l in md.split("\n"):
        if re.match(r"^#{2,3} ", l): cur = l
        out[cur] = out.get(cur, "") + l + "\n"
    return out

DRAFT = "STATUS: NEEDS_INPUT\n===QUESTIONS===\n1. Which retention period applies to Entity%d?\n2. Is UC-%02d regulatory?\n===SECTION===\n"

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("L3_CHROME") or None)
    pg = b.new_page(viewport={"width": 1300, "height": 900})
    errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.route(re.compile(r"https://.*"), route); pg.add_init_script(MOCK); pg.add_init_script(WITH_BASELINES)
    pg.add_init_script("""(() => { const use = window.claude.use; window.__step1 = 0;
      window.claude.use = async (n) => { const f = await use(n); if (n !== 'sample') return f;
        const g = async (m, o) => { const all = typeof m === 'string' ? m : m.map((x) => x.content).join('\\n\\n');
          if (window.__rejectOver && new TextEncoder().encode(all).length > window.__rejectOver) { window.__rejected = (window.__rejected || 0) + 1; throw new Error('Generation failed: the turns exceed the 256 KiB limit'); }
          if (/Match each of its sections below to the phase/.test(all)) { if (window.__mapFail) throw new Error('network'); window.__maps = (window.__maps || 0) + 1;
            const m = {}; (all.split('Sections (number. heading')[1] || '').split('\\n').forEach((l) => { const x = l.match(/^(\\d+)\\. (.*)/); if (!x) return;
              const h = x[2]; m[x[1]] = /As-Is Capabilities/.test(h) ? 1 : /To-Be Capabilities/.test(h) ? 2 : /Current Applications/.test(h) ? 3 : /Future State Applications/.test(h) ? 4 : /^4\\. Data/.test(h) ? 5 : /Executive Summary/.test(h) ? 8 : /Architecture Overview/.test(h) ? [3, 4] : /NFR|Non-Functional/.test(h) ? 7 : /Product Overview|Product purpose|Target state in brief/.test(h) ? 8 : /AI Strategy/.test(h) ? 6 : /^Document Control|Glossary|Business Architecture$|Application Architecture$/.test(h) ? 0 : undefined; if (m[x[1]] === undefined) delete m[x[1]]; });
            return { text: JSON.stringify(m) }; }
          if (/^Write a short summary of the most significant changes/.test(all)) { window.__prompts.push(all); window.__summaries = (window.__summaries || 0) + 1; return { text: 'The most significant changes are the mock summary.' }; }
          if (/^These are the changes from version/.test(all)) { window.__prompts.push(all); window.__condensed = (window.__condensed || 0) + 1;
            const rm = (all.match(/^\\|[^\\n]*\\| Removed \\|[^\\n]*$/gm) || []);
            const text = '===ROWS===\\n| 1.0 | 2.0 | 2. Current State Product Area (PRA) Map | Updated | Combined: ' + (all.match(/Change found in group \\d+|Change \\d+ carried/g) || []).length + ' like changes | architect |\\n' + rm.join('\\n') + '\\n===SUMMARY===\\nThe most significant changes are the mock summary.';
            return { text }; }
          if (/You are running one part of the Validation phase/.test(all)) { window.__prompts.push(all); window.__diag = (window.__diag || 0) + 1;
            const text = '===ROWS===\\n| Diagrams, group ' + window.__diag + ' | Pass | |\\n| 4. Current State Application Landscape: integration diagram | Fail | Add the APP09 to APP12 link from the table |';
            if (o && o.onText) o.onText({ text }); return { text }; }
          if (/You are preparing one part of the Validation phase/.test(all)) { window.__prompts.push(all); window.__step1++;
            const n = window.__step1, text = '===ROWS===\\n| 1.0 | 2.0 | 4. Current State Application Landscape | Removed | Group ' + n + ' removed APP0' + n + ' | architect |\\n| 1.0 | 2.0 | 2. Current State Product Area (PRA) Map | Updated | Change found in group ' + n + ' | architect |\\n===SHORT===\\n| 1.0 | 2.0 | 2. Current State Product Area (PRA) Map | Updated | Short for group ' + n + ' | architect |\\n| 1.0 | 2.0 | 4. Current State Application Landscape | Removed | Group ' + n + ' removed APP0' + n + ' | architect |\\n===CARRY_FORWARD===\\n' + (n === 1 ? 'Section 4: APP03 DocGen Classic was dropped without being recorded.' : 'None');
            if (o && o.onText) o.onText({ text }); return { text }; }
          return f(m, o); };
        g.limits = f.limits; return g; }; })();""")
    pg.goto(URL); connected(pg)
    pg.click("#wsChooserBtn"); pg.click("#wsSampleBtn"); pg.wait_for_selector("button[data-load='Claims Management']")
    pg.click("button[data-load='Claims Management']"); pg.wait_for_selector(".ws-loaded"); pg.wait_for_timeout(500)
    # Source material as Build source material would leave it (the sample's built material), and the large spec's
    # approved sections, with three rounds of questions in Data Strategy (each with a full draft).
    sm = open(os.path.join(ROOT, "samples/claims-management/claims-source-material.md")).read()
    pg.evaluate("""([spec, sm, draft]) => { const A = window.SPEC_APP, s = A.state();
      A.setField('sourceMaterial', sm); s.intake.sourceMaterial = sm; s.started = true;
      for (let k = 0; k <= 4; k++) { s.phases[k].status = 'approved'; s.phases[k].approved = spec[k]; }
      const ph = s.phases[5]; ph.turns = [];
      for (let r = 1; r <= 3; r++) { ph.turns.push({ role: 'assistant', content: draft.replace('%d', r).replace('%02d', '0' + r) + spec[5].replace(/Entity1\\b/, 'Entity1 draft ' + r) }); ph.turns.push({ role: 'user', content: 'Answer ' + r + ': 7 years; UC-0' + r + ' is regulatory.' }); }
    }""", [SPEC, sm, DRAFT])
    pg.evaluate("window.SPEC_TEST.setLimit(240)")   # the scenarios below were sized against 240 KiB
    ok(pg.evaluate("!!window.SPEC_APP.state().baseline && !!window.SPEC_APP.state().domainContext"), "the Product folder brings an existing spec and the Domain context")

    # ---- Sizes, full and lean, for every phase ----
    sizes = pg.evaluate("""() => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(), out = {};
      for (const lean of [false, true]) { T.setLean(lean);
        for (let i = 1; i <= 9; i++) { s.phases[i].base = T.base(i); out[(lean ? 'lean' : 'full') + i] = T.bytes(T.messages(i)); } }
      return out; }""")
    print("\nRequest size by phase (KiB), with the large spec; Data Strategy includes three rounds of questions:")
    print("  phase   before   after")
    for i in range(1, 10):
        print("  %5d   %6.0f  %6.0f" % (i, sizes["full%d" % i] / 1024, sizes["lean%d" % i] / 1024))
    print()
    ok(all(sizes["lean%d" % i] < sizes["full%d" % i] for i in range(1, 9)), "every phase before Validation sends less than before")
    ok(sizes["lean5"] < sizes["full5"] * 0.75, "Data Strategy with three rounds of questions sends at least a quarter less (%d → %d KiB)" % (sizes["full5"] // 1024, sizes["lean5"] // 1024))
    ok(sizes["lean9"] <= sizes["full9"], "Validation is not bigger than before")

    # ---- Quality 1: the skill. Each phase gets every shared rule in full, and its own instructions in full ----
    sk = pg.evaluate("""() => { const T = window.SPEC_TEST, o = { full: T.skill() }; for (let i = 0; i <= 9; i++) o[i] = T.skillFor(i); return o; }""")
    full = sections(sk["full"])
    ok("### Phase 0: Intake" in sk["0"] and "### Phase 1:" not in sk["0"] and all(body.strip() in sk["9"] for h, body in full.items() if not h.startswith(("### Phase 0:", "### Baseline draft", "## Diagram conventions"))) and "### Phase 0:" not in sk["9"] and "### Baseline draft" not in sk["9"],
       "Intake gets its own part of the skill; Validation all of it but the Intake and 'Baseline draft' instructions")
    other_phase = lambda h, i: re.match(r"^### Phase (\d+):", h) and int(re.match(r"^### Phase (\d+):", h).group(1)) not in (0, i)
    missing = []
    c4block = re.compile(r"<!-- C4 -->.*?<!-- /C4 -->\n?", re.S)
    for i in range(1, 9):
        lean = sk[str(i)]
        for h, body in full.items():
            if other_phase(h, i) or h.startswith("### Baseline draft"): continue
            want = re.sub(r"<!-- /?C4 -->\n?", "", body) if i == 4 else c4block.sub("", body)   # only Phase 4 draws C4 diagrams
            if want.strip() not in lean: missing.append((i, h))
    ok(not missing, "phases 1–8 get every rule, standard, tone, diagram and output convention, Phase 0 and their own phase in full, and the update rules (a baseline is loaded)" + ("" if not missing else ": missing " + repr(missing[:4])))
    ok(all(("### Phase %d:" % j in sk[str(i)]) == (j in (0, i)) for i in range(1, 9) for j in range(1, 10)), "each phase leaves out only the other phases' instructions")
    ok(all("### Baseline draft" not in sk[str(i)] for i in range(1, 9)), "the 'Baseline draft' instructions (a separate task) are left out of phases")
    refs = [(i, m) for i in range(1, 9) for m in re.findall(r"Phase (\d+)", re.sub(r"### Phase \d+:.*", "", sk[str(i)])) if int(m) not in (0, i)]
    print("    (references to other phases left in phases 1–8: %s)" % sorted(set(m for _, m in refs)))
    ok(all("This is the part of the skill that applies to Phase %d" % i in sk[str(i)] for i in range(1, 9)), "each phase is told which parts of the skill were left out, and why")
    # Without a baseline the update rules go too, but the rules for built Source material stay.
    nb = pg.evaluate("""() => { const s = window.SPEC_APP.state(), b = s.baseline; s.baseline = null; const t = window.SPEC_TEST.skillFor(5); s.baseline = b; return t; }""")
    ok("Keep baseline IDs" not in nb and "Use the version the architect gives" not in nb and "### Source material built from the architect's documents" in nb and full["### Source material built from the architect's documents"].strip() in nb and "### Changes Since Previous Version" not in nb,
       "with no existing specification: the update rules are left out; the rules for built Source material are kept")

    # ---- Quality 2: approved sections. Only diagrams that restate a table go, and nothing else changes ----
    lean = pg.evaluate("(spec) => Object.keys(spec).map((k) => window.SPEC_TEST.lean(spec[k]))", SPEC)
    sent = pg.evaluate("() => { window.SPEC_TEST.setLean(true); return window.SPEC_TEST.base(5); }")  # what Data Strategy is sent
    fence = re.compile(r"```mermaid\n(.*?)```", re.S)
    same_text = all(fence.sub("", SPEC[str(k)]).replace("[Diagram: restates the table above]", "") == fence.sub("", lean[k]).replace("[Diagram: restates the table above]", "") for k in range(6))
    ok(same_text, "every line outside the diagrams (tables, narrative, open items) is sent unchanged")
    dropped, kept_lost = [], []
    for k in range(6):
        orig = fence.findall(SPEC[str(k)]); after = fence.findall(lean[k])
        n_drop = lean[k].count("[Diagram: restates the table above]")
        prose = fence.sub("", sent)
        for d in orig:
            body_lines = [l for l in d.split("\n") if not re.match(r"^\s*(classDef|class|style|linkStyle)\s", l)]
            if "\n".join(body_lines) in after: continue
            dropped.append((k, d))
            # Everything a dropped diagram says (its node IDs and labels) must be in the section's tables.
            for lab in re.findall(r'\["([^"]+)"\]', d):
                lab = re.sub(r"\s*\((target|current)\)$", "", lab)
                if lab not in prose and not all(w in prose for w in lab.split(" ", 1)): kept_lost.append((k, lab))
            for a, z in re.findall(r"^\s*(\w+)\s*-\.?->\s*(\w+)\s*$", d, re.M):
                ids = [x.replace("_", "-") for x in (a, z)]
                if not all(x in prose for x in ids): kept_lost.append((k, a + "->" + z))
        ok(n_drop == len([x for x in dropped if x[0] == k]), "section %d: %d diagram(s) restating tables left out" % (k, n_drop)) if orig else None
    ok(not kept_lost, "every node label and link of a left-out diagram is still in the request (tables, earlier sections, Domain context)" + ("" if not kept_lost else ": " + repr(kept_lost[:5])))
    kinds = lambda t: [d.split("\n")[0].strip() for d in fence.findall(t)]
    ok(kinds(lean[3]) == ["flowchart LR"] and '-- "REST: ' in lean[3] and "classDef" not in lean[3], "current applications: the integration diagram (labelled links) is kept, without styling; the PRA-to-application mapping goes")
    ok("gantt" in kinds(lean[4]) and '-- "REST: ' in lean[4], "target applications: the roadmap (gantt) and target integrations are kept")
    ok(kinds(lean[5]) == ["erDiagram", "flowchart LR"], "data strategy: the conceptual model and the labelled data flows are kept")
    ok(kinds(lean[1]) == [] and kinds(lean[2]) == [], "PRA maps (one node per table row) are left out; their tables have every PRA, owner and change type")
    base9 = pg.evaluate("() => { window.SPEC_TEST.setLean(true); return window.SPEC_TEST.base(window.SPEC_TEST.VALID); }")
    ok(all(d in base9 for d in fence.findall(SPEC["1"]) + fence.findall(SPEC["4"])) and "[Diagram: restates" not in base9, "Validation still gets every diagram, styling included, to check them")
    base5 = pg.evaluate("() => window.SPEC_TEST.base(5)")
    ok("the finished document keeps every diagram as approved" in base5, "the phase is told which diagrams were left out and that the document keeps them")
    ok(pg.evaluate("() => window.SPEC_APP.state().phases[3].approved") == SPEC["3"], "the approved sections themselves are unchanged (the document is assembled from them)")

    # ---- Quality 3: rounds of questions. Questions and answers all stay; only superseded drafts go ----
    m = pg.evaluate("() => window.SPEC_TEST.messages(5)")
    a = [x["content"] for x in m if x["role"] == "assistant"]; u = [x["content"] for x in m if x["role"] == "user"][1:]
    ok(len(a) == 3 and all("Which retention period applies to Entity%d" % r in a[r - 1] for r in (1, 2, 3)), "every round's questions are still sent")
    ok(all("Answer %d:" % r in u[r - 1] for r in (1, 2, 3)), "every answer is still sent")
    ok("Entity1 draft 3" in a[2] and a[2].endswith(SPEC["5"].replace("Entity1", "Entity1 draft 3", 1)[-200:]), "the latest draft is sent in full")
    ok(all("Earlier draft left out" in a[r] and "draft %d" % (r + 1) not in a[r] for r in (0, 1)), "earlier drafts are replaced by a note")
    ok(pg.evaluate("() => window.SPEC_APP.state().phases[5].turns.filter((t) => t.role === 'assistant').every((t) => /Entity1 draft/.test(t.content))"), "the page keeps every draft (only the request is shorter)")
    mal = pg.evaluate("""() => { const ph = window.SPEC_APP.state().phases[5], t = ph.turns; ph.turns = [{ role: 'assistant', content: 'odd reply, no markers' }, { role: 'user', content: 'x' }, t[4]];
      const r = window.SPEC_TEST.messages(5)[1].content; ph.turns = t; return r; }""")
    ok(mal == "odd reply, no markers", "a reply that didn't follow the format is sent as it was")
    ok(pg.evaluate("() => { const r = window.SPEC_TEST.fit(5); return r.notes.length === 0; }"), "with the lean request, Data Strategy needs no fallback trimming")
    # ---- The existing specification: sections already updated and approved go; everything else stays ----
    bl = pg.evaluate("() => window.SPEC_TEST.baselineFor(5)")
    full_bl = pg.evaluate("() => window.SPEC_TEST.baselineFor(0)")
    secs = {h: t for h, t in sections(full_bl).items() if h.startswith("## ")}
    gone = [h for h in secs if secs[h].strip() not in bl]
    ok(sorted(gone) == sorted(["## 1. Executive Summary", "## 2. Current State Business Capability Map", "## 3. Target State Business Capability Map", "## 4. Current State Application Landscape", "## 5. Target State Application Landscape", "## 7. Non-Functional Requirements", "## Appendix A: Glossary", "## Appendix C: Validation Results"]),
       "Data Strategy: the existing spec's sections updated in phases 1–4 and those for later phases (NFRs, the overview) are left out, and the old glossary and validation passes: " + repr(sorted(gone)))
    ok("## 7. Non-Functional Requirements\n\n[Left out of this request: it belongs to Phase 7" in bl, "a later phase's section keeps its heading and says which phase gets it")
    ok(all(h in bl for h in secs) and bl.count("is in <approved_sections>") == 4 and bl.count("which gets it in full") == 2, "each left-out section keeps its heading and says where its updated version is")
    ok(all(secs[h].strip() in bl for h in ["## Document Control", "## 6. Domain Data Strategy", "## Appendix B: Open Items & Assumptions"]),
       "Document Control, this phase's own section and the open items are sent in full")
    ok(pg.evaluate("() => window.SPEC_TEST.baselineFor(window.SPEC_TEST.VALID)") == full_bl, "Validation gets the whole existing specification")
    ok(pg.evaluate("() => { const s = window.SPEC_APP.state(), st = s.phases[3].status; s.phases[3].status = 'review'; const t = window.SPEC_TEST.baselineFor(5); s.phases[3].status = st; return t.includes('## 4. Current State Application Landscape\\n\\n|'); }"),
       "a section whose phase isn't approved stays in full")
    ok(pg.evaluate("""() => { const ph = window.SPEC_APP.state().phases[5]; ph.base = 'stale request'; const m = window.SPEC_TEST.messages(5); return m[0].content.startsWith('You are running the skill') && m[0].content.includes('This is the part of the skill that applies to Phase 5'); }"""),
       "a phase started before a change to the page gets a freshly built request")
    parts = pg.evaluate("() => window.SPEC_TEST.parts(5)")
    print("    Data Strategy request parts (KiB): " + ", ".join("%s %d" % (p["name"], p["kib"]) for p in parts))
    ok(len(parts) >= 6 and parts == sorted(parts, key=lambda p: -p["kib"]), "the request's parts can be measured, largest first")
    # Last fallback step: Source material topics of approved phases; this phase's and later ones stay.
    big = pg.evaluate("""() => { const A = window.SPEC_APP, s = A.state(), old = s.intake.sources;
      const pad = (t) => '## ' + t + '\\n\\n' + ('Fact about ' + t + '. ').repeat(1500) + '\\n';
      const src = ['Domain context and principles', 'Product areas (PRAs)', 'Applications', 'Integrations', 'Data entities and systems of record', 'NFR targets'].map(pad).join('\\n') + '\\n## Added by the architect\\n\\nMy own note.';
      s.intake.sources = src; let r;
      try { const f = window.SPEC_TEST.fit(5); const c = f.msgs[0].content; r = { notes: f.notes, kib: window.SPEC_TEST.bytes(f.msgs) / 1024,
        keep: ['Domain context and principles', 'Data entities and systems of record', 'NFR targets'].every((t) => c.includes('Fact about ' + t + '.')),
        gone: ['Product areas (PRAs)', 'Applications', 'Integrations'].every((t) => !c.includes('Fact about ' + t + '.') && c.includes('## ' + t + '\\n\\n[Left out')), own: c.includes('My own note.') }; }
      catch (e) { r = { err: e.message }; }
      s.intake.sources = old; return r; }""")
    ok(big.get("kib", 999) <= 240 and big.get("keep") and big.get("gone") and big.get("own") and any("Source material topics of approved phases (Product areas (PRAs), Applications, Integrations" in n for n in big.get("notes", [])),
       "when still too big, Source material topics of approved phases go; this phase's, later ones, the Domain context topic and the architect's notes stay: " + repr({k: v for k, v in big.items() if k != "notes"}))
    # ---- Validation in two steps when one request would be too big (update mode) ----
    pg.evaluate("""([spec]) => { const s = window.SPEC_APP.state(); window.SPEC_TEST.setLean(true);
      const filler = (n, t) => '| ' + t + ' | ' + 'Carried forward from the previous version with its owner and rationale. '.repeat(3) + ' |\\n'.repeat(1) ;
      const big = (k) => spec[k] + '\\n\\n| Item | Detail |\\n|---|---|\\n' + Array.from({ length: 38 }, (_, r) => filler(r, 'ROW-' + k + '-' + r)).join('');
      for (let k = 0; k <= 8; k++) { s.phases[k].status = 'approved'; s.phases[k].approved = big(Math.min(k, 5)).replace(/^## [^\\n]*/, '## ' + ['Intake Summary', '2. Current State Product Area (PRA) Map', '3. Target State Product Area (PRA) Map', '4. Current State Application Landscape', '5. Target State Application Landscape', '6. Product Data Strategy', '7. AI Strategy', '8. Non-Functional Requirements', '1. Product Overview'][k]); }
      window.__oldBaseline = s.baseline.text;
      s.baseline.text = '## Document Control\\n\\n| Version | 1.0 |\\n\\n' + [1, 2, 3, 4, 5].map((k) => spec[k] + '\\n\\n| Baseline item | Detail |\\n|---|---|\\n' + Array.from({ length: 100 }, (_, r) => '| BASE-' + k + '-' + r + ' | ' + 'Baseline content kept for comparison. '.repeat(4) + ' |').join('\\n')).join('\\n\\n') +
        '\\n\\n## Legacy Interfaces\\n\\n| Interface | Detail |\\n|---|---|\\n| LEG-01 | APP01 to APP06 nightly claims feed |';
      window.__prompts.length = 0; window.__step1 = 0; }""", [SPEC])
    one = pg.evaluate("() => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(); s.phases[T.VALID].changeLog = null; return T.bytes([{ content: T.base(T.VALID) }]) / 1024; }")
    ok(one > 240, "test setup: Validation with both in one request would be %d KiB" % one)
    pg.evaluate("() => window.SPEC_TEST.start(window.SPEC_TEST.VALID)")
    pg.wait_for_function("() => { const p = window.SPEC_APP.state().phases[window.SPEC_TEST.VALID]; return p.status !== 'generating' && !window.SPEC_APP.busy(); }", timeout=20000)
    v = pg.evaluate("""() => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(), ph = s.phases[T.VALID], P = window.__prompts;
      return { step1: window.__step1, all: P.slice(), status: ph.status, err: document.getElementById('errorBox').hidden ? '' : document.getElementById('errorBox').innerText,
        log: ph.changeLog, notes: ph.fitNotes || [], timings: ph.timings || [], section: (ph.parsed || {}).section || '', base: s.baseline.text }; }""")
    enc = lambda t: len(t.encode("utf-8")) / 1024
    n1 = v["step1"]; s1 = v["all"][:n1]; last = ([x for x in v["all"] if "Begin Phase 9" in x] or [""])[-1]
    sums = [x for x in v["all"] if x.startswith("Write a short summary of the most significant changes")]
    print("    (step 1: %d request(s): %s KiB; step 2: %d KiB)" % (n1, ", ".join("%d" % enc(x) for x in s1), enc(last)))
    ok(n1 >= 1 and len(sums) == 1 and len(v["all"]) == n1 + 2 and not v["err"], "Validation ran in two steps (comparison, then Validation with the summary of changes written at the same time), with no error: " + (v["err"] or "%d prompts" % len(v["all"])))
    ok(all(("Short for group %d" % k) in sums[0] for k in range(1, n1 + 1)) and "Change found in group" not in sums[0], "the summary is written from the short section 9 rows")
    ok(all("===SHORT===" in x and "at most one row per section and change type" in x and "drop nothing" in x for x in s1), "each comparison also returns the short section 9 rows for its own sections (no separate condensing step)")
    ok(all(enc(x) <= 240 for x in v["all"]), "every request is within the limit")
    j1 = "\n".join(s1)
    ok(all(("| BASE-%d-%d |" % (k, r)) in j1 for k in range(1, 6) for r in range(0, 100, 17)) and all(("ROW-%d-%d" % (k, r)) in j1 for k in range(1, 6) for r in (0, 37)), "step 1 gets every table row of the existing spec and of the approved sections")
    ok(all('<pair section="' in x and "### Changes Since Previous Version" in x and "### Phase " not in x and "Bring the baseline into this skill's output structure" in x for x in s1), "step 1 gets the section 9 rules and the update rules, not the phases' instructions")
    pairs = dict(re.findall(r'<pair section="([^"]+)">\n<baseline_part>\n(.*?)\n</baseline_part>', j1, re.S))
    ok("| BASE-3-0 |" in pairs.get("4. Current State Application Landscape", "") and "| BASE-4-0 |" not in pairs.get("4. Current State Application Landscape", "") and "| BASE-5-0 |" in pairs.get("6. Product Data Strategy", ""),
       "each approved section is paired with its own section of the existing spec: " + repr(sorted(pairs)))
    leg = [x for x in s1 if "Legacy Interfaces (no section of that name" in x]
    ok(len(leg) == 1 and "LEG-01" in leg[0], "a section with no match is still compared (with the approved sections it shares most with)")
    ok("<baseline_specification file=" not in last and "BASE-1-0" not in last and "<changes_since_previous_version" in last and "APP03 DocGen Classic was dropped" in last and "found %d changes" % (2 * n1) in last, "Validation gets the findings and the number of changes instead of the existing spec")
    ok(all("Group %d removed APP0%d" % (k, k) in last for k in range(1, n1 + 1)) and "Change found in group 1" not in last, "Validation gets the changes marked Removed, to check whether their content moved; not the other rows")
    ok("Do not write section 9: SECTION starts with '## Appendix A: Glossary'" in last and "Section 9 starts with" not in last.split("<tool_protocol>")[1], "Validation is told the tool writes section 9")
    sec = [d for k in range(1, 6) for d in re.findall(r"```mermaid\n.*?```", SPEC[str(k)], re.S)]
    ok(all(d in last for d in sec) and "### Phase 9:" in last and "### Phase 3:" in last, "step 2 gets every diagram as approved, and the whole skill")
    sec9 = v["section"].split("## Appendix A")[0]
    ok(v["log"] and any("APP03" in f for f in v["log"]["findings"]) and v["section"].startswith("## 9. Changes Since Previous Version") and "Appendix C" in v["section"], "Validation's section starts with section 9 and has the appendices")
    ok("**Previous version:** " in sec9 and all(("Short for group %d" % k) in sec9 and ("Group %d removed" % k) in sec9 for k in range(1, n1 + 1)) and "Change found in group" not in sec9 and sec9.index("Short for group") < sec9.index("removed APP0") and "The most significant changes are the mock summary." in sec9,
       "section 9 has the version line, the short rows in document order (section 2 before 4), and the summary")
    ok(any("compared with the same approved section first" in n for n in v["notes"]), "the phase says Validation ran in two steps, and why")
    ok(any("comparison with the existing specification" in t["step"] for t in v["timings"]) and any(t["step"] == "validation checks" for t in v["timings"]) and "Time taken: comparison with the existing specification" in pg.inner_text("#toolsNote"), "the phase shows how long each step took: " + repr([t["step"] for t in v["timings"]]))
    # An answer to Validation's questions reuses step 1's result.
    pg.evaluate("() => { const T = window.SPEC_TEST, ph = window.SPEC_APP.state().phases[T.VALID]; window.__prompts.length = 0; ph.turns.push({ role: 'user', content: 'Continue.' }); }")
    pg.evaluate("() => window.SPEC_APP.state().phases[window.SPEC_TEST.VALID].base = ''")
    ok(pg.evaluate("() => { const T = window.SPEC_TEST; return T.messages(T.VALID)[0].content.includes('<changes_since_previous_version'); }") and pg.evaluate("window.__step1") == n1, "a later round of Validation reuses step 1's result")
    ok(pg.evaluate("() => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(); s.phases[T.VALID].changeLog = { rows: [], findings: [], requests: 1 }; const t = s.baseline.text; s.baseline.text = window.__oldBaseline; T.start(T.VALID); const r = s.phases[T.VALID].changeLog; s.baseline.text = t; return r === null; }"),
       "starting Validation again prepares section 9 again")
    pg.wait_for_function("() => !window.SPEC_APP.busy()", timeout=20000)
    ok(pg.evaluate("window.__step1") > n1, "in update mode the comparison runs even when Validation would fit (it gives the full change log)")
    pg.evaluate("() => { window.SPEC_APP.state().baseline.text = window.__oldBaseline; }")

    # ---- Background comparison: each section is compared when approved; Validation reuses it ----
    r = pg.evaluate("""async () => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(), ph = s.phases[T.VALID];
      s.baseline.cmp = {}; window.__step1 = 0;
      for (const id of [1, 2, 3, 4, 5, 6, 7, 8]) T.compareSoon(id);
      const started = T.inflight(); while (T.inflight()) await new Promise((r) => setTimeout(r, 50));
      const bg = window.__step1, cached = Object.keys(s.baseline.cmp).length;
      ph.changeLog = null; ph.turns = []; window.__prompts.length = 0; window.__summaries = 0;
      await T.generate(T.VALID);
      const v = { started, bg, cached, after: window.__step1 - bg, reused: ph.changeLog && ph.changeLog.reused, status: ph.status, sums: window.__summaries, timings: (ph.timings || []).map((t) => t.step) };
      // A section changed after its comparison is compared again.
      s.phases[3].approved += '\\n\\nOne more line.'; ph.changeLog = null; ph.turns = []; window.__step1 = 0;
      await T.generate(T.VALID); v.redo = window.__step1; v.reused2 = ph.changeLog.reused; return v; }""")
    print("    (background: %r)" % r)
    ok(r["started"] == 8 and r["bg"] == 8 and r["cached"] == 8, "each approved section is compared in the background, on its own")
    ok(r["reused"] == 8 and r["after"] <= 1 and r["status"] in ("review", "needs_input"), "Validation reuses all 8 and compares only the unmatched sections (%d request)" % r["after"])
    ok(r["sums"] == 1 and any("compared earlier, in the background" in t for t in r["timings"]), "the summary is written alongside Validation, and the time line says what was done earlier")
    ok(r["reused2"] == 7 and r["redo"] == 1, "a section changed after its comparison is compared again; the other 7 are reused")

    # ---- Validation still too big after the comparison: diagrams are checked in their own step ----
    pg.evaluate("""([spec]) => { const s = window.SPEC_APP.state(), T = window.SPEC_TEST;
      const rows = (k, n) => '\\n\\n| Item | Detail |\\n|---|---|\\n' + Array.from({ length: n }, (_, r) => '| ROW-' + k + '-' + r + ' | ' + 'Approved content with its owner, source and rationale. '.repeat(3) + ' |').join('\\n');
      for (let k = 1; k <= 8; k++) s.phases[k].approved = spec[Math.min(k, 5)].replace(/^## [^\\n]*/, '## ' + ['', '2. Current State Product Area (PRA) Map', '3. Target State Product Area (PRA) Map', '4. Current State Application Landscape', '5. Target State Application Landscape', '6. Product Data Strategy', '7. AI Strategy', '8. Non-Functional Requirements', '1. Product Overview'][k]) + rows(k, 66);
      s.phases[8].approved += '\\n\\n```mermaid\\nflowchart LR\\n  C1["PRA-01 Claim Intake"] --> T1["PRA-01 Claim Intake"]\\n  A["APP07"] --> B["APP31"]\\n```';
      s.intake.sources = (s.intake.sources || '') + '\\n\\n## Added by the architect\\n\\n' + 'Architect note kept for traceability. '.repeat(60);
      s.phases[T.VALID].changeLog = { rows: Array.from({ length: 420 }, (_, r) => '| 1.0 | 2.0 | Section ' + (r % 8 + 1) + ' | Updated | Change ' + r + ' carried forward with its new owner | architect |'), findings: ['Section 4: APP03 dropped without being recorded.'], requests: 2 };
      s.phases[T.VALID].diagramChecks = null; window.__prompts.length = 0; window.__diag = 0; window.__step1 = 0; }""", [SPEC])
    pre = pg.evaluate("() => { const T = window.SPEC_TEST; return T.bytes(T.messages(T.VALID)) / 1024; }")
    parts0 = pg.evaluate("() => window.SPEC_TEST.parts(window.SPEC_TEST.VALID)")
    print("    (before: %d KiB: %s)" % (pre, ", ".join("%s %d" % (p["name"], p["kib"]) for p in parts0)))
    ok(pre > 240, "test setup: Validation after the comparison step is still %d KiB" % pre)
    units = pg.evaluate("() => window.SPEC_TEST.diagramUnits()")
    ok(any(u["heading"] == "1. Product Overview" and u["related"] >= 1 for u in units) and any(u["heading"].startswith("4.") and u["related"] == 0 for u in units),
       "the overview's diagrams are checked with the tables that define their IDs; a section whose diagrams use only its own IDs is checked alone: " + repr(units))
    # Run Validation again with the prepared comparison kept (as on Retry).
    pg.evaluate("() => { const T = window.SPEC_TEST, ph = window.SPEC_APP.state().phases[T.VALID]; ph.turns = []; T.generate(T.VALID); }")
    pg.wait_for_function("() => !window.SPEC_APP.busy()", timeout=20000)
    w = pg.evaluate("""() => { const T = window.SPEC_TEST, ph = window.SPEC_APP.state().phases[T.VALID], P = window.__prompts;
      return { diag: window.__diag, step1: window.__step1, all: P.slice(), err: document.getElementById('errorBox').hidden ? '' : document.getElementById('errorBox').innerText, checks: ph.diagramChecks, notes: ph.fitNotes || [], status: ph.status }; }""")
    ok(not w["err"] and w["diag"] >= 1, "Validation ran with the diagrams checked in their own step: " + (w["err"] or "%d request(s)" % w["diag"]))
    dprompts = [x for x in w["all"] if "You are running one part of the Validation phase" in x]; last = w["all"][-1]
    print("    (diagram step: %s KiB; Validation: %d KiB)" % (", ".join("%d" % enc(x) for x in dprompts), enc(last)))
    ok(all(enc(x) <= 240 for x in w["all"]), "every request is within the limit")
    alld = [d for k in range(1, 9) for d in re.findall(r"```mermaid\n.*?```", pg.evaluate("(k) => window.SPEC_APP.state().phases[k].approved", k), re.S)]
    jd = "\n".join(dprompts)
    ok(alld and all(d in jd for d in alld), "every diagram, styling included, reaches the diagram step (%d diagrams)" % len(alld))
    ok(all("### Phase 9:" in x and "## Diagram conventions" in x for x in dprompts), "the diagram step gets Phase 9's checks and the diagram conventions")
    ok("```mermaid" not in last.split("<approved_sections>")[1] and "checked in a separate step, see <diagram_checks>" in last and "Add the APP09 to APP12 link" in last, "Validation gets the diagram results instead of the diagrams")
    ok(all(("ROW-%d-%d" % (k, r)) in last for k in range(1, 9) for r in (0, 65)) and "Architect note kept for traceability." in last and "found 420 changes" in last, "Validation still gets every table row, the Source material and the comparison's findings")
    s9 = pg.evaluate("() => window.SPEC_TEST.section9()")
    pg.evaluate("() => { const ph = window.SPEC_APP.state().phases[window.SPEC_TEST.VALID]; ph.approved = ph.approved || 'x'; }")
    lf = pg.evaluate("() => window.SPEC_TEST.changeLogFile()")
    re2 = pg.evaluate("""() => { const T = window.SPEC_TEST, ph = window.SPEC_APP.state().phases[T.VALID]; window.__condensed = 0;
      ph.changeLog = Object.assign({}, ph.changeLog, { rows: ph.changeLog.allRows.slice(0, 50), condensed: true }); ph.turns = []; T.generate(T.VALID); return true; }""")
    pg.wait_for_function("() => !window.SPEC_APP.busy()", timeout=20000)
    ok(pg.evaluate("() => window.__condensed === 1 && window.SPEC_APP.state().phases[window.SPEC_TEST.VALID].changeLog.condensed === 2"), "a comparison condensed under the earlier rule is condensed again on Retry, from all its rows")
    ok(lf and lf["name"].endswith("-changes-v2.0.md") and all(("Change %d carried" % r) in lf["text"] for r in (0, 210, 419)) and "| Previous version | New version | Section |" in lf["text"], "the full change log file has every one of the 420 rows: " + (lf["name"] if lf else "none"))
    ok("The full change log, one row per change (420 changes), is kept in `" + lf["name"] + "`" in s9, "section 9 names the full change log file")
    ok("Combined: 420 like changes" in s9 and "The most significant changes are the mock summary." in s9 and "Change 419 carried" not in s9, "a comparison saved before condensing is condensed on Retry, from all 420 rows")
    sk = last.split("<skill>")[1].split("</skill>")[0]
    ok("### Phase 0:" not in sk and "### Baseline draft" not in sk and "## Updating an existing specification" not in sk and "### Phase 3:" in sk and "### Phase 9:" in sk and "### Changes Since Previous Version" in sk, "Validation's skill leaves out only Intake, Baseline draft and (with the comparison done) the update rules")
    ok(any("checked first, section by section" in n for n in w["notes"]), "the phase says the diagrams were checked in their own step")
    # Later rounds of Validation: only Appendix C of its latest reply goes back.
    r = pg.evaluate("""() => { const T = window.SPEC_TEST, ph = window.SPEC_APP.state().phases[T.VALID];
      ph.turns = [{ role: 'assistant', content: 'STATUS: NEEDS_INPUT\\n===QUESTIONS===\\n1. Reopen Phase 4?\\n===SECTION===\\n## Appendix A: Glossary\\n\\n' + 'GLOSSARY TERM. '.repeat(500) + '\\n\\n## Appendix B: Open Items & Assumptions\\n\\n' + 'OPEN LIST. '.repeat(500) + '\\n\\n## Appendix C: Validation Results\\n\\n| Check | Result | Notes |\\n|---|---|---|\\n| Diagram 4 | Fail | Add the link |' }, { role: 'user', content: 'Continue with the findings.' }];
      const m = T.messages(T.VALID), a = m[1].content; return { a, u: m[2].content }; }""")
    ok("GLOSSARY TERM" not in r["a"] and "OPEN LIST" not in r["a"] and "| Diagram 4 | Fail | Add the link |" in r["a"] and "1. Reopen Phase 4?" in r["a"] and r["a"].count("rebuilt from the approved sections") == 2 and r["u"] == "Continue with the findings.",
       "a later Validation round sends back its questions and Appendix C, not the glossary or open-items list")
    pg.evaluate("() => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(); s.phases[T.VALID].changeLog = null; s.phases[T.VALID].diagramChecks = null; }")

    # ---- A large existing specification (157 KiB) from Intake on ----
    r = pg.evaluate("""([spec]) => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(); T.setLean(true);
      const keep = { text: s.baseline.text, sources: s.intake.sources, phases: s.phases.map((p) => ({ status: p.status, approved: p.approved, turns: p.turns })) };
      const tbl = (k, n) => '\\n\\n| Item | Detail |\\n|---|---|\\n' + Array.from({ length: n }, (_, r) => '| BL-' + k + '-' + r + ' | ' + 'Existing specification content with owner, source and rationale. '.repeat(3) + ' |').join('\\n');
      s.baseline.text = '## Document Control\\n\\n| Version | 1.0 |\\n\\n' + [1, 2, 3, 4, 5].map((k) => spec[k] + tbl(k, 120)).join('\\n\\n');
      s.intake.sources = 'Source material. '.repeat(2300);
      s.phases.forEach((p) => { p.status = 'not_started'; p.approved = ''; p.turns = []; });
      const out = { bl: T.bytes([{ content: s.baseline.text }]) / 1024, sizes: {}, notes: {} };
      s.phases[0].turns = [{ role: 'assistant', content: 'STATUS: NEEDS_INPUT\\n===QUESTIONS===\\n1. Who is the sponsor?\\n===SECTION===\\n## Intake Summary\\n\\n' + 'Summary. '.repeat(1500) }, { role: 'user', content: '1. Dana Lee.' }];
      for (const i of [0, 1, 2]) { if (i > 0) { s.phases[i - 1].status = 'approved'; s.phases[i - 1].approved = i === 1 ? '## Intake Summary\\n\\nConfirmed.' : spec[1]; s.phases[i].turns = []; }
        const f = T.fit(i); out.sizes[i] = T.bytes(f.msgs) / 1024; out.notes[i] = f.notes; }
      out.intakeSkill = T.skillFor(0);
      s.baseline.text = keep.text; s.intake.sources = keep.sources; s.phases.forEach((p, k) => Object.assign(p, keep.phases[k]));
      return out; }""", [SPEC])
    print("    (existing spec %d KiB; requests: Intake %d, Phase 1 %d, Phase 2 %d KiB)" % (r["bl"], r["sizes"]["0"], r["sizes"]["1"], r["sizes"]["2"]))
    ok(r["bl"] > 150 and all(r["sizes"][k] <= 240 and not r["notes"][k] for k in ("0", "1", "2")), "with a 157 KiB existing spec, Intake (with a round of questions), Phase 1 and Phase 2 fit with nothing left out by the fallback: " + repr(r["notes"]))
    isk = r["intakeSkill"]
    ok("### Phase 0: Intake" in isk and "### Phase 1:" not in isk and "## Diagram conventions" not in isk and "### Baseline draft" not in isk and "### Changes Since Previous Version" not in isk and "## Core rules" in isk and "## Enterprise architecture standards" in isk and "## Updating an existing specification" in isk and "## Output structure" in isk,
       "Intake gets the shared rules, the update rules, the output structure and its own instructions; not the other phases, diagrams, section 9 or Baseline draft")
    ok(all(body.strip() in isk for h, body in full.items() if h.startswith(("## Core rules", "## Enterprise architecture standards", "## Domain, Product", "## Tone", "## Output structure", "### Phase 0:"))), "those parts are sent in full")

    # ---- Existing spec with its own headings: mapped to phases once, at sub-section level ----
    r = pg.evaluate("""async () => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(); T.setLean(true);
      const keep = { text: s.baseline.text, map: s.baseline.sectionMap, phases: s.phases.map((p) => ({ status: p.status, approved: p.approved })) };
      const big = (tag, n) => '\\n\\n| Item | Detail |\\n|---|---|\\n' + Array.from({ length: n }, (_, r) => '| ' + tag + '-' + r + ' | ' + 'Existing content with owner and rationale. '.repeat(3) + ' |').join('\\n');
      s.baseline.text = '## Document Control\\n\\n| Version | 1.0 |\\n\\n## 1. Executive Summary\\n\\nSUMMARY-TEXT' + big('SUM', 20) +
        '\\n\\n## 2. Business Architecture\\n\\nIntro.\\n\\n### 2.1 As-Is Capabilities\\n\\nASIS-CAPS' + big('CAP', 30) + '\\n\\n### 2.2 To-Be Capabilities\\n\\nTOBE-CAPS' + big('TCAP', 30) +
        '\\n\\n## 3. Application Architecture\\n\\nIntro.\\n\\n### 3.1 Current Applications\\n\\nCUR-APPS' + big('CAPP', 40) + '\\n\\n### 3.2 Future State Applications\\n\\nFUT-APPS' + big('FAPP', 40) +
        '\\n\\n## 4. Data\\n\\nDATA-TEXT' + big('DATA', 200) + '\\n\\n## 5. Architecture Overview\\n\\nMIXED-TEXT' + big('MIX', 20) +
        '\\n\\n## Appendix A: Glossary\\n\\nGLOSS' + '\\n\\n## Appendix B: Open Items\\n\\nOPEN-ITEMS [OPEN-07: owner TBC]' +
        '\\n\\n## Appendix C: Validation Results\\n\\n| Check | Result | Notes |\\n|---|---|---|\\n| PASS-CHECK | Pass | fine |\\n| FAIL-CHECK | Fail | fix APP07 owner |' + '\\n\\n## Appendix D: Change History\\n\\nHISTORY-TEXT';
      s.baseline.sectionMap = null; window.__maps = 0;
      s.phases.forEach((p, k) => { p.status = k < 4 ? 'approved' : 'not_started'; p.approved = k < 4 ? '## Section ' + k + '\\n\\nApproved.' : ''; });
      await T.mapBaseline(); await T.mapBaseline();
      const b4 = T.base(4), bl = b4.split('<baseline_specification file=')[1].split('</baseline_specification>')[0];
      s.phases[4].status = 'approved'; s.phases[4].approved = '## Section 4\\n\\nApproved.';
      const b5 = T.base(5), bl5 = b5.split('<baseline_specification file=')[1].split('</baseline_specification>')[0];
      s.phases[4].status = 'not_started'; s.phases[4].approved = '';
      const b8 = T.base(8), full8 = (() => { T.setLean(false); const t = T.base(8); T.setLean(true); return t; })();
      const out = { maps: window.__maps, map: s.baseline.sectionMap.map, bl, bl5, b8, src: s.intake.sources || '', name: s.intake.domainName, s8: T.bytes([{ content: b8 }]) / 1024, f8: T.bytes([{ content: full8 }]) / 1024 };
      s.intake.sourcesKeep = s.intake.sources; s.baseline.text = s.baseline.text.replace('DATA-TEXT', 'DATA-TEXT' + big('MORE', 900)); await T.mapBaseline();
      const f = T.fit(4); out.notes = f.notes; out.kib = T.bytes(f.msgs) / 1024; out.fitted = f.msgs[0].content.split('<baseline_specification file=')[1].split('</baseline_specification>')[0];
      s.baseline.text = keep.text; s.baseline.sectionMap = keep.map; s.phases.forEach((p, k) => Object.assign(p, keep.phases[k])); return out; }""")
    print("    (section map: %s)" % r["map"])
    ok(r["maps"] == 1, "the existing spec's sections are mapped to phases once (one small request)")
    ok(r["map"].get("2. Business Architecture › 2.1 As-Is Capabilities") == 1 and r["map"].get("3. Application Architecture › 3.2 Future State Applications") == 4 and r["map"].get("Document Control") == 0, "sub-sections are mapped on their own")
    bl = r["bl"]
    ok("ASIS-CAPS" not in bl and "TOBE-CAPS" not in bl and "CUR-APPS" not in bl and "### 2.1 As-Is Capabilities\n\n[Left out of this request" in bl and "### 3.1 Current Applications\n\n[Left out" in bl,
       "Phase 4: the sub-sections updated in phases 1–3 are left out, each with its heading and a note")
    ok("FUT-APPS" in bl and "OPEN-ITEMS [OPEN-07" in bl and "| Version | 1.0 |" in bl and "MIXED-TEXT" in bl, "Phase 4's own sub-section, Document Control, open items, and a section mixing Phases 3 and 4 stay")
    ok("DATA-TEXT" not in bl and "SUMMARY-TEXT" not in bl and "## 4. Data\n\n[Left out of this request: it belongs to Phase 5" in bl, "sections for later phases (data, the overview) are left out from the start, each named with its phase")
    ok("GLOSS" not in bl and "HISTORY-TEXT" not in bl and "## Appendix A: Glossary\n\n[Left out" in bl and "FAIL-CHECK" in bl and "PASS-CHECK" not in bl and "Only the checks that failed" in bl,
       "the old glossary and change history are left out; of the old validation results only the failed checks are sent")
    bl5 = r["bl5"]
    ok("MIXED-TEXT" not in bl5 and "## 5. Architecture Overview\n\n[Left out of this request: its updated version, approved in Phase 3" in bl5 and "and Phase 4" in bl5 and "DATA-TEXT" in bl5,
       "Phase 5: the section mixing Phases 3 and 4 is left out once both are approved; Phase 5's own section stays")
    ok(r["map"].get("5. Architecture Overview") == [3, 4], "a section that mixes phases is mapped to all of them")
    b8 = r["b8"]; bl8 = b8.split("<baseline_specification file=")[1].split("</baseline_specification>")[0]; ctx8 = b8.split("<architect_context>")[1].split("</architect_context>")[0]
    src_line = [l for l in r["src"].split("\n") if len(l) > 40][0]
    ok(src_line not in ctx8 and "The Source material is left out of this request" in ctx8 and r["name"] in ctx8, "Product Overview: the form is sent, the Source material isn't (it's written only from the approved sections)")
    ok("SUMMARY-TEXT" in bl8 and "| Version | 1.0 |" in bl8 and "FUT-APPS" not in bl8 and "DATA-TEXT" not in bl8 and "GLOSS" not in bl8 and "Left out of this request: " in bl8 and "4. Data" in bl8,
       "Product Overview: only its own section of the existing spec (the old Executive Summary) and Document Control; the others are named")
    print("    (Product Overview request: %d KiB, was %d KiB)" % (r["s8"], r["f8"]))
    fb = r["fitted"]; print("    (fallback: %d KiB; FUT %s; DATA %s; belongs %s)" % (r["kib"], "FUT-APPS" in fb, "DATA-TEXT" in fb, "it belongs to Phase 5" in fb))
    ok(r["kib"] <= 240 and "FUT-APPS" in fb and "DATA-TEXT" not in fb and "it belongs to Phase 5" in fb,
       "a very large later section never reaches this phase's request; this phase's own section stays: " + repr(r["notes"]))

    # A request that still can't fit names the largest sections of the existing spec it still sends.
    msg = pg.evaluate("""async () => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(), keep = { text: s.baseline.text, map: s.baseline.sectionMap, ph: s.phases.map((p) => ({ status: p.status, approved: p.approved })) };
      s.baseline.text = '## Document Control\\n\\nv1\\n\\n## 6. Data Architecture\\n\\n' + '| D | x |\\n'.repeat(30000); s.baseline.sectionMap = null; await T.mapBaseline();
      s.phases.forEach((p, k) => { p.status = k < 5 ? 'approved' : 'not_started'; p.approved = k < 5 ? 'x' : ''; });
      let m = ''; try { T.fit(5); } catch (e) { m = e.message; }
      s.baseline.text = keep.text; s.baseline.sectionMap = keep.map; s.phases.forEach((p, k) => Object.assign(p, keep.ph[k])); return m; }""")
    ok("The largest sections of the existing specification it still sends: '6. Data Architecture'" in msg and "KiB (" in msg, "the error names the largest sections of the existing spec still sent: " + msg[msg.find("The largest sections"):][:140])

    # Phase 7 with earlier and later sections already left out: the fallback strips the approved sections' remaining
    # diagrams (the notes mention <approved_sections> too), and lists only what it removes itself.
    rp = pg.evaluate("""async () => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(), keep = { text: s.baseline.text, map: s.baseline.sectionMap, ph: s.phases.map((p) => ({ status: p.status, approved: p.approved, turns: p.turns })), src: s.intake.sources };
      const rows = (t, n) => Array.from({ length: n }, (_, r) => '| ' + t + '-' + r + ' | ' + 'x'.repeat(200) + ' |').join('\\n');
      const c4 = '```mermaid\\nC4Container\\n  title T\\n' + '  Container(A, "A", "x", "' + 'y'.repeat(4000) + '")\\n```';
      s.baseline.text = '## Document Control\\n\\nv1\\n\\n## 1. Product Overview\\n\\nIntro.\\n\\n### 1.1 Product purpose\\n\\n' + rows('PP', 10) + '\\n\\n## 2. Current State Product Area (PRA) Map\\n\\n' + rows('CM', 10) +
        '\\n\\n## 8. Non-Functional Requirements\\n\\n### 8.2 NFR catalogue\\n\\n' + rows('NC', 40);
      s.baseline.sectionMap = null; await T.mapBaseline();
      s.phases.forEach((p, k) => { p.status = k < 7 ? 'approved' : 'not_started'; p.approved = k < 7 ? '## S' + k + '\\n\\n' + rows('AP' + k, 60) + '\\n\\n' + c4 : ''; p.turns = []; });
      T.setLimit(Math.round(T.bytes(T.messages(7)) / 1024) - 10);
      let r; try { const f = T.fit(7); r = { notes: f.notes, ap: f.msgs[0].content.slice(f.msgs[0].content.lastIndexOf('\\n<approved_sections>\\n')) }; } catch (e) { r = { err: e.message }; }
      T.setLimit(240); s.baseline.text = keep.text; s.baseline.sectionMap = keep.map; s.intake.sources = keep.src; s.phases.forEach((p, k) => Object.assign(p, keep.ph[k])); return r; }""")
    ok(not rp.get("err") and any("remaining diagrams in the approved sections" in n for n in rp["notes"]) and "```mermaid" not in rp["ap"].split("</approved_sections>")[0] and "AP3-59" in rp["ap"],
       "the fallback finds the real approved sections and strips their remaining diagrams; tables stay: " + repr(rp.get("notes") or rp.get("err", "")[:200]))
    ok(not any("1.1 Product purpose" in n for n in rp.get("notes", [])), "the fallback note doesn't list sections that were already left out")

    # Document Control: phases 1–8 get its first table only; Validation all of it.
    dc = pg.evaluate("""() => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(), keep = s.baseline.text;
      s.baseline.text = '## Document Control\\n\\n| Field | Value |\\n|---|---|\\n| Version | 1.0 |\\n| Status | Approved |\\n\\n### Revision history\\n\\n' + Array.from({ length: 60 }, (_, r) => '| 0.' + r + ' | REV-' + r + ' | ' + 'change '.repeat(10) + ' |').join('\\n') + '\\n\\n## 2. Current State Business Capability Map\\n\\nx';
      const r = { p5: T.baselineFor(5), v: T.baselineFor(T.VALID) }; s.baseline.text = keep; return r; }""")
    ok("| Version | 1.0 |" in dc["p5"] and "| Status | Approved |" in dc["p5"] and "REV-30" not in dc["p5"] and ("The rest of Document Control" in dc["p5"] or "Validation writes Document Control and gets all of it" in dc["p5"]) and "REV-30" in dc["v"],
       "phases 1–8 get Document Control's first table only (version, status); Validation gets all of it")

    # Failed checks are recognised however they're marked.
    fc = pg.evaluate("""() => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(), keep = s.baseline.text;
      s.baseline.text = '## Appendix C: Validation Results\\n\\n| Check | Result | Notes |\\n|---|---|---|\\n| C-PASS | Pass | ok |\\n| C-PASS2 | ✅ Pass | ok |\\n| C-F1 | Fail | a |\\n| C-F2 | **Fail** | b |\\n| C-F3 | ❌ Fail | c |\\n| C-F4 | Failed – see note | d |\\n| C-F5 | ❌ | e |\\n| C-F6 | Not met | f |';
      const r = T.baselineFor(5); s.baseline.text = keep; return r; }""")
    ok(all(("C-F%d" % k) in fc for k in range(1, 7)) and "C-PASS" not in fc, "failed checks are kept however they're marked (Fail, **Fail**, ❌, Failed – note, Not met); passes go")

    # A mapping request that fails never blocks the phase: titles are matched instead.
    r = pg.evaluate("""async () => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(), keep = s.baseline.sectionMap; s.baseline.sectionMap = null;
      window.__mapFail = true; let err = ''; try { await T.mapBaseline(); } catch (e) { err = e.message; } window.__mapFail = false;
      const out = { err, map: s.baseline.sectionMap, b: T.baselineFor(5).includes('[Left out of this request') }; s.baseline.sectionMap = keep; return out; }""")
    ok(not r["err"] and r["map"] and r["map"]["map"] == {} and r["b"], "a failed mapping request doesn't block the phase; title matching still leaves out approved sections")

    # ---- The limit: 250 KiB, and a tighter retry if the hosted page rejects a request as too large ----
    pg.evaluate("window.SPEC_TEST.setLimit(254)")
    r = pg.evaluate("""async ([spec]) => { const T = window.SPEC_TEST, A = window.SPEC_APP, s = A.state(), ph = s.phases[5];
      const keep = { src: s.intake.sources, turns: ph.turns, status: ph.status, parsed: ph.parsed };
      s.phases.forEach((p, k) => { if (k < 5) { p.status = 'approved'; p.approved = p.approved || ('## ' + k + '\\n\\nText.'); } });
      ph.turns = []; ph.status = 'not_started'; ph.parsed = null;
      let pad = 0; s.intake.sources = keep.src;
      while (T.bytes(T.messages(5)) < 244 * 1024 && pad < 20000) { pad += 200; s.intake.sources = '## Applications\\n\\n' + 'Application fact. '.repeat(pad) + '\\n\\n' + (keep.src || ''); }
      const before = T.bytes(T.messages(5)) / 1024;
      window.__rejectOver = 240 * 1024; window.__rejected = 0; window.__prompts.length = 0;
      await T.generate(5);
      const out = { before, rejected: window.__rejected, limit: T.limit() / 1024, status: ph.status, err: document.getElementById('errorBox').hidden ? '' : document.getElementById('errorBox').innerText, notes: ph.fitNotes || [],
        sent: window.__prompts.filter((p) => p.includes('Begin Phase 5')).map((p) => new TextEncoder().encode(p).length / 1024) };
      window.__rejectOver = 0; s.intake.sources = keep.src; Object.assign(ph, { turns: keep.turns, status: keep.status, parsed: keep.parsed }); return out; }""", [SPEC])
    print("    (limit test: %r)" % {k: r[k] for k in ("before", "rejected", "limit", "status", "sent")})
    ok(r["before"] > 240 and r["before"] <= 254, "a %d KiB request is sent as it is under the 254 KiB limit" % r["before"])
    ok(r["rejected"] >= 1 and r["limit"] in (244, 232) and not r["err"] and r["status"] in ("review", "needs_input"), "when the hosted page rejects it as too large, the page steps down (244, then 232 KiB) and the phase completes: %d rejection(s), now %d KiB" % (r["rejected"], r["limit"]))
    ok(r["sent"] and r["sent"][-1] <= 240, "the request that went through is within what the hosted page took (%s)" % r["sent"])
    # Latest draft: table-restating diagrams out (lossless); as a last resort, the whole draft (answers kept).
    m = pg.evaluate("""([spec]) => { const T = window.SPEC_TEST, ph = window.SPEC_APP.state().phases[5], keep = ph.turns;
      ph.turns = [{ role: 'assistant', content: 'STATUS: NEEDS_INPUT\\n===QUESTIONS===\\n1. Retention?\\n===SECTION===\\n' + spec[1] }, { role: 'user', content: '1. Seven years.' }];
      const a = T.messages(5)[1].content; ph.turns = keep; return a; }""", [SPEC])
    ok("1. Retention?" in m and "```mermaid" not in m and "[Diagram: restates the table above]" in m and "| PRA-16 |" in m, "the latest draft is sent without the diagrams that restate its tables; its questions and tables stay")
    lf = pg.evaluate("""() => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(), ph = s.phases[5], keep = { turns: ph.turns, src: s.intake.sources };
      T.setLimit(60); ph.turns = [{ role: 'assistant', content: 'STATUS: NEEDS_INPUT\\n===QUESTIONS===\\n1. Retention?\\n===SECTION===\\n' + 'Draft text. '.repeat(3000) }, { role: 'user', content: '1. Seven years.' }];
      let r; try { const f = T.fit(5); r = { notes: f.notes, a: f.msgs[1].content, u: f.msgs[2].content }; } catch (e) { r = { err: e.message }; }
      T.setLimit(254); ph.turns = keep.turns; return r; }""")
    ok(lf.get("err") and "Its largest parts" in lf["err"] or (lf.get("a") and "Draft text." not in lf["a"] and "1. Retention?" in lf["a"] and lf["u"] == "1. Seven years."),
       "as a last resort the latest draft is left out; its questions and the answers stay")
    pg.evaluate("window.SPEC_TEST.setLimit(240)")

    # ---- Early warning, catch-up comparisons and background diagram checks ----
    pg.evaluate("window.SPEC_TEST.setLimit(254)")
    w = pg.evaluate("""() => { const T = window.SPEC_TEST, s = window.SPEC_APP.state(), keep = { text: s.baseline.text, ph: s.phases.map((p) => ({ status: p.status, approved: p.approved })), v: s.viewing };
      s.phases.forEach((p) => { p.status = 'not_started'; p.approved = ''; });
      const small = { k: T.projected(), w: T.sizeWarning() };
      s.baseline.text = s.baseline.text + '\\n\\n## Appendix Z\\n\\n' + '| big | row |\\n'.repeat(16000);
      s.viewing = 'intake'; window.SPEC_APP.render();
      const big = { k: T.projected(), w: T.sizeWarning(), shown: !document.getElementById('sizeWarnIntake').hidden, text: document.getElementById('sizeWarnIntake').innerText };
      s.baseline.text = keep.text; s.phases.forEach((p, k) => Object.assign(p, keep.ph[k])); s.viewing = keep.v; window.SPEC_APP.render(); return { small, big }; }""")
    print("    (estimate: sample %d KiB; large %d KiB)" % (w["small"]["k"], w["big"]["k"]))
    ok(not w["small"]["w"] and w["big"]["shown"] and "looks large for this page" in w["big"]["text"] and "VS Code extension" in w["big"]["text"] and "estimated from the existing specification and the Source material" in w["big"]["text"],
       "a large specification gets an early warning on the form, before it starts; the sample gets none")
    r = pg.evaluate("""async () => { const T = window.SPEC_TEST, A = window.SPEC_APP, s = A.state(), keep = s.phases.map((p) => ({ status: p.status, approved: p.approved, parsed: p.parsed, turns: p.turns }));
      s.baseline.cmp = {}; s.diagCache = {}; window.__step1 = 0; window.__diag = 0;
      const c4 = '```mermaid\\nC4Container\\n  title T\\n  Container(APP07, "APP07 ClaimCenter", "SaaS", "x")\\n```';
      s.phases.forEach((p, k) => { if (k >= 1 && k <= 3) { p.status = 'approved'; p.approved = '## ' + k + '. S\\n\\n| APP07 | x |\\n\\n' + c4; } else if (k >= 5) { p.status = 'not_started'; p.approved = ''; } });
      const ph = s.phases[4]; ph.status = 'review'; ph.parsed = { status: 'READY_FOR_REVIEW', questions: '', section: '## 5. T\\n\\n| APP07 | y |\\n\\n' + c4 }; ph.turns = [{ role: 'assistant', content: 'x' }];
      s.viewing = 4; A.render();
      T.setLimit(40);   // make this spec count as large, so diagrams are checked in the background too
      document.getElementById('approveBtn').click();
      await new Promise((r) => setTimeout(r, 100)); while (T.inflight() || T.diagInflight()) await new Promise((r) => setTimeout(r, 50));
      const out = { cmp: Object.keys(s.baseline.cmp || {}).map(Number).sort(), diag: Object.keys(s.diagCache || {}).map(Number).sort(), step1: window.__step1, d: window.__diag };
      const d0 = window.__diag, dc = await T.checkDiagrams(); out.reusedDiag = dc.reused; out.newDiag = window.__diag - d0; out.rows = dc.rows.length;
      T.setLimit(254); A.reset && 0; s.phases.forEach((p, k) => Object.assign(p, keep[k])); s.viewing = 'intake'; A.render(); return out; }""")
    print("    (background after approving Phase 4: %r)" % r)
    ok(r["cmp"] == [1, 2, 3, 4] and r["step1"] == 4, "approving a section also compares the earlier approved sections that weren't compared yet")
    ok(r["diag"] == [1, 2, 3, 4] and r["d"] == 4, "for a large spec, each approved section's diagrams are checked in the background")
    ok(r["reusedDiag"] == 4 and r["newDiag"] == 0 and r["rows"] >= 4, "Validation's diagram step reuses those results and sends no new requests")

    # ---- Domain spec: the same skill checks ----
    pg.evaluate("window.SPEC_APP.state().viewing = 'intake'; window.SPEC_APP.render()")
    pg.wait_for_selector("#wsSwitch"); pg.click("#wsSwitch")
    pg.wait_for_selector("button[data-load='Policy & Claims Operations']"); pg.click("button[data-load='Policy & Claims Operations']")
    if pg.is_visible("#wsConfirm"): pg.click("#wsConfirm")
    connected(pg, "#domain"); pg.wait_for_selector(".ws-loaded")
    dk = pg.evaluate("""() => { const T = window.SPEC_TEST, o = { full: T.skill() }; for (let i = 0; i <= 9; i++) o[i] = T.skillFor(i); return o; }""")
    hm = pg.evaluate("() => ['1. Domain Overview', '2. Domain Principles', '3. L3 Domains and Capabilities', '4. Shared Platforms', '5. Integrations', '6. Domain Data Strategy', '7. Non-Functional Requirements', 'Appendix A: Glossary', 'Document Control'].map((t) => window.SPEC_TEST.baselinePhaseOf(t))")
    ok(hm == [1, 2, 3, 4, 5, 6, 8, -1, -1], "domain: the earlier spec's sections match their phases (L3 domains → Products; NFRs → NFR standards): " + repr(hm))
    dfull = sections(dk["full"]); dmiss = []
    for i in range(1, 9):
        for h, body in dfull.items():
            if other_phase(h, i) or h.startswith("### Baseline draft"): continue
            want = re.sub(r"<!-- /?C4 -->\n?", "", body) if i == 1 else re.sub(r"<!-- C4 -->.*?<!-- /C4 -->\n?", "", body, flags=re.S)   # only the Domain Overview draws C4
            if want.strip() not in dk[str(i)]: dmiss.append((i, h))
    ok("Domain Overview" in dk["full"] and not dmiss and "### Phase 0:" in dk["0"] and "### Phase 1:" not in dk["0"] and "## Diagram conventions" not in dk["0"] and "### Phase 9:" in dk["9"] and "### Phase 0:" not in dk["9"], "domain: phases 1–8 get every shared rule and their own phase in full; Intake its own part, Validation all but Intake" + ("" if not dmiss else ": " + repr(dmiss[:4])))
    ok(all(("### Phase %d:" % j in dk[str(i)]) == (j in (0, i)) for i in range(1, 9) for j in range(1, 10)), "domain: each phase leaves out only the other phases' instructions")
    drefs = sorted(set(m for i in range(1, 9) for m in re.findall(r"Phase (\d+)", re.sub(r"### Phase \d+:.*", "", dk[str(i)])) if int(m) not in (0, i)))
    print("    (domain: references to other phases outside the phase headings: %s; the Diagram conventions name the phase each diagram belongs to)" % drefs)
    ok(not errors, "no page errors" + ("" if not errors else ": " + errors[0]))
    b.close()

print("-- %d passed, %d failed" % (res.count(True), res.count(False)))
