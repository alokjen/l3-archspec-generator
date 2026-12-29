#!/usr/bin/env node
// Regenerates samples/policy-claims-domain/sample.js (the Domain sample) and js/domain-intake-template.js.
// Usage: node scripts/build-domain-sample.js
// Run this whenever form-values.md, domain-source-material.md, baseline-domain-spec-v1.0.md or
// templates/domain-intake-template.md changes.
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const dir = path.join(root, "samples", "policy-claims-domain");
const formMd = fs.readFileSync(path.join(dir, "form-values.md"), "utf8");
const sourceMd = fs.readFileSync(path.join(dir, "domain-source-material.md"), "utf8");

const LABELS = {
  "Domain name": "domainName",
  "Scope boundary (in scope / out of scope)": "scope",
  "Business drivers, strategic objectives, target-state horizon": "drivers",
  "Stakeholders": "stakeholders",
  "Additional conventions": "frameworks",
};
const META = { Version: "version", Author: "author", Status: "status", Reviewers: "reviewers" };
const fields = {};
for (const m of formMd.matchAll(/\*\*(.+?)\*\*\s*\n```\n([\s\S]*?)\n```/g)) {
  const key = LABELS[m[1].trim()];
  if (key) fields[key] = m[2].trim();
}
for (const m of formMd.matchAll(/^- (\w+): `([^`]*)`/gm)) { const key = META[m[1]]; if (key) fields[key] = m[2]; }
const missing = Object.values(LABELS).filter((k) => !fields[k]);
if (missing.length) { console.error("form-values.md is missing values for: " + missing.join(", ")); process.exit(1); }
// DEMO: in the template's format, as an architect fills it in (the Source material tables).
fields.sources = fs.readFileSync(path.join(dir, "domain-architect-input.md"), "utf8").trim();
void sourceMd;

const baselineName = "baseline-domain-spec-v1.0.md";
const sample = {
  title: "Policy & Claims Operations Domain (fictional Harbor Point Insurance)",
  persona: "Elena Ruiz, domain owner",
  fields,
  files: [],
  // An earlier, out-of-date version of this domain specification, for trying update mode (Use sample baseline).
  baseline: { name: baselineName, text: fs.readFileSync(path.join(dir, baselineName), "utf8"), fields: { version: "2.0" } },
};
fs.writeFileSync(path.join(dir, "sample.js"),
  "// GENERATED from form-values.md and domain-source-material.md by scripts/build-domain-sample.js. Do not edit by hand.\n" +
  "window.DOMAIN_SAMPLE = " + JSON.stringify(sample, null, 2) + ";\n");

const template = fs.readFileSync(path.join(root, "templates", "domain-intake-template.md"), "utf8");
fs.writeFileSync(path.join(root, "js", "domain-intake-template.js"),
  "// GENERATED from templates/domain-intake-template.md by scripts/build-domain-sample.js. Do not edit by hand.\n" +
  "window.DOMAIN_INTAKE_TEMPLATE = " + JSON.stringify(template) + ";\n");
console.log("Wrote samples/policy-claims-domain/sample.js and js/domain-intake-template.js");
