# Domain Architecture Context

<!--
Fill in this file and upload it as "Filled-in intake.md" (under "Start with what you have") on the Architecture Spec Generator page,
with Domain chosen. In a workspace, this file is the Domain folder's input/intake.md.

How it works:
- Each "## " heading fills one form field. Keep the headings as they are; you can delete the guidance comments.
- Required: Domain name, Scope boundary and Business drivers (with an existing domain specification, only the
  Domain name).
- Under "Source material and domain knowledge", each topic has a table with the columns its phase needs.
  A row with every column filled in means that phase has nothing to ask about it. Leave a cell blank if you don't
  know: the phase asks about it, or you can continue and it becomes an open item.
- Each table has an example row above it (marked "Example"), from the fictional Harbor Point sample. Examples are
  removed before generation, so leave them or delete them.
- Add as many rows as you need. Delete a table you don't need: its phase asks instead.
- Prose still works: write under a heading instead of using its table if that's easier.
- Don't fill in IDs (PRD, DCAP, PLT, INT, AI, NFR): they're assigned in the specification, or kept from the
  existing one. Application IDs and data classification come from Knowledge OS or AppInfo.
-->

## Domain name

<!-- For example: Policy & Claims Operations -->

## Scope boundary

<!-- What this Domain covers and what it doesn't. Name the neighbouring Domain for anything out of scope. -->

**In scope**
- 

**Out of scope**
- 

## Business drivers

<!-- Number each driver so capability, platform and AI changes can be linked to it. Give a measurable target and
a date where you have one. -->

_Example (removed before generation):_

| Driver | What needs to change | Measurable target | By when |
|---|---|---|---|
| D1 | Reduce the cost to serve a personal lines policy | 15% lower than 2025 | End of 2028 |

| Driver | What needs to change | Measurable target | By when |
|---|---|---|---|
| D1 |  |  |  |
| D2 |  |  |  |

- Target-state horizon: 

## Stakeholders

<!-- Product owners go in the Products table below. -->

_Example (removed before generation):_

| Role | Name | Notes |
|---|---|---|
| Domain owner | Elena Ruiz, VP Personal Lines Operations | Chairs the Domain architecture board |

| Role | Name | Notes |
|---|---|---|
| Domain owner |  |  |
| Business sponsor |  |  |
| Main consumers |  |  |

## Additional conventions

<!-- Optional. TOGAF, TIME, WFCM naming, Knowledge OS, AppInfo and enterprise NFR standards are applied
automatically. Add anything else, for example ID conventions. -->

## Document control

- Version: 0.1
- Author:
- Status: Draft
- Reviewers:

<!-- When updating an existing specification, give the new version here. -->

## Source material and domain knowledge

<!-- Everything below goes into Source material. Fill in what you know; empty tables are removed before
generation. You can also paste whole documents at the end, or build this section from your documents on the form. -->

## Domain context

<!-- Phase 1. -->

_Example (removed before generation):_

| Topic | What you know |
|---|---|
| Purpose | Run the personal lines insurance lifecycle: issue and service policies, bill and collect premiums, handle claims, and recover losses |
| Customers and channels | About 1.2 million personal auto and homeowners policyholders, served directly and through about 900 independent brokers |
| Neighbouring Domains | Distribution (quotes from broker and direct channels), Finance (general ledger, earned premium), Customer (customer master data in Salesforce CRM), Commercial Insurance (commercial lines) |
| External parties | Brokers, repair networks, the state motor vehicle record service, payment processors |
| Who approves principles and platforms | The Domain architecture board, chaired by Elena Ruiz |

| Topic | What you know |
|---|---|
| Purpose |  |
| Customers and channels |  |
| Neighbouring Domains |  |
| External parties |  |
| Who approves principles and platforms |  |

## Domain principles

<!-- Phase 2. Rationale: link to a driver (D1…) or an enterprise strategy where you can. -->

_Example (removed before generation):_

| Principle | Statement | Rationale | Implications for Products |
|---|---|---|---|
| Cloud-first | New workloads are hosted on Microsoft Azure or delivered as SaaS. | Driver D2; enterprise cloud strategy | Products plan the exit of on-premises platforms by 2028 |
| API-first integration | All cross-system integration goes through MuleSoft Anypoint. No new point-to-point file transfers. | Decoupling between Products | Products publish and consume APIs and events only |

| Principle | Statement | Rationale | Implications for Products |
|---|---|---|---|
|  |  |  |  |

## Products and their PRAs

<!-- Phase 3. Status: Current, New or Retiring. Product specification: its name and version, or "Not yet written". -->

_Example (removed before generation):_

| Product | Purpose | Product owner | Main PRAs | Status | Product specification |
|---|---|---|---|---|---|
| Claims Management | Handle claims from first notice of loss to closure | Sarah Patel | First Notice of Loss, Claim Triage & Assignment, Fraud Screening | Current | Claims Management v2.0 |

| Product | Purpose | Product owner | Main PRAs | Status | Product specification |
|---|---|---|---|---|---|
|  |  |  |  |  |  |

## Domain capabilities

<!-- Phase 3. Capabilities the Domain owns and shares across Products. Change type: Retained, Enhanced, New,
Consolidated or Retired. Driver: D1, D2… -->

_Example (removed before generation):_

| Capability | Description | Products that use it | Change type | Rationale | Driver |
|---|---|---|---|---|---|
| Customer Correspondence | Generate and send letters, emails and SMS from templates | All four Products | Consolidated | Each Product has its own tool today; one platform in the target state | D1 |

| Capability | Description | Products that use it | Change type | Rationale | Driver |
|---|---|---|---|---|---|
|  |  |  |  |  |  |

## Shared platforms

<!-- Phase 4. TIME: Tolerate, Invest, Migrate or Eliminate; "New" for a platform that doesn't exist yet.
For Migrate and Eliminate, name what replaces it, and when, in Rationale. -->

_Example (removed before generation):_

| Platform | Shared capability it provides | Products that use it | Owner | Hosting | TIME | Rationale |
|---|---|---|---|---|---|---|
| IBM FileNet | Document Management | Policy Administration, Recoveries & Subrogation | Domain IT Operations | On premises | Migrate | To the SharePoint Online records store by 30 June 2028 (D2) |

| Platform | Shared capability it provides | Products that use it | Owner | Hosting | TIME | Rationale |
|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |

## Cross-product integrations

<!-- Phase 5. Between Products, or with a neighbouring Domain. Pattern: API, event, file or data product.
State: Current, Target or Both; say what a target integration replaces in Notes. -->

_Example (removed before generation):_

| From | To | What flows | Pattern | Platform used | State | Notes |
|---|---|---|---|---|---|---|
| Policy Administration | Billing & Collections | New, changed and cancelled policies | Event | MuleSoft Anypoint | Target | Replaces a nightly file |

| From | To | What flows | Pattern | Platform used | State | Notes |
|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |

## Data ownership and systems of record

<!-- Phase 6. Published to ADS: YES or NO in the target state. Classification comes from Knowledge OS; add it in
Notes only if you know something it doesn't. Put retention and governance under the table. -->

_Example (removed before generation):_

| Entity | System of record | Owning Product | Consuming Products | Published to ADS | Notes |
|---|---|---|---|---|---|
| Claim | Guidewire ClaimCenter Cloud | Claims Management | Recoveries & Subrogation, Finance | YES | ADS Claims Transactions data product |

| Entity | System of record | Owning Product | Consuming Products | Published to ADS | Notes |
|---|---|---|---|---|---|
|  |  |  |  |  |  |

**Retention and governance** (one per line)
- 

## Reporting and analytics

<!-- Phase 6. Type: Regulatory or Non-regulatory. Regulation: only for regulatory use cases.
ADS data product: its name, or "None" and the source. -->

_Example (removed before generation):_

| Use case | Type | Regulation or obligation | Consumers | Data required | ADS data product | Frequency / latency |
|---|---|---|---|---|---|---|
| Statutory claims reporting | Regulatory | State insurance department filings | Finance, Actuarial | Claims, payments, reserves | Claims Financials | Quarterly |

| Use case | Type | Regulation or obligation | Consumers | Data required | ADS data product | Frequency / latency |
|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |

## AI use cases

<!-- Phase 7. There's no enterprise source for these: only what you write here is used.
Status: for example Idea, Pilot, Production. Leave GALA ID blank if the use case isn't registered yet: the specification says Not Registered, and it's never invented. -->

_Example (removed before generation):_

| Use case (what it does) | Host application | AI platform | GALA ID | Human oversight | Data used | Status |
|---|---|---|---|---|---|---|
| Summarises adjuster notes and documents for handover | ClaimCenter Cloud (Claims Management) | Azure OpenAI Service (enterprise AI gateway) | GALA-21102 | Adjuster reads and confirms every summary | Claim notes, documents | Pilot |

| Use case (what it does) | Host application | AI platform | GALA ID | Human oversight | Data used | Status |
|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |

## NFR standards

<!-- Phase 8. Domain standards every Product inherits, only where they differ from the enterprise standards or
aren't covered by them. -->

_Example (removed before generation):_

| Category | Standard | Measurable target | Applies to | Source | Verification |
|---|---|---|---|---|---|
| Data | Recovery for systems of record | RPO 15 minutes, RTO 4 hours | All Products' systems of record | Domain resilience standard | Annual disaster recovery test |

| Category | Standard | Measurable target | Applies to | Source | Verification |
|---|---|---|---|---|---|
|  |  |  |  |  |  |
