// Builds the approved sections of a large, realistic Product specification (fictional), with every table and
// diagram the product skill asks for, for measuring request sizes. Usage: node make-large-spec.js > large-spec.json
const N_PRA = 16, N_APP = 40, N_INT = 30, N_ENT = 24, N_UC = 14, N_AI = 6, N_NFR = 28;
const pad = (n) => String(n).padStart(2, "0");
const pra = (i) => "PRA-" + pad(i);
const app = (i) => "APP" + pad(i);
const praName = (i) => ["Claim Intake", "Coverage Verification", "Triage and Assignment", "Investigation", "Fraud Detection", "Reserving", "Settlement", "Payments", "Recovery and Subrogation", "Litigation Management", "Vendor Management", "Customer Communications", "Document Management", "Claims Reporting", "Regulatory Reporting", "Quality Assurance"][i - 1];
const appName = (i) => "Harbor " + ["ClaimCenter", "FNOL Desktop", "DocGen", "SmartComms", "FraudShield", "Claims Data Mart", "Payments Hub", "Vendor Portal", "Litigation Tracker", "Reserve Engine", "Recovery Manager", "Customer Portal", "Mobile Claims", "Rules Engine", "Workflow Server", "Image Capture", "Policy Admin Gateway", "General Ledger Bridge", "Notification Service", "Identity Gateway"][(i - 1) % 20] + (i > 20 ? " " + (i > 30 ? "Analytics" : "Legacy") : "");
const change = (i) => ["Retained", "Enhanced", "New", "Consolidated", "Retired"][i % 5];
const time = (i) => ["Tolerate", "Invest", "Migrate", "Eliminate"][i % 4];
const rows = (n, f) => Array.from({ length: n }, (_, k) => f(k + 1)).join("\n");
const S = {};

S[0] = "## Intake Summary\n\nProduct: Claims Processing, in the Claims Domain. Scope: first notice of loss to settlement and recovery.\n\n" +
  "| Topic | Understood |\n|---|---|\n" + rows(12, (k) => "| Item " + k + " | Confirmed by the architect on review of the intake material, including source documents and stakeholders. |");

S[1] = "## 2. Current State Product Area (PRA) Map\n\n| PRA ID | Name | Description | Owner | Maturity / Pain points |\n|---|---|---|---|---|\n" +
  rows(N_PRA, (i) => "| " + pra(i) + " | " + praName(i) + " | Manages " + praName(i).toLowerCase() + " across all lines of business, from receipt to closure. | Owner " + i + " | Level " + (1 + i % 4) + "; manual re-keying and limited automation |") +
  "\n\n```mermaid\nflowchart TB\n  subgraph PRD02[\"PRD-02 Claims Processing\"]\n" + rows(N_PRA, (i) => "    " + pra(i).replace("-", "_") + "[\"" + pra(i) + " " + praName(i) + "\"]") +
  "\n  end\n  classDef mature fill:#e8eef7,stroke:#4a6fa5\n  classDef weak fill:#f7e1e1,stroke:#b03a3a\n" + rows(N_PRA, (i) => "  class " + pra(i).replace("-", "_") + " " + (i % 3 ? "mature" : "weak")) + "\n```\n\n" +
  "The current landscape is mature in intake and payments, with gaps in fraud detection and recovery. ".repeat(6);

S[2] = "## 3. Target State Product Area (PRA) Map\n\n| PRA ID | Name | Change type | Rationale | Linked driver |\n|---|---|---|---|---|\n" +
  rows(N_PRA, (i) => "| " + pra(i) + " | " + praName(i) + " | " + change(i) + " | Supports straight-through processing and reduces cycle time for " + praName(i).toLowerCase() + ". | DRV-0" + (1 + i % 4) + " |") +
  "\n\n```mermaid\nflowchart TB\n  subgraph PRD02[\"PRD-02 Claims Processing (target)\"]\n" + rows(N_PRA, (i) => "    " + pra(i).replace("-", "_") + "[\"" + pra(i) + " " + praName(i) + "\"]") +
  "\n  end\n  classDef retained fill:#e8eef7,stroke:#4a6fa5\n  classDef enhanced fill:#fff4d6,stroke:#c99a1a\n  classDef new fill:#e3f4e1,stroke:#3c8a36\n  classDef consolidated fill:#efe3f7,stroke:#7a3ca5\n  classDef retired fill:#f7e1e1,stroke:#b03a3a,stroke-dasharray:4 3\n" +
  rows(N_PRA, (i) => "  class " + pra(i).replace("-", "_") + " " + change(i).toLowerCase()) + "\n```\n\nLegend: Retained, Enhanced, New, Consolidated, Retired.\n\n" +
  "The target state consolidates overlapping intake channels and introduces real-time fraud scoring. ".repeat(6);

const appRow = (i, target) => target
  ? "| " + app(i) + " | " + appName(i) + " | " + time(i) + " | " + pra(1 + i % N_PRA) + ", " + pra(1 + (i + 5) % N_PRA) + " | " + (i % 2 ? "Cloud (PLT-03)" : "On-premises") + " | " + time(i) + " because of its fit with the target PRAs and its lifecycle status. | Depends on " + app(1 + (i + 3) % N_APP) + " |"
  : "| " + app(i) + " | " + appName(i) + " | " + pra(1 + i % N_PRA) + ", " + pra(1 + (i + 5) % N_PRA) + " | Owner " + (i % 9) + " | " + (i % 2 ? "SaaS" : "On-premises, Oracle") + " | " + (i % 3 ? "Vendor" : "Custom") + " | " + (i % 5 ? "Supported" : "End of life") + " | Confidential (Knowledge OS) | Batch interfaces; manual reconciliation |";
const mapping = (target) => "```mermaid\nflowchart LR\n" + rows(N_PRA, (i) => "  " + pra(i).replace("-", "_") + "[\"" + pra(i) + " " + praName(i) + "\"]") + "\n" +
  rows(N_APP, (i) => "  " + app(i) + "[\"" + app(i) + " " + appName(i) + "\"]") + "\n" +
  rows(N_APP, (i) => "  " + pra(1 + i % N_PRA).replace("-", "_") + " --> " + app(i) + "\n  " + pra(1 + (i + 5) % N_PRA).replace("-", "_") + " --> " + app(i)) +
  (target ? "\n  classDef tolerate fill:#e8eef7,stroke:#4a6fa5\n  classDef invest fill:#e3f4e1,stroke:#3c8a36\n  classDef migrate fill:#fff4d6,stroke:#c99a1a\n  classDef eliminate fill:#f7e1e1,stroke:#b03a3a\n" + rows(N_APP, (i) => "  class " + app(i) + " " + time(i).toLowerCase()) + "\n" + rows(10, (i) => "  " + app(i * 4) + " -.-> " + app(i * 4 - 1)) : "") + "\n```";
const integ = (target) => "```mermaid\nflowchart LR\n" + rows(N_INT, (i) => "  " + app(1 + i % N_APP) + " -- \"" + (i % 2 ? "REST" : "MQ") + ": " + ["Claims", "Payments", "Documents", "Fraud scores", "Reserves"][i % 5] + (target ? " (target)" : "") + "\" --> " + app(1 + (i * 7) % N_APP)) + "\n```";

S[3] = "## 4. Current State Application Landscape\n\n| App ID | Application | Supported PRAs | Owner | Platform / Hosting | Build type | Lifecycle status | Data classification (source) | Known issues |\n|---|---|---|---|---|---|---|---|---|\n" +
  rows(N_APP, (i) => appRow(i, false)) + "\n\nApp IDs from Knowledge OS, then AppInfo.\n\n" + mapping(false) + "\n\n" + integ(false) + "\n\n" +
  "Observations: several PRAs are served by overlapping applications, and four systems are end of life. ".repeat(8);
S[4] = "## 5. Target State Application Landscape\n\n| App ID | Application | Disposition | Target PRAs | Target platform | Rationale | Dependencies / sequencing notes |\n|---|---|---|---|---|---|---|\n" +
  rows(N_APP, (i) => appRow(i, true)) + "\n\n" + mapping(true) + "\n\n" + integ(true) + "\n\n```mermaid\ngantt\n  title Transition roadmap\n  dateFormat YYYY-MM\n" + rows(8, (i) => "  Wave " + i + " :w" + i + ", 2027-" + pad(i) + ", 3M") + "\n```\n\n" +
  "The transition consolidates intake on ClaimCenter and retires DocGen after template migration. ".repeat(8);

S[5] = "## 6. Product Data Strategy\n\n| Entity | Target system of record | Key attributes | Published to ADS | Notes |\n|---|---|---|---|---|\n" +
  rows(N_ENT, (i) => "| Entity" + i + " | " + app(1 + i % N_APP) + " | id, status, amount, dates | " + (i % 2 ? "YES" : "NO") + " | Stewarded by the claims data office |") +
  "\n\n| Use case ID | Reporting / analytics use case | Type | Regulation | Consumers | Data required | ADS data product leveraged | Source if not ADS | Frequency |\n|---|---|---|---|---|---|---|---|---|\n" +
  rows(N_UC, (i) => "| UC-" + pad(i) + " | Report " + i + " | " + (i % 3 ? "Non-regulatory" : "Regulatory") + " | " + (i % 3 ? "" : "State filing") + " | Finance | Claims, payments | " + (i % 2 ? "Claims ADS" : "None") + " | " + (i % 2 ? "" : app(6)) + " | Daily |") +
  "\n\n```mermaid\nerDiagram\n" + rows(N_ENT - 1, (i) => "  Entity" + i + " ||--o{ Entity" + (i + 1) + " : relates") + "\n```\n\n" +
  "```mermaid\nflowchart LR\n" + rows(20, (i) => "  " + app(1 + i % N_APP) + " -- \"Entity" + i + "\" --> ADS[\"Claims ADS\"]") + "\n```\n\n" +
  "Guiding data principles, governance, quality, privacy, classification and retention are as the architect stated. ".repeat(12);

console.log(JSON.stringify(S));
