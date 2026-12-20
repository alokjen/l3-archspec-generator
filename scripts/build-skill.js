#!/usr/bin/env node
// Builds the two skills from their parts, and skill/skill.js for the page.
//   skill/shared/   parts both skills use (core rules, standards, hierarchy, updating, tone)
//   skill/product/  the product architecture specification's own parts
//   skill/domain/   the domain architecture specification's own parts
//   skill/vars.json wording that differs between the two in shared parts ({{NAME}})
// Each type's SKILL.src.md lists its parts with "@include <path>".
// Output: skill/dist/<skill name>/SKILL.md (one self-contained skill each) and skill/skill.js.
// Usage: node scripts/build-skill.js   (run after changing any part)
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const skillDir = path.join(root, "skill");
const vars = JSON.parse(fs.readFileSync(path.join(skillDir, "vars.json"), "utf8"));
const NAMES = { product: "product-architecture-spec", domain: "domain-architecture-spec" };

function expand(file, seen) {
  const text = fs.readFileSync(path.join(skillDir, file), "utf8");
  return text.replace(/^@include (\S+)\s*$/gm, (m, inc) => {
    if (seen.includes(inc)) throw new Error("Include loop: " + inc);
    return expand(inc, seen.concat(inc)).replace(/\n+$/, "") + "\n";
  });
}

const built = {};
for (const type of Object.keys(NAMES)) {
  let md = expand(type + "/SKILL.src.md", []);
  md = md.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => {
    if (!(k in vars[type])) throw new Error("Missing " + k + " for " + type);
    return vars[type][k];
  });
  md = md.replace(/\n{3,}/g, "\n\n");
  const left = md.match(/\{\{|@include/);
  if (left) throw new Error("Unresolved marker in " + type);
  const out = path.join(skillDir, "dist", NAMES[type], "SKILL.md");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, md);
  built[type] = md;
  console.log("Wrote " + path.relative(root, out) + " (" + md.length + " chars)");
}

const js =
  "// GENERATED from skill/ parts by scripts/build-skill.js. Do not edit by hand.\n" +
  "window.SPEC_SKILLS = " + JSON.stringify(built) + ";\n" +
  "window.L3_SKILL = window.SPEC_SKILLS.product;\n";
fs.writeFileSync(path.join(skillDir, "skill.js"), js);
console.log("Wrote skill/skill.js");
