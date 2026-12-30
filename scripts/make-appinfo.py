# Writes samples/workspace/AppInfo.xlsx: a fictional AppInfo export shared by every folder of the sample workspace.
# Sheet "AppInfo" with the ID and name columns the tool reads, the application attribute columns it uses for
# applications with an official ID, and two columns it ignores.
import openpyxl, random, sys
random.seed(7)
wb = openpyxl.Workbook()
ws = wb.active; ws.title = "AppInfo"
ATTRS = ["tech_mgr", "lifecycle", "software_type", "deploy_cur_src_bam", "deploy_cur_mapped", "time_disposition", "data_classification", "TRPC(RPO)", "TRTC(RTO)", "champion"]
ws.append(["distributed_id", "mainframe_id", "Dist (MF) ID", "application_name", "owning_org", "status"] + ATTRS)
# The Claims Management applications' attributes, the same as the sample's input except where noted.
attrs = {
  "Guidewire ClaimCenter v8": ["Raj Mehta, Claims IT Manager", "Standard vendor support ends December 2027; extended support purchased to 30 September 2028", "Vendor", "On premises", "Oracle DB", "Migrate", "Restricted", "1 hour", "8 hours", "No"],
  "FNOL Call Centre Desktop": ["", "Mature, no investment", "Custom", "On premises", ".NET", "Eliminate", "Confidential", "24 hours", "24 hours", "No"],   # no tech_mgr: the architect's owner is used
  "DocGen Classic": ["Raj Mehta, Claims IT Manager", "End of life", "Custom", "On premises", "On premises", "Eliminate", "Confidential", "24 hours", "48 hours", "No"],   # same value twice: shown once
  "Smart Communications": ["Kevin Brooks, Claims Operations Manager", "Active", "Vendor", "SaaS", "", "Invest", "Confidential", "4 hours", "8 hours", "Yes"],
  "FraudShield": ["Tom Reyes, Head of SIU", "Active", "Vendor", "SaaS", "", "Invest", "Restricted", "1 hour", "4 hours", "Yes"],
}
known = [  # (distributed_id, mainframe_id, dist_mf, name)
  ("D-40211", "CLM8", "", "Guidewire ClaimCenter v8"),
  ("D-40212", "", "FNLD", "FNOL Call Centre Desktop"),
  ("D-40213", "DOCG", "DOCG", "DocGen Classic"),
  ("D-40214", "", "SMCM", "Smart Communications"),
  ("D-40215", "FRDS", "", "FraudShield"),
  ("D-40216", "", "", "Claims Data Mart"),                 # no official ID: the tool asks
  ("D-40310", "", "MULE", "MuleSoft Anypoint"),
  ("D-40311", "", "SFXC", "Salesforce Experience Cloud"),
  ("D-40312", "FNET", "FNT2", "IBM FileNet"),               # both differ: Dist (MF) ID is used
  ("D-40313", "HPAY", "", "Harbor Payment Hub"),
  ("D-40314", "DPRT", "", "Legacy Print Server (DocuPrint)"),
  ("D-40320", "PCOR", "", "PolicyCore"),
  ("D-40321", "", "SAPF", "SAP S/4HANA Finance"),
  ("D-40322", "", "SFCR", "Salesforce CRM"),
]
for k in known: ws.append(list(k) + ["Policy & Claims Operations", "Active"] + attrs.get(k[3], [""] * len(ATTRS)))
words = ["Ledger", "Quote", "Rating", "Agent", "Broker", "Portal", "Billing", "Archive", "Audit", "Risk", "Pricing", "Notify"]
for n in range(60):
    name = "Harbor " + random.choice(words) + " " + random.choice(["Service", "Hub", "Engine", "Gateway", "Store"]) + " " + str(n + 1)
    mf = "H%03d" % n if n % 3 else ""
    dm = "X%03d" % n if n % 4 == 0 else ""
    ws.append(["D-5%04d" % n, mf, dm, name, random.choice(["Finance", "Distribution", "Commercial Insurance"]), "Active",
               "Owner %d" % (n + 1), "Active", random.choice(["Vendor", "Custom", "SaaS"]), random.choice(["On premises", "Azure", "AWS"]), "", random.choice(["Tolerate", "Invest", "Migrate", "Eliminate"]),
               random.choice(["Internal", "Confidential", "Restricted"]), "4 hours", "8 hours", random.choice(["Yes", "No"])])
wb.save(sys.argv[1])
print("rows:", ws.max_row - 1)
