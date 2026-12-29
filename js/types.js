/* Specification types: what differs between a Domain and a Product architecture specification.
 * The page engine (js/app.js) is shared; everything type-specific lives here.
 * The type is chosen at the start (#domain or #product in the address); it is remembered per browser.
 * Each type keeps its own saved work, so switching never loses anything.
 */
(function () {
  "use strict";

  const CHANGES = (prev, next) => "Because a baseline was supplied, SECTION must start with '## 9. Changes Since Previous Version': first the line '**Previous version:** " + (prev || "<the baseline's version>") + " · **New version:** " + (next || "<this specification's version>") + "', then a table Previous version | New version | Section | Change (Added / Updated / Removed) | Description | Source, at most one row per section and change type (each Description names every item affected, briefly, with its ID), together covering every change from the baseline across all approved sections, then a short summary of the most significant changes; the three appendices follow it." + (prev && next ? "" : " If a version is not known, ask for it (NEEDS_INPUT).");

  // Baseline draft: the glossary and gaps appendix, the same for both types.
  const DRAFT_APPENDIX = "Write '## Appendix A: Glossary' (terms and acronyms that appear in the baseline, defined only as the baseline defines them; otherwise [Not in baseline: definition]) and '## Appendix B: Gaps and Vague Items' (a table: Section | Missing | Vague | Diagram only | From a diagram (verify) | From AppInfo | Supplied in (phase), counting the markers in <draft_sections>, with a total row; then list the diagrams that were and were not converted, and the applications still without an application ID). Do not write Appendix C.";

  const PRODUCT = {
    key: "product",
    name: "Product",
    docTitle: "Product Architecture Specification",
    specLower: "product architecture specification",
    skillName: "product-architecture-spec",
    storeKey: "l3spec.product.v1",
    blurb: "One Product in a Domain: its Product Areas (PRAs), applications, data and AI strategy, and NFRs.",
    fields: {
      domainName: { label: "Product name", placeholder: "e.g. Claims Management", ctx: "Product name (the Product this specification covers)", doc: "Product" },
      parentL4: { label: "Domain", placeholder: "e.g. Policy & Claims Operations", ctx: "Domain (the parent of the Product)", doc: "Domain" },
    },
    stakeholders: "Stakeholders (product owner, sponsor, key consumers)",
    sourcesLabel: "Source material and product knowledge",
    owner: "product owner",
    templateName: "product-intake-template.md",
    templateVar: "L3_INTAKE_TEMPLATE",
    sampleVar: "L3_SAMPLE",
    fileSlug: "product-architecture-spec",
    protocol: "Wells Fargo capability model: this specification covers one Product; its parent is a Domain, and the Product's business capabilities are its Product Areas (PRAs), with IDs PRA-01, PRA-02… Follow the skill's hierarchy section. Write only the terms Domain, Product and PRA, never L4 domain, L3 domain or L2 capability.",
    intakeRule: "This is the intake checkpoint. In SECTION write '## Intake Summary' covering the Product, its Domain, scope, drivers, stakeholders, sources received, additional conventions, output destination and document metadata, strictly from the context. In QUESTIONS list what is missing or unclear for the intake (do not ask for anything already supplied).",
    summaryName: "Product Overview",
    c4Phases: [4],          // phases that draw C4 diagrams (they get the C4 conventions)
    summaryRule: (open) => "Write the Product Overview ONLY from the approved sections, following the skill: use exactly the sub-sections '### 1.1 Product purpose', '### 1.2 Target state in brief' (ending with the C4 System Context diagram from the Target State Application Landscape, copied unchanged: the whole Mermaid block, with its front-matter title and its classDef, class and style lines, and its legend line), '### 1.3 Current to target state' (the current to target table; directly under it, inside 1.3 and with no heading of its own, one Mermaid current to target state diagram of the same table, following the skill's convention: a Current state column and a Target state column with one row per table row, each current box arrowed to its target box, both coloured by the PRA's approved change type from the Target State PRA Map (Retained, Enhanced, New, Consolidated, Retired; grey for a row that is not one PRA; a dashed 'Not delivered' box where nothing exists today), with a one-line legend; then the key outcomes), '### 1.4 Application changes' (one Mermaid diagram of the change, with applications colour-coded by TIME disposition using the skill's classes) and '### 1.5 Risks, dependencies and open items'. Both diagrams are required: never leave them out or replace them with text. Introduce no new facts. Always reply READY_FOR_REVIEW: do not ask for missing information in this phase (only ask if two approved sections contradict each other). " +
      (open ? "The approved sections contain " + open + " open items: start with a short '**Specification status**' paragraph saying the specification is incomplete, how many open items remain and which sections they affect; summarise only what is decided, never present an open item as a decision, and do not create new open items." : ""),
    changeLog: { heading: "9. Changes Since Previous Version", rule: CHANGES },
    lastOpen: 7, summary: 8, valid: 9,
    docOrder: [8, 1, 2, 3, 4, 5, 6, 7, 9],
    phases: [
      { id: 0, short: "Intake", title: "Phase 0 — Intake", heading: "Intake Summary", inDoc: false,
        needs: "Confirm the Product, its Domain, scope, drivers, stakeholders, sources, additional conventions, output destination and document metadata." },
      { id: 1, short: "Current PRAs", title: "Phase 1 — Current State Product Area (PRA) Map", heading: "2. Current State Product Area (PRA) Map", inDoc: true,
        needs: "The Product Areas (PRAs) within the Product: descriptions, owners, maturity or pain points." },
      { id: 2, short: "Target PRAs", title: "Phase 2 — Target State Product Area (PRA) Map", heading: "3. Target State Product Area (PRA) Map", inDoc: true,
        needs: "Target PRAs and change type (Retained / Enhanced / New / Consolidated / Retired) with rationale." },
      { id: 3, short: "Current applications", title: "Phase 3 — Current State Application Landscape", heading: "4. Current State Application Landscape", inDoc: true,
        needs: "Application inventory, supported PRAs, owner, platform, build type, lifecycle, known issues, integrations and data classification (from Knowledge OS if its MCP tool is available, otherwise from you)." },
      { id: 4, short: "Target applications", title: "Phase 4 — Target State Application Landscape", heading: "5. Target State Application Landscape", inDoc: true,
        needs: "Target application set, TIME disposition per current app, target PRA mapping, transition plan if any; the people who use the Product and the external systems it exchanges with, for the C4 System Context and Container diagrams." },
      { id: 5, short: "Data strategy", title: "Phase 5 — Product Data Strategy", heading: "6. Product Data Strategy", inDoc: true,
        needs: "Data domains, key entities, systems of record, ownership, flows, quality, governance, privacy, retention, and target-state reporting and analytics: regulatory and non-regulatory use cases and whether ADS data products are used." },
      { id: 6, short: "AI strategy", title: "Phase 6 — AI Strategy", heading: "7. AI Strategy", inDoc: true,
        needs: "AI use cases in the Product: what each does, host application, AI platform, GALA ID, human oversight, data used and status." },
      { id: 7, short: "NFRs", title: "Phase 7 — Non-Functional Requirements", heading: "8. Non-Functional Requirements", inDoc: true,
        needs: "Measurable NFR targets by category (availability, performance, security, compliance, observability, RPO/RTO…), from a matching enterprise NFR standards MCP tool if available, otherwise from you." },
      { id: 8, short: "Product overview", title: "Phase 8 — Product Overview", heading: "1. Product Overview", inDoc: true,
        needs: "Written last from the approved sections: purpose, target state and key decisions, current to target state side by side with key outcomes, an application diagram coloured by TIME disposition, and a current to target state diagram (one row per table row) coloured by PRA change type. No new facts." },
      { id: 9, short: "Validation", title: "Phase 9 — Self-validation", heading: "Appendices", inDoc: true,
        needs: "Completeness, traceability, no-assumption, diagram and tone checks; glossary and open items; changes since the previous version when updating." },
    ],
    coverage: [
      { id: "doc", area: "Document control, Product and Domain", phase: "Intake", detail: "Product, Domain, version, date, author or owner, status, reviewers" },
      { id: "scope", area: "Scope boundary", phase: "Intake", detail: "in scope and out of scope" },
      { id: "drivers", area: "Business drivers and horizon", phase: "Intake", detail: "drivers, strategic objectives, measurable targets, target-state horizon" },
      { id: "stake", area: "Stakeholders", phase: "Intake", detail: "product owner, business sponsor, key consumers" },
      { id: "curcap", area: "Current PRAs (product areas)", phase: "Phase 1", detail: "PRAs, descriptions, owners, maturity or pain points" },
      { id: "tgtcap", area: "Target PRAs and change types", phase: "Phase 2", detail: "target PRAs and a change type (Retained, Enhanced, New, Consolidated, Retired) for each" },
      { id: "curapp", area: "Current applications", phase: "Phase 3", detail: "applications and their application IDs, supported PRAs, owner, platform and hosting, build type, lifecycle status, data classification, known issues", tool: "When the Knowledge OS MCP tool is available (VS Code), it is queried first for application data, data classification and application IDs; an uploaded AppInfo spreadsheet is searched next for application IDs. You may not need to enter these." },
      { id: "tgtapp", area: "Target applications and TIME dispositions", phase: "Phase 4", detail: "target applications and a TIME disposition (Tolerate, Invest, Migrate, Eliminate) for each current application" },
      { id: "integ", area: "Integrations", phase: "Phases 3–4", detail: "current and target integrations, their type and data exchanged" },
      { id: "roadmap", area: "Transition roadmap", phase: "Phase 4", detail: "transition phases with start and end dates" },
      { id: "data", area: "Data strategy: entities, ownership, systems of record", phase: "Phase 5", detail: "data entities, systems of record, ownership and stewardship, classification, retention, data quality, governance" },
      { id: "reporting", area: "Reporting and analytics (regulatory / non-regulatory, ADS)", phase: "Phase 5", detail: "reporting and analytics use cases, regulatory or non-regulatory, use of ADS data products" },
      { id: "ai", area: "AI strategy and use cases", phase: "Phase 6", detail: "AI use cases with host application, AI platform, GALA ID, human oversight, data used and status" },
      { id: "nfr", area: "Non-functional requirements", phase: "Phase 7", detail: "NFRs with measurable targets, what they apply to, verification", tool: "When an enterprise NFR standards MCP tool is available (VS Code), it is queried first for NFRs." },
    ],
    topics: [
      { id: "context", title: "Domain context and principles", phase: 0, guide: "Sibling Products in the Domain, Domain architecture principles and shared platforms", need: "sibling Products in the Domain, Domain architecture principles, shared platforms" },
      { id: "caps", title: "Product areas (PRAs)", phase: 1, guide: "One per line, with a description and the owner if you know them", need: "each PRA (product area) with its ID, description and owner" },
      { id: "pain", title: "Pain points and maturity", phase: 1, guide: "Per PRA, only where you know them", need: "maturity and pain points per PRA" },
      { id: "target", title: "Target-state changes", phase: 2, guide: "Which PRAs are new, enhanced, consolidated or retired, and why", need: "a change type (Retained, Enhanced, New, Consolidated, Retired) and rationale per PRA" },
      { id: "apps", title: "Applications", phase: 3, guide: "Names only: IDs and attributes come from Knowledge OS or AppInfo. Or use the Applications table above", need: "current and target applications: PRAs supported and known issues (attributes come from Knowledge OS or AppInfo, or Phase 3 asks)" },
      { id: "integ", title: "Integrations", phase: 3, guide: "From → to: what flows, and how if you know", need: "current and target integrations: from, to, what flows, type and frequency" },
      { id: "disp", title: "Application dispositions", phase: 4, guide: "Target PRAs, target platform and rationale per application (TIME comes from Knowledge OS or AppInfo, or Phase 4 asks)", need: "target PRAs and rationale per current application; TIME comes from Knowledge OS or AppInfo, or Phase 4 proposes it and asks" },
      { id: "data", title: "Data entities and systems of record", phase: 5, guide: "Key entities and where each is mastered; classification and retention if known", need: "data entities, systems of record, ownership, classification, retention, data quality" },
      { id: "reporting", title: "Reporting and analytics", phase: 5, guide: "Reports and analytics, regulatory or not, and any ADS data products used", need: "reporting and analytics use cases, regulatory or not, ADS data products" },
      { id: "ai", title: "AI use cases", phase: 6, guide: "Per use case: what it does, host application, AI platform, GALA ID, human oversight, data used, status", need: "AI use cases with host application, AI platform, GALA ID, human oversight, data used and status" },
      { id: "nfr", title: "NFR targets", phase: 7, guide: "Only targets that differ from enterprise standards", need: "measurable NFR targets and what they apply to" },
      { id: "roadmap", title: "Roadmap and decisions already made", phase: 4, guide: "Dates, waves, risks, dependencies and anything already agreed", need: "transition phases with dates, decisions, risks and dependencies" },
    ],
    text: {
      appTitle: "Architecture Spec Generator: Product",
      skillName: "product-architecture-spec",
      tailNames: "the Product Overview and Validation",
    },
    draft: {
      // One model call per section, in this order (the Product Overview last, from the drafted sections).
      sections: [

    { id: "s2", title: "Current State Product Area (PRA) Map", heading: "## 2. Current State Product Area (PRA) Map", phase: 1 },
    { id: "s3", title: "Target State Product Area (PRA) Map", heading: "## 3. Target State Product Area (PRA) Map", phase: 2 },
    { id: "s4", title: "Current State Application Landscape", heading: "## 4. Current State Application Landscape", phase: 3 },
    { id: "s5", title: "Target State Application Landscape", heading: "## 5. Target State Application Landscape", phase: 4 },
    { id: "s6", title: "Product Data Strategy", heading: "## 6. Product Data Strategy", phase: 5 },
    { id: "s7", title: "AI Strategy", heading: "## 7. AI Strategy", phase: 6 },
    { id: "s8", title: "Non-Functional Requirements", heading: "## 8. Non-Functional Requirements", phase: 7 },
    { id: "s1", title: "Product Overview (from what was found)", heading: "## 1. Product Overview", phase: 8 },
    { id: "app", title: "Appendices A–B: glossary and gaps", heading: "## Appendix A: Glossary", phase: 9 },
      ],
      order: ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "app"],
      idRule: "Keep the baseline's PRA, NFR and use case IDs (earlier capability IDs such as CAP-03 become PRA-03); where it gives no PRA IDs, assign PRA-01, PRA-02… as the skill says. Use the Domain, Product and PRA terms, also where the baseline uses L4 domain, L3 domain or L2 capability.",
      extra: {
        s1: "Write the Product Overview (about one page: purpose, target state and key decisions, current to target state) ONLY from the draft sections in <draft_sections>, limited to what was found. End with a paragraph headed **What this draft cannot yet say.** that states the most important gaps and counts the [Not in baseline], [Vague] and [Diagram only] markers across the draft.",
        app: DRAFT_APPENDIX,
      },
    },
  };

  const DOMAIN = {
    key: "domain",
    name: "Domain",
    docTitle: "Domain Architecture Specification",
    specLower: "domain architecture specification",
    skillName: "domain-architecture-spec",
    storeKey: "l3spec.domain.v1",
    blurb: "One Domain: its Products and capabilities, shared platforms, cross-product integrations, data and AI strategy, and NFR standards.",
    fields: {
      domainName: { label: "Domain name", placeholder: "e.g. Policy & Claims Operations", ctx: "Domain name (the Domain this specification covers)", doc: "Domain" },
      parentL4: null,
    },
    stakeholders: "Stakeholders (domain owner, sponsor, product owners, key consumers)",
    sourcesLabel: "Source material and domain knowledge",
    owner: "domain owner",
    templateName: "domain-intake-template.md",
    templateVar: "DOMAIN_INTAKE_TEMPLATE",
    sampleVar: "DOMAIN_SAMPLE",
    fileSlug: "domain-architecture-spec",
    protocol: "Wells Fargo capability model: this specification covers one Domain. A Domain has one or more Products; each Product's business capabilities are its Product Areas (PRAs), and the Domain may also have its own cross-product capabilities (DCAP IDs). Follow the skill's hierarchy section and its 'What this skill covers' rules: summarise Products, don't specify them. Write only the terms Domain, Product and PRA, never L4 domain, L3 domain or L2 capability.",
    intakeRule: "This is the intake checkpoint. In SECTION write '## Intake Summary' covering the Domain, scope, drivers, stakeholders, sources received, additional conventions, output destination and document metadata, strictly from the context. In QUESTIONS list what is missing or unclear for the intake (do not ask for anything already supplied).",
    summaryName: "Domain Overview",
    summaryRule: null,
    changeLog: { heading: "9. Changes Since Previous Version", rule: CHANGES },
    lastOpen: 8, summary: null, valid: 9,
    docOrder: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    c4Phases: [1],          // phases that draw C4 diagrams (they get the C4 conventions)
    phases: [
      { id: 0, short: "Intake", title: "Phase 0 — Intake", heading: "Intake Summary", inDoc: false,
        needs: "Confirm the Domain, scope, drivers, stakeholders, sources, additional conventions, output destination and document metadata." },
      { id: 1, short: "Domain overview", title: "Phase 1 — Domain Overview", heading: "1. Domain Overview", inDoc: true,
        needs: "The Domain's purpose, scope, business context, drivers with measurable targets, and target-state horizon; a C4 System Context diagram of its Products, the people it serves, and neighbouring Domains and external parties." },
      { id: 2, short: "Principles", title: "Phase 2 — Domain Principles", heading: "2. Domain Principles", inDoc: true,
        needs: "The architecture principles and constraints the Domain sets for its Products, with rationale and implications." },
      { id: 3, short: "Products & capabilities", title: "Phase 3 — Products and Capabilities", heading: "3. Products and Capabilities", inDoc: true,
        needs: "The Domain's Products (purpose, owner, summary of PRAs, status), and the Domain's own cross-product capabilities with change types." },
      { id: 4, short: "Shared platforms", title: "Phase 4 — Shared Capabilities and Platforms", heading: "4. Shared Capabilities and Platforms", inDoc: true,
        needs: "The platforms the Domain provides to its Products: capability provided, Products that use them, owner, hosting, and a TIME disposition each." },
      { id: 5, short: "Integrations", title: "Phase 5 — Cross-Product Integrations", heading: "5. Cross-Product Integrations", inDoc: true,
        needs: "Integrations between the Domain's Products and with other Domains: what flows, pattern, platform used, current and target." },
      { id: 6, short: "Data strategy", title: "Phase 6 — Domain Data Strategy", heading: "6. Domain Data Strategy", inDoc: true,
        needs: "Data ownership across Products, systems of record, data sharing, governance, classification, retention, and reporting and analytics (regulatory or not, ADS data products)." },
      { id: 7, short: "AI strategy", title: "Phase 7 — AI Strategy", heading: "7. AI Strategy", inDoc: true,
        needs: "AI use cases in the Domain: what each does, host application, AI platform, GALA ID, human oversight, data used and status." },
      { id: 8, short: "NFR standards", title: "Phase 8 — NFR Standards", heading: "8. NFR Standards", inDoc: true,
        needs: "Domain-level NFR standards its Products inherit, with measurable targets, from a matching enterprise NFR standards MCP tool if available, otherwise from you." },
      { id: 9, short: "Validation", title: "Phase 9 — Self-validation", heading: "Appendices", inDoc: true,
        needs: "Completeness, traceability, no-assumption, diagram and tone checks; glossary and open items; changes since the previous version when updating." },
    ],
    coverage: [
      { id: "doc", area: "Document control and Domain", phase: "Intake", detail: "Domain, version, date, author or owner, status, reviewers" },
      { id: "scope", area: "Scope boundary", phase: "Intake", detail: "in scope and out of scope, neighbouring Domains" },
      { id: "drivers", area: "Business drivers and horizon", phase: "Intake", detail: "drivers, strategic objectives, measurable targets, target-state horizon" },
      { id: "stake", area: "Stakeholders", phase: "Intake", detail: "domain owner, business sponsor, product owners, key consumers" },
      { id: "overview", area: "Domain overview", phase: "Phase 1", detail: "purpose, business context, neighbouring Domains and external parties" },
      { id: "principles", area: "Domain principles", phase: "Phase 2", detail: "principles with statement, rationale and implications for Products" },
      { id: "products", area: "Products and their PRAs", phase: "Phase 3", detail: "each Product with purpose, owner, summary of PRAs, status and product specification" },
      { id: "dcaps", area: "Domain capabilities (cross-product)", phase: "Phase 3", detail: "the Domain's own horizontal capabilities, Products that use them, change type" },
      { id: "platforms", area: "Shared platforms and TIME dispositions", phase: "Phase 4", detail: "platforms, capability provided, Products that use them, owner, hosting, TIME disposition", tool: "When the Knowledge OS MCP tool is available (VS Code), it is queried first for platform application data and IDs." },
      { id: "integ", area: "Cross-product integrations", phase: "Phase 5", detail: "integrations between Products and with other Domains: what flows, pattern, platform" },
      { id: "data", area: "Domain data strategy", phase: "Phase 6", detail: "data ownership across Products, systems of record, sharing, governance, classification, retention" },
      { id: "reporting", area: "Reporting and analytics (regulatory / non-regulatory, ADS)", phase: "Phase 6", detail: "reporting and analytics use cases, regulatory or non-regulatory, use of ADS data products" },
      { id: "ai", area: "AI strategy and use cases", phase: "Phase 7", detail: "AI use cases with host application, AI platform, GALA ID, human oversight, data used and status" },
      { id: "nfr", area: "NFR standards", phase: "Phase 8", detail: "Domain-level NFR standards with measurable targets and what they apply to", tool: "When an enterprise NFR standards MCP tool is available (VS Code), it is queried first for NFRs." },
    ],
    topics: [
      { id: "context", title: "Domain context", phase: 1, guide: "Purpose, business context, neighbouring Domains and external parties", need: "the Domain's purpose, business context, neighbouring Domains and external parties" },
      { id: "principles", title: "Domain principles", phase: 2, guide: "One per line, with rationale and what it means for Products", need: "Domain architecture principles with rationale and implications" },
      { id: "products", title: "Products and their PRAs", phase: 3, guide: "Each Product: purpose, owner, main PRAs, status, link to its specification", need: "each Product with its purpose, owner, PRAs (summary), status and product specification" },
      { id: "dcaps", title: "Domain capabilities", phase: 3, guide: "Cross-product capabilities the Domain owns, who uses them, and what changes", need: "the Domain's own cross-product capabilities, Products that use them and change types" },
      { id: "apps", title: "Shared platforms", phase: 4, guide: "Platforms the Domain provides, who uses them, and a TIME disposition. Or use the Applications table above", need: "shared platforms: capability provided, Products that use them, owner, hosting, TIME disposition" },
      { id: "integ", title: "Cross-product integrations", phase: 5, guide: "From → to: what flows, and how if you know", need: "integrations between Products and with other Domains: from, to, what flows, pattern, platform" },
      { id: "data", title: "Data ownership and systems of record", phase: 6, guide: "Key entities, owning Product, system of record, classification and retention", need: "data entities, systems of record, owning and consuming Products, classification, retention" },
      { id: "reporting", title: "Reporting and analytics", phase: 6, guide: "Reports and analytics, regulatory or not, and any ADS data products used", need: "reporting and analytics use cases, regulatory or not, ADS data products" },
      { id: "ai", title: "AI use cases", phase: 7, guide: "Per use case: what it does, host application, AI platform, GALA ID, human oversight, data used, status", need: "AI use cases with host application, AI platform, GALA ID, human oversight, data used and status" },
      { id: "nfr", title: "NFR standards", phase: 8, guide: "Only standards that differ from enterprise standards", need: "Domain-level NFR standards with measurable targets" },
    ],
    text: {
      appTitle: "Architecture Spec Generator: Domain",
      skillName: "domain-architecture-spec",
      tailNames: "Validation",
      owner: "domain owner",
      baselineHint: "Update an existing domain specification instead of starting from scratch: Markdown, PowerPoint or PDF. <button type=\"button\" class=\"linkish more-btn\">More</button><span class=\"more\" hidden> It's converted to text in your browser, and its diagrams are converted to Mermaid where they can be read. Click <strong>Analyze baseline</strong> to see what it covers and add what's missing, or <strong>Generate draft from baseline</strong> to see it as a domain architecture specification with every gap marked. Neither is required: the phases ask about anything still missing, and Validation records what changed in <strong>Changes Since Previous Version</strong>. For decks, Word documents and product specifications, use <strong>Source material and domain knowledge</strong> below.</span>",
      importHint: "Fill the form from a Markdown file instead of typing. Download the template to start. <button type=\"button\" class=\"linkish more-btn\">More</button><span class=\"more\" hidden> The file has one <code>##</code> heading per field: Domain name, Scope boundary, Business drivers, Stakeholders, Additional conventions, Document control, and Source material and domain knowledge (last). The form is filled from the file so you can review it, then click <strong>Start generation</strong>.</span>",
      nameLabel: "Domain name",
      nameNew: "The Domain this specification covers.",
      nameUpd: "From the existing specification. Correct it only if the Domain was renamed.",
      scopeNew: "What this Domain covers and what it doesn't. Name neighbouring Domains for anything out of scope, so the specification can reference them.",
      driversNew: "Why the Domain is changing, numbered D1, D2…, and the target-state horizon (for example 2026–2028). <button type=\"button\" class=\"linkish more-btn\">More</button><span class=\"more\" hidden> Give a measurable target and date where you have one, so capability, platform and AI changes can be linked to them.</span>",
      stakeLabel: "Stakeholders (domain owner, sponsor, product owners, key consumers)",
      stakeNew: "Domain owner, business sponsor (name and role), the owner of each Product, and the main consumers of the Domain.",
      sourcesLegend: "Source material and domain knowledge",
      sourcesNew: "<strong>What belongs here:</strong> the Domain's Products and their PRAs, shared platforms, integrations between Products\u2026 <button type=\"button\" class=\"linkish more-btn\">More</button><span class=\"more\" hidden> Or the Products' own specifications. Also Domain capabilities, data ownership, AI use cases, NFR standards and principles.</span>",
      sourcesUpd: "<strong>What belongs here when updating:</strong> only what's changed since the existing specification. <button type=\"button\" class=\"linkish more-btn\">More</button><span class=\"more\" hidden> New or changed Products, capabilities, platforms, integrations, data, AI use cases, NFR standards and decisions. Everything else is kept from the baseline. Gaps in the baseline (things it never covered) go in the Baseline coverage panel above.</span>",
      docTitle: "Domain Architecture Specification",
    },
    draft: {
      // One model call per section, in document order: a domain specification has no summary written last.
      sections: [
        { id: "d1", title: "Domain Overview", heading: "## 1. Domain Overview", phase: 1 },
        { id: "d2", title: "Domain Principles", heading: "## 2. Domain Principles", phase: 2 },
        { id: "d3", title: "Products and Capabilities", heading: "## 3. Products and Capabilities", phase: 3 },
        { id: "d4", title: "Shared Capabilities and Platforms", heading: "## 4. Shared Capabilities and Platforms", phase: 4 },
        { id: "d5", title: "Cross-Product Integrations", heading: "## 5. Cross-Product Integrations", phase: 5 },
        { id: "d6", title: "Domain Data Strategy", heading: "## 6. Domain Data Strategy", phase: 6 },
        { id: "d7", title: "AI Strategy", heading: "## 7. AI Strategy", phase: 7 },
        { id: "d8", title: "NFR Standards", heading: "## 8. NFR Standards", phase: 8 },
        { id: "app", title: "Appendices A–B: glossary and gaps", heading: "## Appendix A: Glossary", phase: 9 },
      ],
      order: ["d1", "d2", "d3", "d4", "d5", "d6", "d7", "d8", "app"],
      idRule: "Keep the baseline's IDs for Products, Domain capabilities, platforms, principles, integrations, AI use cases and NFR standards; where it gives none, assign them as the skill says (PRD-01, DCAP-01, PLT-01, DP-01, INT-01, AI-01, NFR-01…), and write a Product's PRA with its Product (PRD-02 / PRA-03). Use the Domain, Product and PRA terms, also where the baseline uses L4 domain, L3 domain or L2 capability. Summarise Products as the skill says: never specify a Product's own design from the baseline.",
      extra: {
        d1: "Write the Domain Overview from the baseline only: purpose, scope, business context, drivers with their targets and horizon, and the context diagram if the baseline supports it. Do not summarise the rest of the draft here: the gaps appendix counts what is missing.",
        app: DRAFT_APPENDIX,
      },
    },
  };

  const TYPES = { product: PRODUCT, domain: DOMAIN };
  const LAST_KEY = "l3spec.lastType";
  // Saved work, by key: the browser's storage, or the host's (the VS Code extension sets window.L3_HOST_STORE).
  const HOST = window.L3_HOST_STORE || null;
  window.SPEC_STORE = {
    get(key) {
      try { return HOST ? HOST.get(key) : JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
    },
    set(key, value) {
      try { if (HOST) HOST.set(key, JSON.parse(JSON.stringify(value))); else localStorage.setItem(key, JSON.stringify(value)); }
      catch (e) { /* storage unavailable */ }
    },
  };
  // The type: #domain or #product in the address, or the one the host opened the page on.
  function pick() {
    const h = (location.hash || "").replace(/^#/, "").toLowerCase() || String(window.L3_INITIAL_TYPE || "");
    if (TYPES[h]) { window.SPEC_STORE.set(LAST_KEY, h); return h; }
    return null;
  }
  const chosen = pick();
  const last = window.SPEC_STORE.get(LAST_KEY);
  window.SPEC_TYPES = TYPES;
  window.SPEC_TYPE_CHOSEN = !!chosen;
  window.SPEC_TYPE = TYPES[chosen || last] || PRODUCT;
  window.L3_PHASES = window.SPEC_TYPE.phases;
  window.SPEC_SWITCH = function (key) {
    if (!TYPES[key]) return;
    window.SPEC_STORE.set(LAST_KEY, key);
    if (window.L3_HOST_SWITCH) { window.L3_HOST_SWITCH(key); return; }   // the host redraws the page on that type
    if (location.hash === "#" + key) location.reload();
    else { location.hash = key; location.reload(); }
  };
  // A different #type in the address while the page is open: load that type.
  window.addEventListener("hashchange", () => {
    const h = (location.hash || "").replace(/^#/, "").toLowerCase();
    if (TYPES[h] && h !== window.SPEC_TYPE.key) { window.SPEC_STORE.set(LAST_KEY, h); location.reload(); }
  });
})();
