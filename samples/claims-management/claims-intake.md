# Product Architecture Context: Claims Management (fictional sample)

## Product name

Claims Management

## Domain

Policy & Claims Operations

## Scope boundary

**In scope**
- Personal auto and homeowners claims from first notice of loss through assessment, settlement, payment and closure
- Claims correspondence, fraud screening, customer claim self-service and claims reporting

**Out of scope**
- Commercial lines claims
- Recoveries and subrogation (Recoveries & Subrogation product)
- Policy administration (Policy Administration product)
- Billing (Billing & Collections product)
- Reinsurance

## Business drivers

| Driver | What needs to change | Measurable target | By when |
|---|---|---|---|
| D1 | Reduce average claim cycle time | 18 days → 10 days | End of 2028 |
| D2 | Reduce estimated fraud leakage | 6% → 3% of paid losses | End of 2028 |
| D3 | Move all production claims off Guidewire ClaimCenter v8, within the extended vendor support window (ends 30 September 2028), and complete its technical decommissioning | Production claims moved by 31 August 2028; decommissioning complete | 31 December 2028 |
| D4 | Improve claims Net Promoter Score | +12 → +30 | End of 2028 |

- Target-state horizon: 2026–2028.

## Stakeholders

| Role | Name | Notes |
|---|---|---|
| Product owner | Sarah Patel, VP Claims Operations | Confirms all facts and decisions in this input |
| Business sponsor | James Okafor, Chief Operating Officer | Approves the Phase 2 budget |
| Main consumers | Claims adjusters, call centre agents, customers and brokers, Finance, Actuarial, Special Investigations Unit (SIU) | |

## Additional conventions

None beyond the standards the page applies.

## Document control

- Version: 0.1
- Author: Enterprise Architecture (sample)
- Status: Draft
- Reviewers: Enterprise Architecture Review Board

## Source material and product knowledge

## Domain context and principles

All facts, decisions and targets below are confirmed by the product owner (Sarah Patel, VP Claims Operations) and may be written into the specification as decisions. Harbor Point Insurance is fictional, for testing only.

**Sibling Products**

| Product | What it covers | Relationship to this Product |
|---|---|---|
| Policy Administration | Policies, coverage, renewals (PolicyCore) | System of record for policy data; Claims looks up policy and coverage |
| Billing & Collections | Premium billing and collection | Neighbouring product; not specified here |
| Recoveries & Subrogation | Recovering paid losses from third parties | Out of scope here; neighbouring product |

**Domain principles**

- P1 Cloud-first: new workloads are hosted on Microsoft Azure or delivered as SaaS.
- P2 Buy before build: prefer configurable vendor products over custom builds.
- P3 API-first integration: all cross-system integration goes through the enterprise integration platform (MuleSoft Anypoint). No new point-to-point file transfers.
- P4 Single source of truth: Policy Administration (PolicyCore) is the system of record for policy data. Salesforce CRM is the system of record for customer master data.

**Shared platforms used**

| Platform | What this Product uses it for |
|---|---|
| MuleSoft Anypoint | All target and interim integrations (principle P3) |
| Microsoft Entra ID | Staff single sign-on with MFA |
| Splunk | Logging, monitoring and availability alerting |
| Salesforce Experience Cloud | The Claims Portal |

## Product areas (PRAs)

| PRA | Description | Owner | Maturity | Pain points |
|---|---|---|---|---|
| First Notice of Loss | Capture of a new loss reported by a customer or broker | Maria Lopez, Head of Claims Intake | Low (2 of 5) | Phone and email only. Call agents re-key FNOL data into ClaimCenter. Average 22 minutes per FNOL |
| Coverage Verification | Confirm the policy was in force and the loss is covered | Maria Lopez, Head of Claims Intake | Medium (3 of 5) | Adjusters look up policy details manually in PolicyCore |
| Claim Triage & Assignment | Segment claims by complexity and assign to adjusters | Kevin Brooks, Claims Operations Manager | Low (2 of 5) | Triage rules are kept in spreadsheets and applied by hand |
| Damage Assessment | Assess the loss through field, desk or third-party appraisal | Kevin Brooks, Claims Operations Manager | Medium (3 of 5) | Photos arrive by email and are attached to claims manually |
| Fraud Screening | Detect and refer suspicious claims to the Special Investigations Unit (SIU) | Tom Reyes, Head of SIU | Low (2 of 5) | Daily batch scoring only; referrals are manual. Estimated fraud leakage 6% of paid losses |
| Reserve Management | Set and adjust case reserves | Linda Park, Claims Finance Lead | Medium (3 of 5) | No significant pain points reported |
| Claims Settlement & Payment | Agree settlement and issue payment | Linda Park, Claims Finance Lead | Medium (3 of 5) | 40% of payments are still by cheque. Payment files go to SAP once a day |
| Claims Correspondence | Letters, emails and SMS to claimants and brokers | Kevin Brooks, Claims Operations Manager | Low (2 of 5) | Two overlapping document tools with inconsistent templates |
| Claims Reporting | Operational and management reporting on claims | David Chen, Head of Claims Data | Low (2 of 5) | Reports built on a nightly data mart; no intraday view |

The Product's business capabilities are its PRAs; there are no lower levels. Names and definitions follow WFCM naming conventions.

## Pain points and maturity

- Strengths: experienced adjuster workforce; stable reserving process (Reserve Management); established SIU function.

## Target-state changes

| PRA | Change type | Rationale | Driver |
|---|---|---|---|
| First Notice of Loss | Enhanced | Digital FNOL via the customer portal and mobile, removing re-keying | D1, D4 |
| Coverage Verification | Enhanced | Automated policy lookup through PolicyCore APIs | D1 |
| Claim Triage & Assignment | Enhanced | Rules-based automated triage in the core claims platform | D1 |
| Damage Assessment | Retained | Process works; photo upload moves to the portal | D1 |
| Fraud Screening | Enhanced | Real-time fraud scoring at FNOL and before payment | D2 |
| Reserve Management | Retained | No change required; moves with the core platform | D3 |
| Claims Settlement & Payment | Enhanced | Electronic payments by default; cheques by exception only (target under 5% of payments) | D1, D4 |
| Claims Correspondence | Consolidated | Single correspondence platform and template set | D1 |
| Claims Reporting | Enhanced | Intraday reporting on the enterprise lakehouse | D1, D2 |
| Customer Claim Self-Service | New | Customers track claim status, upload documents and message adjusters online. Owner: Maria Lopez, Head of Claims Intake | D4 |

- No PRAs are retired. Claims Correspondence is consolidated in place (two tools become one); the PRA itself remains.

## Applications

| Application | PRAs supported | Owner | Platform / hosting | Build type | Lifecycle status | Known issues |
|---|---|---|---|---|---|---|
| Guidewire ClaimCenter v8 | Coverage Verification, Claim Triage & Assignment, Damage Assessment, Reserve Management, Claims Settlement & Payment | Raj Mehta, Claims IT Manager | On premises, Oracle DB | Vendor | Standard vendor support ends December 2027; extended support purchased to 30 September 2028 | Heavily customised; upgrades are slow |
| FNOL Call Centre Desktop | First Notice of Loss | Raj Mehta, Claims IT Manager | On premises, .NET | Custom | Mature, no investment | No interface to ClaimCenter; data is re-keyed |
| DocGen Classic | Claims Correspondence | Raj Mehta, Claims IT Manager | On premises | Custom | End of life | Unsupported template engine |
| Smart Communications | Claims Correspondence | Kevin Brooks, Claims Operations Manager | SaaS | Vendor | Active | Used for about 30% of templates only |
| FraudShield | Fraud Screening | Tom Reyes, Head of SIU | SaaS | Vendor | Active | Batch scoring only |
| Claims Data Mart | Claims Reporting | David Chen, Head of Claims Data | On premises, SQL Server | Custom | Mature | Nightly load; frequent load failures |

New target applications (not subject to TIME):

| Application | PRAs supported | Owner | Platform / hosting | Build type | Lifecycle status | Known issues |
|---|---|---|---|---|---|---|
| Guidewire ClaimCenter Cloud | Coverage Verification, Claim Triage & Assignment, Damage Assessment, Reserve Management, Claims Settlement & Payment | Raj Mehta, Claims IT Manager | Guidewire Cloud (SaaS on AWS, vendor-managed) | Vendor | New | None yet |
| Claims Portal | First Notice of Loss, Customer Claim Self-Service | Maria Lopez, Head of Claims Intake | Salesforce Experience Cloud (SaaS), on the same Salesforce org as Salesforce CRM | Vendor platform, configured | New | None yet |
| Claims Lakehouse | Claims Reporting | David Chen, Head of Claims Data | Enterprise lakehouse on Azure Databricks | Configured on enterprise platform | New | None yet |

- Data classification (no Knowledge OS for this sample): Restricted for Guidewire ClaimCenter v8, FraudShield and the three new applications (they hold medical or fraud data); Confidential for the others.
- Observations confirmed by the product owner: Claims Correspondence is served by two overlapping applications (DocGen Classic and Smart Communications); Customer Claim Self-Service has no application today; Guidewire ClaimCenter v8 and DocGen Classic are the highest-risk systems (vendor support end and end of life).
- Applications owned by other domains (external dependencies, not Claims Management applications): PolicyCore (Policy Administration product, policy system of record); SAP S/4HANA Finance (Finance domain, general ledger and payment execution); Salesforce CRM (Customer domain, customer master).
- Users of the Claims Portal: customers and brokers use the self-service portal; call centre agents capture phone FNOLs in its agent console from Phase 1. Customers and brokers sign in with Experience Cloud identity and a one-time passcode (MFA); staff sign in through Microsoft Entra ID SSO with MFA. The mobile channel is the portal as a responsive site; no separate mobile app. Email FNOL is withdrawn at the end of Phase 1.

## Integrations

| From | To | What flows | Pattern | Frequency | State |
|---|---|---|---|---|---|
| Guidewire ClaimCenter v8 | PolicyCore | Policy lookup | SOAP web service | On demand | Current |
| Guidewire ClaimCenter v8 | FraudShield | Claims for scoring | Batch file (SFTP) | Daily | Current |
| FraudShield | Guidewire ClaimCenter v8 | Fraud scores | Batch file (SFTP) | Daily | Current |
| Guidewire ClaimCenter v8 | DocGen Classic | Correspondence requests | Database link | On demand | Current |
| Guidewire ClaimCenter v8 | Smart Communications | Correspondence requests | REST | On demand | Current |
| Guidewire ClaimCenter v8 | SAP S/4HANA Finance | Payment instructions | Flat file | Daily | Current |
| Guidewire ClaimCenter v8 | Claims Data Mart | Claims, reserves, payments | ETL | Nightly | Current |
| FNOL Call Centre Desktop | Guidewire ClaimCenter v8 | FNOL details | None (manual re-keying) | Per FNOL | Current |
| Claims Portal | Guidewire ClaimCenter Cloud | FNOL submission, documents, claim status, customer–adjuster messages | REST API via MuleSoft | Real time | Target |
| Guidewire ClaimCenter Cloud | PolicyCore | Policy and coverage lookup | REST API via MuleSoft | Real time | Target |
| Guidewire ClaimCenter Cloud | FraudShield | Claim and payment scoring requests and scores | REST API via MuleSoft | Real time | Target |
| Guidewire ClaimCenter Cloud | Smart Communications | Correspondence requests | REST API via MuleSoft | On demand | Target |
| Smart Communications | Guidewire ClaimCenter Cloud | Outbound correspondence filed back as Claim Documents | REST API via MuleSoft | On demand | Target |
| Guidewire ClaimCenter Cloud | SAP S/4HANA Finance | Payment instructions and payment status | Event via MuleSoft | Near real time | Target |
| Guidewire ClaimCenter Cloud | Claims Lakehouse | Claims, exposures, reserves, payments | Change data capture via MuleSoft | Every 15 minutes | Target |
| Claims Portal | Salesforce CRM | Customer identity and contact details | Native access within the same Salesforce org (not a cross-system integration) | On demand | Target |
| FraudShield | Claims Lakehouse | Fraud scores, SIU referrals and referral outcomes | Batch via MuleSoft | Daily | Target |

Interim integrations (transition only, all through MuleSoft Anypoint):

| From | To | What flows | Pattern | Frequency | State |
|---|---|---|---|---|---|
| Claims Portal | Guidewire ClaimCenter v8 | FNOL submission, documents, claim status, customer–adjuster messages | REST API via MuleSoft | Real time | Target (interim: Phase 1 go-live until ClaimCenter Cloud go-live, 2028-08-31) |
| Smart Communications | Guidewire ClaimCenter v8 | Outbound correspondence filed back as Claim Documents | REST API via MuleSoft | On demand | Target (interim: end of Phase 1 template consolidation until 2028-08-31) |
| Guidewire ClaimCenter Cloud | Claims Data Mart | Claims, exposures, reserves, payments | Batch via MuleSoft | Nightly | Target (interim: 2028-08-31 until Claims Data Mart decommissioning, 2028-12-15) |

- The FNOL submission from the Claims Portal carries the Salesforce customer ID of the reporting customer, in both the interim and target integrations. ClaimCenter Cloud stores it on the Claimant record.
- Current integrations are not re-routed through MuleSoft. Principle P3 and NFR "Integration standard" apply to target and interim integrations only; current integrations are tolerated unchanged until they are retired. The ClaimCenter v8 → DocGen Classic database link is retired with DocGen Classic at the end of Phase 1; the other ClaimCenter v8 integrations continue unchanged until ClaimCenter Cloud go-live on 2028-08-31 and are retired with ClaimCenter v8. FNOL Call Centre Desktop has no integrations.
- Confirmed by the Domain architecture board as not cross-system integrations (so P3 and the integration standard don't apply): the Claims Portal's native access to Salesforce CRM; the Claims Lakehouse reading the ADS Earned Premium data product in place; Power BI reading the lakehouse; the one-off migration loads (ClaimCenter v8 → ClaimCenter Cloud in Phase 2 with Guidewire's cloud migration tooling, run by Claims IT; Claims Data Mart → Claims Lakehouse in Phase 3 with Azure Data Factory, run by the Enterprise Data Platform team); and archival transfers.

## Application dispositions

| Application | TIME | Target PRAs | Target platform | Rationale | Dependencies / sequencing |
|---|---|---|---|---|---|
| Guidewire ClaimCenter v8 | Migrate | None after migration (moves to Guidewire ClaimCenter Cloud) | Decommissioned after migration | Vendor support ends; principle P1 | Stops serving production claims at ClaimCenter Cloud go-live (2028-08-31); technical decommissioning and archival in Phase 3 |
| FNOL Call Centre Desktop | Eliminate | None (replaced by the Claims Portal) | Decommissioned | No interface, manual re-keying; principle P2 | Retired at the end of Phase 1, once call centre agents capture FNOL in the Claims Portal |
| DocGen Classic | Eliminate | None (replaced by Smart Communications) | Decommissioned | End of life; duplicates Smart Communications | Retired after all templates move to Smart Communications (Phase 1) |
| Smart Communications | Invest | Claims Correspondence | SaaS | Becomes the single correspondence platform | Template migration from DocGen Classic in Phase 1 |
| FraudShield | Invest | Fraud Screening | SaaS | Real-time API scoring at FNOL and before payment | Needs MuleSoft APIs and ClaimCenter Cloud (Phase 2) |
| Claims Data Mart | Migrate | None after migration (moves to the Claims Lakehouse) | Decommissioned after migration | Nightly batch can't meet intraday reporting | Migrate after ClaimCenter Cloud is live (Phase 3) |

- Every target PRA is supported by at least one target application, as listed under Applications.
- Migration paths: ClaimCenter v8 → ClaimCenter Cloud; FNOL Call Centre Desktop → Claims Portal; DocGen Classic → Smart Communications; Claims Data Mart → Claims Lakehouse.
- Lakehouse cut-over: the Claims Lakehouse runs in parallel with the Claims Data Mart from 2028-11-01 to 2028-11-30, becomes the reporting system of record on 2028-11-30, and the Claims Data Mart and its interim feed are decommissioned on 2028-12-15.

## Data entities and systems of record

| Entity | Target system of record | Key attributes | Published to ADS | Notes |
|---|---|---|---|---|
| Claim | Guidewire ClaimCenter Cloud | Claim number, loss date, cause of loss, status | YES | Through the ADS Claims Transactions data product |
| Exposure | Guidewire ClaimCenter Cloud | Exposure ID, type (vehicle, property, injury) | NO | One claim has one or more exposures |
| Claimant | Guidewire ClaimCenter Cloud | Claimant ID, name, contact, role | NO | Linked to the Salesforce customer ID where the claimant is a customer |
| Reserve | Guidewire ClaimCenter Cloud | Reserve line, amount, currency | YES | Through ADS Claims Transactions |
| Claim Payment | Guidewire ClaimCenter Cloud | Payment ID, amount, method, status | YES | The payment request raised in Claims; through ADS Claims Transactions |
| Payment Ledger Entry | SAP S/4HANA Finance (Finance domain) | Ledger entry ID, payment reference, posting date | NO | Referenced, not owned; created when SAP executes a Claim Payment |
| Claim Document | Guidewire ClaimCenter Cloud | Document ID, type, upload date | NO | Uploaded through the Claims Portal or by adjusters |
| Fraud Score | FraudShield | Score, model version, timestamp | NO | |
| SIU Referral | FraudShield (referral case module) | Referral ID, reason, status, investigator | NO | Created when a claim is referred to SIU |
| Policy | PolicyCore (Policy Administration) | Policy number, coverage | NO | Referenced, not owned |
| Customer | Salesforce CRM (Customer domain) | Customer ID | NO | Referenced, not owned |

**Data principles**
- DP1: Each entity has exactly one system of record; other systems hold references or read-only copies.
- DP2: Policy and customer data are consumed from their owning domains, never re-mastered in Claims.
- DP3: Data is shared through MuleSoft APIs, events or MuleSoft-orchestrated batch transfers, not direct database access. Like P3, it applies to target and interim flows; current integrations are tolerated until retired.
- DP4: Personal and medical data is classified and protected by default.

**Data ownership**

| Data domain | Data owner | Data steward |
|---|---|---|
| Claims (claim, exposure, claimant, reserve, claim payment, document) | David Chen, Head of Claims Data | Priya Nair (personal auto), Mark Ellis (homeowners) |
| Fraud (fraud score, SIU referral) | Tom Reyes, Head of SIU | Ana Gomez, SIU Analyst Lead |

**Relationships** (confirmed cardinalities)
- Each Claim belongs to exactly one Policy; a Policy has zero or more Claims.
- A Claim has one or more Exposures, one or more Claimants, zero or more Reserves, zero or more Claim Payments (claims can close without payment) and zero or more Claim Documents.
- A Claim has one or more Fraud Scores (scored at FNOL and again before each payment) and zero or more SIU Referrals.
- Each Exposure, Reserve, Claim Payment, Claim Document, Fraud Score and SIU Referral belongs to exactly one Claim.
- Each Claimant record belongs to exactly one Claim, and is optionally linked to one Customer through the Salesforce customer ID; a Customer can be linked to zero or more Claimant records.
- A Claim Payment has zero or one Payment Ledger Entry (only after SAP executes the payment); each Payment Ledger Entry relates to exactly one Claim Payment.

**Systems of record during the transition**
- Guidewire ClaimCenter v8 is the system of record for Claims-domain entities until ClaimCenter Cloud go-live on 2028-08-31; ClaimCenter Cloud from then on.
- Migrated to ClaimCenter Cloud: all open claims and all claims closed in the previous 7 years, with their exposures, claimants, reserves, payments and documents. Older closed claims are extracted from ClaimCenter v8 in Phase 3 to the archive store.
- Claims Data Mart history is migrated to the Claims Lakehouse before decommissioning; it holds no medical information. Records already past the lakehouse retention point (7 years after closure) aren't loaded.
- Analytical data flows from ClaimCenter Cloud to the Claims Lakehouse by change data capture every 15 minutes.

**Governance and quality**
- Governance body: Claims Data Governance Council, chaired by David Chen, meets monthly.
- Known issues: duplicate claimants (about 3%); inconsistent cause-of-loss codes between ClaimCenter and the data mart.
- A duplicate claimant is two or more Claimant records for the same party on the same Claim. Match-and-merge applies within a claim only; across claims, records for the same party are linked (by Salesforce customer ID or the matching rules below) but never merged.
- Targets: duplicate claimants below 0.5% by end of 2028 (match-and-merge in ClaimCenter Cloud); one cause-of-loss code set mastered by Claims Data and enforced in ClaimCenter Cloud and the Claims Lakehouse by 2028-06-30.

**Master and reference data**
- Customer master: Salesforce CRM. Policy master: PolicyCore.
- Claimant name and contact details are a claim-specific snapshot captured at FNOL and owned by Claims; adjusters update it on the claim. Salesforce CRM isn't updated from Claims.
- Claimant matching: customers are linked by Salesforce customer ID; non-customers (for example third parties) are matched on name, date of birth, address and phone number.
- Reference data: cause-of-loss codes and loss types are maintained by Claims Data; currency and country codes come from the enterprise reference data service.

**Security, privacy and classification**
- Claimant personal data: Confidential. Medical information in injury claims: Restricted. Fraud Scores and SIU Referrals: Restricted. Claim, Exposure, Reserve and Claim Payment: Confidential. Claim Documents: Confidential, except medical documents (Restricted).
- Regulation: state insurance data security laws based on the NAIC Insurance Data Security Model Law (#668); HIPAA for medical records held for injury claims.
- Restricted data: in ClaimCenter Cloud, visible only to the assigned adjuster, their team lead and SIU (role-based access); in the Claims Portal, customers upload and view only their own medical documents and call centre agents can't view medical documents after upload; medical information isn't replicated to the Claims Lakehouse, and fraud data there is visible only to SIU and Claims Data; medical details and fraud data are never sent to Smart Communications.
- Confidential claimant personal data: ClaimCenter Cloud by role (adjusters, claims operations, claims finance), read access logged; the Claims Portal shows customers and brokers only claims they reported or are party to, and agents the claims they handle; in the Claims Lakehouse claimant personal fields are masked for everyone except the Claims Data team.

**Retention and archival**
- Claim records (Claim, Exposure, Claimant, Reserve, Claim Payment) and Claim Documents: 7 years after claim closure, then archived to cold storage (Azure Blob Storage archive tier, operated by the Enterprise Data Platform team) for 3 more years and deleted.
- Archival is run by the Enterprise Data Platform team with Azure Data Factory: a one-off extraction of older closed claims from ClaimCenter v8 in Phase 3 (claims closed more than 10 years earlier are deleted, 7–10 years archived), and a monthly job moving ClaimCenter Cloud records and documents to cold storage 7 years after closure.
- Fraud Scores and SIU Referrals (FraudShield): 7 years after claim closure, then deleted (not archived). Claims Lakehouse copies, including fraud data, are deleted 7 years after closure.
- The Claims Portal keeps no FNOL data or Claim Documents after handing them to MuleSoft (queued if ClaimCenter is unavailable), so it needs no retention rule. Smart Communications deletes request data within 24 hours; every outbound letter, email and SMS is filed back as a Claim Document.

## Reporting and analytics

| Use case | Type | Regulation or obligation | Consumers | Data required | ADS data product | Frequency / latency |
|---|---|---|---|---|---|---|
| Statutory claims reporting (loss development by accident year) | Regulatory | NAIC Annual Statement, Schedule P, filed with state insurance regulators | Finance Statutory Reporting, Actuarial | Paid and incurred losses, reserves, claim counts by accident year and line | ADS Claims Transactions | Quarterly and annually |
| Suspected fraud reporting to state fraud bureaus | Regulatory | State insurance fraud reporting requirements | SIU | Confirmed SIU referrals and their outcomes | None (source: FraudShield SIU referral case module, the system of record) | Per confirmed referral, within 30 days |
| Loss ratio by line of business | Non-regulatory | | Claims leadership, Actuarial | Paid and incurred losses; earned premium | ADS Claims Transactions and ADS Earned Premium | Monthly |
| Claim cycle time | Non-regulatory | | Claims Operations | Claim open, close and status dates | None (source: Claims Lakehouse) | Daily |
| Fraud referral and hit rates | Non-regulatory | | SIU, Claims leadership | Fraud scores, SIU referrals and outcomes | None (source: Claims Lakehouse, fraud data from FraudShield) | Weekly |
| Intraday claims volume during catastrophe events | Non-regulatory | | Claims Operations, executive team | New claims by hour, region and peril | None (source: Claims Lakehouse) | Every 15 minutes |

- Reporting is delivered through the enterprise Power BI service (owner: Enterprise Data Platform team), reading the Claims Lakehouse and ADS data products through the governed Databricks SQL endpoint.
- ADS (Approved Data Source) data products are certified enterprise data products approved for regulatory and management reporting. ADS Claims Transactions (paid and incurred losses, reserves and claim counts by accident year and line) is published from the Claims Lakehouse by Claims Data (owner: David Chen), certified from 2028-11-30. ADS Earned Premium (earned premium by line) is owned by the Finance domain. Both names are fictional.
- Suspected fraud reporting uses no ADS data product because none covers SIU referrals; the product owner accepts FraudShield as its source, and none is planned.
- Until the Claims Lakehouse go-live (2028-11-30), statutory claims reporting and loss ratio reporting continue from the Claims Data Mart as today.

## AI use cases

| Use case (what it does) | Host application | AI platform | GALA ID | Human oversight | Data used | Status |
|---|---|---|---|---|---|---|
| Claim fraud scoring: scores every new claim at FNOL and before payment for fraud risk | FraudShield | FraudShield vendor ML model | GALA-20417 | An SIU investigator reviews every claim above the referral threshold before any action; no claim is declined automatically | Claim, policy and claimant history | In production (batch today; real-time API scoring in the target state) |
| Claim document summarisation: summarises adjuster notes and claim documents for handover between adjusters | Guidewire ClaimCenter Cloud | Azure OpenAI Service, through the enterprise AI gateway | GALA-21102 | The adjuster reads and edits every summary; summaries are never sent to customers | Claim notes and documents (Restricted) | Pilot; available to all adjusters after ClaimCenter Cloud go-live |

- Both are registered in the Domain's AI inventory (Domain principle DP-05: a human decision-maker for every customer outcome).

## NFR targets

No enterprise NFR standards tool is available for this sample, so these are the full set of targets.

| Category | Requirement | Measurable target | Applies to (applications / PRAs) | Source / rationale |
|---|---|---|---|---|
| Availability | Claims Portal availability (on its own) | 99.9% per calendar month; verified by the monthly Splunk uptime report | Claims Portal; First Notice of Loss, Customer Claim Self-Service | Product owner |
| Availability | Core claims platform availability | 99.95% during business hours (Mon–Sat 06:00–22:00 America/Phoenix); 99.5% outside them; verified by vendor SLA and Splunk reports | Guidewire ClaimCenter Cloud; Coverage Verification, Claim Triage & Assignment, Damage Assessment, Reserve Management, Claims Settlement & Payment | Product owner |
| Performance | FNOL submission response time, from the customer's submit to the portal returning a claim reference | Under 3 seconds at the 95th percentile; load test before go-live, Splunk monitoring | Claims Portal; First Notice of Loss | Product owner |
| Scalability | FNOL volume | 5,000 FNOLs a day on average; 20,000 a day during catastrophe events, with up to 3,000 in the busiest hour, while the response time target is still met; load test at 20,000 a day and 3,000 an hour | Claims Portal, Guidewire ClaimCenter Cloud | Product owner |
| Performance | Real-time fraud scoring, round trip from ClaimCenter Cloud through MuleSoft to FraudShield and back | Under 500 ms at the 95th percentile; performance test, API monitoring | FraudShield; Fraud Screening | Head of SIU |
| Resilience / Data | Recovery objectives for core claims data | RPO 15 minutes; RTO 4 hours; annual disaster recovery test | Guidewire ClaimCenter Cloud, Claims Lakehouse | Product owner |
| Security | Encryption | TLS 1.2 or higher in transit; AES-256 at rest; security architecture review, annual penetration test | All target applications | Enterprise security standard |
| Security | Authentication | Staff: SSO through Microsoft Entra ID with MFA for 100% of users. Portal customers and brokers: Experience Cloud identity with one-time-passcode MFA; quarterly access review | All target applications | Enterprise security standard |
| Compliance | Data protection | Compliance with NAIC Model Law #668 and HIPAA for medical data; zero high-severity audit findings; annual compliance audit | All target applications | Compliance |
| Observability | Logging | All application logs to Splunk, retained 1 year; alerting on availability breaches within 5 minutes; monitoring configuration review | All target applications | Domain shared platform standard |
| Accessibility | Portal accessibility | WCAG 2.1 AA; accessibility audit before go-live | Claims Portal | Product owner |
| Interoperability | Integration standard | 100% of target and interim cross-system integrations through MuleSoft APIs or events (principle P3); native access within the same Salesforce org isn't a cross-system integration; architecture review of each integration | All target and interim integrations | Domain principle P3 |
| Data | Reporting freshness | Claims data in the Claims Lakehouse no more than 15 minutes old; data freshness monitoring | Claims Lakehouse; Claims Reporting | Head of Claims Data |
| Maintainability | Vendor platform currency | ClaimCenter Cloud within one major release of the vendor's current version; quarterly release review | Guidewire ClaimCenter Cloud | Claims IT Manager |
| Performance | Claim creation after FNOL | Claim created in ClaimCenter Cloud within 60 seconds of the portal accepting the FNOL, at the 95th percentile; end-to-end monitoring in Splunk | Claims Portal, Guidewire ClaimCenter Cloud; First Notice of Loss | Head of Claims Intake |
| Availability / Resilience | Fraud scoring service | 99.9% per calendar month; RPO 1 hour; RTO 4 hours; monthly vendor SLA report, annual DR test | FraudShield; Fraud Screening | Head of SIU |
| Availability | Correspondence platform | 99.5% per calendar month; monthly vendor SLA report | Smart Communications; Claims Correspondence | Claims Operations Manager |
| Availability | Claims Lakehouse | 99.5% per calendar month; monthly uptime report | Claims Lakehouse; Claims Reporting | Head of Claims Data |
| Availability | Integration platform (Domain shared platform) | 99.95% per calendar month, per the Domain platform SLA; monthly platform SLA report | MuleSoft Anypoint (all target and interim integrations) | Domain shared platform SLA |
| Data / Compliance | Retention and archival | Records retained, archived and deleted as set out under Retention and archival, with 100% of eligible records deleted on schedule; annual records-management audit | FraudShield, Guidewire ClaimCenter Cloud, Claims Lakehouse, archive store | Records management policy |

- "All target applications" means Smart Communications, FraudShield, Guidewire ClaimCenter Cloud, the Claims Portal and the Claims Lakehouse. Current applications being retired are tolerated as they are and aren't subject to these NFRs.
- The Claims Portal NFRs apply from its Phase 1 go-live, including while it integrates with ClaimCenter v8.
- If ClaimCenter Cloud is unavailable, FNOLs accepted by the portal are queued in MuleSoft and processed when it recovers, with no loss, so portal availability is measured on its own.

## Roadmap and decisions already made

| Wave | Dates | What changes | Dependencies |
|---|---|---|---|
| Phase 1 | 2027-04-01 to 2027-12-31 | Claims Portal live for FNOL (customers, brokers and call centre agents) and self-service, integrated with ClaimCenter v8 through MuleSoft; correspondence consolidated onto Smart Communications; FNOL Call Centre Desktop and DocGen Classic retired | |
| Phase 2 | 2028-01-01 to 2028-08-31 | ClaimCenter Cloud migration and production go-live on 2028-08-31; ClaimCenter v8 stops serving production claims; the portal re-pointed to ClaimCenter Cloud; FraudShield real-time API | PolicyCore REST APIs available before Phase 2 (owner: Policy Administration product owner) |
| Phase 3 | 2028-09-01 to 2028-12-31 | Claims Lakehouse parallel run 2028-11-01 to 2028-11-30 and go-live 2028-11-30; Claims Data Mart decommissioned 2028-12-15; ClaimCenter v8 technical decommissioning and data archival (no production use) | Enterprise lakehouse capacity available before Phase 3 (owner: Enterprise Data Platform team) |

**Decisions already made**
- Vendor support (resolved): standard support for ClaimCenter v8 ends December 2027; extended support runs to 2028-09-30, covering production use up to ClaimCenter Cloud go-live on 2028-08-31. After go-live it's used only for decommissioning and archival, which needs no vendor support. Risk owner: Raj Mehta.
- Decision required: sponsor approval of the Phase 2 budget by 2027-10-31 (owner: James Okafor).
- If version 1.0 (2026-03-16) is loaded as the existing specification: this input is for version 2.0 and supersedes version 1.0 where they differ. Items that carry forward keep their version 1.0 IDs (version 1.0's CAP-nn capabilities are now PRAs, CAP-01 becoming PRA-01 and so on). The on-premises upgrade of ClaimCenter v8 to v10 is replaced by the migration to ClaimCenter Cloud; Retain/Replace dispositions are replaced by TIME; the driver "Reduce cost" is replaced by D1–D4. No other version 1.0 content is retired.

**Known risks**
- Risk: ClaimCenter Cloud go-live (planned 2028-08-31) slips past the end of extended support for ClaimCenter v8 (2028-09-30). Owner: Raj Mehta.
- Risk: data quality issues (duplicate claimants) migrate into ClaimCenter Cloud. Owner: David Chen.
