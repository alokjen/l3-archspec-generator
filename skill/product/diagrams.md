## Diagram conventions (Mermaid)

**PRA maps:** `flowchart TB`, with one `subgraph` for the Product containing its PRAs as nodes. Derive node IDs from the PRA IDs (for example `PRA_01` for PRA-01, replacing characters Mermaid does not allow), show the PRA ID and name in each label, and show the Product and its Domain in the subgraph label.

```mermaid
flowchart TB
  subgraph D["Claims Management (Product) · Domain: Policy & Claims Operations"]
    PRA_01["PRA-01 First Notice of Loss"]
    PRA_02["PRA-02 Fraud Screening"]
    PRA_03["PRA-03 Claims Settlement"]
  end
  classDef retained fill:#e8eef7,stroke:#4a6fa5
  classDef enhanced fill:#fff4d6,stroke:#c99a1a
  classDef new fill:#e3f4e1,stroke:#3c8a36
  classDef consolidated fill:#efe6f7,stroke:#7a4fa8
  classDef retired fill:#f7e1e1,stroke:#b03a3a,stroke-dasharray:4 3
  class PRA_01 retained
  class PRA_02 enhanced
  class PRA_03 new
```

In target-state PRA maps, apply the change-type classes (Retained / Enhanced / New / Consolidated / Retired) and include a legend node or legend line in the narrative.

**PRA-to-application mapping:** `flowchart LR`, with PRAs on the left and applications on the right, linked by edges. In target state, color applications by disposition (Tolerate / Invest / Migrate / Eliminate) and show migration paths with dashed edges (`-.->`) from retiring to receiving applications.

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
**C4 diagrams:** use Mermaid's native C4 syntax (`C4Context`, `C4Container`), following the C4 model's notation: `Person` for people and roles, `System` for the system in scope, `System_Ext` for systems outside the scope, `Container` / `ContainerDb` for applications and data stores, `Container_Ext` for shared platforms the scope uses but does not own, and `Enterprise_Boundary` / `System_Boundary` around what is in scope. Rules:

- Start with a `title` that names the diagram and says "target state".
- Aliases come from the IDs (`PRD_03`, `APP07`, `PLT_01`, replacing characters Mermaid does not allow); people and external parties without an ID get a short alias (`adjuster`). Labels give the ID and the name ("APP07 Guidewire ClaimCenter").
- Every person, system and relationship comes from the architect's input or an approved section; never add a user role, external system or integration to complete the picture. If the people who use the system, or the systems it exchanges with, are not known, ask.
- Relationships: `Rel(from, to, "what flows", "how")`, one per pair of elements (combine both directions into one), with short labels.
- Declare elements in this order, because the order drives the layout: people first, then the systems outside the boundary, then the boundary with what is in scope; inside the boundary, declare elements that exchange data next to each other. Then the relationships, then `UpdateLayoutConfig($c4ShapeInRow="4", $c4BoundaryInRow="1")`.
- No `classDef` or `style` in C4 diagrams. Keep each one to about 12 elements; split a larger one (for example by area) with consistent aliases.

**System Context diagram (C4 level 1, Phase 4, reused in the Product Overview):** the Product as the `System` in scope, inside an `Enterprise_Boundary` for its Domain together with the neighbouring Products it exchanges with (`System_Ext`); the people and roles who use it; and the external parties and systems outside the Domain. For example:

```mermaid
C4Context
  title System Context: PRD-03 Claims Management (target state)
  Person(policyholder, "Policyholder", "Reports and tracks claims")
  Person(adjuster, "Claims adjuster", "Handles claims from first notice to settlement")
  System_Ext(bank, "Harbor Bank payments", "External party")
  Enterprise_Boundary(DOM, "Policy & Claims Operations (Domain)") {
    System(PRD_03, "PRD-03 Claims Management", "Product in scope")
    System_Ext(PRD_01, "PRD-01 Policy Administration", "Neighbouring Product")
  }
  Rel(policyholder, PRD_03, "Reports and tracks claims")
  Rel(adjuster, PRD_03, "Manages claims")
  Rel(PRD_03, PRD_01, "Checks coverage", "REST")
  Rel(PRD_03, bank, "Sends claim payments", "SFTP")
  UpdateLayoutConfig($c4ShapeInRow="4", $c4BoundaryInRow="1")
```

**Container diagram (C4 level 2, Phase 4):** the target-state applications inside a `System_Boundary` for the Product: every application with disposition Invest or Tolerate, every new application, and the receiving applications of Migrate; never an application being eliminated or migrated away from. Each is a `Container` (or `ContainerDb` for a data store) labelled with its App ID and name, with its target platform from the table as the technology. Shared platforms the Product uses are `Container_Ext`, neighbouring Products and external systems `System_Ext`, and the people who use the applications `Person`. Relationships follow the target integrations. For example:

```mermaid
C4Container
  title Container: PRD-03 Claims Management (target state)
  Person(policyholder, "Policyholder")
  Person(adjuster, "Claims adjuster")
  Container_Ext(PLT_01, "PLT-01 MuleSoft Anypoint", "Shared platform", "Integration")
  System_Ext(PRD_01, "PRD-01 Policy Administration", "Neighbouring Product")
  System_Boundary(PRD_03, "PRD-03 Claims Management") {
    Container(APP08, "APP08 Harbor Customer Portal", "Azure App Service", "Digital first notice of loss and claim tracking")
    Container(APP07, "APP07 Guidewire ClaimCenter", "SaaS", "Claims system of record")
    ContainerDb(APP06, "APP06 Claims Data Mart", "Azure SQL", "Claims reporting data")
  }
  Rel(policyholder, APP08, "Reports and tracks claims", "HTTPS")
  Rel(adjuster, APP07, "Manages claims", "HTTPS")
  Rel(APP08, APP07, "Creates claims", "REST via PLT-01")
  Rel(APP07, PLT_01, "Coverage checks", "REST")
  Rel(PLT_01, PRD_01, "Coverage checks", "REST")
  Rel(APP07, APP06, "Loads claims nightly", "Batch")
  UpdateLayoutConfig($c4ShapeInRow="4", $c4BoundaryInRow="1")
```
<!-- /C4 -->

**Transition roadmap:** `gantt`, only when the architect supplies phases and dates.

Keep each diagram readable. If a map exceeds about 40 nodes, split it across several diagrams with consistent PRA IDs, without introducing grouping levels.
