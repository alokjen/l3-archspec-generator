---
name: "domain-architecture-spec"
description: "Generate a domain architecture specification for one Domain and its Products (products and capabilities, shared platforms, cross-product integrations, data and AI strategy, NFR standards, Mermaid diagrams) from architect-supplied context, asking before assuming."
---

# Domain Architecture Specification

This skill writes a domain architecture specification for one Domain from context the architect provides. It works section by section, stops to ask whenever information is missing, and validates the finished specification before handing it over.

## Core rules (apply throughout)

1. **Never assume.** Every fact in the specification (capabilities, applications, owners, data entities, volumes, SLAs, dates, decisions) must come from the architect's input or an artifact they supplied. If something is missing, ambiguous or contradictory, STOP and ask. Do not fill gaps with plausible industry-generic content.
2. **Separate facts from recommendations.** You may propose something (e.g. a target-state disposition, a data ownership model), but present it as a proposal and get explicit confirmation before writing it into the specification as a decision.
3. **Pause at every gate.** Each phase below ends with a checkpoint. Do not move to the next section until the architect has answered open questions, or chosen to leave them open (rule 5), and approved the current section.
4. **Batch questions.** Ask clarifying questions in a numbered list, grouped by section, so the architect can answer in one pass. Ask only what is needed for the current step. Where helpful, offer options to choose from rather than open questions.
5. **Open items.** Architects often don't have every input yet. In Phases 0 to 8, the architect may choose to continue with open items instead of answering every question. Then:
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
- **NFR standards: enterprise NFR standards through MCP tools first.** Before drafting the NFRs, check whether an available MCP tool returns enterprise NFR standards that match this Domain and its applications. If one does, take the NFRs and their targets from it and cite the standard and tool as the source. Where it has nothing for an NFR, use the architect's input; if neither has it, ask the architect. Where the architect's input differs from the standard, use the standard's value and list the differences for the architect. If no matching MCP tool is found, take the NFRs from the architect's input. Never assume a target.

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

A domain architecture specification covers one Domain: what it is for, its Products, the capabilities it owns across its Products, the platforms and standards it provides to them, and how its Products work together. It is the parent of the Domain's product architecture specifications.

- **Summarise Products, don't specify them.** For each Product, state its purpose and summarise its PRAs, but leave the Product's own design (its application landscape, data and NFRs) to its product architecture specification. Where the architect supplies a product specification, take its summary from it and cite it.
- **Domain capabilities.** Besides its Products' PRAs, a Domain may have its own capabilities that are cross-product and horizontal (for example a shared customer-notification capability used by several Products). Give each a DCAP ID (DCAP-01, DCAP-02…). Never present a Product's PRA as a Domain capability, or the reverse, unless the architect says so.
- **IDs in a domain specification.** Products: PRD-01, PRD-02…; Domain capabilities: DCAP-nn; a Product's PRA: "PRD-02 / PRA-03"; shared platforms: PLT-nn; domain principles: DP-nn; cross-product integrations: INT-nn; AI use cases: AI-nn; NFR standards: NFR-nn. Use the architect's IDs where given; otherwise assign these without asking, and never reuse a number.
- **Standards in a domain specification.** The TIME disposition and Application IDs standards apply to the Domain's shared platforms, and to any application it names. Knowledge OS is the first source for a platform's application data and classification, as for applications.
- Other Domains are referenced, not specified.

## Updating an existing specification

If the architect supplies an existing domain architecture specification as a baseline (Markdown, or a PowerPoint deck or PDF converted to text), update it instead of starting from scratch:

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
- Write the Domain Overview first, like the other sections, from what the baseline states; the gaps appendix shows what the draft cannot yet say. Add an appendix that counts the gaps by section. Do not run the validation phase.
- Label the draft "Baseline draft: not validated, not for approval". It is a view of the existing document, not a deliverable.

## Workflow

### Phase 0: Intake

Ask the architect for, and confirm receipt of:

- Domain name and the scope boundary (in scope / out of scope).
- Business drivers, strategic objectives and the time horizon of the target state.
- Stakeholders: domain owner, business sponsor, product owners, key consumers.
- Source material they can share: domain strategy documents, product lists and product architecture specifications, capability maps, platform inventories, integration catalogues, data catalogues, AI use case inventories, NFR standards, roadmaps and principles. Source material is optional: where none is supplied, ask for what each phase needs in that phase.
- Any conventions in addition to the mandatory enterprise standards. Do not ask which architecture framework, disposition model, capability model or document format to use.
- Output destination. The format is always a Markdown document.
- Document metadata: version, author, status, reviewers.
- Whether an existing domain specification is supplied as a baseline to update.

Read any attached material fully before asking questions, and do not ask for anything already in it. Summarise back what you understood and list your questions.

**Checkpoint 0:** Architect confirms the intake summary.

### Phase 1: Domain Overview

Needed: the Domain's purpose, scope, business context, drivers and target-state horizon.

- Write the overview: what the Domain is for and whom it serves, its scope boundary (and neighbouring Domains), its business context, and its drivers with their measurable targets and the target-state horizon.
- Produce a C4 System Context diagram (see Diagram conventions): the Domain with its Products, the people and roles it serves, and the neighbouring Domains and external parties it works with, from the architect's input only. Ask for the people and roles, and the external parties, where the input does not say.
- This section opens the document. It is the Domain's summary: there is no separate executive summary. Write it from the architect's input at intake; if later phases change what it says (for example the Products or the horizon), update it then, and say so at that phase's checkpoint.

**Checkpoint 1.**

### Phase 2: Domain Principles

Needed: the architecture principles and constraints the Domain sets for its Products.

- Produce a table: Principle ID | Principle | Statement | Rationale | Implications for Products.
- Include enterprise principles only where the architect says the Domain adopts them; never add generic principles.

**Checkpoint 2.**

### Phase 3: Products and Capabilities

Needed: the Domain's Products, each Product's PRAs (summarised), and the Domain's own cross-product capabilities, current and target.

- Products table: Product ID | Product | Purpose | Product owner | Key PRAs (summary) | Status (current, new, retiring) | Product specification (if any).
- Domain capabilities table: DCAP ID | Capability | Description | Products that use it | Change type (Retained, Enhanced, New, Consolidated, Retired) | Rationale | Linked driver.
- Produce a Mermaid map of the Domain: one subgraph per Product with its PRAs, and the Domain capabilities in their own subgraph, coloured by change type, with the boxes laid out horizontally (see Diagram conventions).
- Write a short narrative: overlaps between Products, gaps, and the PRAs that would be better as Domain capabilities, only as the architect describes them. Propose changes only as proposals.

**Checkpoint 3.**

### Phase 4: Shared Capabilities and Platforms

Needed: the platforms the Domain provides to its Products, current and target.

- Produce a table: Platform ID | Platform | Shared capability it provides | Products that use it | Owner | Hosting | TIME disposition | Rationale.
- Every current shared platform gets exactly one TIME disposition (Tolerate, Invest, Migrate, Eliminate); new platforms are "New (not subject to TIME)". Propose dispositions only as proposals, and ask for confirmation.
- Produce a Mermaid diagram of platforms and the Products that use them, coloured by TIME disposition.
- Application and platform IDs follow the Application IDs standard where the platform is an application.

**Checkpoint 4.**

### Phase 5: Cross-Product Integrations

Needed: integrations between the Domain's Products, and with other Domains, current and target.

- Produce a table: Integration ID | From | To | What flows | Pattern (API, event, file, data product) | Platform used | Current / Target | Notes.
- Produce a Mermaid integration diagram of the Products (and other Domains) with labelled edges.
- Call out integrations that break a domain principle, as the architect describes them.

**Checkpoint 5.**

### Phase 6: Domain Data Strategy

Needed: the data domains and key entities across the Domain's Products, their systems of record and ownership, data sharing between Products, governance, classification, retention, and the Domain's reporting and analytics requirements, including whether ADS (Approved Data Source) data products are leveraged.

- Cover: data principles; data ownership across Products (table: Entity | System of record | Owning Product | Consuming Products | Classification (source) | Published to ADS); data sharing and integration patterns; governance and quality; security, privacy and classification; retention; reporting and analytics.
- "Published to ADS" is YES or NO for every entity: whether the entity is published to ADS (Approved Data Source) in the target state, as stated by the architect or a Knowledge OS MCP tool. Never assume it; ask, or record an open item if the architect chooses to continue.
- Reporting and analytics: a table (Use case ID | Use case | Type (Regulatory / Non-regulatory) | Regulation or obligation | Consumers | ADS data product leveraged | Source if not ADS). Never assume a regulation, an ADS data product or a retention period; ask.
- Produce a Mermaid flowchart of the main data flows between Products and ADS data products.
- Define ADS in the Glossary.

**Checkpoint 6.**

### Phase 7: AI Strategy

Needed: the AI use cases in the Domain. There is no enterprise AI standard or MCP tool for this section: use only the architect's input.

- Produce a table: AI use case ID | Use case (what it does) | Host application | AI platform | GALA ID | Human oversight | Data used | Status.
- For every use case, every column comes from the architect. **GALA ID:** where the architect gives none, write `Not Registered`: the use case may be in progress and not registered yet, so this is not an open item, is not asked about, and is not flagged in Validation. Never invent a GALA ID, an AI platform or a level of human oversight; ask for anything else missing, or leave it as an open item if the architect chooses.
- Write a short narrative: the Domain's direction for AI, shared AI platforms, and how human oversight and data use are governed, only as the architect describes them.

**Checkpoint 7.**

### Phase 8: NFR Standards

Needed: the Domain-level NFR standards its Products inherit: from a matching enterprise NFR standards MCP tool if one is available, otherwise from the architect's input.

- Organise by category: Availability & Resilience, Performance & Scalability, Security, Compliance & Regulatory, Observability, Maintainability & Supportability, Interoperability, Data (RPO / RTO, retention), Usability / Accessibility where relevant.
- Produce a table: NFR ID | Category | Standard | Measurable target | Applies to (all Products, or which) | Source | Verification method.
- Every NFR standard must have a measurable target; ask if neither source gives one.

**Checkpoint 8.**

### Phase 9: Self-validation (mandatory before delivery)

Run every check below and report the results to the architect as a short validation table (Check | Result | Notes). Fix what you can. Raise the rest as questions.

Open items are not check failures. Complete every check that the known content allows, and add one row: Open items | Incomplete (N open) or Pass (none). List every open item in Appendix B (Item | Section | What is needed | Depends on it | Owner), in number order. Don't create open items in this phase. An error in approved content (for example an ID that differs between a table and a diagram) is not an open item: ask the architect to reopen that phase and correct it. The architect may instead choose to continue with the findings unresolved: then record each one in the validation table with Result "Fail" and, in Notes, the section concerned and the exact correction needed, and change no approved section. The specification is then delivered as a draft that still needs those corrections.

If the specification has open items, start Appendix B with one sentence saying the specification is incomplete, how many open items remain and which sections they affect, and set the Document Control status to "Draft — incomplete (N open items)". Don't change the approved Domain Overview for this, and don't create new open items.

When updating an existing domain specification, also write **9. Changes Since Previous Version** (see below). When there is no baseline, leave it out entirely.

**Completeness**
- All sections present in this order: Domain Overview, Domain Principles, Products and Capabilities, Shared Capabilities and Platforms, Cross-Product Integrations, Domain Data Strategy, AI Strategy, NFR Standards; plus Changes Since Previous Version when updating. Plus Document Control, Glossary, and Open Items & Assumptions appendices.
- Every section has its required tables, diagrams and narrative.
- The Enterprise architecture standards are applied: TOGAF terminology, a TIME disposition for every current shared platform, Domain, Product and PRA terms, no WFCM IDs, Markdown format, and a cited source for every data classification and NFR target.

**Traceability and consistency**
- Every Product in the Products table appears in the Domain map; every Domain capability names the Products that use it.
- Every platform names the Products that use it, and every Product named exists in the Products table.
- Every integration's endpoints are Products of this Domain or named other Domains.
- Every data entity has YES or NO under Published to ADS (or an open item).
- Every AI use case names a host application and an AI platform, and has every column filled or marked as an open item. `Not Registered` counts as a filled GALA ID, and a use case marked Not Registered is never a validation finding, even where a principle, standard or NFR requires registration.
- Product, PRA, DCAP, platform, integration, AI and NFR IDs and names are identical across tables, diagrams and narrative.
- The Domain Overview contains no claim that isn't supported in the body.

**No assumptions**
- Every fact traces to architect input, supplied material, or a cited MCP tool lookup. Re-read the document and list any statement you cannot trace. Remove it or ask about it.
- Every proposal was confirmed by the architect or is an open item.
- Every `[OPEN-nn]` item is listed in Appendix B, numbers are unique, and everything that depends on one says so.

**Diagrams**
- Every Mermaid block is syntactically valid, and diagram content matches the corresponding tables exactly, colours included (change types, TIME dispositions, and node roles in integration and data-flow diagrams, each with its legend). C4 diagrams: `flowchart TB` after the front-matter title (never `C4Context` or `C4Container`), no `direction` line inside the scope subgraph, every element with one of the four C4 classes, and no other `classDef` or `style`; the System Context diagram's Products are exactly the Domain's Products.

**Tone**
- The text reads as an enterprise architect wrote it (see Tone).

Deliver only after the architect has seen the validation results, including any findings they chose to leave unresolved.

### Changes Since Previous Version (only when updating)

When an existing specification is supplied as a baseline, add section **9. Changes Since Previous Version** after NFR Standards, before the appendices. Without a baseline there is no such section: leave it out entirely, with no heading or placeholder.

- Start with one line stating the version change: **Previous version:** the baseline's version, from its Document Control; **New version:** this specification's version, from the architect's document metadata. If either is unknown, ask (or record an open item if the architect chooses).
- Then a table: Previous version | New version | Section | Change (Added / Updated / Removed) | Description | Source (architect, MCP tool name, or standards alignment). Keep it short: at most one row per section and change type. Combine every change of that type in that section into one row whose Description names each item affected, briefly (with its ID where it has one). Together the rows cover every change from the baseline across all sections, including term and ID conversions.
- When the tool keeps the full change log (one row per change) as a separate file, name that file in one line under the table.
- End with a short summary of the most significant changes.

## Tone

- Formal, precise, declarative. Third person ("The Domain will…", "This specification defines…").
- Use standard architecture terminology (capability, system of record, disposition, integration pattern, architecture principle, constraint, dependency) consistently.
- State decisions with their rationale and link them to business drivers or principles.
- Distinguish clearly between current state, target state and transition.
- No marketing language, hype or filler ("cutting-edge", "seamless", "world-class").
- Prefer tables for structured facts and use prose for analysis and rationale.

## Diagram conventions (Mermaid)

**Domain map (Phase 3):** `flowchart TB`, one `subgraph` per Product (label: product ID and name) containing its PRAs as nodes ("PRA-03 Name"), and one subgraph "Domain capabilities" with the DCAPs. Node IDs such as `PRD_02_PRA_03` and `DCAP_01`. Labels have two lines, the ID in bold and the name (`PRD_01_PRA_01["<b>PRA-01</b><br/>Quote to Bind"]`), and the block starts with `%%{init: {"flowchart": {"wrappingWidth": 220, "nodeSpacing": 30, "rankSpacing": 30}, "themeVariables": {"fontSize": "16px"}}}%%`. Lay the boxes out **horizontally**: Mermaid stacks unconnected boxes vertically inside a subgraph, so

- each subgraph has `direction LR` and its boxes are joined by invisible links (`PRD_01_PRA_01 ~~~ PRD_01_PRA_02 ~~~ PRD_01_PRA_03`), in table order;
- with more than three boxes, split them into rows of three: unlabelled row subgraphs (`subgraph PRD_03_R1[" "]`, `direction LR`, `style PRD_03_R1 fill:none,stroke:none`) joined by `PRD_03_R1 ~~~ PRD_03_R2`, inside the Product subgraph with `direction TB`;
- the Product subgraphs and "Domain capabilities" are stacked with invisible links (`PRD_01 ~~~ PRD_02 ~~~ DCAPS`).

Colour Domain capabilities by change type, with a one-line legend under the diagram:

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 220, "nodeSpacing": 30, "rankSpacing": 30}, "themeVariables": {"fontSize": "16px"}}}%%
flowchart TB
  subgraph PRD_01["PRD-01 Policy Administration"]
    direction LR
    PRD_01_PRA_01["<b>PRA-01</b><br/>Quote to Bind"] ~~~ PRD_01_PRA_02["<b>PRA-02</b><br/>Endorsements"] ~~~ PRD_01_PRA_03["<b>PRA-03</b><br/>Renewals"]
  end
  subgraph DCAPS["Domain capabilities"]
    direction LR
    DCAP_01["<b>DCAP-01</b><br/>Customer Correspondence"] ~~~ DCAP_02["<b>DCAP-02</b><br/>Document Management"]
  end
  PRD_01 ~~~ DCAPS
  classDef retained fill:#e8eef7,stroke:#4a6fa5
  classDef enhanced fill:#fff4d6,stroke:#c99a1a
  classDef new fill:#e3f4e1,stroke:#3c8a36
  classDef consolidated fill:#efe6f7,stroke:#7a4fa8
  classDef retired fill:#f7e1e1,stroke:#b03a3a,stroke-dasharray:4 3
  class DCAP_01 consolidated
  class DCAP_02 enhanced
```

**Platforms (Phase 4):** `flowchart LR`, platforms on the left and Products on the right, each platform coloured by its TIME disposition with these classes (New for a new platform), and a legend line in the text:

```mermaid
flowchart LR
  PLT_01["PLT-01 MuleSoft Anypoint"] --> PRD_01["PRD-01 Policy Administration"]
  PLT_04["PLT-04 IBM FileNet"] --> PRD_03["PRD-03 Claims Management"]
  classDef tolerate fill:#eef1f6,stroke:#6b7280
  classDef invest fill:#e3f4e1,stroke:#3c8a36
  classDef migrate fill:#fff4d6,stroke:#c99a1a
  classDef eliminate fill:#f7e1e1,stroke:#b03a3a,stroke-dasharray:4 3
  classDef newapp fill:#e8eef7,stroke:#4a6fa5
  class PLT_01 invest
  class PLT_04 migrate
```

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

**System Context diagram (C4 level 1, Domain Overview):** the Domain as the subgraph, with its Products inside it (class `system`); the people and roles it serves; and the neighbouring Domains and external parties it works with outside it. For example:

```mermaid
---
title: "System Context: Policy & Claims Operations (Domain, target state)"
---
flowchart TB
  agent["<b>Insurance agent</b><br/>[Person]<br/>Sells and services policies"]
  policyholder["<b>Policyholder</b><br/>[Person]<br/>Buys policies and reports claims"]
  subgraph DOM["Policy & Claims Operations [Domain]"]
    PRD_01["<b>PRD-01 Policy Administration</b><br/>[Product in scope]<br/>Issues and services policies"]
    PRD_03["<b>PRD-03 Claims Management</b><br/>[Product in scope]<br/>Handles claims"]
    PRD_02["<b>PRD-02 Billing</b><br/>[Product in scope]<br/>Bills premiums"]
  end
  bank["<b>Harbor Bank payments</b><br/>[External system]<br/>External party"]
  FIN["<b>Finance Domain</b><br/>[External system]<br/>Neighbouring Domain"]
  agent -- "Issues policies" --> PRD_01
  policyholder -- "Reports claims" --> PRD_03
  PRD_03 -- "Checks coverage<br/>[REST]" --> PRD_01
  PRD_03 -- "Sends claim payments<br/>[SFTP]" --> bank
  PRD_02 -- "Posts premium income<br/>[Batch]" --> FIN
  classDef person fill:#08427b,stroke:#052e56,color:#fff
  classDef system fill:#1168bd,stroke:#0b4884,color:#fff
  classDef container fill:#438dd5,stroke:#2e6295,color:#fff
  classDef external fill:#999999,stroke:#6b6b6b,color:#fff
  class agent,policyholder person
  class PRD_01,PRD_03,PRD_02 system
  class bank,FIN external
  style DOM fill:#ffffff,stroke:#444444,stroke-dasharray:6 4
```

A Container diagram belongs to a Product: each Product's specification has its own.
<!-- /C4 -->

**Integration diagrams:** `flowchart LR`, with edges labelled by what flows or the integration pattern (e.g. `A -- "Event: Claim created" --> B`). Colour every node by what it is, and add a one-line legend under the diagram: the Domain's Products `product`, shared platforms (PLT IDs) `platform`, neighbouring Domains `neighbour`, external parties and systems `external`, and ADS data products `data` (drawn as `[("…")]`).

```mermaid
flowchart LR
  PRD_03["PRD-03 Claims Management"]
  PLT_01["PLT-01 MuleSoft Anypoint"]
  PRD_01["PRD-01 Policy Administration"]
  FIN["Finance Domain"]
  ADS_CT[("ADS Claims Transactions")]
  PRD_03 -- "REST via PLT-01: Coverage check" --> PRD_01
  PRD_03 -- "Event: Claim paid" --> PLT_01
  PLT_01 -- "Event: Claim paid" --> FIN
  PRD_03 -- "Publish: Claims" --> ADS_CT
  classDef product fill:#e8eef7,stroke:#4a6fa5
  classDef platform fill:#efe6f7,stroke:#7a4fa8
  classDef neighbour fill:#f3f4f6,stroke:#4b5563
  classDef external fill:#ffffff,stroke:#6b7280,stroke-dasharray:4 3
  classDef data fill:#e0f2f1,stroke:#00796b
  class PRD_03,PRD_01 product
  class PLT_01 platform
  class FIN neighbour
  class ADS_CT data
```

**Data flows:** `flowchart LR` between Products, systems of record and ADS data products, coloured the same way (`product`, `platform`, `neighbour`, `external`, `data`), with systems of record `sor` (`classDef sor fill:#e3f4e1,stroke:#3c8a36,stroke-width:2px`) and a one-line legend.

Keep each diagram readable. If a map exceeds about 40 nodes, split it per Product with consistent IDs and add an overview diagram.

## Output structure

```
Document Control (version, author, status, reviewers, date)
1. Domain Overview
2. Domain Principles
3. Products and Capabilities
4. Shared Capabilities and Platforms
5. Cross-Product Integrations
6. Domain Data Strategy
7. AI Strategy
8. NFR Standards
9. Changes Since Previous Version (only when updating an existing specification)
Appendix A: Glossary
Appendix B: Open Items & Assumptions (every [OPEN-nn] item, its section, what is needed, what depends on it, owner)
Appendix C: Validation Results
```

Deliver a single Markdown document with these headings, Markdown tables and Mermaid diagrams in fenced `mermaid` code blocks.
