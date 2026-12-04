# Claims Management — L3 Domain Architecture Specification

> Fictional sample baseline for testing update mode (Harbor Point Insurance). This is an earlier, out-of-date version of the Claims Management specification.

## Document Control

| Field | Value |
|---|---|
| L3 domain | Claims Management |
| Parent L4 domain | Policy & Claims Operations |
| Version | 1.0 |
| Author | Enterprise Architecture |
| Status | Approved |
| Reviewers | Enterprise Architecture Review Board |
| Date | 2026-03-16 |

## 1. Executive Summary

This specification defines the architecture of the Claims Management L3 domain within the Policy & Claims Operations L4 domain, covering personal auto and homeowners claims from first notice of loss to settlement. The target state upgrades the core claims platform in place and reduces manual effort at intake. Key risks are the age of the core claims platform and the manual re-keying of FNOL data.

## 2. Current State Business Capability Map

| Capability ID | L2 capability | Description | Owner | Maturity / Pain points |
|---|---|---|---|---|
| CAP-01 | First Notice of Loss | Capture of a new loss reported by a customer or broker | Maria Lopez | 2 — phone and email only; data re-keyed |
| CAP-02 | Coverage Verification | Confirm the policy was in force and the loss is covered | Maria Lopez | 3 — manual policy lookup |
| CAP-03 | Claim Triage & Assignment | Segment claims by complexity and assign to adjusters | Kevin Brooks | 2 — spreadsheet rules |
| CAP-04 | Damage Assessment | Assess the loss through field, desk or third-party appraisal | Kevin Brooks | 3 |
| CAP-05 | Fraud Screening | Detect and refer suspicious claims to SIU | Tom Reyes | 2 — daily batch scoring |
| CAP-06 | Reserve Management | Set and adjust case reserves | Linda Park | 3 |
| CAP-07 | Claims Settlement & Payment | Agree settlement and issue payment | Linda Park | 3 — 40% cheque payments |
| CAP-08 | Claims Correspondence | Letters, emails and SMS to claimants and brokers | Kevin Brooks | 2 — two overlapping tools |
| CAP-09 | Claims Reporting | Operational and management reporting on claims | David Chen | 2 — nightly data mart |

## 3. Target State Business Capability Map

| Capability ID | L2 capability | Change type | Rationale | Linked driver |
|---|---|---|---|---|
| CAP-01 | First Notice of Loss | Enhanced | Web form for FNOL | Reduce cycle time |
| CAP-02 | Coverage Verification | Retained | No change | — |
| CAP-03 | Claim Triage & Assignment | Enhanced | Rules engine in the upgraded claims platform | Reduce cycle time |
| CAP-04 | Damage Assessment | Retained | No change | — |
| CAP-05 | Fraud Screening | Retained | Batch scoring is sufficient | — |
| CAP-06 | Reserve Management | Retained | No change | — |
| CAP-07 | Claims Settlement & Payment | Retained | No change | — |
| CAP-08 | Claims Correspondence | Consolidated | Single document tool | Reduce cost |
| CAP-09 | Claims Reporting | Retained | No change | — |

## 4. Current State Application Landscape

| App ID | Application | Supported capabilities | Owner | Platform / Hosting | Build type | Lifecycle status | Known issues |
|---|---|---|---|---|---|---|---|
| APP01 | Guidewire ClaimCenter v8 | CAP-02, CAP-03, CAP-04, CAP-06, CAP-07 | Raj Mehta | On-premises, Oracle DB | Vendor | Supported | Heavily customised |
| APP02 | FNOL Call Centre Desktop | CAP-01 | Raj Mehta | On-premises, .NET | Custom | Mature | Re-keying into APP01 |
| APP03 | DocGen Classic | CAP-08 | Raj Mehta | On-premises | Custom | End of life | Unsupported engine |
| APP04 | Smart Communications | CAP-08 | Kevin Brooks | SaaS | Vendor | Active | Partial template coverage |
| APP05 | FraudShield | CAP-05 | Tom Reyes | SaaS | Vendor | Active | Batch only |
| APP06 | Claims Data Mart | CAP-09 | David Chen | On-premises SQL Server | Custom | Mature | Load failures |

## 5. Target State Application Landscape

| App ID | Application | Disposition | Target capabilities | Target platform | Rationale |
|---|---|---|---|---|---|
| APP01 | Guidewire ClaimCenter | Retain (upgrade to v10 on-premises) | CAP-02, CAP-03, CAP-04, CAP-06, CAP-07 | On-premises | Lowest-risk upgrade path |
| APP02 | FNOL Call Centre Desktop | Retain | CAP-01 | On-premises | Add a web form alongside |
| APP03 | DocGen Classic | Replace | — | — | Replaced by APP04 |
| APP04 | Smart Communications | Retain | CAP-08 | SaaS | Single document tool |
| APP05 | FraudShield | Retain | CAP-05 | SaaS | No change |
| APP06 | Claims Data Mart | Retain | CAP-09 | On-premises | No change |

## 6. Domain Data Strategy

- System of record for claims data: APP01.
- Policy data mastered in PolicyCore (Policy Administration domain); customer data mastered in Salesforce CRM.
- Data owner: David Chen, Head of Claims Data.
- Reporting: monthly loss ratio and claim cycle time from APP06.

## 7. Non-Functional Requirements

| NFR ID | Category | Requirement | Measurable target | Applies to | Source / rationale | Verification method |
|---|---|---|---|---|---|---|
| NFR02 | Availability | Core claims platform availability | 99.5% per month | APP01 | Domain owner | Monthly uptime report |
| NFR06 | Resilience | Recovery objectives | RPO 24 hours; RTO 24 hours | APP01 | Domain owner | Annual DR test |
| NFR08 | Security | Authentication | SSO for all staff | APP01, APP02 | Enterprise standard | Access review |

## Appendix A: Glossary

| Term | Definition |
|---|---|
| FNOL | First notice of loss |
| SIU | Special Investigations Unit |

## Appendix B: Open Items & Assumptions

None.

## Appendix C: Validation Results

All checks passed at approval (2026-03-16).
