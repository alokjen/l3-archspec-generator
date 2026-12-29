## Domain context

All facts and decisions below are confirmed by the Domain owner (Elena Ruiz). Harbor Point Insurance is fictional, for testing only.

| Topic | What you know |
|---|---|
| Purpose | Run the personal lines insurance lifecycle for personal auto and homeowners customers: issue and service policies, bill and collect premiums, handle claims, and recover losses from third parties |
| Customers and channels | About 1.2 million personal lines policyholders, served directly and through about 900 independent brokers |
| Neighbouring Domains | Distribution (quotes arrive from broker and direct channels), Finance (general ledger, earned premium), Customer (customer master data in Salesforce CRM), Commercial Insurance (commercial lines, out of scope) |
| External parties | Brokers, repair networks, the state motor vehicle record service, payment processors |
| Who approves principles and platforms | The Domain architecture board, chaired by Elena Ruiz: Domain principles, shared platforms and cross-product integration patterns |

## Domain principles

Approved by the Domain architecture board.

| Principle | Statement | Rationale | Implications for Products |
|---|---|---|---|
| Cloud-first | New workloads are hosted on Microsoft Azure or delivered as SaaS. | Driver D2; enterprise cloud strategy | Products plan the exit of on-premises platforms by 2028 |
| Buy before build | Prefer configurable vendor products over custom builds. | Lower cost to serve (D1), faster change (D3) | Custom builds need Domain architecture board approval |
| API-first integration | All cross-system integration goes through MuleSoft Anypoint (APIs or events). No new point-to-point file transfers. | Decoupling between Products | Products publish and consume APIs and events on Anypoint |
| Single source of truth | Policy Administration is the system of record for policy data; Salesforce CRM (Customer Domain) for customer master data. | Data consistency across Products | Products read policy and customer data, never copy it as master |
| Human oversight of AI | Every AI use case that affects a customer outcome keeps a human decision-maker, and is registered with a GALA ID before production. | Responsible AI; model risk policy | Products register AI use cases and define the human review step |

## Products and their PRAs

| Product | Purpose | Product owner | Main PRAs | Status | Product specification |
|---|---|---|---|---|---|
| Policy Administration | Issue, change, renew and cancel personal lines policies | Mark Lin | Quote & Bind, Policy Servicing, Renewals, Product & Rate Configuration | Current | Not yet written |
| Billing & Collections | Invoice, collect and reconcile premiums | Priya Nair | Billing, Payments, Collections & Delinquency | Current | Not yet written |
| Claims Management | Handle claims from first notice of loss to closure | Sarah Patel | First Notice of Loss, Claim Triage & Assignment, Fraud Screening, Claims Settlement & Payment (10 PRAs in total) | Current | Claims Management Product Architecture Specification v1.0 |
| Recoveries & Subrogation | Recover paid losses from third parties and their insurers | Ahmed Hassan | Recovery Identification, Subrogation Case Management, Salvage | Current | Not yet written |

- PRA numbers restart in each Product.

## Domain capabilities

| Capability | Description | Products that use it | Change type | Rationale | Driver |
|---|---|---|---|---|---|
| Customer Correspondence | Generate and send letters, emails and SMS from templates | All four Products | Consolidated | Today each Product has its own tool; one platform (Smart Communications) by 2027 | D1 |
| Document Management | Store and retrieve policy and recovery documents (claim documents stay in ClaimCenter) | Policy Administration, Recoveries & Subrogation | Enhanced | Move from on-premises FileNet to a SharePoint Online-based records store | D2 |
| Customer Self-Service | Shared customer portal for policy, billing and claims | Policy Administration, Billing & Collections, Claims Management | New | One portal on Salesforce Experience Cloud replaces three separate portals | D4 |
| Payments Processing | Take and issue payments (premiums, claim payments, recoveries) | Billing & Collections, Claims Management, Recoveries & Subrogation | Retained | Already shared on the payment hub | D1 |

## Shared platforms

TIME dispositions confirmed by the Domain architecture board.

| Platform | Shared capability it provides | Products that use it | Owner | Hosting | TIME | Rationale |
|---|---|---|---|---|---|---|
| MuleSoft Anypoint | Integration (APIs, events) | All four Products | Integration Platform team | SaaS | Invest | API-first integration principle; all new integration |
| Smart Communications | Customer Correspondence | All four Products | Domain Digital team | SaaS | Invest | Consolidation target for correspondence |
| Salesforce Experience Cloud | Customer Self-Service | Policy Administration, Billing & Collections, Claims Management | Domain Digital team | SaaS | Invest | Single customer portal |
| IBM FileNet | Document Management | Policy Administration, Recoveries & Subrogation | Domain IT Operations | On premises | Migrate | To the SharePoint Online records store by 30 June 2028 (D2) |
| Harbor Payment Hub | Payments Processing | Billing & Collections, Claims Management, Recoveries & Subrogation | Payments team | Azure | Tolerate | Stable; no investment planned before 2029 |
| Legacy Print Server (DocuPrint) | Batch printing of letters | Policy Administration, Billing & Collections | Domain IT Operations | On premises | Eliminate | Replaced by Smart Communications; switched off 31 March 2027 |
| SharePoint Online records store | Document Management (target) | Policy Administration, Recoveries & Subrogation | Domain IT Operations | SaaS (Microsoft 365) | New | Receives the FileNet documents |

## Cross-product integrations

| From | To | What flows | Pattern | Platform used | State | Notes |
|---|---|---|---|---|---|---|
| Policy Administration | Claims Management | Policy and coverage details for a claim | API (request/response) | MuleSoft Anypoint | Both | |
| Policy Administration | Billing & Collections | New, changed and cancelled policies (premium changes) | Event | MuleSoft Anypoint | Target | Replaces a point-to-point nightly file today |
| Claims Management | Recoveries & Subrogation | Paid claims with recovery potential | Event | MuleSoft Anypoint | Target | Replaces a point-to-point weekly file today |
| Recoveries & Subrogation | Claims Management | Recovered amounts against a claim | API | MuleSoft Anypoint | Both | |
| Billing & Collections | Finance Domain (general ledger) | Daily premium postings | File (SFTP) today; event in the target state | MuleSoft Anypoint | Both | Becomes an event by 2027 |
| Distribution Domain | Policy Administration | Quotes and bind requests from brokers | API | MuleSoft Anypoint | Both | |

- The API-first integration principle requires the two point-to-point files (policies to Billing, paid claims to Recoveries) to move to events on Anypoint by 31 December 2027.

## Data ownership and systems of record

| Entity | System of record | Owning Product | Consuming Products | Published to ADS | Notes |
|---|---|---|---|---|---|
| Policy | PolicyCore | Policy Administration | Billing & Collections, Claims Management, Recoveries & Subrogation | NO | Confidential |
| Customer master | Salesforce CRM (Customer Domain) | None in this Domain (Customer Domain) | All four Products | NO | Confidential |
| Billing account and payment | BillingCenter | Billing & Collections | Claims Management (claim payments offset) | NO | Restricted: contains bank account data |
| Claim | Guidewire ClaimCenter, moving to ClaimCenter Cloud | Claims Management | Recoveries & Subrogation, Finance | YES | Restricted; ADS Claims Transactions |
| Recovery | RecoveryPro | Recoveries & Subrogation | Claims Management | NO | Confidential |

**Retention and governance**
- Retention: policy and billing records 10 years after policy end; claim and recovery records 10 years after closure (company records retention schedule RRS-4).
- Governance: each Product owner is the data owner for its system of record; the Domain data steward is David Chen.
- Classifications above are the Domain owner's input (no Knowledge OS for this sample).

## Reporting and analytics

| Use case | Type | Regulation or obligation | Consumers | Data required | ADS data product | Frequency / latency |
|---|---|---|---|---|---|---|
| Statutory claims and premium reporting to state insurance regulators | Regulatory | State insurance regulation | Finance, Regulatory Reporting | Earned premium, claims paid | Earned Premium and Claims Paid (Finance Domain) | Quarterly and annually |
| Domain operational dashboard (policy volumes, claim cycle time, collections) | Non-regulatory | | Domain leadership, Product owners | Policy volumes, claim cycle time, collections | None (source: Claims Lakehouse and BillingCenter reporting views on the enterprise lakehouse) | Daily |
| Loss ratio by product line | Non-regulatory | | Actuarial | Earned premium; claim data | Earned Premium, plus claim data from the Claims Lakehouse | Monthly |

## AI use cases

Direction: use AI to reduce cost to serve (D1) and speed up claims and servicing, always with a human decision-maker for customer outcomes. Shared AI platform for the Domain: Azure OpenAI Service through the enterprise AI gateway; vendor-embedded models where a Product's vendor provides them.

| Use case (what it does) | Host application | AI platform | GALA ID | Human oversight | Data used | Status |
|---|---|---|---|---|---|---|
| Claim fraud scoring: scores every new claim for fraud risk | FraudShield (Claims Management) | FraudShield vendor ML model | GALA-20417 | SIU investigator reviews every claim above the referral threshold before any action | Claim, policy and claimant history | In production |
| Claim document summarisation: summarises adjuster notes and documents for handover | ClaimCenter Cloud (Claims Management) | Azure OpenAI Service (enterprise AI gateway) | GALA-21102 | Adjuster reads and edits every summary; summaries are never sent to customers | Claim notes and documents (Restricted) | Pilot |
| Correspondence drafting: drafts customer letters from templates | Smart Communications (shared platform) | Azure OpenAI Service (enterprise AI gateway) | GALA-21388 | A staff member approves every letter before it's sent | Policy and claim data needed for the letter | Planned (2027) |
| Collections propensity: predicts which overdue accounts will pay without contact | BillingCenter (Billing & Collections) | Azure Machine Learning | GALA-19876 | Collections team lead reviews the weekly contact list; no automatic cancellation | Billing and payment history | In production |

## NFR standards

Confirmed for all Products in the Domain.

| Category | Standard | Measurable target | Applies to | Source | Verification |
|---|---|---|---|---|---|
| Availability | Customer-facing services | 99.9% per calendar month | Salesforce Experience Cloud and the customer-facing APIs of all Products | Domain service standard | Monthly availability report |
| Interoperability | Integration standard | 100% of new cross-system integrations on MuleSoft Anypoint (API-first integration principle) | All Products | Domain principle | Architecture review of every new integration |
| Observability | Logging | All application logs to Splunk, retained 1 year | All Products and shared platforms | Domain platform standard | Quarterly logging audit |
| Security | Access | Single sign-on through Microsoft Entra ID for all staff applications | All Products | Enterprise security standard | Access review |
| Data | Recovery | RPO 15 minutes, RTO 4 hours for systems of record | The systems of record of all four Products | Domain resilience standard | Annual disaster recovery test |
| Compliance | AI registration | 100% of AI use cases registered with a GALA ID before production | All AI use cases | Domain principle (human oversight of AI) | Quarterly AI inventory review |

- If version 1.0 (2025-11-03) is loaded as the existing specification: this input is for version 2.0 and supersedes version 1.0 where they differ. Version 1.0 used the earlier terms (L4 domain, L3 domains, L2 capabilities with CAP-nn IDs); its Product, Domain capability, platform, principle and NFR IDs carry forward unchanged. Its drivers ("Reduce cost to serve", "Move core platforms off premises over time") are replaced by D1–D4, and its Retain / Replace platform dispositions by the TIME dispositions above. Recoveries & Subrogation, handled inside Claims Management in version 1.0, is now its own Product.
