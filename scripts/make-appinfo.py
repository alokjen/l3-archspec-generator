# Writes samples/workspace/AppInfo.xlsx: a fictional AppInfo export shared by every folder of the sample workspace.
# Sheet "AppInfo" with the four columns the tool reads, plus two it ignores.
import openpyxl, random, sys
random.seed(7)
wb = openpyxl.Workbook()
ws = wb.active; ws.title = "AppInfo"
ws.append(["distributed_id", "mainframe_id", "Dist (MF) ID", "application_name", "owning_org", "status"])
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
for k in known: ws.append(list(k) + ["Policy & Claims Operations", "Active"])
words = ["Ledger", "Quote", "Rating", "Agent", "Broker", "Portal", "Billing", "Archive", "Audit", "Risk", "Pricing", "Notify"]
for n in range(60):
    name = "Harbor " + random.choice(words) + " " + random.choice(["Service", "Hub", "Engine", "Gateway", "Store"]) + " " + str(n + 1)
    mf = "H%03d" % n if n % 3 else ""
    dm = "X%03d" % n if n % 4 == 0 else ""
    ws.append(["D-5%04d" % n, mf, dm, name, random.choice(["Finance", "Distribution", "Commercial Insurance"]), "Active"])
wb.save(sys.argv[1])
print("rows:", ws.max_row - 1)
