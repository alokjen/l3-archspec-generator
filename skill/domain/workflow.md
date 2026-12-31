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

@include shared/validation-open-items.md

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

@include shared/changes-section.md
