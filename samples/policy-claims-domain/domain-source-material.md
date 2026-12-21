# Source Material: Policy & Claims Operations (Domain)

Fictional sample for testing. Harbor Point Insurance is not a real company.

Relationship to the earlier specification (version 1.0, 2025-11-03), if supplied as a baseline:
- This material is the current input for version 2.0 and supersedes version 1.0 where they differ.
- Version 1.0 used the earlier terms (L4 domain, L3 domains, L2 capabilities with CAP-nn IDs). Its PRD, DCAP, PLT, DP and NFR IDs carry forward unchanged.
- Version 1.0's drivers ("Reduce cost to serve", "Move core platforms off premises over time") are replaced by D1–D4; its Retain / Replace platform dispositions are replaced by the TIME dispositions below.
- Recoveries & Subrogation, handled inside Claims Management in version 1.0, is now its own Product (PRD-04).

## 1. Domain context

- Purpose: run the personal lines insurance lifecycle for personal auto and homeowners customers: issue and service policies, bill and collect premiums, handle claims, and recover losses from third parties.
- Customers: about 1.2 million personal lines policyholders, served directly and through about 900 independent brokers.
- Neighbouring Domains: Distribution (quotes arrive from broker and direct channels), Finance (general ledger, earned premium), Customer (customer master data in Salesforce CRM), Commercial Insurance (commercial lines, out of scope).
- External parties: brokers, repair networks, the state motor vehicle record service, payment processors.
- The Domain architecture board (chair: Elena Ruiz) approves Domain principles, shared platforms and cross-product integration patterns.

## 2. Domain principles (approved by the Domain architecture board)

| ID | Principle | Statement | Rationale | Implications for Products |
|---|---|---|---|---|
| DP-01 | Cloud-first | New workloads are hosted on Microsoft Azure or delivered as SaaS. | Driver D2; enterprise cloud strategy | Products plan the exit of on-premises platforms by 2028 |
| DP-02 | Buy before build | Prefer configurable vendor products over custom builds. | Lower cost to serve (D1), faster change (D3) | Custom builds need Domain architecture board approval |
| DP-03 | API-first integration | All cross-system integration goes through MuleSoft Anypoint (APIs or events). No new point-to-point file transfers. | Decoupling between Products | Products publish and consume APIs and events on Anypoint |
| DP-04 | Single source of truth | Policy Administration is the system of record for policy data; Salesforce CRM (Customer Domain) for customer master data. | Data consistency across Products | Products read policy and customer data, never copy it as master |
| DP-05 | Human oversight of AI | Every AI use case that affects a customer outcome keeps a human decision-maker, and is registered with a GALA ID before production. | Responsible AI; model risk policy | Products register AI use cases and define the human review step |

## 3. Products

| ID | Product | Purpose | Product owner | Main PRAs (summary) | Status | Product specification |
|---|---|---|---|---|---|---|
| PRD-01 | Policy Administration | Issue, change, renew and cancel personal lines policies | Mark Lin | PRA-01 Quote & Bind, PRA-02 Policy Servicing, PRA-03 Renewals, PRA-04 Product & Rate Configuration | Current | Not yet written |
| PRD-02 | Billing & Collections | Invoice, collect and reconcile premiums | Priya Nair | PRA-01 Billing, PRA-02 Payments, PRA-03 Collections & Delinquency | Current | Not yet written |
| PRD-03 | Claims Management | Handle claims from first notice of loss to closure | Sarah Patel | PRA-01 First Notice of Loss, PRA-03 Claim Triage & Assignment, PRA-05 Fraud Screening, PRA-07 Claims Settlement & Payment (10 PRAs in total) | Current | Claims Management Product Architecture Specification v1.0 |
| PRD-04 | Recoveries & Subrogation | Recover paid losses from third parties and their insurers | Ahmed Hassan | PRA-01 Recovery Identification, PRA-02 Subrogation Case Management, PRA-03 Salvage | Current | Not yet written |

PRA numbers restart in each Product (for example PRD-03 / PRA-05 is Claims Management's Fraud Screening).

## 4. Domain capabilities (cross-product, owned by the Domain)

| ID | Capability | Description | Products that use it | Change type | Rationale | Driver |
|---|---|---|---|---|---|---|
| DCAP-01 | Customer Correspondence | Generate and send letters, emails and SMS from templates | All four Products | Consolidated | Today each Product has its own tool; one platform (Smart Communications) by 2027 | D1 |
| DCAP-02 | Document Management | Store and retrieve policy and recovery documents (claim documents stay in ClaimCenter) | PRD-01, PRD-04 | Enhanced | Move from on-premises FileNet to SharePoint Online-based records store | D2 |
| DCAP-03 | Customer Self-Service | Shared customer portal for policy, billing and claims | PRD-01, PRD-02, PRD-03 | New | One portal on Salesforce Experience Cloud replaces three separate portals | D4 |
| DCAP-04 | Payments Processing | Take and issue payments (premiums, claim payments, recoveries) | PRD-02, PRD-03, PRD-04 | Retained | Already shared on the payment hub | D1 |

## 5. Shared platforms (TIME dispositions confirmed by the Domain architecture board)

| ID | Platform | Shared capability | Products that use it | Owner | Hosting | TIME disposition | Rationale |
|---|---|---|---|---|---|---|---|
| PLT-01 | MuleSoft Anypoint | Integration (APIs, events) | All four | Integration Platform team | SaaS | Invest | Principle DP-03; all new integration |
| PLT-02 | Smart Communications | DCAP-01 Customer Correspondence | All four | Domain Digital team | SaaS | Invest | Consolidation target for correspondence |
| PLT-03 | Salesforce Experience Cloud | DCAP-03 Customer Self-Service | PRD-01, PRD-02, PRD-03 | Domain Digital team | SaaS | Invest | Single customer portal |
| PLT-04 | IBM FileNet | DCAP-02 Document Management | PRD-01, PRD-04 | Domain IT Operations | On-premises | Migrate | To the SharePoint Online records store by 30 June 2028 (D2) |
| PLT-05 | Harbor Payment Hub | DCAP-04 Payments Processing | PRD-02, PRD-03, PRD-04 | Payments team | Azure | Tolerate | Stable; no investment planned before 2029 |
| PLT-06 | Legacy Print Server (DocuPrint) | Batch printing of letters | PRD-01, PRD-02 | Domain IT Operations | On-premises | Eliminate | Replaced by PLT-02; switched off 31 March 2027 |
| PLT-07 | SharePoint Online records store | DCAP-02 Document Management (target) | PRD-01, PRD-04 | Domain IT Operations | SaaS (Microsoft 365) | New (not subject to TIME) | Receives FileNet documents |

Application IDs: use the PLT-nn IDs above (no AppInfo spreadsheet for this sample).

## 6. Cross-product integrations

| ID | From | To | What flows | Pattern | Platform | Current / Target |
|---|---|---|---|---|---|---|
| INT-01 | PRD-01 Policy Administration | PRD-03 Claims Management | Policy and coverage details for a claim | API (request/response) | PLT-01 | Current and target |
| INT-02 | PRD-01 Policy Administration | PRD-02 Billing & Collections | New, changed and cancelled policies (premium changes) | Event | PLT-01 | Target (replaces a nightly file today) |
| INT-03 | PRD-03 Claims Management | PRD-04 Recoveries & Subrogation | Paid claims with recovery potential | Event | PLT-01 | Target (replaces a weekly file today) |
| INT-04 | PRD-04 Recoveries & Subrogation | PRD-03 Claims Management | Recovered amounts against a claim | API | PLT-01 | Current and target |
| INT-05 | PRD-02 Billing & Collections | Finance Domain (general ledger) | Daily premium postings | File (SFTP), to become event by 2027 | PLT-01 | Current; target event |
| INT-06 | Distribution Domain | PRD-01 Policy Administration | Quotes and bind requests from brokers | API | PLT-01 | Current and target |

Today INT-02 and INT-03 are point-to-point nightly and weekly files; DP-03 requires them to move to events on Anypoint by 31 December 2027.

## 7. Data

- Policy data: system of record PRD-01 (PolicyCore); consumed by PRD-02, PRD-03, PRD-04. Classification: Confidential. Published to ADS: NO.
- Customer master data: Salesforce CRM (Customer Domain); consumed by all four Products. Classification: Confidential. Published to ADS: NO.
- Billing account and payment data: system of record PRD-02 (BillingCenter); consumed by PRD-03 (claim payments offset). Classification: Restricted (contains bank account data). Published to ADS: NO.
- Claim data: system of record PRD-03 (Guidewire ClaimCenter, moving to ClaimCenter Cloud); consumed by PRD-04 and Finance. Classification: Restricted. Published to ADS: YES (ADS Claims Transactions).
- Recovery data: system of record PRD-04 (RecoveryPro); consumed by PRD-03. Classification: Confidential. Published to ADS: NO.
- Retention: policy and billing records 10 years after policy end; claim and recovery records 10 years after closure (company records retention schedule RRS-4).
- Governance: each Product owner is the data owner for its system of record; the Domain data steward is David Chen.
- Reporting and analytics:
  - RPT-01 Statutory claims and premium reporting to state insurance regulators: Regulatory (state insurance regulation); ADS data products "Earned Premium" and "Claims Paid" (Finance Domain); consumers Finance and Regulatory Reporting.
  - RPT-02 Domain operational dashboard (policy volumes, claim cycle time, collections): Non-regulatory; no ADS data product; source: Claims Lakehouse and BillingCenter reporting views on the enterprise lakehouse.
  - RPT-03 Loss ratio by product line: Non-regulatory; ADS data product "Earned Premium" plus claim data from the Claims Lakehouse; consumers Actuarial.

## 8. AI strategy and use cases

Direction: use AI to reduce cost to serve (D1) and speed up claims and servicing, always with a human decision-maker for customer outcomes (DP-05). Shared AI platform for the Domain: Azure OpenAI Service through the enterprise AI gateway; vendor-embedded models where a Product's vendor provides them.

| ID | Use case (what it does) | Host application | AI platform | GALA ID | Human oversight | Data used | Status |
|---|---|---|---|---|---|---|---|
| AI-01 | Claim fraud scoring: scores every new claim for fraud risk | FraudShield (PRD-03) | FraudShield vendor ML model | GALA-20417 | SIU investigator reviews every claim above the referral threshold before any action | Claim, policy and claimant history | In production |
| AI-02 | Claim document summarisation: summarises adjuster notes and documents for handover | ClaimCenter Cloud (PRD-03) | Azure OpenAI Service (enterprise AI gateway) | GALA-21102 | Adjuster reads and edits every summary; summaries are never sent to customers | Claim notes and documents (Restricted) | Pilot |
| AI-03 | Correspondence drafting: drafts customer letters from templates | Smart Communications (PLT-02) | Azure OpenAI Service (enterprise AI gateway) | GALA-21388 | A staff member approves every letter before it is sent | Policy and claim data needed for the letter | Planned (2027) |
| AI-04 | Collections propensity: predicts which overdue accounts will pay without contact | BillingCenter (PRD-02) | Azure Machine Learning | GALA-19876 | Collections team lead reviews the weekly contact list; no automatic cancellation | Billing and payment history | In production |

## 9. NFR standards for all Products in the Domain (confirmed)

| ID | Category | Standard | Measurable target | Applies to | Source | Verification |
|---|---|---|---|---|---|---|
| NFR-01 | Availability | Customer-facing services | 99.9% per calendar month | PLT-03 and customer-facing APIs of all Products | Domain service standard | Monthly availability report |
| NFR-02 | Interoperability | Integration standard | 100% of new cross-system integrations on PLT-01 (DP-03) | All Products | Domain principle DP-03 | Architecture review of every new integration |
| NFR-03 | Observability | Logging | All application logs to Splunk, retained 1 year | All Products and shared platforms | Domain platform standard | Quarterly logging audit |
| NFR-04 | Security | Access | Single sign-on through Microsoft Entra ID for all staff applications | All Products | Enterprise security standard | Access review |
| NFR-05 | Data | Recovery | RPO 15 minutes, RTO 4 hours for systems of record | PRD-01, PRD-02, PRD-03, PRD-04 systems of record | Domain resilience standard | Annual disaster recovery test |
| NFR-06 | Compliance | AI registration | 100% of AI use cases registered with a GALA ID before production | All AI use cases | Domain principle DP-05 | Quarterly AI inventory review |
