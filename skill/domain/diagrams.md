## Diagram conventions (Mermaid)

**Domain map (Phase 3):** `flowchart TB`, one `subgraph` per Product (label: product ID and name) containing its PRAs as nodes ("PRA-03 Name"), and one subgraph "Domain capabilities" with the DCAPs. Node IDs such as `PRD_02_PRA_03` and `DCAP_01`. Colour Domain capabilities by change type:

```mermaid
flowchart TB
  classDef retained fill:#e8eef7,stroke:#4a6fa5
  classDef enhanced fill:#fff4d6,stroke:#c99a1a
  classDef new fill:#e3f4e1,stroke:#3c8a36
  classDef consolidated fill:#efe6f7,stroke:#7a4fa8
  classDef retired fill:#f7e1e1,stroke:#b03a3a,stroke-dasharray:4 3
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
**C4 diagrams:** use Mermaid's native C4 syntax (`C4Context`, `C4Container`), following the C4 model's notation: `Person` for people and roles, `System` for the system in scope, `System_Ext` for systems outside the scope, `Container` / `ContainerDb` for applications and data stores, `Container_Ext` for shared platforms the scope uses but does not own, and `Enterprise_Boundary` / `System_Boundary` around what is in scope. Rules:

- Start with a `title` that names the diagram and says "target state".
- Aliases come from the IDs (`PRD_03`, `APP07`, `PLT_01`, replacing characters Mermaid does not allow); people and external parties without an ID get a short alias (`adjuster`). Labels give the ID and the name ("APP07 Guidewire ClaimCenter").
- Every person, system and relationship comes from the architect's input or an approved section; never add a user role, external system or integration to complete the picture. If the people who use the system, or the systems it exchanges with, are not known, ask.
- Relationships: `Rel(from, to, "what flows", "how")`, one per pair of elements (combine both directions into one), with short labels.
- Declare elements in this order, because the order drives the layout: people first, then the systems outside the boundary, then the boundary with what is in scope; inside the boundary, declare elements that exchange data next to each other. Then the relationships, then `UpdateLayoutConfig($c4ShapeInRow="4", $c4BoundaryInRow="1")`.
- No `classDef` or `style` in C4 diagrams. Keep each one to about 12 elements; split a larger one (for example by area) with consistent aliases.

**System Context diagram (C4 level 1, Domain Overview):** the Domain as an `Enterprise_Boundary` with its Products as `System`s inside it; the people and roles it serves; and the neighbouring Domains and external parties it works with as `System_Ext`. For example:

```mermaid
C4Context
  title System Context: Policy & Claims Operations (Domain, target state)
  Person(agent, "Insurance agent", "Sells and services policies")
  Person(policyholder, "Policyholder", "Buys policies and reports claims")
  System_Ext(bank, "Harbor Bank payments", "External party")
  System_Ext(FIN, "Finance Domain", "Neighbouring Domain")
  Enterprise_Boundary(DOM, "Policy & Claims Operations (Domain)") {
    System(PRD_01, "PRD-01 Policy Administration", "Issues and services policies")
    System(PRD_03, "PRD-03 Claims Management", "Handles claims")
    System(PRD_02, "PRD-02 Billing", "Bills premiums")
  }
  Rel(agent, PRD_01, "Issues policies")
  Rel(policyholder, PRD_03, "Reports claims")
  Rel(PRD_03, PRD_01, "Checks coverage", "REST")
  Rel(PRD_03, bank, "Sends claim payments", "SFTP")
  Rel(PRD_02, FIN, "Posts premium income", "Batch")
  UpdateLayoutConfig($c4ShapeInRow="4", $c4BoundaryInRow="1")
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
