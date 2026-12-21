# Policy & Claims Operations — Domain Architecture Specification

> Fictional sample baseline for testing update mode (Harbor Point Insurance). This is an earlier, out-of-date version of the Policy & Claims Operations domain specification, written before the Domain, Product and PRA terms were adopted.

## Document Control

| Field | Value |
|---|---|
| Domain | Policy & Claims Operations |
| Version | 1.0 |
| Author | Enterprise Architecture |
| Status | Approved |
| Reviewers | Enterprise Architecture Review Board |
| Date | 2025-11-03 |

## 1. Domain Overview

The Policy & Claims Operations L4 domain runs the personal lines insurance lifecycle for personal auto and homeowners customers: issuing and servicing policies, billing premiums, and handling claims. It serves about 1.1 million policyholders through direct channels and independent brokers.

Out of scope: commercial lines (Commercial Insurance domain) and finance (Finance domain).

Drivers:
- Reduce cost to serve.
- Move core platforms off premises over time.

## 2. Domain Principles

| ID | Principle | Statement |
|---|---|---|
| DP-01 | Cloud-first | New workloads are hosted in the cloud or delivered as SaaS. |
| DP-02 | Buy before build | Prefer vendor products over custom builds. |
| DP-03 | Integration platform | Integrations should use MuleSoft where possible. |

## 3. L3 Domains and Capabilities

| ID | L3 domain | Purpose | Owner | Key L2 capabilities |
|---|---|---|---|---|
| PRD-01 | Policy Administration | Issue, change, renew and cancel policies | Mark Lin | CAP-01 Quote & Bind, CAP-02 Policy Servicing, CAP-03 Renewals |
| PRD-02 | Billing & Collections | Invoice and collect premiums | Priya Nair | CAP-01 Billing, CAP-02 Payments |
| PRD-03 | Claims Management | Handle claims from first notice of loss to closure | Sarah Patel | CAP-01 First Notice of Loss, CAP-05 Fraud Screening, CAP-07 Claims Settlement & Payment |

Recoveries are handled inside Claims Management today.

Cross-domain capabilities:

| ID | Capability | Used by |
|---|---|---|
| DCAP-01 | Customer Correspondence | All L3 domains |
| DCAP-02 | Document Management | PRD-01 |

## 4. Shared Platforms

| ID | Platform | Used by | Hosting | Disposition |
|---|---|---|---|---|
| PLT-01 | MuleSoft Anypoint | All | SaaS | Retain |
| PLT-04 | IBM FileNet | PRD-01 | On-premises | Replace |
| PLT-05 | Harbor Payment Hub | PRD-02, PRD-03 | Azure | Retain |
| PLT-06 | Legacy Print Server (DocuPrint) | PRD-01, PRD-02 | On-premises | Replace |

## 5. Integrations

```mermaid
flowchart LR
  PA["PRD-01 Policy Administration"] -- "Nightly file: policy changes" --> BC["PRD-02 Billing & Collections"]
  PA -- "API: policy lookup" --> CM["PRD-03 Claims Management"]
  BC -- "SFTP: premium postings" --> FIN["Finance domain"]
```

## 6. Domain Data Strategy

- Policy data is mastered in Policy Administration (PolicyCore).
- Customer data is mastered in Salesforce CRM (Customer domain).
- Claim data is mastered in Claims Management.
- Retention follows the company records schedule.

## 7. Non-Functional Requirements

| ID | Category | Standard | Target |
|---|---|---|---|
| NFR-01 | Availability | Customer-facing services | High availability |
| NFR-04 | Security | Access | Single sign-on for staff applications |

## Appendix A: Glossary

| Term | Definition |
|---|---|
| FNOL | First notice of loss |

## Appendix B: Open Items & Assumptions

| Item | What is needed |
|---|---|
| [TBC: availability target for customer-facing services] | Domain owner to confirm |

## Appendix C: Validation Results

All checks passed at approval (2025-11-03).
