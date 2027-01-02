# Architecture Spec Generator

A single-page tool that lets an enterprise architect write a **Domain** or a **Product** architecture
specification with Claude. The architect chooses the type at the start, fills in a form, and the page runs the
matching skill (`domain-architecture-spec` or `product-architecture-spec`) one phase at a time, asking before
assuming.

## Folder structure

```
l3-archspec-generator/
├── index.html              Page shell: type chooser, intake form, progress tracker, phase view, document view
├── css/styles.css          Styling (plain CSS, no build step)
├── js/types.js             What differs between Domain and Product: phases, labels, coverage areas, topics,
│                           rules, storage keys; also the saved-work layer (browser or VS Code)
├── js/app.js               Phase engine (shared by both types), input gates, prompts, Markdown/Mermaid rendering
├── skill/shared/           Skill parts both types use (core rules, standards, hierarchy, updating, tone, section 9)
├── skill/product/, skill/domain/  Each type's own parts; SKILL.src.md lists the parts in order
├── skill/vars.json         Wording that differs between the two types inside shared parts
├── skill/dist/             The two built skills, product-architecture-spec and domain-architecture-spec (generated)
├── skill/skill.js          Both skills for the page (generated)
├── scripts/build-skill.js  Builds skill/dist and skill/skill.js from the parts
├── scripts/build-sample.js Regenerates the product sample, claims-intake.md and js/intake-template.js
├── scripts/build-domain-sample.js  Regenerates the domain sample and js/domain-intake-template.js
├── scripts/build-workspace-sample.js  Regenerates the sample workspace (and the test fixture of its v1.0 specs)
├── scripts/make-appinfo.py The sample workspace's AppInfo.xlsx
├── templates/product-intake-template.md, templates/domain-intake-template.md
│                           Blank Markdown files for filling the form from a file
├── js/intake-template.js, js/domain-intake-template.js  The templates for Download template (generated)
├── js/doc-extract.js       Converts PowerPoint and PDF baselines to text in the browser
├── js/appinfo.js           Reads the AppInfo spreadsheet and provides the model's appinfo_lookup tool
├── js/sources.js           Builds Source material from uploaded documents (readers, review, outline)
├── js/workspace.js         Shared workspaces: opening a folder, filling the form from it, saving versions to it
├── js/intake-tables.js     The templates' tables: drops examples and blank rows, and the readiness check
├── samples/claims-management/  Product sample: form values, source material, test notes, baseline-spec-v1.0.md
│                           (an out-of-date spec for testing update mode) and sample.js (generated)
├── samples/policy-claims-domain/  Domain sample: form values, source material, baseline-domain-spec-v1.0.md
│                           (an out-of-date domain spec for testing update mode) and sample.js (generated)
├── samples/workspace/      The sample shared workspace (AppInfo.xlsx, sample-workspace.js generated)
├── vscode-extension/       The same page as a VS Code extension using Claude through GitHub Copilot or Claude Code
│   └── l3-archspec-generator.vsix   Ready-to-install extension package
├── tests/vscode-extension/ Tests for the extension's two backends, and for the page inside VS Code
├── tests/page/             Browser tests of both types (simulated model)
└── CLAUDE.md               Working rules and decisions, read automatically by Claude Code in this folder
```

## Domain and Product specifications

The Wells Fargo capability model has three levels: a **Domain** has one or more **Products**, and each Product's
business capabilities are its **Product Areas (PRAs)**, the lowest level. Sibling Products in a Domain are
neighbouring products. (Earlier documents call these L4 domain, L3 domain and L2 capabilities; the skills read
those terms and convert them when updating.)

| | Product specification | Domain specification |
|---|---|---|
| Covers | One Product | One Domain: its Products, summarised, and the Domain's own cross-product capabilities |
| Phases | 0 Intake, 1 Current PRAs, 2 Target PRAs, 3 Current applications, 4 Target applications, 5 Data strategy, 6 AI strategy, 7 NFRs, 8 Product Overview (written last), 9 Validation | 0 Intake, 1 Domain overview, 2 Principles, 3 Products and capabilities, 4 Shared platforms, 5 Integrations, 6 Data strategy, 7 AI strategy, 8 NFR standards, 9 Validation |
| Sections | 1 Product Overview, 2–3 PRA maps, 4–5 application landscapes, 6 Data Strategy, 7 AI Strategy, 8 NFRs | 1 Domain Overview, 2 Principles, 3 Products and Capabilities, 4 Shared Capabilities and Platforms, 5 Cross-Product Integrations, 6 Data Strategy, 7 AI Strategy, 8 NFR Standards |
| IDs | PRA-01…, APP IDs, AI-01…, NFR IDs | PRD-01 (Products), DCAP-01 (Domain capabilities), PRD-02 / PRA-03, PLT-01 (platforms), DP-01, INT-01, AI-01, NFR-01 |
| Required to start | Product name, Domain, scope, drivers | Domain name, scope, drivers |

Both add **9. Changes Since Previous Version** when updating an existing specification, then Appendices A–C.

- **Product Overview** (product, written last, section 1): 1.1 Product purpose, 1.2 Target state in brief, 1.3
  Current to target state (a table, then a diagram with one row per table row, each row coloured by the PRA's
  change type), 1.4 Application changes (a diagram coloured by TIME disposition), 1.5 Risks, dependencies and
  open items.
- **AI Strategy** (both): a table of AI use cases with Use case, Host application, AI platform, GALA ID, Human
  oversight, Data used and Status, from the architect only (there is no enterprise AI standard or MCP tool yet).
  A use case without a GALA ID says **Not Registered**: it may not be registered yet, so it isn't an open item
  and Validation doesn't flag it.
- **Published to ADS** (both): the data strategy's key entities table has a YES / NO column.
- **PRA and capability maps** (both) lay their boxes out horizontally, in rows of three, with the ID and name on
  two lines. In a Product, the current-state PRA map is coloured by maturity and the target-state map by change
  type. The **PRA-to-application mappings** put each PRA on the left with an arrow to each application that
  supports it, the applications stacked to its right, every box the same size, so arrows never cross (an
  application that supports several PRAs appears under each): the current state colours PRAs by maturity and
  applications by TIME; the target state shows only target applications, each saying what it replaces, coloured by
  disposition, with PRAs by change type (named on a third line). Each diagram has a one-line legend. A Domain's map colours its Domain capabilities by change type.

## How it works

1. **Choose the type.** The page opens with "What are you specifying?": Domain or Product. Everything after that
   follows the type: the form's labels and required fields, the phases, the template, the sample, the document
   and the skill. **Change type** in the header switches at any time; each type keeps its own saved work, so
   nothing is lost. `#domain` or `#product` at the end of the address opens a type directly.
2. **Architect context.** The form, top to bottom: **Start with what you have** (all optional: the AppInfo
   spreadsheet, a filled-in intake.md, and an existing specification to update, see "Updating an existing
   specification"), then the name (and, for a Product, its Domain), scope, business drivers, stakeholders and source
   material (optional, see "Building source material from your documents"). **More options**, closed by default,
   holds additional conventions and document control; it opens by itself when one of its fields has a value (the
   sample, saved work or an intake.md), unless you closed it. Hints are one line each; **More** shows the rest.
3. **Input gate.** If a required field is missing, generation stops before anything is sent to Claude and lists
   exactly what is needed. With a baseline attached, only the name (and the Domain, for a Product) is required.
4. **Phase-by-phase generation.** For each phase the page sends Claude the type's full skill text, a strict reply
   protocol, the architect's context and all previously approved sections. Claude answers with either:
   - `NEEDS_INPUT` and numbered questions. The phase pauses and **Approve** stays disabled. The architect
     answers, or chooses **Continue with open items** to finish the phase with what is known (see "Open items:
     finishing a specification later"). An empty answer is rejected.
   - `READY_FOR_REVIEW` and a section draft. The architect approves it or requests a revision.
5. **Progress tracker.** Each phase shows Not started / Generating / Needs your input / Ready for review /
   Approved, or in amber Approved with open items (n) / Approved with findings (n). Approved phases can be
   reopened; reopening a body section resets the phases that depend on every section (the Product Overview and
   Validation, or Validation alone for a Domain) so they are rebuilt from the new content.
6. **Deliverable.** The approved sections are assembled in the skill's output order (Document Control, sections
   1–8, section 9 when updating, Appendices A–C), with tables and rendered Mermaid diagrams. The result can be
   copied or downloaded as Markdown.

## Open items: finishing a specification later

Architects rarely have every answer up front. Nothing has to stop the specification: what isn't known yet is
marked where it belongs and finished later.

- **Continue with open items (Phases 0–7 for a Product, 0–8 for a Domain).** When a phase asks questions, answer what you can (add "owner: …" to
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
- **Product Overview (Phase 8 of a Product)** is always written. With open items it starts with a short
  *Specification status* paragraph and presents only what is decided. A Domain Overview is approved in Phase 1,
  so for a Domain the status goes at the start of Appendix B instead.
- **Validation (Phase 9)** completes every check the known content allows, lists every open item in Appendix B
  (Item | Section | What is needed | Depends on it | Owner) and adds one row, "Open items: Incomplete (N open)".
  If it finds an error in approved content, reopen that phase to correct it, or choose **Continue with
  validation findings**: each one is recorded as Fail in Appendix C with the correction needed.
- **The specification** shows it is unfinished: Document Control says "Draft — incomplete (N open items, M
  validation findings)", banners list the incomplete sections and the findings, and open items are highlighted.
- **Which phase.** On the page, every row of Appendix B (in the Validation phase and in the specification view)
  links to the phase whose section holds the item, for example **Phase 5 · Data strategy**. The link opens that
  phase at the highlighted item without reopening it. The downloaded Markdown has no links: the page works out the
  phase from the section the `[OPEN-nn]` marker is in, so any copy of the file opened in the tool gets them.
- **Finishing it.** In the specification view, the **Open items** panel lists every item, grouped by phase (with
  **Open phase**): type the answers you now have and click **Update specification**. You don't need to open the
  phase. Only the phases that raised or refer to those items are revised, every other item keeps its number, and
  the Product Overview (for a Product) and Validation run again for you to approve. Findings are corrected by
  reopening the phase concerned.
- **Finishing another time or on another machine.** Keep the downloaded or saved specification. Uploaded later as
  the **Existing specification** (under **Start with what you have**), or found in a workspace's `output/`, a
  specification this tool made and saved as "Draft — incomplete" offers **Finish open items**: its sections become
  the approved phases again (no model call), items raised at intake are restored from Appendix B, and the Open
  items panel picks up where it was left. Only the phases you answer items in are revised, then the tail phases;
  section 9 compares only those with the saved version, and the next minor version (for example 1.0 → 1.1) is
  proposed. The form needs its scope and drivers first (a workspace's intake.md fills them; otherwise **Analyze
  baseline** or type them). Anything else, or a finished specification, is a normal update: its open items are
  asked about first and recorded findings are proposed as corrections.

## Large specifications on the hosted page

The hosted page can send at most 256 KiB in one request. To stay under it without losing what a phase needs, each
phase gets the shared skill rules plus its own phase (C4 rules only where C4 diagrams are drawn), approved sections
with table-restating diagrams replaced by a note (C4 diagrams are always sent whole), earlier drafts of the same phase replaced by a note, and only the
parts of an existing specification that belong to this phase or haven't been covered yet (mapped by one small
model request). If a request is still too big, the page trims in a fixed order (diagrams, Domain context,
later-phase sections, Source material topics of approved phases) and, if that isn't enough, says which parts are
largest. When a specification is likely to be too large for Validation, a warning appears early and suggests the
VS Code extension.

**In VS Code** the 256 KiB limit doesn't apply: the limit comes from the model the extension uses. GitHub Copilot
reports each model's input limit, and Claude Code's models take 200,000 tokens; the page counts 3 bytes per token
and keeps 16,000 tokens for the reply (for example about 530 KiB with Claude Code). A model that reports no limit
keeps the hosted page's. The same trimming applies when a request would go over.

## Running it inside VS Code with GitHub Copilot or Claude Code (no claude.ai access needed)

For networks that can't reach claude.ai, `vscode-extension/` packages the same page as a VS Code extension.
It opens the page in a VS Code tab and sends model requests to Claude through GitHub Copilot (VS Code's Language
Model API) or Claude Code (its `claude` command, with its own sign-in). By default it uses Copilot when it offers a
Claude model, otherwise Claude Code; the page works the same either way. The libraries are bundled, so nothing loads
from public CDNs.
Install `vscode-extension/l3-archspec-generator.vsix` (version 0.13.10, VS Code 1.106 or later) with **Extensions → ... → Install from VSIX**,
then run **Architecture Spec Generator: Open**. The extension runs on its own: the page and both skills are bundled
inside the VSIX, so it doesn't need this project folder to be present. In VS Code, the model can also
call your MCP servers (Knowledge OS, enterprise NFR standards). See `vscode-extension/README.md`.

## Running it

- **In Claude (recommended):** open the published artifact. The page calls Claude directly
  (it asks for consent on first use).
- **On a regular desktop:** open `index.html` in any modern browser. Without a Claude
  connection the page switches to **manual mode**: *Copy prompt* → paste into a Claude chat
  → paste the reply back → *Use this response*. The gates and tracker work the same way.
  An internet connection is needed for the Markdown and Mermaid libraries (loaded from CDNs).

Work in progress is kept in the browser's local storage, separately for each type. **Start over** clears the
current type's work.

**Work saved by the earlier, single-type form** (before Domain and Product) is a product specification: the first
time the Product type opens, its form, source material and baseline are carried over, without a notice. Its
sections aren't carried over, because the phases changed. The earlier saved copy itself is left untouched. The VS Code extension does the same with the work it kept.

## Enterprise standards built into the skill

Both skills apply the Wells Fargo enterprise architecture standards to every specification, so architects
don't enter them on the form (the **Additional conventions** field is only for anything extra, such as naming standards):

- **TOGAF** terminology and concepts throughout.
- **TIME** (Tolerate, Invest, Migrate, Eliminate) for every current application, and for a Domain's shared
  platforms; new ones are shown as "New (not subject to TIME)".
- **WFCM naming conventions** for PRAs and Domain capabilities. No WFCM IDs are asked for, shown or invented at
  any level (Domain, Product or PRA); PRAs use PRA-01, PRA-02… and Domain capabilities DCAP-01… unless the
  architect supplies their own.
- **Markdown** as the document format, with Markdown tables and Mermaid diagrams.
  C4 System Context and Container diagrams use the C4 notation, drawn as Mermaid flowcharts: Mermaid's own C4
  diagram types place boxes on a fixed grid, so arrows and labels overlap.
- **Application IDs from Knowledge OS, then the AppInfo spreadsheet** (see "AppInfo spreadsheet" below). Otherwise
  the architect's ID, then the baseline's, then APP01, APP02… in inventory order (never reused). An application
  found in neither source is asked about first.
- **Application attributes from the same source as the App ID** (Product): Owner, Platform / Hosting, Build type,
  Lifecycle status, TIME disposition, Data classification, RPO, RTO and Champion app come from Knowledge OS or the
  AppInfo row the ID came from. The source wins over anything the architect wrote, and differences are listed
  under the table. An application in neither source is probably not in the CMDB: the phase uses what the
  architect's material gives and asks for the rest. With neither source loaded, Phase 3 first asks you to load
  AppInfo. A TIME disposition from the source is the starting target disposition, which you can change for the
  target state (a note under the dispositions table says so); otherwise it is proposed and you confirm it.
- **Knowledge OS first** for current-state application data and data classification when its MCP tool is
  available; otherwise the architect's input.
- **Enterprise NFR standards first** for NFRs when a matching MCP tool is available; otherwise the architect's input.
- **Reporting and analytics strategy** (data strategy phase): every target-state use case is classified as
  regulatory or non-regulatory and states whether an ADS (Approved Data Source) data product is leveraged, and
  every key entity says whether it is published to ADS (YES / NO).

If an MCP tool returns an error or doesn't respond within 2 minutes, the architect's input is used instead and the
specification notes that the tool was unavailable. If the architect hasn't provided that data, the phase pauses and asks.

MCP tools are only available in the VS Code extension. On the hosted page, the architect's input is used.

## AppInfo spreadsheet

Under **Start with what you have** → **AppInfo spreadsheet**, the first row on the form, upload your AppInfo export (.xlsx, or .csv) to look up official
application IDs:

- Only the sheet named **AppInfo** is used (other sheets are ignored), with a single header row. It must have the
  columns `distributed_id`, `mainframe_id`, `Dist (MF) ID` and `application_name`.
- The application attributes are read too when the columns are there: `tech_mgr` (Owner), `lifecycle`,
  `software_type` (Build type), `deploy_cur_src_bam` and `deploy_cur_mapped` (Platform / Hosting, joined with a
  comma), `time_disposition`, `data_classification`, `TRPC(RPO)` (an older export's `TRTC(RPO)` is read too), `TRTC(RTO)` and `champion`. The panel lists the
  ones it found under **Columns used**. They're used only for a row with an official App ID; a blank cell is asked about. Other columns
  aren't used.
- It's read on your machine with the JSZip library the page already uses (no spreadsheet library is added) and kept
  in memory for this session only: upload it each session.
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

**Source material** ("and product knowledge" or "and domain knowledge") is optional, and you don't have to type it. In three steps:

1. **Upload what you already have**: decks (.pptx), Word (.docx), PDFs, Markdown, Confluence pages exported as Word
   (.doc, which is HTML) or HTML, and application spreadsheets (.xlsx, .csv). Several at once; everything is read in
   the browser, and diagrams in decks, PDFs and Markdown are converted as for an existing specification. Documents
   are kept in memory only, so after reloading the page, upload them again to rebuild. Older binary `.doc`, `.ppt`
   and `.xls` files must be saved in the newer format first.
   **Applications**: a spreadsheet of applications fills the Applications table, or click **Paste application rows
   from Excel** to paste rows (tab-separated, or comma-separated with quoted values). Columns are matched by their headers in any order (application, ID, owner, platform or hosting,
   lifecycle or status); other columns are kept as details. Without a header row, columns are read in that order.
   IDs come from the AppInfo spreadsheet when it's uploaded.
2. **Build source material**: one model call per document (default model tier) lists what it states by topic, each
   line tagged with its document and where in it; one more call (complex tier) finds conflicts between documents or
   with the application list, and the most important facts no document covers. No MCP tools are called, and nothing
   is added that isn't in a document. You review it: untick lines, edit them, choose between conflicting values (or
   leave them for the phase to ask) and answer the gap questions you can. **Add to the form** puts it in the box as
   Markdown, with sources kept, closed by a marker line; your own notes stay below it under "Added by the architect"
   and are never overwritten when you add again.
3. **Anything else you know**: type into the box, or click **Use an outline** for the type's topic headings (the
   same as its Markdown template's). Empty headings are removed when generation starts.

If you build but don't add the result to the form, or change the review after adding it, **Start generation** asks
first. When updating an existing specification, lines are compared with it and marked New, Changed (with what the
baseline said) or Same; only new and changed lines are added, gaps the baseline answers are shown as answered, and
gaps it also lacks point to the Baseline coverage panel. The Applications table gets a "vs baseline" column, and
baseline applications missing from your list are kept and asked about in the target applications (or shared platforms) phase. The skill's "Source material built
from the architect's documents" section defines how the phases read the tags and markers.

Knowledge OS and an AppInfo spreadsheet enriched with domain data will be added as sources when they're ready.

## Filling the form from a Markdown file

Under **Start with what you have** → **Filled-in intake.md**, upload a Markdown file instead of typing into the form. Click
**Download template** for the chosen type's blank file (`templates/product-intake-template.md` or
`templates/domain-intake-template.md`):

- Each `##` heading fills one field: Product name and Domain (or Domain name), Scope boundary, Business drivers,
  Stakeholders, Additional conventions, Document control (`- Version: …` lines or a table) and Source material.
  Headings are matched loosely ("Scope", "1. Business Drivers" and "Domain (required)" all work), and the earlier
  "L3 domain name" and "Parent L4 domain" headings still work for a Product.
- Values can use any Markdown: lists, tables, bold. Use `###` or smaller for sub-headings inside a field.
- **Source material and domain knowledge** must be last: everything after its heading goes into the source
  material box, including `##` headings, so whole documents can be pasted there.
- Any other `##` section (for example "Risks") is added to the source material, so nothing is lost.
- **The templates are tables.** Drivers, Stakeholders and every Source material topic have a table whose columns
  match the table its phase writes, with the phase and the allowed values (TIME, change types, YES / NO…) in the
  guidance. Above each table is an example from the fictional sample, marked "Example (removed before
  generation)". There are no columns for IDs, application attributes, TIME dispositions, data classification or
  enterprise NFRs: those come from the specification, Knowledge OS, AppInfo and the NFR standards, or the phase
  asks. The Applications table is just Application, PRAs supported and Known issues. Prose still works under any
  heading.
- **Examples and blank rows never reach the model.** The page drops example tables, the template's blank rows,
  empty tables and unused headings when it reads the file, and again from the Source material box when generation
  starts (`js/intake-tables.js`).
- **Before you start** box, above Start generation: from the tables in Source material, what each phase will still
  ask about: blank columns (by row), values outside the allowed lists, and topics not filled in (not in update
  mode). It updates as you type, never blocks starting, and isn't shown for Source material that doesn't use the
  template's headings (a pasted document).
- Only the fields in the file are changed. The page lists what it filled and any required field still missing;
  when nothing is missing it offers **Start generation**, after you've reviewed the form.

This is separate from uploading a baseline: the intake file supplies new context; a baseline is an existing
specification to update. Both can be used together.

## Shared workspaces

A workspace is a folder a team shares (for example on SharePoint): one folder per Domain or Product, and a
`_shared` folder next to the workspace that every workspace uses.

```
<parent folder>
├── _shared/AppInfo.xlsx              the one AppInfo for every workspace (read only)
└── <workspace folder>
    ├── <Domain or Product folder>/
    │   ├── input/intake.md           fills the form; has the line "Type: Domain" or "Type: Product"
    │   ├── input/<documents>         go into Source material
    │   └── output/<name>-spec-v<version>.md, source-material.md, <name>-changes-v<version>.md
```

- **Opening one:** on "What are you specifying?", **Open a shared workspace…**. In a browser: the sample workspace, or
  a zip downloaded from SharePoint (select the workspace and the `_shared` folder next to it, then Download; with
  several workspaces in the zip the page asks which). In VS Code also **Open a folder** (a SharePoint folder synced
  by OneDrive, a network drive or a clone), and a SharePoint URL once the extension's SharePoint route is turned on.
- **Loading a folder** opens the right form, filled from `intake.md`: AppInfo from `_shared` next to the workspace
  (a workspace's own `_shared/`, the earlier layout, is used only if there is none next to it, with a note), the
  latest spec in `output/` as the existing specification, the documents in `input/` in Source material, and for a
  Product its Domain folder's latest spec as Domain context. If that latest spec is unfinished, the Existing
  specification line offers **Finish open items** (see "Open items: finishing a specification later"). While a workspace is open, a one-line bar at the top of
  the form shows the folder, where it saves, **Switch folder** and **Close workspace**.
- **Saving:** when Validation is approved, the spec is saved to `output/` as a new version with
  `source-material.md` and the full change log. Saved versions are never overwritten; if a colleague saved a newer
  one, you're warned and offered the next number. A spec started without a workspace can be saved into one with
  **Save to a workspace…** in the document view.
- **Attachments while reviewing:** **Attach files** under Requested changes or Your answers adds a document or a
  picture to Source material (under "Added by the architect") and, in a workspace, saves it to the folder's
  `input/`. See "Attaching files while reviewing" below.

## Writing your answers

**Your answers** and **Requested changes** work like a small Word document: **1.** numbering and **•** bullets,
indent and outdent, bold and italic, from the toolbar or the keyboard. Type `1. ` or `- ` at the start of a line
to start a list, Enter for the next item, Tab to indent it under the one above, Shift+Tab to go back a level. A
list copied from Word or a web page keeps its structure when pasted; anything else is pasted as plain text (this
works the same in VS Code). Your
reply is sent to Claude as Markdown, so it sees exactly which points sit under which.

## Attaching files while reviewing

**Attach files** under **Your answers** and **Requested changes** takes Word, PDF, PowerPoint, Markdown, text, a
spreadsheet, or a picture (PNG or JPEG). What a file says is added to Source material under "Added by the
architect", from that file, and used for that reply.

- A short document is added as written; a long one, or one with pictures, goes through the same extraction as
  Build source material, and only what it states is added.
- A picture (a diagram, a whiteboard photo, a screenshot of a table) is scaled down and re-encoded until it is at
  most 150 KiB, then read by the model. One that can't get that small, under 160 pixels or over 20 MB is refused
  with what to do. Pictures need a Claude connection that takes images (not copy/paste mode).
- **Keep attachments small.** Each request has a size limit (about 240 KiB on the hosted page; in VS Code, the
  model's, shown under Attach files), and a request over it stops generation. Source material goes with every
  later request, so one reply's attachments may add at most 48 KiB of text (in VS Code, about a fifth of the
  model's limit). More is refused before anything is sent, added to Source material or saved to `input/`.
  Long documents belong in **Build source material**.

## Updating an existing specification

Under **Start with what you have** → **Existing specification**, upload an existing specification of the chosen type (a product
specification, or an earlier L3 domain specification, for Product; a domain specification for Domain) in
Markdown, PowerPoint (.pptx) or PDF. If it looks like the other type, the page says so and offers to switch. The page then runs in update mode:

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
- **Analyze baseline** (optional, one model call, no MCP tools) shows a **Baseline coverage** panel: the type's
  areas, from document control to NFRs, each marked Found, Partial, Vague or Not found, with where it was found, what's missing,
  and a box to add what's missing. Your additions are sent labelled by area and take precedence over the baseline;
  the intake phase shows this coverage instead of analysing again. Gaps never block generation: the phases ask
  about anything still missing.
- **Generate draft from baseline** (optional, one model call per section) shows the existing document in the
  chosen type's structure without asking anything: gaps are marked Not in baseline, Vague, From diagram or
  Diagram only, and Appendix B counts the gaps. For a Product, the Product Overview is written last, limited to what
  was found. For a Domain, the sections are drafted in document order, the Domain Overview first from what the
  baseline states, keeping its Product, capability, platform and other IDs (PRD-01, DCAP-01, PLT-01… only where it
  has none), and Products are summarised, not specified. If the AppInfo spreadsheet is
  uploaded, application IDs are looked up in it (marked From AppInfo); otherwise, or when not found, missing IDs
  show as "Not in baseline: application ID". Applications are never numbered APP01 in the draft. You can highlight just the gaps,
  copy it or download it. It is labelled "Baseline draft: not validated, not for approval".
- **An existing specification is rarely complete.** The skill takes only what the baseline actually states, and in
  each phase asks you about anything missing, vague, contradictory or only shown in a diagram it couldn't read.

- Only the name (and, for a Product, its Domain) is required. They are pre-filled from the baseline when it's
  uploaded: from its Document Control table, a "Domain:" line, its title or prose such as "within the … Domain"
  (the earlier L3 / L4 wording is read too).
  **Analyze baseline** also fills the scope, drivers, stakeholders, author and reviewers from it, proposes the next
  major version and status Draft, and tags each "From the baseline" (or "Changed from the baseline" once edited).
  Values you've typed are never overwritten. The field descriptions switch to update mode: change only what's
  different. A baseline driver you delete from the drivers field is recorded as retired in section 9.
- Use the Baseline coverage panel for what the baseline never covered, and Source material for what has changed
  since it.
- Each phase starts from the baseline's matching section and updates it. Precedence: MCP tools where the skill
  makes them the first source (Knowledge OS, enterprise NFR standards), then your new input, then the baseline.
- Existing IDs are kept, nothing is dropped silently, and the Validation phase adds **9. Changes Since Previous
  Version**: the previous version (from the baseline) and the new one (from the form), then a short table with at
  most one row per section and change type. The full row-by-row log is a separate file,
  `<name>-changes-v<version>.md` (**Download full change log**, or saved with the spec in a workspace). Earlier
  terms and capability IDs are converted (CAP-03 becomes PRA-03) and recorded there.
- **Faster Validation:** each approved section is compared with the existing specification in the background as
  you approve it, so Validation only assembles section 9.

The skill's "Updating an existing specification" section defines these rules.

## Testing with sample data

Each type has a fictional sample from the same company, Harbor Point Insurance, and they agree with each other:
`samples/claims-management/` (Product) and `samples/policy-claims-domain/` (Domain: Policy & Claims Operations,
with Claims Management as one of its four Products). **Load sample data** loads the chosen type's sample, and
**Use sample baseline** its out-of-date version 1.0 for testing update mode and the baseline draft. The domain
baseline is deliberately incomplete, as older documents are: earlier L4 / L3 / L2 wording and CAP-nn IDs, drivers
without targets, "High availability" without a number, Retain / Replace instead of TIME, a `[TBC]` item, no AI
section, integrations only as a diagram, and Recoveries & Subrogation still inside Claims Management.

`samples/claims-management/` holds the Claims Management Product, including `baseline-spec-v1.0.md`, an out-of-date earlier version for testing update mode (**Use sample baseline**):
`form-values.md` lists what to type into each field, plus test notes describing what the finished
specification should contain. The sample is complete, so no phase should stop for missing input. Both samples are
filled-in templates, as an architect would write them: `claims-architect-input.md` and `domain-architect-input.md`
are their Source material tables, by name (no IDs), and **Load sample data** puts them straight into the source
material box. For the Product, it also loads the sample AppInfo (`samples/workspace/AppInfo.xlsx`), as an architect
would; what the product owner answers for applications that aren't in it is in `claims-cmdb-answers.md`, which
only auto-answer uses. `claims-source-material.md` holds the same facts as a document.
**Use sample documents** (in the Source material section) loads the same material split the way an architect's
documents usually are: a Markdown write-up, a Confluence page exported as HTML and an application spreadsheet (.csv)
with its columns in its own order. The spreadsheet gives a different extended-support date for ClaimCenter v8 on
purpose, so the conflict check can be seen. `scripts/build-sample.js` generates them.

The quickest way to test is the **Load sample data** button at the top of the form. It fills every
field, including the source material box. While the sample is loaded unchanged, the form also shows **Auto-answer the skill's questions**
(on by default). With it on, whenever a phase pauses, the page asks Claude to answer the questions as the
fictional product or domain owner with specific values (never leaving anything open) and continues the phase. Answers are shown in an
"Auto-answered for the sample" panel on each phase. In a sample test run the skill is also told to ask only
when a required fact is completely missing, and to settle edge cases itself using the simplest reading of the
source material. After 3 auto-answer rounds on one phase, a **Resolve automatically** button lets the skill
settle the remaining points. Auto-answer is never available for an architect's own data: editing any field turns it off.

To test filling the form from a file, upload `claims-intake.md`: it holds the same sample as one intake file
and fills the form identically, so auto-answer is still offered.

The button reads each sample's `sample.js`, generated from its Markdown files: after editing them, run
`node scripts/build-sample.js` (Product) or `node scripts/build-domain-sample.js` (Domain).

## Updating the skills

The two skills are built from parts, so a rule both types share is written once:

- `skill/shared/`: core rules, enterprise standards, the Domain / Product / PRA hierarchy, updating an existing
  specification, validation of open items, tone, and section 9.
- `skill/product/` and `skill/domain/`: each type's own head, scope, workflow, diagram conventions and output
  structure. Each `SKILL.src.md` lists its parts with `@include`.
- `skill/vars.json`: the few words that differ between the types inside shared parts (`{{NAME}}` in a part).

After changing any part, run:

```
node scripts/build-skill.js
```

It writes `skill/dist/product-architecture-spec/SKILL.md`, `skill/dist/domain-architecture-spec/SKILL.md` and
`skill/skill.js` (both, for the page). If a phase or section changes, update that type's phases in `js/types.js`
too; `tests/page/` checks they agree.

Three places need to stay in step:

- **This project** (`skill/`): the source of truth for the page and the extension.
- **The VS Code extension**: bundles both skills at build time. After changing a skill, rebuild the VSIX
  (`npm install && npm run package` in `vscode-extension/`) and reinstall it.
- **Your claude.ai account's skills** (`product-architecture-spec` and `domain-architecture-spec`, which replace
  `l3-domain-architecture-spec`): used when you run a skill directly in Claude, outside this page. Update them
  from `skill/dist/` separately.
