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

**Context and integration diagrams:** `flowchart LR`, with edges labelled by what flows or the integration pattern (e.g. `A -- "Event: Claim created" --> B`).

**Data flows:** `flowchart LR` between Products, systems of record and ADS data products.

Keep each diagram readable. If a map exceeds about 40 nodes, split it per Product with consistent IDs and add an overview diagram.
