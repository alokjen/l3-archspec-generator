# L3 Architecture Spec Generator

A single-page tool that lets an enterprise architect enter domain context and generate an
L3 domain architecture specification by running the `l3-domain-architecture-spec` skill
one phase at a time.

## Folder structure

```
l3-archspec-generator/
├── index.html              Page shell: intake form, progress tracker, phase view, document view
├── css/styles.css          Styling (plain CSS, no build step)
├── js/phases.js            Phase 0–8 definitions, mirroring the skill's workflow
├── js/app.js               Phase engine, input gates, prompt building, Markdown/Mermaid rendering
├── skill/SKILL.md          The skill (source of truth)
├── skill/skill.js          SKILL.md wrapped as window.L3_SKILL (generated)
├── scripts/build-skill.js  Regenerates skill/skill.js from SKILL.md
├── scripts/build-sample.js Regenerates sample.js, claims-intake.md and js/intake-template.js
├── templates/l3-intake-template.md  Blank Markdown file for filling the form from a file
├── js/intake-template.js   The template for the page's Download template button (generated)
├── js/doc-extract.js       Converts PowerPoint and PDF baselines to text in the browser
├── js/appinfo.js           Reads the AppInfo spreadsheet and provides the model's appinfo_lookup tool
├── js/sources.js           Builds Source material from uploaded documents (readers, review, outline)
├── samples/claims-management/  Test input: form values, source material, test notes, baseline-spec-v1.0.md
│                           (an out-of-date spec for testing update mode) and sample.js (generated)
├── vscode-extension/       The same page as a VS Code extension using Claude through GitHub Copilot or Claude Code
│   └── l3-archspec-generator.vsix   Ready-to-install extension package
├── vscode-extension-preview/  A separate preview build of the extension, for trying changes before release
├── tests/vscode-extension/ Tests for the extension's two backends (fake claude, no model calls)
├── tests/page/             Browser test of open items and validation findings (simulated model)
└── CLAUDE.md               Working rules and decisions, read automatically by Claude Code in this folder
```

## How it works

1. **Architect context.** The form, top to bottom: the AppInfo spreadsheet (optional), an existing
   specification to update (optional, see "Updating an existing specification"), filling the form from a Markdown
   file (optional), then the L3 domain name (the domain being specified), its parent L4 domain, scope, business
   drivers, stakeholders, source material (optional, see "Building source material from your documents") and any
   additional conventions.
2. **Input gate.** If the L3 domain name, parent L4 domain, scope or drivers is missing,
   generation stops before anything is sent to Claude and lists exactly what is needed. With a baseline
   attached, only the L3 domain name and parent L4 domain are required.
3. **Phase-by-phase generation.** For each phase (0 Intake → 8 Validation) the page sends
   Claude the full skill text, a strict reply protocol, the architect's context and all
   previously approved sections. Claude answers with either:
   - `NEEDS_INPUT` and numbered questions. The phase pauses and **Approve** stays disabled. The architect
     answers, or in Phases 0–6 chooses **Continue with open items** to finish the phase with what is known (see
     "Open items: finishing a specification later"). An empty answer is rejected.
   - `READY_FOR_REVIEW` and a section draft. The architect approves it or requests a revision.
4. **Progress tracker.** Each phase shows Not started / Generating / Needs your input /
   Ready for review / Approved, or in amber Approved with open items (n) / Approved with findings (n).
   Approved phases can be reopened; reopening a body section
   resets the Executive Summary and Validation phases so they are rebuilt from the new content.
5. **Deliverable.** The approved sections are assembled in the skill's output order
   (Document Control, Executive Summary, sections 2–7, Appendices A–C, plus Appendix D: Change Log
   when updating an existing specification), with tables and rendered Mermaid diagrams. The result
   can be copied or downloaded as Markdown.

## Open items: finishing a specification later

Architects rarely have every answer up front. Nothing has to stop the specification: what isn't known yet is
marked where it belongs and finished later.

- **Continue with open items (Phases 0–6).** When a phase asks questions, answer what you can (add "owner: …" to
  name who will supply something) and choose **Continue with open items**. The phase is finished from what is
  known, and each unanswered point becomes an open item at the exact place the information belongs:
  `[OPEN-07: Retention period for closed claims — owner: Priya Shah]`. Nothing is assumed to fill it. You review
  and approve the phase as usual, and the tracker shows it as **Approved with open items (n)**.
- **One marker.** `[OPEN-nn]` is used for everything unfinished, whether the data isn't available yet or you
  deliberately deferred it. Numbers run across the whole specification, are never reused, and stay the same
  until the item is answered. (`[TBC]` is no longer used; saved work and uploaded specifications that contain it
  are converted to open items.)
- **Later phases** treat open items as unknown: they don't ask about them again, and content that depends on one
  says so. A reference elsewhere always shows what the item is, for example "depends on OPEN-04 (Response time
  target for FNOL)"; the page adds the description wherever the item isn't described in the same section, and
  flags any number that isn't described anywhere. A section with no open items says nothing about them.
- **Executive Summary (Phase 7)** is always written. With open items it starts with a short *Specification
  status* paragraph and presents only what is decided.
- **Validation (Phase 8)** completes every check the known content allows, lists every open item in Appendix B
  (Item | Section | What is needed | Depends on it | Owner) and adds one row, "Open items: Incomplete (N open)".
  If it finds an error in approved content, reopen that phase to correct it, or choose **Continue with
  validation findings**: each one is recorded as Fail in Appendix C with the correction needed.
- **The specification** shows it is unfinished: Document Control says "Draft — incomplete (N open items, M
  validation findings)", banners list the incomplete sections and the findings, and open items are highlighted.
- **Finishing it.** In the specification view, the **Open items** panel lists every item: type the answers you
  now have and click **Update specification**. Only the phases that raised or refer to those items are revised,
  every other item keeps its number, and the Executive Summary and Validation run again for you to approve.
  Findings are corrected by reopening the phase concerned. To finish another time or on another machine,
  download the specification and upload it later under **Start from an existing specification**: its open items
  are asked about first, recorded findings are proposed as corrections, and the next minor version (for example
  1.0 → 1.1) is proposed.

## Running it inside VS Code with GitHub Copilot or Claude Code (no claude.ai access needed)

For networks that can't reach claude.ai, `vscode-extension/` packages the same page as a VS Code extension.
It opens the page in a VS Code tab and sends model requests to Claude through GitHub Copilot (VS Code's Language
Model API) or Claude Code (its `claude` command, with its own sign-in). By default it uses Copilot when it offers a
Claude model, otherwise Claude Code; the page works the same either way. The libraries are bundled, so nothing loads
from public CDNs.
Install `vscode-extension/l3-archspec-generator.vsix` (version 0.10.0, VS Code 1.106 or later) with **Extensions → ... → Install from VSIX**,
then run **L3 Spec Generator: Open**. The extension runs on its own: the page and the skill are bundled inside
the VSIX, so it doesn't need this project folder or `SKILL.md` to be present. In VS Code, the model can also
call your MCP servers (Knowledge OS, enterprise NFR standards). See `vscode-extension/README.md`.

## Running it

- **In Claude (recommended):** open the published artifact. The page calls Claude directly
  (it asks for consent on first use).
- **On a regular desktop:** open `index.html` in any modern browser. Without a Claude
  connection the page switches to **manual mode**: *Copy prompt* → paste into a Claude chat
  → paste the reply back → *Use this response*. The gates and tracker work the same way.
  An internet connection is needed for the Markdown and Mermaid libraries (loaded from CDNs).

Work in progress is kept in the browser's local storage. **Start over** clears it.

## Domain hierarchy

This tool follows the organisation's product structure:

- **L4 domain**: the parent domain (required on the form).
- **L3 domain**: the domain the specification covers.
- **L2 business capabilities**: the capabilities within the L3 domain. L2 is the lowest level, so
  capability maps are a single level of L2 capabilities under the L3 domain.

The skill's **Domain hierarchy** section defines this, and the page reminds Claude of it on every phase.

## Enterprise standards built into the skill

The skill applies the Wells Fargo enterprise architecture standards to every specification, so architects
don't enter them on the form (the **Additional conventions** field is only for anything extra, such as naming standards):

- **TOGAF** terminology and concepts throughout.
- **TIME** (Tolerate, Invest, Migrate, Eliminate) for every current application; new target applications are
  shown as "New (not subject to TIME)".
- **WFCM naming conventions** for L2 capabilities. No WFCM IDs are asked for, shown or invented at any level;
  L2 capabilities use plain IDs (CAP-01, CAP-02, … unless the architect supplies their own).
- **Markdown** as the document format, with Markdown tables and Mermaid diagrams.
- **Application IDs from Knowledge OS, then the AppInfo spreadsheet** (see "AppInfo spreadsheet" below). Otherwise
  the architect's ID, then the baseline's, then APP01, APP02… in inventory order (never reused). An application
  found in neither source is asked about first.
- **Knowledge OS first** for current-state application data and data classification (Phase 3) when its MCP tool
  is available; otherwise the architect's input.
- **Enterprise NFR standards first** for NFRs (Phase 6) when a matching MCP tool is available; otherwise the
  architect's input.
- **Reporting and analytics strategy** (Phase 5): every target-state use case is classified as regulatory or
  non-regulatory and states whether an ADS (Approved Data Source) data product is leveraged.

If an MCP tool returns an error or doesn't respond within 2 minutes, the architect's input is used instead and the
specification notes that the tool was unavailable. If the architect hasn't provided that data, the phase pauses and asks.

MCP tools are only available in the VS Code extension. On the hosted page, the architect's input is used.

## AppInfo spreadsheet

Under **AppInfo spreadsheet (optional)**, the first section on the form, upload your AppInfo export (.xlsx, or .csv) to look up official
application IDs:

- Only the sheet named **AppInfo** is used (other sheets are ignored), with a single header row. It must have the
  columns `distributed_id`, `mainframe_id`, `Dist (MF) ID` and `application_name`; other columns aren't used.
- It's read on your machine with the JSZip library the page already uses (no spreadsheet library is added) and kept
  in memory for this session only: upload it each session. **Try a lookup** runs the same search the model uses.
- While generating, the model searches it with an `appinfo_lookup` tool, by name or by any ID, and only the rows a
  search returns are sent to the model. Knowledge OS (MCP) is searched first.
- The search covers all four columns: an exact match on `distributed_id`, `mainframe_id` or `Dist (MF) ID`, or a
  name match on `application_name`.
- **The App ID** is the row's `mainframe_id` or `Dist (MF) ID`, whichever has a value; `Dist (MF) ID` when both have
  values and differ. `distributed_id` only helps find the row.
- A row with neither `mainframe_id` nor `Dist (MF) ID` has no official application ID: you're asked for it. Several
  matching rows also prompt a question. The source of every App ID is stated under the application table.
- The lookup needs a Claude connection (hosted page or VS Code); it isn't available in copy/paste mode.

## Building source material from your documents

**Source material and domain knowledge** is optional, and you don't have to type it. In four steps:

1. **Upload what you already have**: decks (.pptx), Word (.docx), PDFs, Markdown, Confluence pages exported as Word
   (.doc, which is HTML) or HTML, and application spreadsheets (.xlsx, .csv). Several at once; everything is read in
   the browser, and diagrams in decks, PDFs and Markdown are converted as for an existing specification. Documents
   are kept in memory only, so after reloading the page, upload them again to rebuild. Older binary `.doc`, `.ppt`
   and `.xls` files must be saved in the newer format first.
2. **Applications**: paste rows from Excel (tab-separated, or comma-separated with quoted values), or upload a
   spreadsheet. Columns are matched by their headers in any order (application, ID, owner, platform or hosting,
   lifecycle or status); other columns are kept as details. Without a header row, columns are read in that order.
   IDs come from the AppInfo spreadsheet when it's uploaded.
3. **Build source material**: one model call per document (default model tier) lists what it states by topic, each
   line tagged with its document and where in it; one more call (complex tier) finds conflicts between documents or
   with the application list, and the most important facts no document covers. No MCP tools are called, and nothing
   is added that isn't in a document. You review it: untick lines, edit them, choose between conflicting values (or
   leave them for the phase to ask) and answer the gap questions you can. **Add to the form** puts it in the box as
   Markdown, with sources kept, closed by a marker line; your own notes stay below it under "Added by the architect"
   and are never overwritten when you add again.
4. **Anything else you know**: type into the box, or click **Use an outline** for 11 headings (the same as the
   Markdown template's). Empty headings are removed when generation starts.

If you build but don't add the result to the form, or change the review after adding it, **Start generation** asks
first. When updating an existing specification, lines are compared with it and marked New, Changed (with what the
baseline said) or Same; only new and changed lines are added, gaps the baseline answers are shown as answered, and
gaps it also lacks point to the Baseline coverage panel. The Applications table gets a "vs baseline" column, and
baseline applications missing from your list are kept and asked about in Phase 4. The skill's "Source material built
from the architect's documents" section defines how the phases read the tags and markers.

Knowledge OS and an AppInfo spreadsheet enriched with domain data will be added as sources when they're ready.

## Filling the form from a Markdown file

Under **Fill the form from a Markdown file**, upload a Markdown file instead of typing into the form. Click
**Download template** for a blank file (`templates/l3-intake-template.md`):

- Each `##` heading fills one field: L3 domain name, Parent L4 domain, Scope boundary, Business drivers,
  Stakeholders, Additional conventions, Document control (`- Version: …` lines or a table) and Source material
  and domain knowledge. Headings are matched loosely ("Scope", "1. Business Drivers" and "Parent L4 Domain (required)" all work).
- Values can use any Markdown: lists, tables, bold. Use `###` or smaller for sub-headings inside a field.
- **Source material and domain knowledge** must be last: everything after its heading goes into the source
  material box, including `##` headings, so whole documents can be pasted there.
- Any other `##` section (for example "Risks") is added to the source material, so nothing is lost.
- Only the fields in the file are changed. The page lists what it filled and any required field still missing;
  when nothing is missing it offers **Start generation**, after you've reviewed the form.

This is separate from uploading a baseline: the intake file supplies new context; a baseline is an existing
specification to update. Both can be used together.

## Updating an existing specification

Under **Start from an existing specification**, upload an existing L3 specification in Markdown, PowerPoint
(.pptx) or PDF. The page then runs in update mode:

- **PowerPoint and PDF** are converted to text in the browser (nothing is uploaded anywhere). From a deck it reads
  slide titles and text, tables and speaker notes; from a PDF, its text layer. A PDF with no text at all (a scan) is
  refused. Older `.ppt` files must be saved as `.pptx` first.
- **Diagrams are converted to Mermaid** where they can be read (see "How diagrams in an existing specification are
  converted" on the form):
  - Mermaid blocks in Markdown are kept as they are.
  - PowerPoint boxes and connectors are rebuilt from the shapes; SmartArt from its own structure; charts become tables.
  - Pictures of diagrams (in decks or embedded in Markdown) and PDF pages with drawings are sent to the model as
    images, which transcribes only what it can read. This happens when you analyze, draft or start generation, and the
    result is marked "read from an image, verify". It needs a Claude connection that takes images: the hosted page,
    or the VS Code extension on VS Code 1.106 or later.
  - EMF/WMF drawings (typical of diagrams pasted from Visio or older Office) and embedded objects such as Visio
    drawings (from the preview PowerPoint stores with them) are drawn on your machine with a bundled library
    (rtf.js, MIT licence), their text labels taken exactly from the file, and then read like pictures.
  - Small, blurry or dense images, drawings the library can't draw, and images linked from Markdown aren't
    converted: they're marked "Diagram only". The pictures are kept in memory only, so after reloading the page, upload the file again to read them.
  - A converted diagram never gains boxes, arrows or labels. The phases ask you to confirm anything read from an image,
    and the final specification draws its own diagrams from its approved tables.
- **Analyze baseline** (optional, one model call, no MCP tools) shows a **Baseline coverage** panel: 13 areas, from
  document control to NFRs, each marked Found, Partial, Vague or Not found, with where it was found, what's missing,
  and a box to add what's missing. Your additions are sent labelled by area and take precedence over the baseline;
  the intake phase shows this coverage instead of analysing again. Gaps never block generation: the phases ask
  about anything still missing.
- **Generate draft from baseline** (optional, one model call per section) shows the existing document as an L3
  specification without asking anything: gaps are marked Not in baseline, Vague, From diagram or Diagram only, the
  Executive Summary is limited to what was found, and Appendix B counts the gaps. If the AppInfo spreadsheet is
  uploaded, application IDs are looked up in it (marked From AppInfo); otherwise, or when not found, missing IDs
  show as "Not in baseline: application ID". Applications are never numbered APP01 in the draft. You can highlight just the gaps,
  copy it or download it. It is labelled "Baseline draft: not validated, not for approval".
- **An existing specification is rarely complete.** The skill takes only what the baseline actually states, and in
  each phase asks you about anything missing, vague, contradictory or only shown in a diagram it couldn't read.

- Only the L3 domain and parent L4 domain are required. Both are pre-filled from the baseline when it's uploaded:
  from its Document Control table, a "Parent L4 domain:" line, its title or prose such as "within the … L4 domain".
  **Analyze baseline** also fills the scope, drivers, stakeholders, author and reviewers from it, proposes the next
  major version and status Draft, and tags each "From the baseline" (or "Changed from the baseline" once edited).
  Values you've typed are never overwritten. The field descriptions switch to update mode: change only what's
  different. A baseline driver you delete from the drivers field is recorded as retired in the change log.
- Use the Baseline coverage panel for what the baseline never covered, and Source material for what has changed
  since it.
- Each phase starts from the baseline's matching section and updates it. Precedence: MCP tools where the skill
  makes them the first source (Knowledge OS, enterprise NFR standards), then your new input, then the baseline.
- Existing IDs are kept, nothing is dropped silently, and the Validation phase adds **Appendix D: Change Log**.

The skill's "Updating an existing specification" section defines these rules.

## Testing with sample data

`samples/claims-management/` holds a fictional Claims Management domain, including `baseline-spec-v1.0.md`, an out-of-date earlier version for testing update mode (**Use sample baseline**):
`form-values.md` lists what to type into each field, plus test notes describing what the finished
specification should contain. The sample is complete, so no phase should stop for missing input. `claims-source-material.md` is the source material; **Load sample data** puts it straight into the source material box.
**Use sample documents** (in the Source material section) loads the same material split the way an architect's
documents usually are: a Markdown write-up, a Confluence page exported as HTML and an application spreadsheet (.csv)
with its columns in its own order. The spreadsheet gives a different extended-support date for ClaimCenter v8 on
purpose, so the conflict check can be seen. `scripts/build-sample.js` generates them.

The quickest way to test is the **Load sample data** button at the top of the form. It fills every
field, including the source material box. While the sample is loaded unchanged, the form also shows **Auto-answer the skill's questions**
(on by default). With it on, whenever a phase pauses, the page asks Claude to answer the questions as the
fictional domain owner with specific values (never leaving anything open) and continues the phase. Answers are shown in an
"Auto-answered for the sample" panel on each phase. In a sample test run the skill is also told to ask only
when a required fact is completely missing, and to settle edge cases itself using the simplest reading of the
source material. After 3 auto-answer rounds on one phase, a **Resolve automatically** button lets the skill
settle the remaining points. Auto-answer is never available for an architect's own data: editing any field turns it off.

To test filling the form from a file, upload `claims-intake.md`: it holds the same sample as one intake file
and fills the form identically, so auto-answer is still offered.

The button reads `sample.js`, which is generated from the
two Markdown files (as is `claims-intake.md`): after editing either of them, run `node scripts/build-sample.js`.

## Updating the skill

Edit `skill/SKILL.md`, then run:

```
node scripts/build-skill.js
```

The page always uses the skill text in `skill/skill.js`. Keep the phase list in
`js/phases.js` aligned with the skill's workflow if the phases change.

Three copies of the skill need to stay in step:

- **This project** (`skill/SKILL.md`): the source of truth for the page and the extension.
- **The VS Code extension**: bundles its own copy at build time. After changing the skill, rebuild the VSIX
  (`npm install && npm run package` in `vscode-extension/`) and reinstall it.
- **Your claude.ai account's skill** (`l3-domain-architecture-spec`): used when you run the skill directly in
  Claude, outside this page. Update it separately.
