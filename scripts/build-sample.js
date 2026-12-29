#!/usr/bin/env node
// Regenerates samples/claims-management/sample.js from the sample's Markdown files,
// so the page's "Load sample data" button always matches them.
// Usage: node scripts/build-sample.js
// Run this whenever form-values.md, claims-source-material.md or templates/product-intake-template.md changes.
// Also writes samples/claims-management/claims-intake.md and js/intake-template.js.
const fs = require("fs");
const path = require("path");

const dir = path.join(__dirname, "..", "samples", "claims-management");
const formMd = fs.readFileSync(path.join(dir, "form-values.md"), "utf8");
const sourceName = "claims-source-material.md";
const sourceMd = fs.readFileSync(path.join(dir, sourceName), "utf8");

// Bold field label in form-values.md -> form field name on the page.
const LABELS = {
  "L3 domain name": "domainName", "Product name": "domainName",
  "Parent L4 domain": "parentL4", "Domain": "parentL4",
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

// The source material goes straight into the "Source material and product knowledge" box
// so the architect can see and edit it, rather than as a hidden attachment.
// In the template's format, as an architect fills it in (the Source material tables).
fields.sources = fs.readFileSync(path.join(dir, "claims-architect-input.md"), "utf8").trim();

// Sample documents for "Build source material": the same source material, split the way an architect's
// documents usually are, so the builder's readers and review can be tried. A Markdown deck write-up, a Confluence
// page exported as HTML, and an application spreadsheet (.csv) whose columns are in their own order.
// One deliberate conflict: the spreadsheet gives a different extended-support date for ClaimCenter v8.
function sections(md) {
  const out = {}; let cur = "preamble";
  md.split("\n").forEach((line) => {
    const m = line.match(/^## (\d+)\./);
    if (m) cur = m[1];
    (out[cur] = out[cur] || []).push(line);
  });
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join("\n").replace(/\n---\s*$/, "").trim()]));
}
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>");
function mdToHtml(md) {
  const lines = md.split("\n"), out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim() || /^---\s*$/.test(l)) continue;
    const h = l.match(/^(#{1,6})\s+(.*)$/);
    if (h) { out.push("<h" + h[1].length + ">" + inline(h[2]) + "</h" + h[1].length + ">"); continue; }
    if (/^\|/.test(l)) {
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) { if (!/^\|[\s|:-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim())); i++; }
      i--;
      out.push("<table class=\"confluenceTable\"><tbody>" + rows.map((r, k) => "<tr>" + r.map((c) => (k ? "<td>" : "<th>") + inline(c) + (k ? "</td>" : "</th>")).join("") + "</tr>").join("") + "</tbody></table>");
      continue;
    }
    if (/^\s*[-*] /.test(l)) {
      const items = [];
      while (i < lines.length && /^\s*[-*] /.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*] /, "")); i++; }
      i--;
      out.push("<ul>" + items.map((t) => "<li>" + inline(t) + "</li>").join("") + "</ul>");
      continue;
    }
    out.push("<p>" + inline(l) + "</p>");
  }
  return out.join("\n");
}
const sec = sections(sourceMd);
const inv = sec["4"];
const invTable = inv.split("### Current integrations")[0];
const tableLines = invTable.split("\n").filter((l) => /^\| APP\d\d \|/.test(l));
const csvCell = (v) => (/[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
const csvRows = [["Application", "Lifecycle status", "Owner", "Platform / hosting", "App ID", "Supported PRAs", "Build type", "Data classification", "Known issues"]]
  .concat(tableLines.map((l) => {
    const c = l.trim().replace(/^\||\|$/g, "").split("|").map((x) => x.trim());
    let life = c[6];
    if (c[0] === "APP01") life = "Standard vendor support ends December 2027; extended support to 31 December 2028";
    return [c[1], life, c[3], c[4], c[0], c[2], c[5], c[7], c[8]];
  }));
const invRest = (invTable.split("\n").filter((l) => !/^\|/.test(l)).join("\n") + "\n\n### Current integrations" + inv.split("### Current integrations")[1])
  .replace(/^## 4\. .*$/m, "## Application notes and integrations")
  .replace("Data classifications above are", "Data classifications in the application spreadsheet are");
const docs = [
  { name: "claims-target-state-and-decisions.md", type: "text/markdown",
    text: ["# Claims Management: target state and decisions (working document)", sec.preamble.replace(/^# .*\n/, ""), sec["1"], sec["2"], sec["3"], sec["5"], sec["8"]].join("\n\n---\n\n") + "\n" },
  { name: "Claims integrations, data and NFRs (Confluence export).html", type: "text/html",
    text: "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>Claims Management: integrations, data, AI and NFRs</title></head><body><div id=\"main-content\" class=\"wiki-content\">\n" +
      mdToHtml([invRest, sec["6"], sec["9"], sec["7"]].join("\n\n")) + "\n</div></body></html>\n" },
  { name: "claims-applications.csv", type: "text/csv", text: csvRows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n" },
];

const sample = {
  title: "Claims Management (fictional Harbor Point Insurance)",
  fields,
  files: [],
  docs,
  // What the product owner answers about applications not in the CMDB (auto-answer only; never in the form).
  ownerFacts: fs.readFileSync(path.join(dir, "claims-cmdb-answers.md"), "utf8").trim(),
  // Load sample data also loads the sample AppInfo (samples/workspace/AppInfo.xlsx), as an architect would.
  appinfo: { name: "AppInfo.xlsx", base64: fs.readFileSync(path.join(__dirname, "..", "samples/workspace/AppInfo.xlsx")).toString("base64") },
  // Optional earlier version of the spec, for testing update mode ("Use sample baseline").
  baseline: fs.existsSync(path.join(dir, "baseline-spec-v1.0.md"))
    ? { name: "baseline-spec-v1.0.md", text: fs.readFileSync(path.join(dir, "baseline-spec-v1.0.md"), "utf8"),
        fields: { version: "2.0" } }   // form values that change when the sample baseline is used
    : null,
};
// The same sample as an intake file, for testing "Fill the form from a Markdown file".
const root = path.join(__dirname, "..");
const SECTIONS = [
  ["Product name", "domainName"], ["Domain", "parentL4"], ["Scope boundary", "scope"],
  ["Business drivers", "drivers"], ["Stakeholders", "stakeholders"], ["Additional conventions", "frameworks"],
];
const intakeMd = ["# Product Architecture Context: " + fields.domainName + " (fictional sample)", ""]
  .concat(...SECTIONS.map(([h, k]) => ["## " + h, "", fields[k], ""]))
  .concat(["## Document control", "", "- Version: " + fields.version, "- Author: " + fields.author,
    "- Status: " + fields.status, "- Reviewers: " + fields.reviewers, "",
    "## Source material and product knowledge", "", fields.sources, ""])
  .join("\n");
fs.writeFileSync(path.join(dir, "claims-intake.md"), intakeMd);
console.log("Wrote samples/claims-management/claims-intake.md");

// The blank intake template, offered for download on the page.
const template = fs.readFileSync(path.join(root, "templates", "product-intake-template.md"), "utf8");
fs.writeFileSync(path.join(root, "js", "intake-template.js"),
  "// GENERATED from templates/product-intake-template.md by scripts/build-sample.js. Do not edit by hand.\n" +
  "window.L3_INTAKE_TEMPLATE = " + JSON.stringify(template) + ";\n");
console.log("Wrote js/intake-template.js");

const out = path.join(dir, "sample.js");
fs.writeFileSync(
  out,
  "// GENERATED from form-values.md and " + sourceName + " by scripts/build-sample.js. Do not edit by hand.\n" +
    "window.L3_SAMPLE = " + JSON.stringify(sample, null, 2) + ";\n"
);
console.log("Wrote " + path.relative(path.join(__dirname, ".."), out) + " with fields: " + Object.keys(fields).join(", ") + "; sample documents: " + docs.map((d) => d.name).join(", "));
