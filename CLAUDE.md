# CLAUDE.md: Architecture Spec Generator

Context for Claude Code sessions on this repo. It carries over the decisions and working rules agreed while the
project was built in claude.ai, so a new session can continue without re-asking. The READMEs explain how
everything works; this file explains how to work on it.

## What this is

A tool for enterprise architects to write a **Domain** or a **Product** architecture specification. The architect
chooses the type at the start ("What are you specifying?"), and the page runs that type's skill one phase at a
time, pausing to ask whenever information is missing:

- **Product**: `product-architecture-spec`, Phase 0 Intake → Phase 9 Validation (8 Product Overview is written last).
- **Domain**: `domain-architecture-spec`, Phase 0 Intake → Phase 9 Validation.

The repo is still named `l3-archspec-generator` (the earlier "L3 domain specification" tool); the tool is now the
**Architecture Spec Generator**. It exists in three forms that share one page:

1. **Hosted page**: a claude.ai artifact (the page calls Claude directly). Published from claude.ai, not from here.
2. **Copy/paste mode**: `index.html` opened in any browser with no Claude connection.
3. **VS Code extension** (`vscode-extension/`, 0.13.10, extension id still `l3-archspec-generator`, settings still
   `l3spec.*`): for networks where claude.ai is blocked. Model requests go to Claude through **GitHub Copilot**
   (VS Code Language Model API) or **Claude Code** (`claude -p`), chosen by `l3spec.backend` (`auto` = Copilot
   when it offers a Claude model, else Claude Code). Both backends must give the same experience.

The older preview build (`vscode-extension-preview/`) was retired at the owner's request; anyone who installed it
can uninstall it from VS Code.

## Working rules (from the project owner)

- **Demo first.** For a UI or behaviour change the owner wants to see, build a demo or preview first and do not
  change the real form, page or extension until told to apply it.
- **Never assume.** The skills' core rule applies to the tool too: anything missing, ambiguous or contradictory is
  asked about, never filled with plausible content. The page enforces input gates; the skills stop at checkpoints.
- **Ask before expensive or ambiguous work**; otherwise start and report.
- **Git:** always a feature branch and a pull request to `main` (repo `alokjen/l3-archspec-generator`, public and
  fine to stay public). Never push to `main`. The owner merges.
- **Delivery routine for a real change** (do the parts you can, and list the rest for the owner):
  1. Update code and docs (project README, extension README, skills if affected). If the change alters a rule,
     decision, layout, setting, test or open item described here, update this CLAUDE.md in the same pull request.
  2. Regenerate generated files (below) and run the tests.
  3. Rebuild the VSIX (`npm run package` in the extension folder); the built `.vsix` is committed.
  4. Feature branch, commit, pull request.
  5. Done from claude.ai (not reachable from the company network): republish the hosted artifact, sync the
     claude.ai Project docs (they mirror the repo files), and update the owner's account copies of the
     `product-architecture-spec` and `domain-architecture-spec` skills (from `skill/dist/`).
- **Writing style** for UI text, docs and the skills: plain English, short sentences, the reader's words, no
  marketing language. Specifications themselves follow the skills' Tone section.

## Domain rules built into the skills (do not weaken)

- **Capability model:** Domain (top) → Products (one or more per Domain; siblings are neighbouring products) →
  Product Areas (PRAs, the business capabilities within a Product, lowest level). A Domain may also own
  cross-product capabilities (DCAP IDs). Earlier documents say L4 domain / L3 domain / L2 capability: read them as
  the new terms, write only the new terms, and convert CAP-nn to PRA-nn when updating.
- **IDs:** PRA-01…; DCAP-01…; PRD-01… (Products, in a domain spec); "PRD-02 / PRA-03" for a Product's PRA outside
  its own spec; PLT-nn platforms, DP-nn principles, INT-nn integrations, AI-nn AI use cases, NFR-nn.
- **Wells Fargo EA standards:** TOGAF terminology; TIME (Tolerate, Invest, Migrate, Eliminate) for every current
  application and a Domain's shared platforms (new ones are "New (not subject to TIME)"); WFCM naming conventions
  but **no WFCM IDs at any level**. The WFCM model is incomplete and is not a system of record. Output is Markdown
  with Mermaid diagrams.
- **Sources, in order:** Knowledge OS (MCP) first for current-state application data, data classification and
  application IDs; enterprise NFR standards (MCP) first for NFRs; then the architect's input. BAM is not a source.
  Knowledge OS is future state (not ready yet) and holds application-level data. **AI strategy** has no enterprise
  standard or MCP tool: the architect's input only (never invent a GALA ID, AI platform or human oversight).
- **MCP time limit:** a tool that errors or doesn't answer in 2 minutes is not retried in that step; fall back to
  the architect's input, note the tool was unavailable, and ask if the input doesn't cover it.
- **AppInfo spreadsheet** (uploaded each session, sheet "AppInfo", one header row, under 10,000 rows; not an MCP
  tool): search `distributed_id`, `mainframe_id`, `Dist (MF) ID` and `application_name`. The App ID is
  `mainframe_id` or `Dist (MF) ID`, whichever has a value; `Dist (MF) ID` when both differ. Neither → no official
  ID, ask the architect. `distributed_id` only helps find the row.
- **Application attributes** (Product): Owner (`tech_mgr`), Lifecycle status (`lifecycle`), Build type
  (`software_type`), Platform / Hosting (`deploy_cur_src_bam`, `deploy_cur_mapped`, comma-joined), TIME
  (`time_disposition`), Data classification (`data_classification`), RPO (`TRPC(RPO)`), RTO (`TRTC(RTO)`) and
  Champion app (`champion`) come from the App ID's source. The source wins and differences are listed; a blank uses
  the architect's input, else ask. Not in Knowledge OS or AppInfo = probably not in the CMDB: use what the
  architect's material gives, ask for the rest. Neither source loaded: Phase 3 asks to load AppInfo first. Source
  TIME is the starting target disposition; the architect may set a different one for the target state, and the
  cell then shows both ("Invest (architect; AppInfo: Tolerate)"). A note under the Phase 4 dispositions table says
  the target-state disposition can differ from the current one (owner's request). The intake template carries none of these (Applications: Application, PRAs supported,
  Known issues; dispositions without TIME).
- **C4 diagrams** are `flowchart TB` in C4 notation (types in brackets, four C4 colour classes, dashed boundary,
  legend), never Mermaid's `C4Context` / `C4Container` (they overlap arrows and labels; owner's decision). Lean
  requests and the size fallback send C4 diagrams whole, because the Product Overview copies the System Context diagram unchanged.
- **Data strategy:** each target reporting use case is regulatory or non-regulatory and states whether an ADS
  (Approved Data Source) data product is used; the key entities table has **Published to ADS** (plain YES / NO).
- **AI Strategy** (both types): table AI use case ID | Use case | Host application | AI platform | GALA ID | Human
  oversight | Data used | Status. In a product spec, every host application is in the application landscape. A
  blank GALA ID is written `Not Registered` (the use case may not be registered yet): not an open item, not asked
  about, and flagged by neither the readiness check nor Validation, even against a principle or NFR that requires
  registration (owner's decision).
- **Product Overview** (product, written last, section 1), fixed sub-sections: 1.1 Product purpose, 1.2 Target
  state in brief (ending with the C4 System Context diagram from Phase 4, copied unchanged), 1.3 Current to target state (table; directly under it, with no heading, one diagram with a
  Current and a Target column, one row per table row, each row coloured by the PRA's change type from the Target
  PRA map; then key outcomes), 1.4 Application changes (diagram coloured by TIME), 1.5 Risks, dependencies and open
  items. Both diagrams are required. The owner rejected swimlane and per-step workflow diagrams for 1.3.
- **Domain Overview** (domain, Phase 1, section 1): no separate executive summary; validation never edits it.
- **Update mode** (existing spec uploaded): keep existing IDs, drop nothing silently, MCP > new input > baseline,
  and add **9. Changes Since Previous Version** (only when updating; never a placeholder): "Previous version · New
  version" line, then a table Previous version | New version | Section | Change | Description | Source, with at
  most one row per section and change type (each row names every item affected). The full row-by-row log is a
  separate file, `<name>-changes-v<version>.md`, named in section 9. A baseline driver deleted from the drivers
  field is recorded as Retired. An uploaded spec of the other type is flagged.
- **Diagrams:** C4 diagrams are flowcharts in C4 notation (see the C4 rule above; about 12 elements at most). A
  Product's Phase 4 draws a System Context and a
  Container diagram of the target state; a Domain's Phase 1 draws a System Context diagram (no Container diagram
  at Domain level). The skills mark the C4 rules with `<!-- C4 -->` … `<!-- /C4 -->`. Integration, data-flow and
  data-model diagrams are colour-coded (TIME dispositions, new applications, shared platforms, neighbouring
  Products, external parties, ADS data products, systems of record) and each has a one-line legend; Validation
  checks the colours. PRA and capability maps lay boxes out horizontally in rows of three, two-line labels and a
  16px font (Mermaid stacks unconnected boxes vertically in a subgraph, so rows are unlabelled `direction LR`
  subgraphs joined by `~~~`; owner's request). A Product's current-state PRA map is coloured by maturity.
  PRA-to-application mappings have one group per PRA, in table order: the PRA on the left with an arrow to each
  application that supports it (`PRA_03 --> PRA_03_APP01 & PRA_03_APP05`; an application appears under every PRA
  it supports), and every box the same size (each label wrapped in a fixed-width `<span style='display:inline-block;
  width:200px;white-space:normal'>`; the target state adds a third line to both: the application's disposition and
  what it replaces, the PRA's change type). Current state colours PRAs by maturity and applications by TIME; target
  state shows only target applications (no migration arrows), PRAs by change type. Owner's choices, after seeing
  it drawn; the current integration diagram keeps its role colours. Rejected: arrows from applications to PRAs
  (they cross whenever PRAs are shared), PRAs inside application boxes (Mermaid stacked them with large gaps), and
  one row per PRA with a single arrow (rows of different length are centred, so the arrows are uneven).
- **Open items** (skill core rule 5): in Phases 0–7 (Product) or 0–8 (Domain) the architect may continue without
  every answer; each gap becomes `[OPEN-nn: what is needed — owner: …]` where it belongs, numbered across the spec,
  never reused, never filled by assumption. `[TBC]` is retired. References elsewhere carry the item's description
  (the page adds it where missing). The Product Overview always gets written, with a status paragraph; a Domain's
  status goes at the start of Appendix B. Validation lists items in Appendix B and does not count them as
  failures; errors can be left as Fail rows in Appendix C. The spec then says "Draft — incomplete"; finishing an
  unfinished draft proposes the next minor version.
- **Finding and finishing open items** (owner's design): on the page each Appendix B row links to the phase that
  raised the item (worked out from where its marker is; never written into the Markdown), and the Open items panel
  is grouped by phase. A spec this tool saved as "Draft — incomplete", with every section under its type's own
  heading, offers **Finish open items**: its sections become the approved phases (`unfinishedSpec`,
  `finishOpenItemsFromSpec`), intake items are rebuilt from Appendix B, section 9 comparisons are pre-seeded as
  unchanged, and the form's required fields must be filled first. Anything else is a normal update.
- **Required to start:** Product name, Domain, scope and drivers (Product); Domain name, scope and drivers (Domain).
  With a baseline, only the name (and the Domain, for a Product).

## Layout and generated files

- Page: `index.html`, `css/styles.css`, `js/types.js` (everything that differs by type: phases, labels, coverage
  areas, source topics, rules, document order, storage keys; plus `SPEC_STORE`, the saved-work layer for the
  browser or the VS Code host), `js/app.js` (the shared phase engine, gates, prompts, rendering),
  `js/sources.js` (Build source material), `js/appinfo.js`, `js/doc-extract.js` (pptx/pdf/diagrams),
  `js/workspace.js` (shared workspaces, through `window.SPEC_APP` hooks in `app.js`; folder and SharePoint access
  come from the extension as `window.L3_HOST_WS`), `js/intake-tables.js` (`window.SPEC_INTAKE`: drops the
  templates' examples and blank rows, and the readiness check), `js/rich-text.js` (`window.SPEC_RICH`: the reply
  box's Word-like editor; `#replyText` is a contenteditable whose `.value` reads and writes Markdown, so the rest
  of the page treats it like the textarea it replaced). A new page script must also be added to the extension's
  `build.js` list.
- **Skills:** built from parts. `skill/shared/` (both types), `skill/product/` and `skill/domain/` (each type's own;
  `SKILL.src.md` lists the parts with `@include`), `skill/vars.json` (`{{NAME}}` wording that differs inside shared
  parts). If a phase or section changes, change the type's `phases` in `js/types.js` too; the page tests check they
  agree.
- **Generated, never edit by hand:**
  - `skill/dist/*/SKILL.md` and `skill/skill.js` ← `node scripts/build-skill.js` after changing any skill part.
  - `samples/claims-management/sample.js`, `samples/claims-management/claims-intake.md` and
    `js/intake-template.js` ← `node scripts/build-sample.js` (product sample, `templates/product-intake-template.md`).
  - `samples/policy-claims-domain/sample.js` and `js/domain-intake-template.js` ← `node scripts/build-domain-sample.js`
    (domain sample, its `baseline-domain-spec-v1.0.md`, `templates/domain-intake-template.md`).
  - `samples/workspace/sample-workspace.js` and `tests/page/fixtures/sample-baselines.js` ←
    `node scripts/build-workspace-sample.js` (after either sample changes); `samples/workspace/AppInfo.xlsx` ←
    `python3 scripts/make-appinfo.py`; `tests/page/fixtures/large-spec.json` ← `make-large-spec.js` there.
  - `vscode-extension/media/web/` and `media/vendor/` ← the extension's `build.js` (gitignored).
- **Saved work:** `l3spec.product.v1` and `l3spec.domain.v1` (one per type), `l3spec.lastType`. Work from the
  earlier single-type page (`l3spec.state.v1`; in VS Code the `l3spec.pageState` global state) is carried into
  Product once (form, source material, baseline; its sections aren't carried and there's no notice),
  marked `l3spec.state.v1.carried`, and otherwise left untouched. Workspaces: `l3spec.ws.*` keys and the
  `l3spec-ws` IndexedDB (the sample workspace and an opened zip).
- Extension: `extension.js` (host, Copilot backend, backend choice, per-type page store under
  `l3spec.page:<key>`, `switchType` redraws the webview on the chosen type after pending writes),
  `claude-code.js` (Claude Code backend), `page-tools-mcp.js` (tiny MCP server that offers the page's AppInfo
  lookup to Claude Code over a localhost bridge with a token), `webview-html.js` (CSP, no public CDNs; injects
  `L3_INITIAL_STORE` and `L3_INITIAL_TYPE`), `media/host-bridge.js` (page ↔ host messages, `L3_HOST_STORE` by key,
  `L3_HOST_SWITCH`, and `L3_HOST_WS` for workspaces), `folder.js` (Open a folder: reads and writes only the chosen
  folder, and reads the `_shared` folder next to it), `sharepoint.js` (Microsoft Graph; used only when
  `l3spec.sharepoint.enabled` is on, which `extension.js` checks and passes to the page as `L3_SHAREPOINT`).
- Templates: each type's `##` topic headings under Source material match its `topics` in `js/types.js` (the
  Source material outline and built material use the same list); keep them in step. Each topic is a table whose
  columns match its phase's skill table, with an example above it marked `_Example (removed before generation):_`.
  If a skill table gains a column, add it to the template and to `CHECKS` in `js/intake-tables.js`. Exceptions:
  columns the phase takes from Knowledge OS, AppInfo or the NFR standards stay out of the template (IDs, the
  application attributes, TIME, data classification), so Applications is Application | PRAs supported | Known
  issues and Application dispositions has no TIME column.
- Samples: both are the fictional Harbor Point Insurance and agree with each other (Claims Management is PRD-03 in
  the Policy & Claims Operations Domain). Keep names, IDs and AI use cases consistent when editing either. Their
  form input is a filled-in template (`claims-architect-input.md`, `domain-architect-input.md`, by name, no IDs);
  `claims-source-material.md` is the same facts as a document, split into the "Build source material" sample
  documents.

## Decisions worth knowing before changing things

- **Hosted request limit:** the claude.ai artifact rejects a request over 256 KiB, and the page can't change that.
  Phase requests are kept lean (shared rules plus this phase's; C4 rules only for `c4Phases`; table-restating
  diagrams and earlier drafts replaced by notes; only this phase's and uncovered parts of an existing spec, mapped
  by one small request) and trimmed in a fixed order if still too big (`fitMessages`); the owner chose to keep all
  trims, lossy ones included. An early warning suggests the VS Code extension for very large specs. The demo's
  `?full=1` switch was dropped; tests can still compare with `SPEC_TEST.setLean(false)`.
- **Request limit in VS Code** comes from the model, not 256 KiB: the extension answers the page's `limits`
  request (`requestLimits` in extension.js) with Copilot's `maxInputTokens`, or 200,000 tokens for Claude Code,
  less 16,000 for the reply, at 3 bytes per token. The page asks once on connecting (`applyHostLimits`); a model
  that reports no limit keeps 254 KiB.
- **Reply attachments** take pictures (PNG, JPEG), scaled and re-encoded to at most 150 KiB. One reply may add at
  most 48 KiB of text to Source material (in VS Code, 19% of the request limit), checked before anything is
  added, sent or saved to `input/`. The note under Attach files says to keep attachments small, on every host.
- **Validation in update mode** is fast because each approved section is compared with the existing spec in the
  background on approval (`compareSoon`); the page writes section 9 from those comparisons and keeps the full log.
- **Workspaces** (owner's design): the entry point is only on "What are you specifying?"; in the form a one-line
  bar shows the open workspace. `_shared` sits next to the workspaces so several share one AppInfo; it's a
  prerequisite the architect sets up, read without asking and never written. A browser offers the sample and zips;
  VS Code adds Open a folder, and SharePoint only when `l3spec.sharepoint.enabled` is on (needs an app registered
  by IT for Microsoft Graph; the owner chose to keep it hidden until then).
- **One page, type chosen at the start** (owner's choice over two tools). Each type keeps its own saved work, so
  switching is always allowed; the type is not locked once generation starts.
- **Claude Code backend:** `claude -p` with stream-json in and out, `--tools ""` (no file/shell access),
  `--system-prompt` replaced, `--no-session-persistence`, run in an **empty temp folder** so the workspace's
  files and this `CLAUDE.md` are not part of the prompt. Not `--bare`: it skips OAuth sign-in. MCP servers come
  from `~/.claude.json` (user and per-folder), the workspace `.mcp.json`, and GitHub Copilot's
  `~/.copilot/mcp-config.json` (converted; Claude Code's server wins on a name clash). `tools.allow` filters by
  server name. One process is kept per phase so follow-ups skip start-up; each request logs a timing line.
- The Claude Code VS Code extension does not offer its models to other extensions through `vscode.lm`, which is
  why the CLI is used.
- **Source material builder:** one extraction call per document (default tier), one consolidation call (complex
  tier) for conflicts and gaps; no MCP calls; refuses the AppInfo export and lists over 500 applications. Built
  text ends with the marker `<!-- End of built material. Your own notes go below. -->`; the architect's notes
  under `## Added by the architect` are never overwritten.
- The **Baseline coverage** panel stays separate from Source material (owner's choice). **Generate draft from
  baseline** works for both types: each type's `draft` in `js/types.js` holds its sections, order, ID rule and
  per-section instructions (Product Overview written last; Domain Overview drafted first, in document order).
- **The form is kept simple** (owner's choice): one "Start with what you have" box (AppInfo, filled-in
  intake.md, existing specification last, since its coverage panel grows), one-line hints with the rest behind **More** (`.more-btn` + `.more`),
  Source material in three steps (pasting rows is a link in step 1), auto-answer in the sample bar, and
  Additional conventions and Document control in a closed **More options** that opens when one of its fields has
  a value. No carried-over notice and no AppInfo lookup box. Keep new hints to one line.
- The intake form has `autocomplete="off"` so the browser doesn't restore old values after a reload (switching
  type in the browser reloads the page).
- OKF (Open Knowledge Format) was considered and not adopted for AppInfo.

## Tests

```
node tests/vscode-extension/run-all.js                     # released extension, folder.js, sharepoint.js
python3 tests/vscode-extension/webview-types-e2e.py        # page inside VS Code: chooser, per-type store, carry-over, request limit
python3 tests/vscode-extension/webview-folder-e2e.py       # page inside VS Code with a workspace folder
python3 tests/vscode-extension/webview-sharepoint-e2e.py   # page inside VS Code with SharePoint turned on
```

The extension tests run both backends with a fake `claude` and a throw-away sandbox (see
`tests/vscode-extension/README.md`). Run `node build.js` in `vscode-extension/` before the webview test.

```
python3 tests/page/open-items-e2e.py     # product: open items, findings, update mode, imports (68 checks)
python3 tests/page/domain-e2e.py         # chooser, domain spec, product overview / AI / section 9, carry-over,
                                         # baseline drafts for both types (79)
python3 tests/page/lean-requests-e2e.py  # lean requests, the 256 KiB limit, existing-spec mapping, Validation (112)
python3 tests/page/workspace-e2e.py      # workspaces: sample, zips, loading, saving, the bar, _shared (92)
python3 tests/page/open-items-nav-e2e.py # phase links, Open items panel by phase, Finish open items (38)
python3 tests/page/attach-c4-e2e.py      # attachments and pictures in the reply box, their size limits, C4 diagrams,
                                         # the PRA-to-application mapping's layout (54)
python3 tests/page/intake-tables-e2e.py  # template tables, examples removed, readiness check, samples (28)
python3 tests/page/appinfo-attrs-e2e.py  # AppInfo attributes, asking for apps not in the CMDB, samples (40)
python3 tests/page/simple-form-e2e.py    # the simpler form, both types: one upload box, short hints, More options (46)
python3 tests/page/rich-reply-e2e.py     # the reply box's Word-like editor: lists, indent, paste from Word and in VS Code, Markdown sent (30)
```

All need Playwright and `npm ci` in `vscode-extension/` (the CDN libraries), and use a simulated model (no model
calls). `domain-e2e.py` serves its carry-over check from a local web server: pages opened from disk can
read storage as empty for a moment after a reload, which made that check fail now and then. For other page changes, also check in a browser with **Load sample data** (auto-answer on) for both types,
and the sample documents and baseline in `samples/claims-management/`.

## Open items

- Retire the demo artifacts in claude.ai when the owner asks.
- Remove the old `l3-domain-architecture-spec` account skill once the two new ones are saved (the owner does this).
- Knowledge OS and a domain-enriched AppInfo will become Source material inputs when they are ready.
