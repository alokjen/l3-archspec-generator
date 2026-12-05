#!/usr/bin/env node
// Regenerates samples/claims-management/sample.js from the sample's Markdown files,
// so the page's "Load sample data" button always matches them.
// Usage: node scripts/build-sample.js
// Run this whenever form-values.md, claims-source-material.md or templates/l3-intake-template.md changes.
// Also writes samples/claims-management/claims-intake.md and js/intake-template.js.
const fs = require("fs");
const path = require("path");

const dir = path.join(__dirname, "..", "samples", "claims-management");
const formMd = fs.readFileSync(path.join(dir, "form-values.md"), "utf8");
const sourceName = "claims-source-material.md";
const sourceMd = fs.readFileSync(path.join(dir, sourceName), "utf8");

// Bold field label in form-values.md -> form field name on the page.
const LABELS = {
  "L3 domain name": "domainName",
  "Parent L4 domain": "parentL4",
  "Scope boundary (in scope / out of scope)": "scope",
  "Business drivers, strategic objectives, target-state horizon": "drivers",
  "Stakeholders": "stakeholders",
  "Additional conventions": "frameworks",
};
const META = { Version: "version", Author: "author", Status: "status", Reviewers: "reviewers" };

const fields = {};
// Only read the form section, never the test notes.
const formPart = formMd.split(/^## Test notes/m)[0];
for (const m of formPart.matchAll(/\*\*(.+?)\*\*\s*\n```\n([\s\S]*?)\n```/g)) {
  const key = LABELS[m[1].trim()];
  if (key) fields[key] = m[2].trim();
}
for (const m of formPart.matchAll(/^- (\w+): `([^`]*)`/gm)) {
  const key = META[m[1]];
  if (key) fields[key] = m[2];
}

const missing = Object.values(LABELS).filter((k) => !fields[k]);
if (missing.length) {
  console.error("form-values.md is missing values for: " + missing.join(", "));
  process.exit(1);
}

// The source material goes straight into the "Source material and domain knowledge" box
// so the architect can see and edit it, rather than as a hidden attachment.
fields.sources = sourceMd.trim();

const sample = {
  title: "Claims Management (fictional Harbor Point Insurance)",
  fields,
  files: [],
  // Optional earlier version of the spec, for testing update mode ("Use sample baseline").
  baseline: fs.existsSync(path.join(dir, "baseline-spec-v1.0.md"))
    ? { name: "baseline-spec-v1.0.md", text: fs.readFileSync(path.join(dir, "baseline-spec-v1.0.md"), "utf8"),
        fields: { version: "2.0" } }   // form values that change when the sample baseline is used
    : null,
};
// The same sample as an intake file, for testing "Fill the form from a Markdown file".
const root = path.join(__dirname, "..");
const SECTIONS = [
  ["L3 domain name", "domainName"], ["Parent L4 domain", "parentL4"], ["Scope boundary", "scope"],
  ["Business drivers", "drivers"], ["Stakeholders", "stakeholders"], ["Additional conventions", "frameworks"],
];
const intakeMd = ["# L3 Architecture Context: " + fields.domainName + " (fictional sample)", ""]
  .concat(...SECTIONS.map(([h, k]) => ["## " + h, "", fields[k], ""]))
  .concat(["## Document control", "", "- Version: " + fields.version, "- Author: " + fields.author,
    "- Status: " + fields.status, "- Reviewers: " + fields.reviewers, "",
    "## Source material and domain knowledge", "", fields.sources, ""])
  .join("\n");
fs.writeFileSync(path.join(dir, "claims-intake.md"), intakeMd);
console.log("Wrote samples/claims-management/claims-intake.md");

// The blank intake template, offered for download on the page.
const template = fs.readFileSync(path.join(root, "templates", "l3-intake-template.md"), "utf8");
fs.writeFileSync(path.join(root, "js", "intake-template.js"),
  "// GENERATED from templates/l3-intake-template.md by scripts/build-sample.js. Do not edit by hand.\n" +
  "window.L3_INTAKE_TEMPLATE = " + JSON.stringify(template) + ";\n");
console.log("Wrote js/intake-template.js");

const out = path.join(dir, "sample.js");
fs.writeFileSync(
  out,
  "// GENERATED from form-values.md and " + sourceName + " by scripts/build-sample.js. Do not edit by hand.\n" +
    "window.L3_SAMPLE = " + JSON.stringify(sample, null, 2) + ";\n"
);
console.log("Wrote " + path.relative(path.join(__dirname, ".."), out) + " with fields: " + Object.keys(fields).join(", "));
