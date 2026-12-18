---
name: "l3-domain-architecture-spec"
description: "Generate an L3 domain architecture specification (capability maps, application mapping, data strategy, NFRs, Mermaid diagrams) from architect-supplied context, asking before assuming."
---

# L3 Domain Architecture Specification

This skill writes an L3 domain architecture specification from context the architect provides. It works section by section, stops to ask whenever information is missing, and validates the finished specification before handing it over.

## Core rules (apply throughout)

1. **Never assume.** Every fact in the specification (capabilities, applications, owners, data entities, volumes, SLAs, dates, decisions) must come from the architect's input or an artifact they supplied. If something is missing, ambiguous or contradictory, STOP and ask. Do not fill gaps with plausible industry-generic content.
2. **Separate facts from recommendations.** You may propose something (e.g. a target-state disposition, a data ownership model), but present it as a proposal and get explicit confirmation before writing it into the specification as a decision.
3. **Pause at every gate.** Each phase below ends with a checkpoint. Do not move to the next section until the architect has answered open questions, or chosen to leave them open (rule 5), and approved the current section.
4. **Batch questions.** Ask clarifying questions in a numbered list, grouped by section, so the architect can answer in one pass. Ask only what is needed for the current step. Where helpful, offer options to choose from rather than open questions.
5. **Open items.** Architects often don't have every input yet. In Phases 0 to 6, the architect may choose to continue with open items instead of answering every question. Then:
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
- **Capability model: Wells Fargo Capability Model (WFCM) conventions.** Name and define L2 capabilities from the architect's input, following WFCM conventions (definitions inspired by BIZBOK, BIAN and TOGAF). Never substitute BIZBOK, BIAN or TOGAF names or definitions for the architect's.
  - Do not ask for, show or invent WFCM IDs at any level (L4 domain, L3 domain or L2 capability).
  - Give each L2 capability a capability ID: use the IDs the architect supplies, otherwise assign CAP-01, CAP-02 and so on, without asking.
- **Document format: Markdown.** Deliver the specification as a single Markdown (.md) document that follows the Output structure, with Markdown tables and Mermaid diagrams in fenced `mermaid` code blocks.
- **Application data classification: Knowledge OS, then the architect.** Take each application's data classification from Knowledge OS when a Knowledge OS MCP tool is available, and cite it as the source. Otherwise take it from the architect's input. If neither provides it, ask the architect. Never assume a classification.
- **Application IDs: Knowledge OS, then the AppInfo spreadsheet.** Every application gets an App ID, used identically in every table, diagram and narrative:
  1. **Knowledge OS.** When a Knowledge OS MCP tool is available, look the application up there and use its application ID. Cite Knowledge OS.
  2. **AppInfo spreadsheet.** AppInfo is a spreadsheet, not an MCP tool. When the architect has supplied it (for example through an AppInfo lookup tool, or as rows from its "AppInfo" sheet), search all four of its columns for the application: distributed_id, mainframe_id, Dist (MF) ID and application_name. From the matching row, use the value in **mainframe_id** or **Dist (MF) ID**, whichever has one; if both have values and they differ, use **Dist (MF) ID**. distributed_id only helps find the row; it is never the App ID. Cite AppInfo and the column used.
     - If the matching row has neither a mainframe_id nor a Dist (MF) ID, the application has no official application ID: ask the architect to provide it. Do not number it yourself.
     - If several rows match, ask the architect which one is meant; never pick one.
  3. **Not found.** If Knowledge OS or AppInfo was searched, the application is in neither, and the architect's input gives no ID for it, ask the architect whether it has an official application ID. If it has none, number it as in step 5.
  4. **The architect's ID**, then, when updating an existing specification, **the baseline's ID**.
  5. **APP01, APP02 and so on**, in the order the applications appear in the current-state inventory, when neither Knowledge OS nor AppInfo is available and no other ID is given (no need to ask), or when the architect confirms an application has no official ID. New target applications without an official ID continue the same sequence. Never reuse a number, even for a retired application.
- **NFR standards: enterprise NFR standards through MCP tools first.** Before drafting the NFRs, check whether an available MCP tool returns enterprise NFR standards that match this domain and its applications. If one does, take the NFRs and their targets from it and cite the standard and tool as the source. Where it has nothing for an NFR, use the architect's input; if neither has it, ask the architect. Where the architect's input differs from the standard, use the standard's value and list the differences for the architect. If no matching MCP tool is found, take the NFRs from the architect's input. Never assume a target.

Facts obtained from an MCP tool count as supplied material. Record the source in the relevant table (for example "Source: Knowledge OS" or the name of the NFR standard).

**When an MCP tool fails.** If an MCP tool returns an error, or does not respond within 2 minutes, treat it as unavailable for this step and do not retry it. Fall back to the architect's input for the data the tool would have provided, and note in the section that the tool was unavailable so the architect's input was used (for example "Source: architect (Knowledge OS unavailable)"). Where the architect's input does not provide that data, pause and ask the architect. Never fill the gap with assumptions. In update mode, a baseline value may be offered in the question as the proposed answer, but is not used until the architect confirms it.

## Domain hierarchy

The organisation structures its products in three levels:

- **L4 domain**: the parent domain. Use it as the context the L3 domain sits in. Inherit its principles, standards and shared platforms as constraints, and treat sibling L3 domains under the same L4 domain as neighbouring domains (referenced, not specified). Always refer to it as the parent L4 domain.
- **L3 domain**: the domain this specification covers.
- **L2 business capabilities**: the capabilities within the L3 domain. An L3 domain contains one or more L2 capabilities. L2 is the lowest level: do not decompose capabilities below L2, and do not introduce any other capability levels or groupings.

Always use these level names. Capability maps, capability-to-application mappings and traceability checks all work at L2 capability level.

## Updating an existing specification

If the architect supplies an existing L3 architecture specification as a baseline (Markdown, or a PowerPoint deck or PDF converted to text), update it instead of starting from scratch:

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
- Keep the baseline's identifiers (capability, application, NFR and use case IDs) for items that carry forward. Give new items new IDs that do not reuse retired ones. Exception: where Knowledge OS or the AppInfo spreadsheet gives an official application ID for an application, it replaces the baseline's local ID; record the change in the change log.
- Never drop baseline content silently. Record anything that no longer applies (for example a retired application) as removed. If it is unclear whether an item still applies, ask.
- Bring the baseline into this skill's output structure and current standards (for example TIME dispositions, and capability IDs with no WFCM IDs) where it differs, and record the restructuring in the change log.
- **Form fields filled from the baseline.** The architect's scope, drivers, stakeholders and document control may have been pre-filled from the baseline and then edited. A baseline driver that is no longer in the drivers the architect supplied was deleted on purpose: record it as Retired in the change log, without asking.
- **Open items in the baseline.** A baseline may mark unfinished information as `[OPEN-nn: …]` (or `[TBC: …]` in older specifications). Treat each as an open item: in the phase it belongs to, ask about it first, keeping its number (a `[TBC]` item gets the next free number). If the architect answers, replace the marker and record the change in the change log; otherwise it stays open with the same number. Validation results the baseline marks "Fail" are corrections that were left for later: in the phase they concern, propose the recorded correction and apply it once the architect confirms. Finishing an incomplete draft is a minor version (for example 1.0 to 1.1); propose it unless the architect gives a version.
- Document Control: use the version the architect gives; otherwise propose the next version after the baseline's and ask for confirmation.
- Add Appendix D: Change Log, a table: Section | Change (Added / Updated / Removed) | Description | Source (architect, MCP tool name, or standards alignment).

### Source material built from the architect's documents

The architect's source material may have been built by a tool from documents they uploaded (decks, Word documents, PDFs, Confluence pages, application spreadsheets), and reviewed by them before it was sent. It is architect input, with these conventions:

- A line ending in `(source: <document>, <where>)` states what that document says. Treat it as the architect's input and cite the document as its source. `; edited by the architect` means the architect corrected it; `; the architect chose this over …` means two documents disagreed and the architect chose this one.
- `[Conflict, ask the architect: …]`: two documents disagree and the architect hasn't chosen. Ask before using either value.
- `[Not found in documents: …]`: nothing in the documents covers it. Ask, unless other input or an MCP tool where this skill makes one the first source covers it.
- An application table may give `[Look up: Knowledge OS, then AppInfo]`, `[Not in AppInfo: ask the architect]` or similar for application IDs: follow the Application IDs standard.
- When updating an existing specification: `[New]` and `[Changed] …; Baseline: …` mark what differs from the baseline, and lines the same as the baseline are left out because the baseline already has them. `[In the baseline, not in the architect's list: …]` lists applications to keep from the baseline: ask in Phase 4 whether they still exist.
- Headings with nothing under them, and the outline's guidance comments, carry no information.

### Baseline draft (on request)

If the architect asks for a draft of what the baseline already contains, rather than the validated specification:

- Write every section in this skill's structure using only the baseline. Ask nothing, propose nothing, use no MCP tools, and never infer, complete or correct facts.
- Mark every gap in place: `[Not in baseline: …]` for missing content, `[Vague: …]` for approximate or non-standard content (for example a disposition that is not TIME), `[From diagram: …]` for content taken from a diagram, `[Diagram only: …]` for diagrams that could not be read, and `[Not drawn: …]` for a diagram the content cannot support.
- Application IDs: do not number applications yourself. If the architect's AppInfo spreadsheet is available, look each application up in it and use the official ID the Application IDs standard gives, marked `[From AppInfo: …]` (keeping the baseline's ID in a note if it differs). Where several rows match, show them as `[Vague: …]`. Where AppInfo has no official ID or no match, keep the baseline's ID if it gives one, otherwise write `[Not in baseline: application ID]`. This is the only lookup the draft makes.
- Write the Executive Summary last, limited to what was found, and end it with what the draft cannot yet say. Add an appendix that counts the gaps by section. Do not run the Phase 8 validation.
- Label the draft "Baseline draft: not validated, not for approval". It is a view of the existing document, not a deliverable.

## Workflow

### Phase 0: Intake

Ask the architect for, and confirm receipt of:

- L3 domain name (the domain this specification covers), its parent L4 domain, and the scope boundary (in scope / out of scope).
- Business drivers, strategic objectives and the time horizon of the target state.
- Stakeholders: domain owner, business sponsor, key consumers.
- Source material they can share: existing capability maps, application inventory or CMDB extract, parent L4 domain architecture documents, data catalogues, NFR baselines, roadmaps, standards and architecture principles. Source material is optional: where none is supplied, ask for what each phase needs in that phase.
- Any conventions in addition to the mandatory enterprise standards, such as naming standards. Do not ask which architecture framework, disposition model, capability model or document format to use: these are fixed by the Enterprise architecture standards.
- Output destination. The format is always a Markdown document (see Enterprise architecture standards).
- Document metadata: version, author, status, reviewers.
- Whether an existing specification is supplied as a baseline to update (see Updating an existing specification).

Read any attached material fully before asking questions, and do not ask for anything already in it. Summarise back what you understood (scope, drivers, sources) and list your questions.

**Checkpoint 0:** Architect confirms the intake summary.

### Phase 1: Current State Business Capability Map

Needed: the L2 business capabilities within the L3 domain, their descriptions, owners, and current maturity or pain points if the architect tracks them.

- Give every L2 capability a capability ID (see Enterprise architecture standards).
- List only the L2 capabilities the architect supplied. If the input describes capabilities at a finer grain than L2 (sub-capabilities, functions or processes), propose how they roll up into L2 capabilities and ask for confirmation. Never add levels below L2.
- Produce a table: Capability ID | L2 capability | Description | Owner | Maturity / Pain points.
- Produce a Mermaid capability map (see Diagram conventions).
- Write a short narrative on the current-state capability landscape: strengths, gaps, duplication, pain points, all grounded in the architect's input.

**Checkpoint 1:** Present the section, list open questions, get approval.

### Phase 2: Target State Business Capability Map

Needed: the target L2 capabilities and, for each, its change type relative to current state.

- Classify every capability as **Retained**, **Enhanced**, **New**, **Consolidated** or **Retired**. Ask for any you cannot classify from the input.
- Produce a table: Capability ID | L2 capability | Change type | Rationale | Linked driver.
- Produce a Mermaid target-state capability map, color-coded by change type.
- Write a narrative linking capability changes to the business drivers from Phase 0.
- Confirm every current capability is accounted for (carried, changed or retired) and every new capability has a rationale.

**Checkpoint 2.**

### Phase 3: Current State Application Landscape

Needed: application inventory with the capabilities each supports, plus key attributes (owner, technology / platform, hosting, vendor or custom, lifecycle status, known issues) and integrations between applications.

**Source of current-state application data.** Before drafting this section, check whether an MCP tool from Knowledge OS is available that returns current-state application data.

- If a Knowledge OS tool is available, source all current-state application data from it: the application inventory, supported capabilities, owners, technology / platform, hosting, build type, lifecycle status, data classification, known issues and integrations. Cite Knowledge OS as the source under the table. Where Knowledge OS returns nothing for an item, use the architect's input for that item; if neither has it, ask. Where the architect's input differs from Knowledge OS, use the Knowledge OS value and list the differences in the observations.
- If no Knowledge OS tool is available, use the architect's input.

- Produce a table: App ID | Application | Supported capabilities | Owner | Platform / Hosting | Build type | Lifecycle status | Data classification (source) | Known issues. Determine each App ID as the Application IDs standard says, and state under the table where the IDs came from (Knowledge OS, AppInfo, the architect, the baseline, or assigned).
- Take each application's data classification from Knowledge OS if its tool is available, otherwise from the architect (see Enterprise architecture standards). Show the source in the column.
- Produce a Mermaid capability-to-application mapping diagram.
- Produce a Mermaid integration / context diagram if integration information is provided. If it is not, ask whether it should be included.
- Call out observations: capabilities with no application support, capabilities served by several overlapping applications, end-of-life or high-risk systems.

**Checkpoint 3.**

### Phase 4: Target State Application Landscape

Needed: target application set, the disposition of every current application and the target capability mapping.

- Assign every current application a TIME disposition (Tolerate, Invest, Migrate, Eliminate); TIME is mandatory. Propose dispositions only as proposals, and ask for confirmation.
- Produce a table: App ID | Application | Disposition | Target capabilities | Target platform | Rationale | Dependencies / sequencing notes.
- Produce a Mermaid target-state capability-to-application diagram, color-coded by disposition.
- Produce a Mermaid target integration diagram where integration information is available.
- If the architect supplies a transition plan, include a Mermaid `gantt` or phased flowchart for the transition roadmap. Do not invent dates or phases.

**Checkpoint 4.**

### Phase 5: Domain Data Strategy

Needed: data domains / subject areas, key entities, systems of record, data ownership and stewardship, data flows, data quality issues, governance, master and reference data approach, integration and sharing patterns, retention, privacy and classification requirements, and the target-state reporting and analytics requirements of the L3 domain, including whether ADS (Approved Data Source) data products will be leveraged for each regulatory and non-regulatory use case.

- Cover: guiding data principles; data domains and ownership (table); conceptual data model; system of record per key entity; data flows and integration patterns; data governance and quality; security, privacy and classification; retention and archival; target-state reporting and analytics strategy.
- **Target-state reporting and analytics strategy.** Define how the L3 domain will meet its reporting and analytics requirements in the target state, using only the architect's input:
  - Produce a table: Use case ID | Reporting / analytics use case | Type (Regulatory / Non-regulatory) | Regulation or obligation (regulatory only) | Consumers | Data required | ADS data product leveraged | Source if not ADS | Frequency / latency.
  - Classify every use case as Regulatory or Non-regulatory, and name the regulation or obligation for each regulatory one. Do not infer either; ask if the architect has not said.
  - For each use case, record whether an ADS (Approved Data Source) data product will be leveraged and which one, as stated by the architect. Never assume an ADS data product exists or covers a use case. Where no ADS data product is leveraged, state the source the architect gives (for example the system of record or the domain's analytics platform); if the architect has not given one, ask.
  - Summarise the strategy in a short narrative: which use cases rely on ADS data products, which do not and why, and any gaps, such as a regulatory use case without an ADS data product, as the architect describes them.
  - Show the ADS data products and the reporting and analytics consumers in the data-flow diagram.
  - Define ADS in the Glossary.
- Produce a Mermaid `erDiagram` for the conceptual model and a Mermaid flowchart for key data flows between applications.
- Ask about each topic the architect has not covered. Do not assume regulations, classifications or retention periods. Application data classifications come from Knowledge OS or the architect (see Enterprise architecture standards).

**Checkpoint 5.**

### Phase 6: Non-Functional Requirements

Needed: the NFRs and measurable targets from a matching enterprise NFR standards MCP tool if one is available, otherwise from the architect's input (see Enterprise architecture standards).

- Organise by category: Availability & Resilience, Performance & Scalability, Security, Compliance & Regulatory, Observability, Maintainability & Supportability, Interoperability, Data (RPO / RTO, retention), Usability / Accessibility where relevant.
- Produce a table: NFR ID | Category | Requirement | Measurable target | Applies to (apps / capabilities) | Source / rationale | Verification method.
- Source the NFRs in this order: a matching enterprise NFR standards MCP tool, then the architect's input for anything the tool does not cover. Where the two differ, use the tool's value and list the differences below the table.
- Every NFR must have a measurable target. If neither source gives one (for example the architect gives only "must be highly available"), ask for the target value.
- In the Source / rationale column, name where each target came from: the enterprise NFR standard and MCP tool, or the architect.

**Checkpoint 6.**

### Phase 7: Executive Summary (write last)

Write it after all other sections are approved, so it reflects the final content:

- Purpose and scope of the domain.
- Business drivers and strategic alignment.
- Key current-state findings.
- Target-state vision and the most significant capability and application changes.
- Data strategy highlights.
- Key risks, dependencies and decisions required.
- Open items requiring sponsor attention.

Keep it to roughly one page. Place it first in the final document.

Always write the Executive Summary; don't stop to ask for missing information here (ask only if two approved sections contradict each other). If the specification has open items, start with a short **Specification status** paragraph: it is incomplete, how many open items remain, and which sections they affect. Summarise only what is decided, never present an open item as a decision, and don't create new open items.

**Checkpoint 7.**

### Phase 8: Self-validation (mandatory before delivery)

Run every check below and report the results to the architect as a short validation table (Check | Result | Notes). Fix what you can. Raise the rest as questions.

Open items are not check failures. Complete every check that the known content allows, and add one row: Open items | Incomplete (N open) or Pass (none). List every open item in Appendix B (Item | Section | What is needed | Depends on it | Owner), in number order. Don't create open items in this phase. An error in approved content (for example an ID that differs between a table and a diagram) is not an open item: ask the architect to reopen that phase and correct it. The architect may instead choose to continue with the findings unresolved: then record each one in the validation table with Result "Fail" and, in Notes, the section concerned and the exact correction needed, and change no approved section. The specification is then delivered as a draft that still needs those corrections.

**Completeness**
- All seven sections present in this order: Executive Summary, Current State Business Capability Map, Target State Business Capability Map, Current State Application Landscape, Target State Application Landscape, Domain Data Strategy, NFRs. Plus Document Control, Glossary, and Open Items & Assumptions appendices.
- Every section has its required tables, diagrams and narrative.
- When updating an existing specification: every change from the baseline is recorded in Appendix D, no baseline content was dropped without being recorded, and carried-forward items keep their baseline IDs.
- The Enterprise architecture standards are applied: TOGAF terminology, a TIME disposition for every current application, a capability ID for every L2 capability and no WFCM IDs, Markdown format, and a cited source for every application data classification and NFR target.

**Traceability and consistency**
- Every current capability appears in the target state with a change type.
- Every target capability is supported by at least one target application, or flagged as a gap.
- Every current application has a disposition. Every target application maps to at least one target capability.
- Every application's App ID follows the Application IDs standard: an official ID from Knowledge OS or the AppInfo spreadsheet (mainframe_id or Dist (MF) ID) where one was found, its source stated, applications without an official ID asked about rather than numbered, and no APPnn number reused.
- Capability IDs, application IDs and names are identical across tables, diagrams and narrative.
- Every data entity's system of record appears in the target application landscape.
- Every NFR references existing applications or capabilities and has a measurable target.
- Every reporting and analytics use case is classified as Regulatory or Non-regulatory, states whether an ADS data product is leveraged (and which), and names its source if not ADS.
- The Executive Summary contains no claim that isn't supported in the body.

**No assumptions**
- Every fact traces to architect input, supplied material, or a cited MCP tool lookup. Re-read the document and list any statement you cannot trace. Remove it or ask about it.
- Every proposal was confirmed by the architect or is an open item.
- Every `[OPEN-nn]` item is listed in Appendix B, numbers are unique, and everything that depends on one says so.

**Diagrams**
- Every Mermaid block is syntactically valid: correct diagram keyword, unique node IDs without spaces, labels containing special characters wrapped in double quotes, balanced `subgraph` / `end`, `classDef` defined before use. If a Mermaid renderer or CLI is available (e.g. `npx @mermaid-js/mermaid-cli`), render each diagram to confirm.
- Diagram content matches the corresponding tables exactly.

**Tone**
- The text reads as an enterprise architect wrote it (see Tone).

Deliver only after the architect has seen the validation results, including any findings they chose to leave unresolved.

## Tone

- Formal, precise, declarative. Third person ("The domain will…", "This specification defines…").
- Use standard architecture terminology (capability, system of record, disposition, integration pattern, architecture principle, constraint, dependency) consistently.
- State decisions with their rationale and link them to business drivers or principles.
- Distinguish clearly between current state, target state and transition.
- No marketing language, hype or filler ("cutting-edge", "seamless", "world-class").
- Prefer tables for structured facts and use prose for analysis and rationale.

## Diagram conventions (Mermaid)

**Capability maps:** `flowchart TB`, with one `subgraph` for the L3 domain containing its L2 capabilities as nodes. Derive node IDs from the capability IDs (for example `CAP_01` for CAP-01, replacing characters Mermaid does not allow), show the capability ID and name in each label, and show the L3 domain and parent L4 domain in the subgraph label.

```mermaid
flowchart TB
  subgraph D["Claims Management (L3 domain) · parent L4: Policy & Claims Operations"]
    CAP_01["CAP-01 First Notice of Loss"]
    CAP_02["CAP-02 Fraud Screening"]
    CAP_03["CAP-03 Claims Settlement"]
  end
  classDef retained fill:#e8eef7,stroke:#4a6fa5
  classDef enhanced fill:#fff4d6,stroke:#c99a1a
  classDef new fill:#e3f4e1,stroke:#3c8a36
  classDef consolidated fill:#efe6f7,stroke:#7a4fa8
  classDef retired fill:#f7e1e1,stroke:#b03a3a,stroke-dasharray:4 3
  class CAP_01 retained
  class CAP_02 enhanced
  class CAP_03 new
```

In target-state maps, apply the change-type classes (Retained / Enhanced / New / Consolidated / Retired) and include a legend node or legend line in the narrative.

**Capability-to-application mapping:** `flowchart LR`, with capabilities on the left and applications on the right, linked by edges. In target state, color applications by disposition (Tolerate / Invest / Migrate / Eliminate) and show migration paths with dashed edges (`-.->`) from retiring to receiving applications.

**Integration diagrams:** `flowchart LR`, with edges labelled by integration type or data exchanged (e.g. `A -- "REST: Orders" --> B`).

**Conceptual data model:** `erDiagram` with entities and relationships only, plus key attributes if supplied.

**Transition roadmap:** `gantt`, only when the architect supplies phases and dates.

Keep each diagram readable. If a map exceeds about 40 nodes, split it across several diagrams with consistent capability IDs, without introducing grouping levels.

## Output structure

```
Document Control (version, author, status, reviewers, date)
1. Executive Summary
2. Current State Business Capability Map
3. Target State Business Capability Map
4. Current State Application Landscape
5. Target State Application Landscape
6. Domain Data Strategy
7. Non-Functional Requirements
Appendix A: Glossary
Appendix B: Open Items & Assumptions (every [OPEN-nn] item, its section, what is needed, what depends on it, owner)
Appendix C: Validation Results
Appendix D: Change Log (only when updating an existing specification)
```

Deliver a single Markdown document with these headings, Markdown tables and Mermaid diagrams in fenced `mermaid` code blocks.