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
