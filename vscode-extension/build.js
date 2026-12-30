#!/usr/bin/env node
// Copies the generator page into media/web/ and the rendering libraries into media/vendor/,
// so the extension works with no internet access beyond GitHub Copilot.
// Usage (from vscode-extension/): npm install && npm run package
"use strict";
const fs = require("fs");
const path = require("path");

const ext = __dirname;
const root = path.join(ext, "..");
const web = path.join(ext, "media", "web");
const vendor = path.join(ext, "media", "vendor");

function copy(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

fs.rmSync(web, { recursive: true, force: true });
fs.rmSync(vendor, { recursive: true, force: true });

// The page (same files as the hosted version).
for (const rel of [
  "index.html",
  "css/styles.css",
  "js/app.js",
  "js/types.js",
  "skill/skill.js",
  "samples/claims-management/sample.js",
  "samples/policy-claims-domain/sample.js",
  "js/intake-template.js",
  "js/domain-intake-template.js",
  "js/doc-extract.js",
  "js/appinfo.js",
  "js/intake-tables.js",
  "js/rich-text.js",
  "js/sources.js",
  "js/workspace.js",
  "samples/workspace/sample-workspace.js",
]) copy(path.join(root, rel), path.join(web, rel));

// Bundled libraries (replace the public CDNs).
const libs = {
  "marked.min.js": "node_modules/marked/marked.min.js",
  "purify.min.js": "node_modules/dompurify/dist/purify.min.js",
  "mermaid.min.js": "node_modules/mermaid/dist/mermaid.min.js",
  "jszip.min.js": "node_modules/jszip/dist/jszip.min.js",
  "pdf.min.js": "node_modules/pdfjs-dist/build/pdf.min.js",
  "pdf.worker.min.js": "node_modules/pdfjs-dist/build/pdf.worker.min.js",
  "EMFJS.bundle.min.js": "node_modules/rtf.js/dist/EMFJS.bundle.min.js",
  "WMFJS.bundle.min.js": "node_modules/rtf.js/dist/WMFJS.bundle.min.js",
};
for (const [name, rel] of Object.entries(libs)) {
  const src = path.join(ext, rel);
  if (!fs.existsSync(src)) { console.error("Missing " + rel + ". Run npm install in vscode-extension/ first."); process.exit(1); }
  copy(src, path.join(vendor, name));
}
console.log("Copied page to media/web and libraries to media/vendor.");
