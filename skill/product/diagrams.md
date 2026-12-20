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

**Integration diagrams:** `flowchart LR`, with edges labelled by integration type or data exchanged (e.g. `A -- "REST: Orders" --> B`).

**Conceptual data model:** `erDiagram` with entities and relationships only, plus key attributes if supplied.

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

**Transition roadmap:** `gantt`, only when the architect supplies phases and dates.

Keep each diagram readable. If a map exceeds about 40 nodes, split it across several diagrams with consistent PRA IDs, without introducing grouping levels.
