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
