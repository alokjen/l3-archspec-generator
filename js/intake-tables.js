// tables in the intake templates.
//
// The templates give each Source material topic a table with the columns its phase needs, and an example above
// each table, marked "_Example (removed before generation):_". This file:
//   - removes the examples, and the template's blank rows and tables, before anything reaches the model
//     (stripExamples, stripEmpty), and
//   - checks how complete the tables are before generation starts (readiness), so the architect can fill gaps
//     first. It reads the tables only: no model call.
(function () {
  "use strict";
  const MARK = /^\s*_?\*?Example \(removed before generation\):\*?_?\s*$/i;
  const KEEP_COMMENT = /Built from your documents|End of built material|Changes since the existing specification/;

  const isTable = (l) => /^\s*\|/.test(l);
  const isList = (l) => /^\s*([-*+]|\d+[.)])\s/.test(l) || /^\s*[-*+]\s*$/.test(l);

  // Removes each example marker and the block after it (one table or one list, after any blank lines).
  function stripExamples(md) {
    const lines = String(md || "").replace(/\r\n?/g, "\n").split("\n"), out = [];
    for (let i = 0; i < lines.length; i++) {
      if (!MARK.test(lines[i])) { out.push(lines[i]); continue; }
      let j = i + 1;
      while (j < lines.length && !lines[j].trim()) j++;
      const kind = j < lines.length ? (isTable(lines[j]) ? isTable : isList(lines[j]) ? isList : null) : null;
      if (kind) while (j < lines.length && kind(lines[j])) j++;
      while (j < lines.length && !lines[j].trim()) j++;
      i = j - 1;
    }
    return out.join("\n");
  }

  const cells = (l) => l.trim().replace(/^\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim());
  const isSep = (l) => /^\s*\|?\s*:?-{2,}/.test(l) && cells(l).every((c) => /^:?-+:?$/.test(c) || c === "");
  // Rows the template fills in for you (a driver number, a role, a Domain context topic) with nothing else in them.
  const LABEL = /^(d\d+|product owner|business sponsor|main consumers|domain owner|purpose|customers and channels|neighbouring domains|external parties|who approves principles and platforms)$/i;
  const blankRow = (c) => c.every((x) => !x.replace(/[*_`]/g, "").trim()) || (LABEL.test(c[0].replace(/[*_`]/g, "").trim()) && c.slice(1).every((x) => !x.trim()));

  // Removes the template's comments, blank rows, tables with no rows left, empty bullets and labels with nothing under them.
  function stripEmpty(md) {
    let text = String(md || "").replace(/<!--[\s\S]*?-->/g, (c) => (KEEP_COMMENT.test(c) ? c : ""));
    const lines = text.split("\n"), out = [];
    for (let i = 0; i < lines.length; i++) {
      if (isTable(lines[i]) && i + 1 < lines.length && isSep(lines[i + 1])) {
        const head = lines[i], sep = lines[i + 1], rows = [];
        let j = i + 2;
        while (j < lines.length && isTable(lines[j])) { if (!blankRow(cells(lines[j]))) rows.push(lines[j]); j++; }
        if (rows.length) out.push(head, sep, ...rows);
        i = j - 1; continue;
      }
      if (/^\s*[-*+]\s*$/.test(lines[i])) continue;                                   // an empty bullet
      if (/^\s*[-*+]\s*target-state horizon:\s*$/i.test(lines[i])) continue;
      out.push(lines[i]);
    }
    // A label line ("**Out of scope**", "Your principles:") with nothing under it before the next label or heading.
    const label = (l) => /^\s*\*\*[^*]{1,60}\*\*(\s*\([^)]*\))?\s*:?\s*$/.test(l) || /^\s*Your [a-z ]+:\s*$/i.test(l);
    const res = [];
    for (let i = 0; i < out.length; i++) {
      if (label(out[i])) {
        let j = i + 1;
        while (j < out.length && !out[j].trim()) j++;
        if (j >= out.length || label(out[j]) || /^#{1,6}\s/.test(out[j])) continue;
      }
      if (/^\s*Your [a-z ]+:\s*$/i.test(out[i])) continue;                           // the label itself isn't needed
      res.push(out[i]);
    }
    // A heading with nothing under it before the next heading at its level or above (an unused template topic).
    const lvl = (l) => { const m = l.match(/^(#{1,6})\s/); return m ? m[1].length : 0; };
    const fin = [];
    for (let i = 0; i < res.length; i++) {
      const L = lvl(res[i]);
      if (L >= 2) {
        let j = i + 1;
        while (j < res.length && !res[j].trim()) j++;
        if (j >= res.length || (lvl(res[j]) && lvl(res[j]) <= L)) { i = j - 1; continue; }
      }
      fin.push(res[i]);
    }
    return fin.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  // ----- Readiness -----
  // Per topic heading: the columns a phase needs (blank → a question or an open item) and the allowed values.
  const CHANGE = ["Retained", "Enhanced", "New", "Consolidated", "Retired"];
  const TIME = ["Tolerate", "Invest", "Migrate", "Eliminate", "New"];
  const YESNO = ["YES", "NO"];
  const REG = ["Regulatory", "Non-regulatory"];
  const STATE = ["Current", "Target", "Both"];
  const CHECKS = {
    product: {
      "Product areas (PRAs)": { phase: 1, key: "PRA", need: ["Description", "Owner"] },
      "Target-state changes": { phase: 2, key: "PRA", need: ["Change type", "Rationale", "Driver"], values: { "Change type": CHANGE } },
      "Applications": { phase: 3, key: "Application", need: ["PRAs supported"] },
      "Integrations": { phase: 3, key: "From", need: ["To", "What flows", "Pattern", "State"], values: { State: STATE } },
      "Application dispositions": { phase: 4, key: "Application", need: ["Target PRAs", "Rationale"] },
      "Data entities and systems of record": { phase: 5, key: "Entity", need: ["Target system of record", "Published to ADS"], values: { "Published to ADS": YESNO } },
      "Reporting and analytics": { phase: 5, key: "Use case", need: ["Type", "Consumers", "ADS data product"], values: { Type: REG }, regulation: true },
      "AI use cases": { phase: 6, key: "Use case (what it does)", need: ["Host application", "AI platform", "Human oversight", "Data used", "Status"] },
      "NFR targets": { phase: 7, key: "Category", need: ["Requirement", "Measurable target", "Applies to (applications / PRAs)"] },
      "Roadmap and decisions already made": { phase: 4, key: "Wave", need: ["Dates", "What changes"] },
    },
    domain: {
      "Domain context": { phase: 1, key: "Topic", need: ["What you know"] },
      "Domain principles": { phase: 2, key: "Principle", need: ["Statement", "Rationale", "Implications for Products"] },
      "Products and their PRAs": { phase: 3, key: "Product", need: ["Purpose", "Product owner", "Main PRAs", "Status"], values: { Status: ["Current", "New", "Retiring"] } },
      "Domain capabilities": { phase: 3, key: "Capability", need: ["Description", "Products that use it", "Change type", "Rationale"], values: { "Change type": CHANGE } },
      "Shared platforms": { phase: 4, key: "Platform", need: ["Shared capability it provides", "Products that use it", "Owner", "Hosting", "TIME", "Rationale"], values: { TIME } },
      "Cross-product integrations": { phase: 5, key: "From", need: ["To", "What flows", "Pattern", "State"], values: { State: STATE } },
      "Data ownership and systems of record": { phase: 6, key: "Entity", need: ["System of record", "Owning Product", "Consuming Products", "Published to ADS"], values: { "Published to ADS": YESNO } },
      "Reporting and analytics": { phase: 6, key: "Use case", need: ["Type", "Consumers", "ADS data product"], values: { Type: REG }, regulation: true },
      "AI use cases": { phase: 7, key: "Use case (what it does)", need: ["Host application", "AI platform", "Human oversight", "Data used", "Status"] },
      "NFR standards": { phase: 8, key: "Category", need: ["Standard", "Measurable target", "Applies to"] },
    },
  };
  // GALA ID is not checked: a blank one means the use case isn't registered yet, and the specification says Not Registered.
  const norm = (s) => String(s || "").replace(/[*_`]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  // Attributes an application's App ID source (AppInfo) can supply, for a table that lists them as fromSource.
  // No Product table does now: application attributes and TIME aren't in the intake; Phases 3 and 4 take them
  // from Knowledge OS or AppInfo, or ask the architect.
  const ATTR = { "TIME": "time_disposition" };
  const plain = (s) => String(s || "").replace(/[*_`]/g, "").trim();

  // The tables under each "## " topic heading of the Source material.
  function topicTables(md) {
    const out = {};
    String(md || "").split(/(?=^## )/m).forEach((part) => {
      const h = part.match(/^##\s+(.+?)\s*$/m);
      if (!h) return;
      const lines = part.split("\n"), tables = [];
      for (let i = 0; i < lines.length; i++) {
        if (isTable(lines[i]) && i + 1 < lines.length && isSep(lines[i + 1])) {
          const head = cells(lines[i]).map(plain), rows = [];
          let j = i + 2;
          while (j < lines.length && isTable(lines[j])) { rows.push(cells(lines[j])); j++; }
          tables.push({ head, rows }); i = j - 1;
        }
      }
      out[norm(h[1])] = { tables, text: lines.slice(1).join("\n").trim() };
    });
    return out;
  }

  // What's still missing, per phase. sources: the Source material text; update: an existing spec is loaded (so an
  // empty topic is fine: the baseline has it). Returns [] when the Source material doesn't use the template's
  // headings (a pasted document can't be checked this way).
  // source(name): for an application with an official ID in AppInfo (the page's lookup), the attributes AppInfo
  // gives; those columns then aren't needed from the architect (blank ones still are).
  function readiness(type, sources, update, source) {
    const spec = CHECKS[type] || {}, topics = topicTables(stripEmpty(stripExamples(sources)));
    const known = Object.keys(spec).filter((t) => topics[norm(t)]);
    if (!known.length && !Object.keys(spec).some((t) => new RegExp("^##\\s+" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*$", "m").test(sources || ""))) return [];
    const items = [];
    Object.keys(spec).forEach((title) => {
      const c = spec[title], t = topics[norm(title)];
      const tbl = t && t.tables.find((x) => x.head.some((h) => norm(h) === norm(c.key)));
      if (!t || (!tbl && !t.text)) { if (!update) items.push({ phase: c.phase, topic: title, kind: "empty", msg: "Not filled in." }); return; }
      if (!tbl) return;   // written as prose: can't be checked column by column
      const col = (name) => tbl.head.findIndex((h) => norm(h) === norm(name));
      const missing = {}, bad = [];
      tbl.rows.forEach((r) => {
        const name = plain(r[col(c.key)]) || "(a row with no " + c.key.replace(/ \(.*\)$/, "") + ")";
        const given = c.fromSource && source ? source(plain(r[col(c.key)])) : null;
        c.need.forEach((n) => {
          const k = col(n);
          if (given && c.fromSource.includes(n) && given[ATTR[n]]) return;   // AppInfo has it
          if (k >= 0 && !plain(r[k])) (missing[n] = missing[n] || []).push(name);
        });
        if (c.regulation) { const ty = col("Type"), rg = col("Regulation or obligation"); if (ty >= 0 && rg >= 0 && /^regulatory$/i.test(plain(r[ty])) && !plain(r[rg])) (missing["Regulation or obligation"] = missing["Regulation or obligation"] || []).push(name); }
        Object.keys(c.values || {}).forEach((n) => {
          const k = col(n), v = k >= 0 ? plain(r[k]) : "";
          if (v && !c.values[n].some((ok) => norm(ok) === norm(v) || norm(v).startsWith(norm(ok) + " "))) bad.push(name + ": “" + v + "” isn't a " + n + " value (" + c.values[n].join(", ") + ")");
        });
      });
      const parts = Object.keys(missing).map((n) => n + " is blank for " + missing[n].join(", "));
      if (parts.length || bad.length) items.push({ phase: c.phase, topic: title, kind: "gaps", msg: parts.concat(bad).join(". ") + "." });
    });
    return items.sort((a, b) => a.phase - b.phase);
  }

  window.SPEC_INTAKE = { stripExamples, stripEmpty, readiness, topicTables, CHECKS };
})();
