# Product Architecture Context

<!--
Fill in this file and upload it as "Filled-in intake.md" (under "Start with what you have") on the Architecture Spec Generator page,
with Product chosen. In a workspace, this file is the folder's input/intake.md.

How it works:
- Each "## " heading fills one form field. Keep the headings as they are; you can delete the guidance comments.
- Required: Product name, Domain, Scope boundary and Business drivers (with an existing specification, only the
  Product and Domain).
- Under "Source material and product knowledge", each topic has a table with the columns its phase needs.
  A row with every column filled in means that phase has nothing to ask about it. Leave a cell blank if you don't
  know: the phase asks about it, or you can continue and it becomes an open item.
- Add as many rows as you need. Delete a table you don't need: its phase asks instead.
- Each table has an example row above it (marked "Example"), from the fictional Harbor Point sample. Examples are
  removed before generation, so leave them or delete them.
- Prose still works: write under a heading instead of using its table if that's easier.
- Don't fill in application IDs, data classification or enterprise NFRs: they come from Knowledge OS, AppInfo and
  the enterprise NFR standards.
-->

## Product name

<!-- For example: Claims Management -->

## Domain

<!-- The Domain this Product belongs to, for example: Policy & Claims Operations -->

## Scope boundary

<!-- What this Product covers and what it doesn't. Name the neighbouring Product for anything out of scope. -->

**In scope**
- 

**Out of scope**
- 

## Business drivers

<!-- Number each driver so PRA and application changes can be linked to it. Give a measurable target and a date
where you have one. For example: D1 | Reduce average claim cycle time | 18 days → 10 days | End of 2028 -->

_Example (removed before generation):_

| Driver | What needs to change | Measurable target | By when |
|---|---|---|---|
| D1 | Reduce average claim cycle time | 18 days → 10 days | End of 2028 |

| Driver | What needs to change | Measurable target | By when |
|---|---|---|---|
| D1 |  |  |  |
| D2 |  |  |  |

- Target-state horizon: 

## Stakeholders

_Example (removed before generation):_

| Role | Name | Notes |
|---|---|---|
| Product owner | Sarah Patel, VP Claims Operations | Approves the specification |

| Role | Name | Notes |
|---|---|---|
| Product owner |  |  |
| Business sponsor |  |  |
| Main consumers |  |  |

## Additional conventions

<!-- Optional. TOGAF, TIME, WFCM naming, Knowledge OS, AppInfo and enterprise NFR standards are applied
automatically. Add anything else, for example naming standards. -->

## Document control

- Version: 0.1
- Author:
- Status: Draft
- Reviewers:

<!-- When updating an existing specification, give the new version here. -->

## Source material and product knowledge

<!-- Everything below goes into Source material. Fill in what you know; empty tables are removed before
generation. You can also paste whole documents at the end, or build this section from your documents on the form. -->

## Domain context and principles

<!-- Phase 0. Sibling Products in the Domain, the Domain's principles and the shared platforms this Product uses. -->

**Sibling Products**

_Example (removed before generation):_

| Product | What it covers | Relationship to this Product |
|---|---|---|
| Policy Administration | Policies, endorsements, renewals | System of record for policy data; Claims checks coverage against it |

| Product | What it covers | Relationship to this Product |
|---|---|---|
|  |  |  |

**Domain principles** (one per line)

_Example (removed before generation):_

- Cloud-first: new workloads are hosted on Microsoft Azure or delivered as SaaS.
- API-first integration: all cross-system integration goes through MuleSoft Anypoint; no new point-to-point file transfers.

Your principles:

- 

**Shared platforms used**

_Example (removed before generation):_

| Platform | What this Product uses it for |
|---|---|
| MuleSoft Anypoint | All integration with PolicyCore, SAP and the portal |

| Platform | What this Product uses it for |
|---|---|
|  |  |

## Product areas (PRAs)

<!-- Phase 1, current state. Maturity: Low, Medium or High. -->

_Example (removed before generation):_

| PRA | Description | Owner | Maturity | Pain points |
|---|---|---|---|---|
| First Notice of Loss | Capture of a new loss reported by a customer or broker | Maria Lopez, Head of Claims Intake | Low | Phone and email only; agents re-key data into ClaimCenter |

| PRA | Description | Owner | Maturity | Pain points |
|---|---|---|---|---|
|  |  |  |  |  |

## Pain points and maturity

<!-- Phase 1. Anything that doesn't fit the PRA table, for example pain points that cross several PRAs. -->
- 

## Target-state changes

<!-- Phase 2. Change type: Retained, Enhanced, New, Consolidated or Retired. Driver: D1, D2… from Business drivers.
For Consolidated, say into which PRA in the rationale. New PRAs go here too. -->

_Example (removed before generation):_

| PRA | Change type | Rationale | Driver |
|---|---|---|---|
| First Notice of Loss | Enhanced | Digital FNOL through the customer portal and mobile, removing re-keying | D1, D4 |

| PRA | Change type | Rationale | Driver |
|---|---|---|---|
|  |  |  |  |

## Applications

<!-- Phase 3, current state, and new target applications. Names only: application IDs come from Knowledge OS or
AppInfo, and so do each application's Owner, Platform / hosting, Build type, Lifecycle status, Data classification,
RPO, RTO and Champion app. An application that isn't in either is probably not in the CMDB: Phase 3 asks you for any
attributes your other material doesn't give (and Phase 4 for new target applications). Load your AppInfo spreadsheet in the form before you
start; without it or Knowledge OS, Phase 3 asks you to load it first.
PRAs supported: names from the PRA table. -->

_Example (removed before generation):_

| Application | PRAs supported | Known issues |
|---|---|---|
| Guidewire ClaimCenter v8 | Coverage Verification, Claim Triage & Assignment, Reserve Management | Customisations block upgrades |

| Application | PRAs supported | Known issues |
|---|---|---|
|  |  |  |

## Integrations

<!-- Phase 3 (current) and Phase 4 (target). Pattern: for example REST, event, file, batch; "via" a shared platform
where one is used. State: Current, Target or Both. -->

_Example (removed before generation):_

| From | To | What flows | Pattern | Frequency | State |
|---|---|---|---|---|---|
| Guidewire ClaimCenter v8 | SAP S/4HANA | Claim payments | File via SFTP | Daily | Current |

| From | To | What flows | Pattern | Frequency | State |
|---|---|---|---|---|---|
|  |  |  |  |  |  |

## Application dispositions

<!-- Phase 4. Your target-state decisions for each current application. The TIME disposition isn't entered here:
it comes from Knowledge OS or AppInfo; for an application that isn't in either (probably not in the CMDB), or
whose TIME is blank there, Phase 4 proposes one and asks you to confirm. New target applications are
"New (not subject to TIME)". For an application that moves or goes, name the receiving application in Target
platform or Rationale. -->

_Example (removed before generation):_

| Application | Target PRAs | Target platform | Rationale | Dependencies / sequencing |
|---|---|---|---|---|
| Guidewire ClaimCenter v8 | Coverage Verification, Claim Triage & Assignment | Guidewire ClaimCenter Cloud | Vendor support ends; cloud-first principle | All claims moved by 31 Aug 2028 |

| Application | Target PRAs | Target platform | Rationale | Dependencies / sequencing |
|---|---|---|---|---|
|  |  |  |  |  |

## Data entities and systems of record

<!-- Phase 5. Published to ADS: YES or NO in the target state. Classification and retention come from
Knowledge OS; add them in Notes only if you know something it doesn't. -->

_Example (removed before generation):_

| Entity | Target system of record | Key attributes | Published to ADS | Notes |
|---|---|---|---|---|
| Claim | Guidewire ClaimCenter Cloud | Claim number, loss date, status, reserve | YES |  |

| Entity | Target system of record | Key attributes | Published to ADS | Notes |
|---|---|---|---|---|
|  |  |  |  |  |

## Reporting and analytics

<!-- Phase 5. Type: Regulatory or Non-regulatory. Regulation: only for regulatory use cases.
ADS data product: its name, or "None" and the source in Notes. -->

_Example (removed before generation):_

| Use case | Type | Regulation or obligation | Consumers | Data required | ADS data product | Frequency / latency |
|---|---|---|---|---|---|---|
| Statutory claims reporting | Regulatory | State insurance department filings | Finance, Actuarial | Claims, payments, reserves | Claims Financials | Quarterly |

| Use case | Type | Regulation or obligation | Consumers | Data required | ADS data product | Frequency / latency |
|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |

## AI use cases

<!-- Phase 6. There's no enterprise source for these: only what you write here is used.
Host application: from the Applications table. Status: for example Idea, Pilot, Production.
Leave GALA ID blank if the use case isn't registered yet: the specification says Not Registered, and it's never invented. -->

_Example (removed before generation):_

| Use case (what it does) | Host application | AI platform | GALA ID | Human oversight | Data used | Status |
|---|---|---|---|---|---|---|
| Scores each new claim for fraud risk at FNOL | FraudShield | Vendor model in FraudShield | GALA-1042 | SIU analyst reviews every referral | Claim, policy, claimant history | Pilot |

| Use case (what it does) | Host application | AI platform | GALA ID | Human oversight | Data used | Status |
|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |

## NFR targets

<!-- Phase 7. Only targets that differ from the enterprise NFR standards, or that the standards don't cover.
Category: for example Availability, Performance, Security, Resilience (RTO / RPO). -->

_Example (removed before generation):_

| Category | Requirement | Measurable target | Applies to (applications / PRAs) | Source / rationale |
|---|---|---|---|---|
| Availability | Customer portal available for FNOL | 99.9% monthly | Customer Claims Portal | Higher than the enterprise standard: customers report losses 24/7 |

| Category | Requirement | Measurable target | Applies to (applications / PRAs) | Source / rationale |
|---|---|---|---|---|
|  |  |  |  |  |

## Roadmap and decisions already made

<!-- Phase 4. Waves and dates only where they're agreed: the roadmap is never invented. -->

_Example (removed before generation):_

| Wave | Dates | What changes | Dependencies |
|---|---|---|---|
| Wave 1 | Jan–Jun 2027 | Digital FNOL live on the customer portal | PolicyCore coverage API |

| Wave | Dates | What changes | Dependencies |
|---|---|---|---|
|  |  |  |  |

**Decisions already made** (one per line)
- 

**Known risks**
- 
