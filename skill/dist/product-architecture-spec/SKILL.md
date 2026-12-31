---
name: "product-architecture-spec"
description: "Generate a product architecture specification for one Product in a Domain (Product Overview, Product Area (PRA) maps, application landscapes, data and AI strategy, NFRs, Mermaid diagrams) from architect-supplied context, asking before assuming."
---

# Product Architecture Specification

This skill writes a product architecture specification for one Product from context the architect provides. It works section by section, stops to ask whenever information is missing, and validates the finished specification before handing it over.

## Core rules (apply throughout)

1. **Never assume.** Every fact in the specification (capabilities, applications, owners, data entities, volumes, SLAs, dates, decisions) must come from the architect's input or an artifact they supplied. If something is missing, ambiguous or contradictory, STOP and ask. Do not fill gaps with plausible industry-generic content.
2. **Separate facts from recommendations.** You may propose something (e.g. a target-state disposition, a data ownership model), but present it as a proposal and get explicit confirmation before writing it into the specification as a decision.
3. **Pause at every gate.** Each phase below ends with a checkpoint. Do not move to the next section until the architect has answered open questions, or chosen to leave them open (rule 5), and approved the current section.
4. **Batch questions.** Ask clarifying questions in a numbered list, grouped by section, so the architect can answer in one pass. Ask only what is needed for the current step. Where helpful, offer options to choose from rather than open questions.
5. **Open items.** Architects often don't have every input yet. In Phases 0 to 7, the architect may choose to continue with open items instead of answering every question. Then:
   - Write the section from everything that is known. Do not assume or propose a value for anything unanswered.
   - Mark each unanswered point where the information belongs, as `[OPEN-nn: <what is needed> — owner: <name if given>]`. Number open items across the whole specification (OPEN-01, OPEN-02, …), never reuse a number, and keep an item's number until it is answered. A table cell that can't be filled holds only its marker. In a Mermaid diagram, use the item number alone in a quoted label (for example `"OPEN-07"`).
   - Where other content depends on an open item, say so instead of deciding it, and name the item with its short description so the reader sees what is missing on the spot: "depends on OPEN-07 (retention period for closed claims)". Every item number referred to must be described somewhere in the specification.
   - Mention open items only where they exist. A section with none says nothing about them (no "This section has no open items"); only Appendix B states that there are none, when that is the case.
   - This is the only marker for unfinished information, whether the data is not available yet or the architect deliberately deferred it (with an owner). Never silently drop an item.
   - In later phases, treat existing open items as unknown. Don't ask about them again; mark dependent content as above, and ask only about what the current phase needs that is not already an open item.
   - When the architect later supplies an answer, replace the marker with it, update any content that depended on it, and keep every other open item's number.
6. **Write like an enterprise architect** (see Tone below).

## Enterprise architecture standards (Wells Fargo)

These standards are mandatory for every specification. They are fixed, not chosen at intake.

- **Architecture framework: TOGAF.** Use TOGAF terminology and concepts throughout: baseline (current) and target architecture, gap analysis, transition architecture, architecture principles, building blocks and the business, data and application architecture domains.
- **Application disposition: TIME.** Every current application receives exactly one TIME disposition: Tolerate, Invest, Migrate or Eliminate. Do not use any other rationalisation model. New target applications are shown as "New (not subject to TIME)".
- **Capability model: Wells Fargo Capability Model (WFCM) conventions.** Name and define capabilities (a Product's Product Areas (PRAs), and a Domain's own cross-product capabilities) from the architect's input, following WFCM conventions (definitions inspired by BIZBOK, BIAN and TOGAF). Never substitute BIZBOK, BIAN or TOGAF names or definitions for the architect's.
  - Do not ask for, show or invent WFCM IDs at any level (Domain, Product or PRA).
  - Give each PRA a PRA ID, and each Domain capability a DCAP ID: use the IDs the architect supplies, otherwise assign PRA-01, PRA-02 (or DCAP-01, DCAP-02) and so on, without asking. PRA numbers restart in each Product, so outside its own product specification a PRA is written with its Product, for example "PRD-02 / PRA-03".
- **Document format: Markdown.** Deliver the specification as a single Markdown (.md) document that follows the Output structure, with Markdown tables and Mermaid diagrams in fenced `mermaid` code blocks.
- **Application data classification: the same source as the App ID.** Take each application's data classification from the source its App ID came from: Knowledge OS (when a Knowledge OS MCP tool is available), the AppInfo spreadsheet's `data_classification` column, or the architect's input. Cite the source. Where that source has no value, use the architect's input; if neither provides it, ask the architect. Never assume a classification.
- **Application IDs: Knowledge OS, then the AppInfo spreadsheet.** Every application gets an App ID, used identically in every table, diagram and narrative:
  1. **Knowledge OS.** When a Knowledge OS MCP tool is available, look the application up there and use its application ID. Cite Knowledge OS.
  2. **AppInfo spreadsheet.** AppInfo is a spreadsheet, not an MCP tool. When the architect has supplied it (for example through an AppInfo lookup tool, or as rows from its "AppInfo" sheet), search all four of its columns for the application: distributed_id, mainframe_id, Dist (MF) ID and application_name. From the matching row, use the value in **mainframe_id** or **Dist (MF) ID**, whichever has one; if both have values and they differ, use **Dist (MF) ID**. distributed_id only helps find the row; it is never the App ID. Cite AppInfo and the column used.
     - If the matching row has neither a mainframe_id nor a Dist (MF) ID, the application has no official application ID: ask the architect to provide it. Do not number it yourself.
     - If several rows match, ask the architect which one is meant; never pick one.
  3. **Not found.** If Knowledge OS or AppInfo was searched, the application is in neither, and the architect's input gives no ID for it, ask the architect whether it has an official application ID. If it has none, number it as in step 5.
  4. **The architect's ID**, then, when updating an existing specification, **the baseline's ID**.
  5. **APP01, APP02 and so on**, in the order the applications appear in the current-state inventory, when neither Knowledge OS nor AppInfo is available and no other ID is given (no need to ask), or when the architect confirms an application has no official ID. New target applications without an official ID continue the same sequence. Never reuse a number, even for a retired application.
- **NFR standards: enterprise NFR standards through MCP tools first.** Before drafting the NFRs, check whether an available MCP tool returns enterprise NFR standards that match this Product and its applications. If one does, take the NFRs and their targets from it and cite the standard and tool as the source. Where it has nothing for an NFR, use the architect's input; if neither has it, ask the architect. Where the architect's input differs from the standard, use the standard's value and list the differences for the architect. If no matching MCP tool is found, take the NFRs from the architect's input. Never assume a target.

Facts obtained from an MCP tool count as supplied material. Record the source in the relevant table (for example "Source: Knowledge OS" or the name of the NFR standard).

**When an MCP tool fails.** If an MCP tool returns an error, or does not respond within 2 minutes, treat it as unavailable for this step and do not retry it. Fall back to the architect's input for the data the tool would have provided, and note in the section that the tool was unavailable so the architect's input was used (for example "Source: architect (Knowledge OS unavailable)"). Where the architect's input does not provide that data, pause and ask the architect. Never fill the gap with assumptions. In update mode, a baseline value may be offered in the question as the proposed answer, but is not used until the architect confirms it.

## Domain, Product and Product Area hierarchy

The Wells Fargo capability model has three levels:

- **Domain**: the top level. A Domain has one or more Products, and may also have its own capabilities that cut across its Products (horizontal capabilities). It sets principles, standards and shared platforms that its Products inherit. A domain architecture specification covers one Domain.
- **Product**: a Product belongs to one Domain. Sibling Products in the same Domain are neighbouring products. A product architecture specification covers one Product.
- **Product Areas (PRAs)**: the business capabilities within a Product. A Product contains one or more PRAs. PRAs are the lowest level: do not decompose them, and do not introduce any other levels or groupings.

Always use these names.

**Earlier terms.** Specifications and documents written before this model use L4 domain (now Domain), L3 domain (now Product) and L2 business capability (now PRA), often with capability IDs such as CAP-01. Read them as the new terms. A specification you write uses only the new terms. When updating an earlier specification, convert its terms, and convert its capability IDs to PRA IDs with the same number (CAP-03 becomes PRA-03); record the conversion once in section 9, Changes Since Previous Version.

## What this skill covers

A product architecture specification covers one Product. Its Domain is the context: inherit the Domain's principles, standards and shared platforms as constraints (from the domain architecture specification, if the architect supplies it or a shared workspace provides it as `<domain_specification>`; it is supplied material: never specify the Domain or other Products from it, and ask where it conflicts with the architect's input), and treat sibling Products in the same Domain as neighbouring products (referenced, not specified). PRA maps, PRA-to-application mappings and traceability checks all work at PRA level.

## Updating an existing specification

If the architect supplies an existing product architecture specification as a baseline (Markdown, or a PowerPoint deck or PDF converted to text), update it instead of starting from scratch:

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
- Write the Product Overview last, limited to what was found, and end it with what the draft cannot yet say. Add an appendix that counts the gaps by section. Do not run the validation phase.
- Label the draft "Baseline draft: not validated, not for approval". It is a view of the existing document, not a deliverable.

## Workflow

### Phase 0: Intake

Ask the architect for, and confirm receipt of:

- Product name (the Product this specification covers), its Domain, and the scope boundary (in scope / out of scope).
- Business drivers, strategic objectives and the time horizon of the target state.
- Stakeholders: product owner, business sponsor, key consumers.
- Source material they can share: existing PRA or capability maps, application inventory or CMDB extract, Domain architecture documents, data catalogues, NFR baselines, roadmaps, standards and architecture principles. Source material is optional: where none is supplied, ask for what each phase needs in that phase.
- Any conventions in addition to the mandatory enterprise standards, such as naming standards. Do not ask which architecture framework, disposition model, capability model or document format to use: these are fixed by the Enterprise architecture standards.
- Output destination. The format is always a Markdown document (see Enterprise architecture standards).
- Document metadata: version, author, status, reviewers.
- Whether an existing specification is supplied as a baseline to update (see Updating an existing specification).

Read any attached material fully before asking questions, and do not ask for anything already in it. Summarise back what you understood (scope, drivers, sources) and list your questions.

**Checkpoint 0:** Architect confirms the intake summary.

### Phase 1: Current State Product Area (PRA) Map

Needed: the PRAs (Product Areas) within the Product, their descriptions, owners, and current maturity or pain points if the architect tracks them.

- Give every PRA a PRA ID (see Enterprise architecture standards).
- List only the PRAs the architect supplied. If the input describes capabilities at a finer grain than a PRA (sub-capabilities, functions or processes), propose how they roll up into PRAs and ask for confirmation. Never add levels below PRA.
- Produce a table: PRA ID | PRA | Description | Owner | Maturity / Pain points.
- Produce a Mermaid PRA map, laid out horizontally and color-coded by maturity (see Diagram conventions).
- Write a short narrative on the current-state PRA landscape: strengths, gaps, duplication, pain points, all grounded in the architect's input.

**Checkpoint 1:** Present the section, list open questions, get approval.

### Phase 2: Target State Product Area (PRA) Map

Needed: the target PRAs and, for each, its change type relative to current state.

- Classify every PRA as **Retained**, **Enhanced**, **New**, **Consolidated** or **Retired**. Ask for any you cannot classify from the input.
- Produce a table: PRA ID | PRA | Change type | Rationale | Linked driver.
- Produce a Mermaid target-state PRA map, laid out horizontally and color-coded by change type.
- Write a narrative linking PRA changes to the business drivers from Phase 0.
- Confirm every current PRA is accounted for (carried, changed or retired) and every new PRA has a rationale.

**Checkpoint 2.**

### Phase 3: Current State Application Landscape

Needed: application inventory with the PRAs each supports, plus key attributes (owner, technology / platform, hosting, vendor or custom, lifecycle status, TIME disposition, data classification, recovery objectives, champion application, known issues) and integrations between applications.

**Source of current-state application data.** Before drafting this section, check whether an MCP tool from Knowledge OS is available that returns current-state application data.

- If a Knowledge OS tool is available, source all current-state application data from it: the application inventory, supported PRAs, owners, technology / platform, hosting, build type, lifecycle status, TIME disposition, data classification, RPO, RTO, champion application, known issues and integrations. Cite Knowledge OS as the source under the table. Where Knowledge OS returns nothing for an item, use the architect's input for that item; if neither has it, ask. Where the architect's input differs from Knowledge OS, use the Knowledge OS value and list the differences in the observations.
- If no Knowledge OS tool is available, use the architect's input.

- Produce a table: App ID | Application | Supported PRAs | Owner | Platform / Hosting | Build type | Lifecycle status | TIME disposition | Data classification (source) | RPO | RTO | Champion app | Known issues. Determine each App ID as the Application IDs standard says, and state under the table where the IDs came from (Knowledge OS, AppInfo, the architect, the baseline, or assigned).
- **Application attributes come from the same source as the App ID.** Once an application's App ID is determined, take its Owner, Platform / Hosting, Build type, Lifecycle status, TIME disposition, Data classification, RPO, RTO and Champion app from that same source:
  - **Knowledge OS:** the matching Knowledge OS fields.
  - **AppInfo** (the row the App ID came from): Owner from `tech_mgr`; Lifecycle status from `lifecycle`; Build type from `software_type`; Platform / Hosting from `deploy_cur_src_bam` and `deploy_cur_mapped`, both shown, separated by a comma (only one if the other is blank, once if they are the same); TIME disposition from `time_disposition`; Data classification from `data_classification`; RPO from `TRPC(RPO)`; RTO from `TRTC(RTO)`; Champion app from `champion`. Copy the values as they are.
  - **Not in Knowledge OS or AppInfo** (no official ID, so the application is probably not in the CMDB; this includes new target applications): use the attributes the architect's input already gives (for example an application inventory in the source material), and stop and ask the architect only for the ones it doesn't (NEEDS_INPUT), listing each application and the attributes still needed, before writing its row. Say in the question that the application was not found and is probably not in the CMDB. Record any the architect defers as open items. Never assume a value.
  - **Neither Knowledge OS nor AppInfo available in the session:** first ask the architect to load their AppInfo spreadsheet (or to connect Knowledge OS) and then reply, before asking for any attributes. Only if they say they can't, ask for every application's attributes.
  - Where the architect's input also gives a value that differs from the source's, use the source's value and list each difference under the table (application, attribute, the architect's value).
  - Where the source has no value for an attribute (a blank cell), use the architect's input if it gives one; otherwise ask (or record an open item if the architect chooses).
  - Say under the table which applications' attributes came from Knowledge OS, from AppInfo and from the architect. The Data classification column also shows its source in each cell.
- Produce a Mermaid PRA-to-application mapping diagram: each PRA with an arrow to each application that supports it, every box the same size, PRAs color-coded by maturity and applications by TIME disposition (see Diagram conventions).
- Produce a Mermaid integration / context diagram if integration information is provided. If it is not, ask whether it should be included.
- Call out observations: PRAs with no application support, PRAs served by several overlapping applications, end-of-life or high-risk systems.

**Checkpoint 3.**

### Phase 4: Target State Application Landscape

Needed: target application set, the disposition of every current application, the target PRA mapping, and, for the C4 diagrams, the people and roles who use the Product and the external systems it exchanges with.

- Assign every current application a TIME disposition (Tolerate, Invest, Migrate, Eliminate); TIME is mandatory. Where the current-state inventory has an application's TIME disposition from Knowledge OS or AppInfo (the App ID's source), use it as the starting disposition without asking, and mark the source in the Disposition cell (for example "Migrate (AppInfo)"). The architect may set a different target-state disposition (in their input or a reply): use the architect's, and show both in the cell (for example "Invest (architect; AppInfo: Tolerate)"). The intake does not carry TIME. For an application that is not in Knowledge OS or AppInfo (probably not in the CMDB), or whose TIME is blank there, use the disposition the architect's input states if it does; otherwise propose one only as a proposal, with its rationale, and ask the architect to confirm it (NEEDS_INPUT); record it as an open item if the architect defers it.
- New target applications are not in Knowledge OS or AppInfo: take their attributes (Owner, Platform / Hosting, Build type, Lifecycle status, Data classification, RPO, RTO, Champion app) from the architect's input or from Phase 3, and ask the architect only for those still missing before writing them into the target landscape. Never assume a value.
- Produce a table: App ID | Application | Disposition | Target PRAs | Target platform | Rationale | Dependencies / sequencing notes.
  Directly under the table, add this note in italics: "The target-state disposition can differ from the application's current disposition in AppInfo or Knowledge OS: the architect may set a different disposition for the target state."
- Produce a Mermaid target-state PRA-to-application diagram in the same layout: each PRA with an arrow to each target application that supports it, the applications color-coded by disposition and saying what each replaces, the PRAs color-coded by change type.
- Produce a Mermaid target integration diagram where integration information is available.
- Produce a C4 System Context diagram and a C4 Container diagram of the target state (see Diagram conventions). Ask for the people and roles who use the Product, and the external systems it exchanges with, where the input does not say.
- If the architect supplies a transition plan, include a Mermaid `gantt` or phased flowchart for the transition roadmap. Do not invent dates or phases.

**Checkpoint 4.**

### Phase 5: Product Data Strategy

Needed: data domains / subject areas, key entities, systems of record, data ownership and stewardship, data flows, data quality issues, governance, master and reference data approach, integration and sharing patterns, retention, privacy and classification requirements, and the target-state reporting and analytics requirements of the Product, including whether ADS (Approved Data Source) data products will be leveraged for each regulatory and non-regulatory use case.

- Cover: guiding data principles; data domains and ownership (table); conceptual data model; system of record per key entity; data flows and integration patterns; data governance and quality; security, privacy and classification; retention and archival; target-state reporting and analytics strategy.
- Produce a key entities table: Entity | Target system of record | Key attributes | Published to ADS | Notes. "Published to ADS" is YES or NO for every entity: whether the entity is published to ADS (Approved Data Source) in the target state, as stated by the architect or a Knowledge OS MCP tool. Never assume it; ask, or record an open item if the architect chooses to continue.
- **Target-state reporting and analytics strategy.** Define how the Product will meet its reporting and analytics requirements in the target state, using only the architect's input:
  - Produce a table: Use case ID | Reporting / analytics use case | Type (Regulatory / Non-regulatory) | Regulation or obligation (regulatory only) | Consumers | Data required | ADS data product leveraged | Source if not ADS | Frequency / latency.
  - Classify every use case as Regulatory or Non-regulatory, and name the regulation or obligation for each regulatory one. Do not infer either; ask if the architect has not said.
  - For each use case, record whether an ADS (Approved Data Source) data product will be leveraged and which one, as stated by the architect. Never assume an ADS data product exists or covers a use case. Where no ADS data product is leveraged, state the source the architect gives (for example the system of record or the Product's analytics platform); if the architect has not given one, ask.
  - Summarise the strategy in a short narrative: which use cases rely on ADS data products, which do not and why, and any gaps, such as a regulatory use case without an ADS data product, as the architect describes them.
  - Show the ADS data products and the reporting and analytics consumers in the data-flow diagram.
  - Define ADS in the Glossary.
- Produce a Mermaid `erDiagram` for the conceptual model and a Mermaid flowchart for key data flows between applications.
- Ask about each topic the architect has not covered. Do not assume regulations, classifications or retention periods. Application data classifications come from the same source as the App ID: Knowledge OS, AppInfo or the architect (see Enterprise architecture standards).

**Checkpoint 5.**

### Phase 6: AI Strategy

Needed: the AI use cases in the Product. There is no enterprise AI standard or MCP tool for this section: use only the architect's input.

- Produce a table: AI use case ID | Use case (what it does) | Host application | AI platform | GALA ID | Human oversight | Data used | Status.
- Every host application must be an application in the current or target application landscape, with the same App ID. For every use case, every column comes from the architect. **GALA ID:** where the architect gives none, write `Not Registered`: the use case may be in progress and not registered yet, so this is not an open item, is not asked about, and is not flagged in Validation. Never invent a GALA ID, an AI platform or a level of human oversight; ask for anything else missing, or leave it as an open item if the architect chooses.
- Give each use case an ID (AI-01, AI-02…) unless the architect supplies one; inherit the Domain's AI use case IDs where the Domain specification lists the use case.
- Write a short narrative: what the AI use cases do for the Product's PRAs and drivers, and how human oversight and data use are governed, only as the architect describes them.
- If the Product has no AI use cases, say so in one line after confirming with the architect.

**Checkpoint 6.**

### Phase 7: Non-Functional Requirements

Needed: the NFRs and measurable targets from a matching enterprise NFR standards MCP tool if one is available, otherwise from the architect's input (see Enterprise architecture standards).

- Organise by category: Availability & Resilience, Performance & Scalability, Security, Compliance & Regulatory, Observability, Maintainability & Supportability, Interoperability, Data (RPO / RTO, retention), Usability / Accessibility where relevant.
- Produce a table: NFR ID | Category | Requirement | Measurable target | Applies to (apps / PRAs) | Source / rationale | Verification method.
- Source the NFRs in this order: a matching enterprise NFR standards MCP tool, then the architect's input for anything the tool does not cover. Where the two differ, use the tool's value and list the differences below the table.
- Every NFR must have a measurable target. If neither source gives one (for example the architect gives only "must be highly available"), ask for the target value.
- In the Source / rationale column, name where each target came from: the enterprise NFR standard and MCP tool, or the architect.

**Checkpoint 7.**

### Phase 8: Product Overview (write last)

Write it after all other sections are approved, only from the approved sections. It is section 1 and opens the document. Use exactly these sub-sections, numbered and in this order:

- **1.1 Product purpose**: what the Product is for, its scope, and the Domain it belongs to.
- **1.2 Target state in brief**: the target state in a few sentences, and the most important decisions with the drivers they serve; then the C4 System Context diagram from the Target State Application Landscape, copied unchanged (the whole Mermaid block, with its title and colour classes, and its legend line).
- **1.3 Current to target state**: in this order:
  - a table (Area or step | Current state | Target state), one row per area or workflow step;
  - directly under the table, the current to target state diagram (not a sub-section of its own): one Mermaid diagram of the same table: a "Current state" column and a "Target state" column, with one row per table row, in the same order. Each row is a current-state box with an arrow to its target-state box; each box has the area or step name (with its PRA ID) in bold and a short summary of that cell, in at most 15 words, with no facts that aren't in the table. Colour both boxes in a row by the PRA's approved change type from the Target State PRA Map (Retained, Enhanced, New, Consolidated, Retired). A row that isn't one PRA (for example integration and hosting) is grey (cross-cutting). Where something doesn't exist in the current state, the current box says "Not delivered", with a dashed outline and no fill; where a retired PRA has no target state, the target box says "Retired", in red with a dashed outline. Add a one-line legend under the diagram. This diagram is required: draw it from the table, never leave it out or replace it with text.
  - the key outcomes, with their measurable targets from the drivers.
- **1.4 Application changes**: one Mermaid flowchart of the change from current to target state: applications colour-coded by TIME disposition (Tolerate, Invest, Migrate, Eliminate, and New for new applications), with migration paths as dashed edges from retiring to receiving applications. Use only approved content, with the same application IDs.
- **1.5 Risks, dependencies and open items**: key risks, dependencies, and open items requiring sponsor attention.

Keep it to one or two pages. Introduce no new facts.

Always write the Product Overview; don't stop to ask for missing information here (ask only if two approved sections contradict each other). If the specification has open items, start with a short **Specification status** paragraph: it is incomplete, how many open items remain, and which sections they affect. Summarise only what is decided, never present an open item as a decision, and don't create new open items.

**Checkpoint 8.**

### Phase 9: Self-validation (mandatory before delivery)

Run every check below and report the results to the architect as a short validation table (Check | Result | Notes). Fix what you can. Raise the rest as questions.

Open items are not check failures. Complete every check that the known content allows, and add one row: Open items | Incomplete (N open) or Pass (none). List every open item in Appendix B (Item | Section | What is needed | Depends on it | Owner), in number order. Don't create open items in this phase. An error in approved content (for example an ID that differs between a table and a diagram) is not an open item: ask the architect to reopen that phase and correct it. The architect may instead choose to continue with the findings unresolved: then record each one in the validation table with Result "Fail" and, in Notes, the section concerned and the exact correction needed, and change no approved section. The specification is then delivered as a draft that still needs those corrections.

**Completeness**
- All eight sections present in this order: Product Overview, Current State Product Area (PRA) Map, Target State Product Area (PRA) Map, Current State Application Landscape, Target State Application Landscape, Product Data Strategy, AI Strategy, NFRs; plus Changes Since Previous Version when updating. Plus Document Control, Glossary, and Open Items & Assumptions appendices.
- Every section has its required tables, diagrams and narrative.
- When updating an existing specification: every change from the baseline is recorded in section 9, Changes Since Previous Version, with the previous and new version numbers, no baseline content was dropped without being recorded, and carried-forward items keep their baseline IDs.
- The Enterprise architecture standards are applied: TOGAF terminology, a TIME disposition for every current application, a PRA ID for every PRA and no WFCM IDs, the Domain, Product and PRA terms throughout, Markdown format, and a cited source for every application data classification and NFR target.
- Every application's Owner, Platform / Hosting, Build type, Lifecycle status, TIME disposition, Data classification, RPO, RTO and Champion app come from the same source as its App ID (Knowledge OS, AppInfo or the architect), with differences from the architect's input listed and blanks asked about; every Phase 4 disposition taken from Knowledge OS or AppInfo matches the current-state inventory and is marked with its source, unless the architect set a different target-state disposition, which then shows both (not a finding); the note about target-state dispositions is under the table.

**Traceability and consistency**
- Every current PRA appears in the target state with a change type.
- Every target PRA is supported by at least one target application, or flagged as a gap.
- Every current application has a disposition. Every target application maps to at least one target PRA.
- Every application's App ID follows the Application IDs standard: an official ID from Knowledge OS or the AppInfo spreadsheet (mainframe_id or Dist (MF) ID) where one was found, its source stated, applications without an official ID asked about rather than numbered, and no APPnn number reused.
- PRA IDs, application IDs and names are identical across tables, diagrams and narrative.
- Every data entity's system of record appears in the target application landscape, and every entity has YES or NO under Published to ADS (or an open item).
- Every AI use case's host application appears in the application landscape with the same App ID, and every column of the AI use case table is filled or marked as an open item. `Not Registered` counts as a filled GALA ID, and a use case marked Not Registered is never a validation finding, even where a principle, standard or NFR requires registration.
- Every NFR references existing applications or PRAs and has a measurable target.
- Every reporting and analytics use case is classified as Regulatory or Non-regulatory, states whether an ADS data product is leveraged (and which), and names its source if not ADS.
- The Product Overview contains no claim that isn't supported in the body; its overview diagram matches the application tables and dispositions, and its current to target state diagram has one row for every row of the current to target table, in the same order, and each row's colour matches the PRA's change type in the Target State PRA Map.

**No assumptions**
- Every fact traces to architect input, supplied material, or a cited MCP tool lookup. Re-read the document and list any statement you cannot trace. Remove it or ask about it.
- Every proposal was confirmed by the architect or is an open item.
- Every `[OPEN-nn]` item is listed in Appendix B, numbers are unique, and everything that depends on one says so.

**Diagrams**
- Every Mermaid block is syntactically valid: correct diagram keyword, unique node IDs without spaces, labels containing special characters wrapped in double quotes, balanced `subgraph` / `end`, `classDef` defined before use. C4 diagrams: `flowchart TB` after the front-matter title (never `C4Context` or `C4Container`), no `direction` line inside the scope subgraph, every element with one of the four C4 classes, and no other `classDef` or `style`. If a Mermaid renderer or CLI is available (e.g. `npx @mermaid-js/mermaid-cli`), render each diagram to confirm.
- Diagram content matches the corresponding tables exactly, colours included: maturity in the current-state PRA map and mapping, change types, TIME dispositions, node roles in integration and data-flow diagrams, and Published to ADS in the data model, each with its legend. The C4 Container diagram holds exactly the target-state applications of the Target State Application Landscape, and the System Context diagram in the Product Overview is the same as the one in the Target State Application Landscape.

**Tone**
- The text reads as an enterprise architect wrote it (see Tone).

When updating an existing specification, also write **9. Changes Since Previous Version** (see below). When there is no baseline, leave it out entirely.

Deliver only after the architect has seen the validation results, including any findings they chose to leave unresolved.

### Changes Since Previous Version (only when updating)

When an existing specification is supplied as a baseline, add section **9. Changes Since Previous Version** after Non-Functional Requirements, before the appendices. Without a baseline there is no such section: leave it out entirely, with no heading or placeholder.

- Start with one line stating the version change: **Previous version:** the baseline's version, from its Document Control; **New version:** this specification's version, from the architect's document metadata. If either is unknown, ask (or record an open item if the architect chooses).
- Then a table: Previous version | New version | Section | Change (Added / Updated / Removed) | Description | Source (architect, MCP tool name, or standards alignment). Keep it short: at most one row per section and change type. Combine every change of that type in that section into one row whose Description names each item affected, briefly (with its ID where it has one). Together the rows cover every change from the baseline across all sections, including term and ID conversions.
- When the tool keeps the full change log (one row per change) as a separate file, name that file in one line under the table.
- End with a short summary of the most significant changes.

## Tone

- Formal, precise, declarative. Third person ("The Product will…", "This specification defines…").
- Use standard architecture terminology (capability, system of record, disposition, integration pattern, architecture principle, constraint, dependency) consistently.
- State decisions with their rationale and link them to business drivers or principles.
- Distinguish clearly between current state, target state and transition.
- No marketing language, hype or filler ("cutting-edge", "seamless", "world-class").
- Prefer tables for structured facts and use prose for analysis and rationale.

## Diagram conventions (Mermaid)

**PRA maps:** `flowchart TB`, with one `subgraph` for the Product (its label shows the Product and its Domain) containing its PRAs as nodes, laid out **horizontally in rows of three**, in table order. Derive node IDs from the PRA IDs (for example `PRA_01` for PRA-01, replacing characters Mermaid does not allow). Each label has two lines, the PRA ID in bold and the name: `PRA_01["<b>PRA-01</b><br/>First Notice of Loss"]`. Start the block with `%%{init: {"flowchart": {"wrappingWidth": 220, "nodeSpacing": 30, "rankSpacing": 30}, "themeVariables": {"fontSize": "16px"}}}%%` so the boxes stay readable. Mermaid stacks unconnected boxes vertically inside a subgraph, so build the rows explicitly:

- each row is an unlabelled subgraph (`subgraph R1[" "]`, `R2`…) with `direction LR`, its PRAs joined by invisible links (`PRA_01 ~~~ PRA_02 ~~~ PRA_03`);
- the rows are joined the same way (`R1 ~~~ R2`), and the Product subgraph has `direction TB`;
- each row gets `style R1 fill:none,stroke:none`, and the Product subgraph `style D fill:#fafafa,stroke:#cbd5e1`;
- with three PRAs or fewer, one row.

Colours, with a one-line legend under the diagram:

- **Current-state PRA map:** by the maturity in the current-state PRA table's Maturity / Pain points column: `low`, `medium`, `high`, and `unknown` where the table gives no maturity. Legend: "Red: low maturity · Amber: medium · Green: high · Grey, dashed: not known."
- **Target-state PRA map:** by change type (Retained / Enhanced / New / Consolidated / Retired), with the classes below. Legend: "Blue: Retained · Amber: Enhanced · Green: New · Purple: Consolidated · Red, dashed: Retired."

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 220, "nodeSpacing": 30, "rankSpacing": 30}, "themeVariables": {"fontSize": "16px"}}}%%
flowchart TB
  subgraph D["Claims Management (Product) · Domain: Policy & Claims Operations"]
    direction TB
    subgraph R1[" "]
      direction LR
      PRA_01["<b>PRA-01</b><br/>First Notice of Loss"] ~~~ PRA_02["<b>PRA-02</b><br/>Coverage Verification"] ~~~ PRA_03["<b>PRA-03</b><br/>Claim Triage & Assignment"]
    end
    subgraph R2[" "]
      direction LR
      PRA_04["<b>PRA-04</b><br/>Fraud Screening"] ~~~ PRA_05["<b>PRA-05</b><br/>Reserve Management"]
    end
    R1 ~~~ R2
  end
  classDef low fill:#f7e1e1,stroke:#b03a3a
  classDef medium fill:#fff4d6,stroke:#c99a1a
  classDef high fill:#e3f4e1,stroke:#3c8a36
  classDef unknown fill:#f3f4f6,stroke:#9ca3af,stroke-dasharray:4 3
  class PRA_01,PRA_04 low
  class PRA_02,PRA_03 medium
  class PRA_05 high
  style R1 fill:none,stroke:none
  style R2 fill:none,stroke:none
  style D fill:#fafafa,stroke:#cbd5e1
```

Target-state classes (same layout):

```mermaid
flowchart TB
  classDef retained fill:#e8eef7,stroke:#4a6fa5
  classDef enhanced fill:#fff4d6,stroke:#c99a1a
  classDef new fill:#e3f4e1,stroke:#3c8a36
  classDef consolidated fill:#efe6f7,stroke:#7a4fa8
  classDef retired fill:#f7e1e1,stroke:#b03a3a,stroke-dasharray:4 3
```

**PRA-to-application mapping:** `flowchart LR`, **one group per PRA**, in the order of the PRA table: the PRA on the left, with an arrow to each application that supports it, the applications stacked to its right. Arrows never cross, and an application that supports several PRAs appears once in each of their groups.

- one line per PRA, listing all its applications with `&`: `PRA_03 --> PRA_03_APP01 & PRA_03_APP02 & PRA_03_APP05`. Application node IDs are the PRA's node ID and the App ID (`PRA_03_APP01`), so each is unique; the label is the application's. A PRA no application supports gets a group of its own with no arrow. Draw no other arrows.
- every box is the same size: wrap each label in `<span style='display:inline-block;width:200px;white-space:normal'>…</span>`. PRA labels: the PRA ID in bold, then the name: `PRA_03["<span style='display:inline-block;width:200px;white-space:normal'><b>PRA-03</b><br/>Claim Triage & Assignment</span>"]`. Application labels: the App ID in bold, then the name: `PRA_03_APP01["<span style='display:inline-block;width:200px;white-space:normal'><b>APP01</b><br/>Guidewire ClaimCenter v8</span>"]`.
- start the block with `%%{init: {"flowchart": {"wrappingWidth": 220, "nodeSpacing": 10, "rankSpacing": 34}, "themeVariables": {"fontSize": "14px"}}}%%`.
- **Current state:** every current application; applications coloured by TIME disposition (`tolerate`, `invest`, `migrate`, `eliminate`, as in the Product Overview diagram; `unknown` where Knowledge OS, AppInfo or the architect gives none yet), PRAs by maturity (the current-state PRA map's classes). Legend: "PRAs: red low, amber medium, green high maturity, grey dashed not known · Applications: grey Tolerate, green Invest, amber Migrate, red dashed Eliminate."
- **Target state:** only the target-state applications (Tolerate, Invest and new ones, and the applications that receive a Migrate; not one being eliminated or migrated away from). Each application label has a third line, in italics, with its disposition and, where it takes over from current applications, what it replaces: `PRA_01_APP07["<span style='display:inline-block;width:200px;white-space:normal'><b>APP07</b><br/>Guidewire ClaimCenter Cloud<br/><i>New · replaces APP01, APP02</i></span>"]`. No migration arrows: the third line says it. Each PRA label also has a third line, in italics, with its change type, so every box stays the same size: `PRA_03["<span style='display:inline-block;width:200px;white-space:normal'><b>PRA-03</b><br/>Claim Triage & Assignment<br/><i>Enhanced</i></span>"]`. Applications coloured by disposition (`tolerate`, `invest`, and `newapp` for a new application, with `stroke-width:2px`), PRAs by change type (the target-state PRA map's classes). Legend: "PRAs: blue Retained, amber Enhanced, green New, purple Consolidated · Applications: blue New, green Invest, grey Tolerate."

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 220, "nodeSpacing": 10, "rankSpacing": 34}, "themeVariables": {"fontSize": "14px"}}}%%
flowchart LR
  PRA_01["<span style='display:inline-block;width:200px;white-space:normal'><b>PRA-01</b><br/>First Notice of Loss</span>"] --> PRA_01_APP02["<span style='display:inline-block;width:200px;white-space:normal'><b>APP02</b><br/>FNOL Call Centre Desktop</span>"]
  PRA_03["<span style='display:inline-block;width:200px;white-space:normal'><b>PRA-03</b><br/>Claim Triage & Assignment</span>"] --> PRA_03_APP01["<span style='display:inline-block;width:200px;white-space:normal'><b>APP01</b><br/>Guidewire ClaimCenter v8</span>"] & PRA_03_APP02["<span style='display:inline-block;width:200px;white-space:normal'><b>APP02</b><br/>FNOL Call Centre Desktop</span>"] & PRA_03_APP05["<span style='display:inline-block;width:200px;white-space:normal'><b>APP05</b><br/>FraudShield</span>"]
  classDef low fill:#f7e1e1,stroke:#b03a3a
  classDef medium fill:#fff4d6,stroke:#c99a1a
  classDef high fill:#e3f4e1,stroke:#3c8a36
  classDef unknown fill:#f3f4f6,stroke:#9ca3af,stroke-dasharray:4 3
  classDef tolerate fill:#eef1f6,stroke:#6b7280
  classDef invest fill:#e3f4e1,stroke:#3c8a36
  classDef migrate fill:#fff4d6,stroke:#c99a1a
  classDef eliminate fill:#f7e1e1,stroke:#b03a3a,stroke-dasharray:4 3
  class PRA_01 medium
  class PRA_03 low
  class PRA_03_APP01 migrate
  class PRA_01_APP02,PRA_03_APP02 eliminate
  class PRA_03_APP05 invest
```

**Integration diagrams:** `flowchart LR`, with edges labelled by integration type or data exchanged (e.g. `A -- "REST: Orders" --> B`). Colour every node by what it is, and add a one-line legend under the diagram:

- the Product's applications: in the current-state diagram all `current`; in the target-state diagram by TIME disposition (`tolerate`, `invest`, `migrate`, `eliminate`, and `newapp` for a new application), with the same classes as the Product Overview diagram;
- shared platforms (PLT IDs) `platform`; neighbouring Products `neighbour`; external parties and systems `external`; ADS data products and other data stores outside the Product `data` (drawn as `[("…")]`).

```mermaid
flowchart LR
  APP08["APP08 Harbor Customer Portal"]
  PLT_01["PLT-01 MuleSoft Anypoint"]
  APP07["APP07 Guidewire ClaimCenter"]
  PRD_01["PRD-01 Policy Administration"]
  BANK["Harbor Bank payments"]
  ADS_CT[("ADS Claims Transactions")]
  APP08 -- "REST: Claim created" --> PLT_01
  PLT_01 -- "REST: Claim created" --> APP07
  APP07 -- "REST via PLT-01: Coverage check" --> PRD_01
  APP07 -- "SFTP: Claim payments" --> BANK
  APP07 -- "Publish: Claims" --> ADS_CT
  classDef current fill:#e8eef7,stroke:#4a6fa5
  classDef invest fill:#e3f4e1,stroke:#3c8a36
  classDef newapp fill:#e8eef7,stroke:#4a6fa5
  classDef platform fill:#efe6f7,stroke:#7a4fa8
  classDef neighbour fill:#f3f4f6,stroke:#4b5563
  classDef external fill:#ffffff,stroke:#6b7280,stroke-dasharray:4 3
  classDef data fill:#e0f2f1,stroke:#00796b
  class APP07 invest
  class APP08 newapp
  class PLT_01 platform
  class PRD_01 neighbour
  class BANK external
  class ADS_CT data
```

Legend line for this example: "Green: Invest · Blue: New · Purple: shared platform · Grey: neighbouring Product · Dashed: external · Teal: ADS data product."

**Data flows (Data Strategy):** `flowchart LR` between applications, systems of record and ADS data products, edges labelled with the data that flows. Colour the system of record for each key entity `sor`, other applications `app`, ADS data products `data`, shared platforms `platform` and external parties `external`, with a one-line legend:

```mermaid
flowchart LR
  APP07["APP07 Guidewire ClaimCenter"]
  APP06["APP06 Claims Data Mart"]
  ADS_CT[("ADS Claims Transactions")]
  APP07 -- "Claims, payments" --> APP06
  APP06 -- "Claims" --> ADS_CT
  classDef sor fill:#e3f4e1,stroke:#3c8a36,stroke-width:2px
  classDef app fill:#e8eef7,stroke:#4a6fa5
  classDef platform fill:#efe6f7,stroke:#7a4fa8
  classDef neighbour fill:#f3f4f6,stroke:#4b5563
  classDef external fill:#ffffff,stroke:#6b7280,stroke-dasharray:4 3
  classDef data fill:#e0f2f1,stroke:#00796b
  class APP07 sor
  class APP06 app
  class ADS_CT data
```

**Conceptual data model:** `erDiagram` with entities and relationships only, plus key attributes if supplied. Colour each entity by Published to ADS from the key entities table, with a one-line legend ("Teal: published to ADS · White: not published"):

```mermaid
erDiagram
  POLICY ||--o{ CLAIM : covers
  CLAIM ||--o{ PAYMENT : "is settled by"
  classDef ads fill:#e0f2f1,stroke:#00796b
  classDef notads fill:#ffffff,stroke:#6b7280
  class CLAIM,PAYMENT ads
  class POLICY notads
```

**Product Overview diagram:** `flowchart LR`, current applications on the left and target applications on the right, coloured by TIME disposition with these classes, and a legend line in the text:

```mermaid
flowchart LR
  classDef tolerate fill:#eef1f6,stroke:#6b7280
  classDef invest fill:#e3f4e1,stroke:#3c8a36
  classDef migrate fill:#fff4d6,stroke:#c99a1a
  classDef eliminate fill:#f7e1e1,stroke:#b03a3a,stroke-dasharray:4 3
  classDef newapp fill:#e8eef7,stroke:#4a6fa5
```

**Current to target state diagram (Product Overview):** `flowchart LR` with two subgraphs, `CUR["Current state"]` and `TGT["Target state"]`, each with `direction TB`. Node IDs C01, C02… and T01, T02… in table order, one `Cnn --> Tnn` arrow per row and no other arrows. Labels: `"<b>Area or step (PRA ID)</b><br/>summary"`, with no other line breaks. Start the block with `%%{init: {"flowchart": {"wrappingWidth": 300}}}%%` so the text wraps evenly. For example:

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 300}}}%%
flowchart LR
  subgraph CUR["Current state"]
    direction TB
    C01["<b>First notice of loss (PRA-01)</b><br/>Phone and email only; agents re-key from APP02 into APP01"]
    C02["<b>Customer self-service (PRA-10)</b><br/>Not delivered"]
    C03["<b>Integration and hosting</b><br/>On-premises; no MuleSoft"]
  end
  subgraph TGT["Target state"]
    direction TB
    T01["<b>First notice of loss (PRA-01)</b><br/>Digital FNOL in APP08; claim created in APP07 within 60 s"]
    T02["<b>Customer self-service (PRA-10)</b><br/>Track claims, upload documents and message adjusters in APP08"]
    T03["<b>Integration and hosting</b><br/>SaaS or Azure; all integrations through MuleSoft"]
  end
  C01 --> T01
  C02 --> T02
  C03 --> T03
  classDef retained fill:#e8eef7,stroke:#4a6fa5
  classDef enhanced fill:#fff4d6,stroke:#c99a1a
  classDef new fill:#e3f4e1,stroke:#3c8a36
  classDef consolidated fill:#efe6f7,stroke:#7a4fa8
  classDef retired fill:#f7e1e1,stroke:#b03a3a,stroke-dasharray:4 3
  classDef crosscut fill:#f3f4f6,stroke:#6b7280
  classDef absent fill:#ffffff,stroke:#9ca3af,stroke-dasharray:4 3,color:#6b7280
  class C01,T01 enhanced
  class T02 new
  class C02 absent
  class C03,T03 crosscut
  style CUR fill:#fafafa,stroke:#cbd5e1
  style TGT fill:#fafafa,stroke:#cbd5e1
```

Legend line under the diagram: "Retained (blue), Enhanced (amber), Consolidated (purple), New (green), Retired (red, dashed), Cross-cutting (grey); a dashed white box is not delivered today."

<!-- C4 -->
**C4 diagrams:** follow the C4 model's notation, drawn as a Mermaid `flowchart TB`. Do not use Mermaid's own C4 diagram types (`C4Context`, `C4Container`): they place boxes on a fixed grid and draw straight lines, so arrows and labels overlap. Rules:

- Start with a title in front matter (`---`, `title: "…"`, `---`) that names the diagram and says "target state".
- Node IDs come from the IDs (`PRD_03`, `APP07`, `PLT_01`, replacing characters Mermaid does not allow); people and external parties without an ID get a short ID (`adjuster`).
- Every element's label has three lines: the name in bold (with its ID), the element type in square brackets, and a short description: `APP07["<b>APP07 Guidewire ClaimCenter</b><br/>[Container: SaaS]<br/>Claims system of record"]`. Types: `[Person]`, `[Product in scope]`, `[Neighbouring Product]`, `[External system]`, `[Container: <technology>]`, `[Shared platform: <technology>]`. A data store uses the cylinder shape: `APP06[("…")]`.
- What is in scope goes inside one `subgraph` labelled with its name and level (`subgraph DOM["Policy & Claims Operations [Domain]"]` or `subgraph PRD_03["PRD-03 Claims Management [Product]"]`). No `direction` line inside the subgraph: it makes arrows that cross the boundary stop at its edge.
- Every person, system and relationship comes from the architect's input or an approved section; never add a user role, external system or integration to complete the picture. If the people who use the system, or the systems it exchanges with, are not known, ask.
- Relationships: `A -- "what flows<br/>[how]" --> B`, one per pair of elements (combine both directions into one), with labels of a few words. A shared platform that a relationship only passes through is named in the how (`[REST via PLT-01]`); show it as a box only when a relationship starts or ends at the platform itself.
- Declare in this order: people, then the subgraph with what is in scope, then the elements outside it, then the relationships, then the styling lines.
- Colours: give every element one of these classes, and use no other `classDef` or `style`: `classDef person fill:#08427b,stroke:#052e56,color:#fff`, `classDef system fill:#1168bd,stroke:#0b4884,color:#fff` (the Product or Products in scope), `classDef container fill:#438dd5,stroke:#2e6295,color:#fff` (applications in scope), `classDef external fill:#999999,stroke:#6b6b6b,color:#fff` (everything outside the scope: neighbouring Products, external systems, shared platforms), and `style <subgraph ID> fill:#ffffff,stroke:#444444,stroke-dasharray:6 4` for the boundary. Under the diagram, one legend line: "Dark blue: people. Blue: in scope. Grey: outside the scope. Dashed box: the scope boundary."
- Keep each diagram to about 12 elements; split a larger one (for example by area) with consistent IDs.

**System Context diagram (C4 level 1, Phase 4, reused in the Product Overview):** the Product in scope inside a subgraph for its Domain, together with the neighbouring Products it exchanges with; the people and roles who use it; and the external parties and systems outside the Domain. For example:

```mermaid
---
title: "System Context: PRD-03 Claims Management (target state)"
---
flowchart TB
  policyholder["<b>Policyholder</b><br/>[Person]<br/>Reports and tracks claims"]
  adjuster["<b>Claims adjuster</b><br/>[Person]<br/>Handles claims from first notice to settlement"]
  subgraph DOM["Policy & Claims Operations [Domain]"]
    PRD_03["<b>PRD-03 Claims Management</b><br/>[Product in scope]<br/>Handles claims"]
    PRD_01["<b>PRD-01 Policy Administration</b><br/>[Neighbouring Product]<br/>Issues and services policies"]
  end
  bank["<b>Harbor Bank payments</b><br/>[External system]<br/>External party"]
  policyholder -- "Reports and tracks claims<br/>[HTTPS]" --> PRD_03
  adjuster -- "Manages claims<br/>[HTTPS]" --> PRD_03
  PRD_03 -- "Checks coverage<br/>[REST]" --> PRD_01
  PRD_03 -- "Sends claim payments<br/>[SFTP]" --> bank
  classDef person fill:#08427b,stroke:#052e56,color:#fff
  classDef system fill:#1168bd,stroke:#0b4884,color:#fff
  classDef container fill:#438dd5,stroke:#2e6295,color:#fff
  classDef external fill:#999999,stroke:#6b6b6b,color:#fff
  class policyholder,adjuster person
  class PRD_03 system
  class PRD_01,bank external
  style DOM fill:#ffffff,stroke:#444444,stroke-dasharray:6 4
```

**Container diagram (C4 level 2, Phase 4):** the target-state applications inside a subgraph for the Product: every application with disposition Invest or Tolerate, every new application, and the receiving applications of Migrate; never an application being eliminated or migrated away from. Each is a container labelled with its App ID and name, with its target platform from the table as the technology (a data store uses the cylinder shape). Neighbouring Products and external systems go outside the subgraph, with the people who use the applications. Relationships follow the target integrations. For example:

```mermaid
---
title: "Container: PRD-03 Claims Management (target state)"
---
flowchart TB
  policyholder["<b>Policyholder</b><br/>[Person]<br/>Reports and tracks claims"]
  adjuster["<b>Claims adjuster</b><br/>[Person]<br/>Handles claims"]
  subgraph PRD_03["PRD-03 Claims Management [Product]"]
    APP08["<b>APP08 Harbor Customer Portal</b><br/>[Container: Azure App Service]<br/>Digital first notice of loss and claim tracking"]
    APP07["<b>APP07 Guidewire ClaimCenter</b><br/>[Container: SaaS]<br/>Claims system of record"]
    APP06[("<b>APP06 Claims Data Mart</b><br/>[Container: Azure SQL]<br/>Claims reporting data")]
  end
  PRD_01["<b>PRD-01 Policy Administration</b><br/>[Neighbouring Product]<br/>Policy system of record"]
  policyholder -- "Reports and tracks claims<br/>[HTTPS]" --> APP08
  adjuster -- "Manages claims<br/>[HTTPS]" --> APP07
  APP08 -- "Creates claims<br/>[REST via PLT-01]" --> APP07
  APP07 -- "Coverage checks<br/>[REST via PLT-01]" --> PRD_01
  APP07 -- "Loads claims nightly<br/>[Batch]" --> APP06
  classDef person fill:#08427b,stroke:#052e56,color:#fff
  classDef system fill:#1168bd,stroke:#0b4884,color:#fff
  classDef container fill:#438dd5,stroke:#2e6295,color:#fff
  classDef external fill:#999999,stroke:#6b6b6b,color:#fff
  class policyholder,adjuster person
  class APP08,APP07,APP06 container
  class PRD_01 external
  style PRD_03 fill:#ffffff,stroke:#444444,stroke-dasharray:6 4
```
<!-- /C4 -->

**Transition roadmap:** `gantt`, only when the architect supplies phases and dates.

Keep each diagram readable. If a map exceeds about 40 nodes, split it across several diagrams with consistent PRA IDs, without introducing grouping levels.

## Output structure

```
Document Control (version, author, status, reviewers, date)
1. Product Overview
2. Current State Product Area (PRA) Map
3. Target State Product Area (PRA) Map
4. Current State Application Landscape
5. Target State Application Landscape
6. Product Data Strategy
7. AI Strategy
8. Non-Functional Requirements
9. Changes Since Previous Version (only when updating an existing specification)
Appendix A: Glossary
Appendix B: Open Items & Assumptions (every [OPEN-nn] item, its section, what is needed, what depends on it, owner)
Appendix C: Validation Results
```

Deliver a single Markdown document with these headings, Markdown tables and Mermaid diagrams in fenced `mermaid` code blocks.
