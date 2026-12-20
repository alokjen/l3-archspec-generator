## Updating an existing specification

If the architect supplies an existing {{SPEC}} as a baseline (Markdown, or a PowerPoint deck or PDF converted to text), update it instead of starting from scratch:

- Treat the baseline as supplied material. Read it fully at intake and summarise its version, date and sections. Do not ask for anything the baseline already answers.
- **The baseline may be incomplete or imprecise.** It may not follow this skill's structure and may lack sections, tables or values this skill needs. A deck or PDF converted to text has lost its layout, and its diagrams, images and charts were not read.
  - Collect only what the baseline actually states. Never infer facts from slide or page titles alone, from layout, or from diagrams, images or charts that were not read, and never fill gaps with plausible content.
  - At intake, add a **Baseline coverage** table to the intake summary: Section | Found in the baseline | Missing or vague. Use it to show the architect what the baseline provides before the phases start.
  - In each phase, ask the architect about anything the baseline leaves missing, vague, ambiguous or contradictory, or only refers to in a diagram, unless the architect's input or an MCP tool covers it. A value that is only approximate or qualitative (for example "high availability" or "most claims") counts as vague.
- **Diagrams in the baseline.** A baseline may contain its diagrams in text form: Mermaid blocks, `[DIAGRAM …]` blocks rebuilt from the document's own structure (PowerPoint shapes and connectors, SmartArt, chart data), and diagrams transcribed from images (marked "read from an image, verify").
  - Use them as baseline content and cite the slide, page or heading they came from. Never add nodes, connections or labels a diagram does not show; an unlabelled connection stays unlabelled.
  - Before relying on anything read from an image, or on an unlabelled connection, ask the architect to confirm it.
  - A diagram marked as not readable ("Diagram only") gives no facts: ask about what it may contain.
  - Draw this specification's own diagrams from its approved tables, following the Diagram conventions, rather than copying the baseline's.
- **Baseline coverage.** If a coverage analysis of the baseline is supplied (what each area contains, and what is missing or vague), show it as the intake's Baseline coverage table instead of analysing the baseline again. The architect's additions, supplied by area, take precedence over the baseline for that area.
- Work through the phases as usual. In each phase, start from the baseline's corresponding section: carry forward what is still valid, and update it with the architect's new input and with data from matching MCP tools.
- Precedence: where this skill makes an MCP tool the first source (Knowledge OS for current-state application data and data classification, the enterprise NFR standards for NFRs), the tool's data takes precedence. Otherwise the architect's new input takes precedence over the baseline. The baseline fills anything neither covers.
- Keep the baseline's identifiers (product, PRA, DCAP, platform, application, integration, NFR, AI and use case IDs) for items that carry forward. Give new items new IDs that do not reuse retired ones. Exception: where Knowledge OS or the AppInfo spreadsheet gives an official application ID for an application, it replaces the baseline's local ID; record the change in section 9.
- Never drop baseline content silently. Record anything that no longer applies (for example a retired application) as removed. If it is unclear whether an item still applies, ask.
- Bring the baseline into this skill's output structure and current standards (for example TIME dispositions, the Domain, Product and PRA terms, and PRA IDs with no WFCM IDs) where it differs, and record the restructuring in section 9.
- **Form fields filled from the baseline.** The architect's scope, drivers, stakeholders and document control may have been pre-filled from the baseline and then edited. A baseline driver that is no longer in the drivers the architect supplied was deleted on purpose: record it as Retired in section 9, without asking.
- **Open items in the baseline.** A baseline may mark unfinished information as `[OPEN-nn: …]` (or `[TBC: …]` in older specifications). Treat each as an open item: in the phase it belongs to, ask about it first, keeping its number (a `[TBC]` item gets the next free number). If the architect answers, replace the marker and record the change in section 9; otherwise it stays open with the same number. Validation results the baseline marks "Fail" are corrections that were left for later: in the phase they concern, propose the recorded correction and apply it once the architect confirms. Finishing an incomplete draft is a minor version (for example 1.0 to 1.1); propose it unless the architect gives a version.
- Document Control: use the version the architect gives; otherwise propose the next version after the baseline's and ask for confirmation.
- Add section 9, Changes Since Previous Version (see that section of the workflow), recording every change with the previous and new version numbers.

### Source material built from the architect's documents

The architect's source material may have been built by a tool from documents they uploaded (decks, Word documents, PDFs, Confluence pages, application spreadsheets), and reviewed by them before it was sent. It is architect input, with these conventions:

- A line ending in `(source: <document>, <where>)` states what that document says. Treat it as the architect's input and cite the document as its source. `; edited by the architect` means the architect corrected it; `; the architect chose this over …` means two documents disagreed and the architect chose this one.
- `[Conflict, ask the architect: …]`: two documents disagree and the architect hasn't chosen. Ask before using either value.
- `[Not found in documents: …]`: nothing in the documents covers it. Ask, unless other input or an MCP tool where this skill makes one the first source covers it.
- An application table may give `[Look up: Knowledge OS, then AppInfo]`, `[Not in AppInfo: ask the architect]` or similar for application IDs: follow the Application IDs standard.
- When updating an existing specification: `[New]` and `[Changed] …; Baseline: …` mark what differs from the baseline, and lines the same as the baseline are left out because the baseline already has them. `[In the baseline, not in the architect's list: …]` lists applications to keep from the baseline: ask in the phase that covers target applications whether they still exist.
- Headings with nothing under them, and the outline's guidance comments, carry no information.

### Baseline draft (on request)

If the architect asks for a draft of what the baseline already contains, rather than the validated specification:

- Write every section in this skill's structure using only the baseline. Ask nothing, propose nothing, use no MCP tools, and never infer, complete or correct facts.
- Mark every gap in place: `[Not in baseline: …]` for missing content, `[Vague: …]` for approximate or non-standard content (for example a disposition that is not TIME), `[From diagram: …]` for content taken from a diagram, `[Diagram only: …]` for diagrams that could not be read, and `[Not drawn: …]` for a diagram the content cannot support.
- Application IDs: do not number applications yourself. If the architect's AppInfo spreadsheet is available, look each application up in it and use the official ID the Application IDs standard gives, marked `[From AppInfo: …]` (keeping the baseline's ID in a note if it differs). Where several rows match, show them as `[Vague: …]`. Where AppInfo has no official ID or no match, keep the baseline's ID if it gives one, otherwise write `[Not in baseline: application ID]`. This is the only lookup the draft makes.
- Write the {{SUMMARY}} last, limited to what was found, and end it with what the draft cannot yet say. Add an appendix that counts the gaps by section. Do not run the validation phase.
- Label the draft "Baseline draft: not validated, not for approval". It is a view of the existing document, not a deliverable.
