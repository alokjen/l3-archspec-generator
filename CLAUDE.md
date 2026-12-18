# CLAUDE.md: L3 Architecture Spec Generator

Context for Claude Code sessions on this repo. It carries over the decisions and working rules agreed while the
project was built in claude.ai, so a new session can continue without re-asking. The READMEs explain how
everything works; this file explains how to work on it.

## What this is

A tool for enterprise architects to generate an **L3 domain architecture specification** by running the
`l3-domain-architecture-spec` skill (`skill/SKILL.md`) one phase at a time (Phase 0 Intake → Phase 8 Validation),
pausing to ask the architect whenever information is missing. It exists in three forms that share one page:

1. **Hosted page**: a claude.ai artifact (the page calls Claude directly). Published from claude.ai, not from here.
2. **Copy/paste mode**: `index.html` opened in any browser with no Claude connection.
3. **VS Code extension** (`vscode-extension/`, 0.10.0): for networks where claude.ai is blocked. Model requests go
   to Claude through **GitHub Copilot** (VS Code Language Model API) or **Claude Code** (`claude -p`), chosen by
   `l3spec.backend` (`auto` = Copilot when it offers a Claude model, else Claude Code). Both backends must give the
   same experience.

`vscode-extension-preview/` is a separate preview build (`l3specPreview.*` settings, commands under
"L3 Spec Generator (Preview)") that installs next to the released extension. **Keep it** until the owner asks to
retire it; use it to trial extension changes before they go into `vscode-extension/`.

## Working rules (from the project owner)

- **Demo first.** For a UI or behaviour change the owner wants to see, build a demo or preview first and do not
  change the real form, page or extension until told to apply it.
- **Never assume.** The skill's core rule applies to the tool too: anything missing, ambiguous or contradictory is
  asked about, never filled with plausible content. The page enforces input gates; the skill stops at checkpoints.
- **Ask before expensive or ambiguous work**; otherwise start and report.
- **Git:** always a feature branch and a pull request to `main` (repo `alokjen/l3-archspec-generator`, public and
  fine to stay public). Never push to `main`. The owner merges.
- **Delivery routine for a real change** (do the parts you can, and list the rest for the owner):
  1. Update code and docs (project README, extension README, skill if affected). If the change alters a rule,
     decision, layout, setting, test or open item described here, update this CLAUDE.md in the same pull request.
  2. Regenerate generated files (below) and run the tests.
  3. Rebuild the VSIX (`npm run package` in the extension folder); the built `.vsix` is committed.
  4. Feature branch, commit, pull request.
  5. Done from claude.ai (not reachable from the company network): republish the hosted artifact, sync the
     claude.ai Project docs (they mirror the repo files), and update the owner's account copy of the
     `l3-domain-architecture-spec` skill.
- **Writing style** for UI text, docs and the skill: plain English, short sentences, the reader's words, no
  marketing language. Specifications themselves follow the skill's Tone section.

## Domain rules built into the skill (do not weaken)

- **Hierarchy:** L4 domain (parent) → L3 domain (the one specified) → L2 business capabilities (lowest level).
  Capability maps are one level of L2 under the L3 domain. Not L1/L2/L3 generic levels.
- **Wells Fargo EA standards:** TOGAF terminology; TIME (Tolerate, Invest, Migrate, Eliminate) for every current
  application (new target apps are "New (not subject to TIME)"); WFCM naming conventions for L2 capabilities but
  **no WFCM IDs at any level** (L2s use CAP-01, CAP-02… unless the architect supplies IDs). The WFCM model is
  incomplete and is not a system of record. Output is Markdown with Mermaid diagrams.
- **Sources, in order:** Knowledge OS (MCP) first for current-state application data, data classification and
  application IDs; enterprise NFR standards (MCP) first for NFRs; then the architect's input. BAM is not a source.
  Knowledge OS is future state (not ready yet) and holds application-level, not domain-level, data.
- **MCP time limit:** a tool that errors or doesn't answer in 2 minutes is not retried in that step; fall back to
  the architect's input, note the tool was unavailable, and ask if the input doesn't cover it.
- **AppInfo spreadsheet** (uploaded each session, sheet "AppInfo", one header row, under 10,000 rows; not an MCP
  tool): search `distributed_id`, `mainframe_id`, `Dist (MF) ID` and `application_name`. The App ID is
  `mainframe_id` or `Dist (MF) ID`, whichever has a value; `Dist (MF) ID` when both differ. Neither → no official
  ID, ask the architect. `distributed_id` only helps find the row.
- **Reporting (Phase 5):** each target use case is regulatory or non-regulatory and states whether an ADS
  (Approved Data Source) data product is used.
- **Update mode** (existing spec uploaded): keep existing IDs, drop nothing silently, MCP > new input > baseline,
  and add Appendix D: Change Log. A baseline driver deleted from the drivers field is recorded as Retired.
- **Open items** (skill core rule 5): in Phases 0–6 the architect may continue without every answer; each gap
  becomes `[OPEN-nn: what is needed — owner: …]` where it belongs, numbered across the spec, never reused, never
  filled by assumption. `[TBC]` is retired (saved work and uploaded specs are converted). References elsewhere
  carry the item's description (the page adds it where missing). Phase 7 always writes the summary, with a
  status paragraph; Phase 8 lists items in Appendix B and does not count them as failures. Validation errors can
  be left as Fail rows in Appendix C (Continue with validation findings). The spec then says "Draft —
  incomplete"; finishing an unfinished draft proposes the next minor version.
- **Required to start:** L3 domain, L4 domain, scope and business drivers (only L3 and L4 with a baseline).

## Layout and generated files

- Page: `index.html`, `css/styles.css`, `js/app.js` (phase engine, gates, prompts, rendering), `js/phases.js`,
  `js/sources.js` (Build source material), `js/appinfo.js`, `js/doc-extract.js` (pptx/pdf/diagrams).
- **Generated, never edit by hand:**
  - `skill/skill.js` ← `node scripts/build-skill.js` after changing `skill/SKILL.md`.
  - `samples/claims-management/sample.js`, `samples/claims-management/claims-intake.md` and
    `js/intake-template.js` ← `node scripts/build-sample.js` after changing the sample Markdown or the template.
  - `vscode-extension*/media/web/` and `media/vendor/` ← the extension's `build.js` (gitignored).
- Extension: `extension.js` (host, Copilot backend, backend choice), `claude-code.js` (Claude Code backend),
  `page-tools-mcp.js` (tiny MCP server that offers the page's AppInfo lookup to Claude Code over a localhost
  bridge with a token), `webview-html.js` (CSP, no public CDNs), `media/host-bridge.js` (page ↔ host messages).
- `templates/l3-intake-template.md`: the Markdown intake template. Its 11 outline headings are shared with the
  Source material outline and the built material (`TOPICS` in `js/sources.js`); keep them in step.

## Decisions worth knowing before changing things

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
- The **Baseline coverage** panel stays separate from Source material (owner's choice).
- OKF (Open Knowledge Format) was considered and not adopted for AppInfo.

## Tests

```
node tests/vscode-extension/run-all.js                     # released extension
L3_TARGET=preview node tests/vscode-extension/run-all.js   # preview
```

53 checks across both backends, with a fake `claude` and a throw-away sandbox (see
`tests/vscode-extension/README.md`). Run them after any change to the extension.

```
python3 tests/page/open-items-e2e.py     # needs Playwright and `npm ci` in vscode-extension/ (CDN libraries)
```

54 browser checks of the page's open items, validation findings, update mode and a normal run, with a simulated
model (no model calls). For other page changes, also check in a browser with **Load sample data** (auto-answer
on) and the sample documents and baseline in `samples/claims-management/`.

## Open items

- Retire `vscode-extension-preview/` when the owner asks.
- Knowledge OS and a domain-enriched AppInfo will become Source material inputs when they are ready.
