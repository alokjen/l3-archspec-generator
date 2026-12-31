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

@include shared/validation-open-items.md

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

@include shared/changes-section.md
