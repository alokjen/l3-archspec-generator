# Claims Management: answers for applications not in the CMDB (fictional sample)

What the product owner answers when a phase asks for the attributes of an application that has no official ID in
Knowledge OS or AppInfo, or a value AppInfo leaves blank. Only "Load sample data" with auto-answer uses this file:
it is given to the auto-answer step, never put in the form. Harbor Point Insurance is fictional, for testing only.

| Application | Owner | Platform / hosting | Build type | Lifecycle status | Data classification | RPO | RTO | Champion app | TIME |
|---|---|---|---|---|---|---|---|---|---|
| FNOL Call Centre Desktop | Raj Mehta, Claims IT Manager | | | | | | | | |
| Claims Data Mart | David Chen, Head of Claims Data | On premises, SQL Server | Custom | Mature | Confidential | 24 hours | 24 hours | No | Migrate (to the Claims Lakehouse) |
| Guidewire ClaimCenter Cloud | Raj Mehta, Claims IT Manager | Guidewire Cloud (SaaS on AWS, vendor-managed) | Vendor | New | Restricted | 15 minutes | 4 hours | Yes | New (not subject to TIME) |
| Claims Portal | Maria Lopez, Head of Claims Intake | Salesforce Experience Cloud (SaaS), on the same Salesforce org as Salesforce CRM | Vendor platform, configured | New | Restricted | 15 minutes | 4 hours | Yes | New (not subject to TIME) |
| Claims Lakehouse | David Chen, Head of Claims Data | Enterprise lakehouse on Azure Databricks | Configured on enterprise platform | New | Restricted | 15 minutes | 4 hours | Yes | New (not subject to TIME) |

FNOL Call Centre Desktop's other attributes come from AppInfo; only its owner is blank there.
Claims Data Mart has no official application ID: the product owner confirms it has none, so it is numbered as the
skill says, and confirms its TIME disposition (Migrate) when Phase 4 proposes it. These applications aren't in the CMDB: the product owner confirms that.
