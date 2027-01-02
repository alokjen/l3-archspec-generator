/* A small Word-like editor for the reply box (Your answers / Requested changes).
 * Numbering, bullets, indent and outdent, bold and italic, from a toolbar or the keyboard: "- " or "1. " at the start
 * of a line starts a list, Tab and Shift+Tab indent and outdent. A list pasted from Word or a web page keeps its
 * structure; anything else is pasted as plain text. What is typed is sent to Claude as Markdown.
 *
 * window.SPEC_RICH.attach(el, toolbar) makes the contenteditable element `el` behave like a textarea for the rest of
 * the page: `el.value` reads the Markdown and setting it shows that Markdown formatted (empty clears it), and
 * `el.placeholder` sets the hint shown while it's empty.
 */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TAGS = ["p", "br", "ul", "ol", "li", "strong", "b", "em", "i", "div"];

  function htmlToMd(root) {
    const inner = (node, d) => Array.from(node.childNodes).map((c) => part(c, d)).join("");
    function part(c, d) {
      if (c.nodeType === 3) return c.nodeValue.replace(/\u00a0/g, " ").replace(/\u200b/g, "");
      if (c.nodeType !== 1) return "";
      const t = c.tagName;
      if (t === "BR") return "\n";
      if (t === "UL" || t === "OL") return "\n" + list(c, d) + "\n";
      if (t === "B" || t === "STRONG") { const x = inner(c, d); return x.trim() ? "**" + x.trim() + "**" : x; }
      if (t === "I" || t === "EM") { const x = inner(c, d); return x.trim() ? "*" + x.trim() + "*" : x; }
      if (t === "DIV" || t === "P") return "\n" + inner(c, d) + "\n";
      return inner(c, d);
    }
    function list(el, d) {
      let n = 0;
      return Array.from(el.children).map((li) => {
        if (li.tagName === "UL" || li.tagName === "OL") return list(li, d + 1);   // a list nested straight in a list
        if (li.tagName !== "LI") return "";
        n++;
        let text = "", sub = "";
        li.childNodes.forEach((c) => { if (c.nodeType === 1 && (c.tagName === "UL" || c.tagName === "OL")) sub += list(c, d + 1) + "\n"; else text += part(c, d); });
        return "   ".repeat(d) + (el.tagName === "OL" ? n + ". " : "- ") + text.replace(/\s*\n\s*/g, " ").trim() + (sub ? "\n" + sub.replace(/\n+$/, "") : "");
      }).filter(Boolean).join("\n");
    }
    return inner(root, 0).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  function mdToHtml(md) {
    if (!md) return "";
    if (window.marked && window.DOMPurify) return window.DOMPurify.sanitize(window.marked.parse(md), { ALLOWED_TAGS: TAGS, ALLOWED_ATTR: [] });
    return esc(md).replace(/\n/g, "<br>");
  }

  const TAGS_FOR_PASTE = TAGS;
  // Paste. In VS Code, paste runs as the browser's own paste command, and Chromium refuses an editing command run
  // inside another one, so insertText / insertHTML do nothing there: then the pasted content is put in directly.
  function insertAtCaret(el, html, text) {
    const sel = window.getSelection();
    let r = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    if (!r || !el.contains(r.commonAncestorContainer)) { r = document.createRange(); r.selectNodeContents(el); r.collapse(false); }
    r.deleteContents();
    const frag = document.createDocumentFragment();
    if (html != null) { const t = document.createElement("template"); t.innerHTML = html; frag.appendChild(t.content); }
    else String(text || "").replace(/\r\n?/g, "\n").split("\n").forEach((line, i) => { if (i) frag.appendChild(document.createElement("br")); if (line) frag.appendChild(document.createTextNode(line)); });
    const last = frag.lastChild;
    r.insertNode(frag);
    if (last && sel) { const a = document.createRange(); a.setStartAfter(last); a.collapse(true); sel.removeAllRanges(); sel.addRange(a); }
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function pasteInto(el, e, keep, clean) {
    const cd = e.clipboardData, html = cd ? cd.getData("text/html") : "";
    let text = cd ? cd.getData("text/plain") : "";
    if (html && keep.test(html) && window.DOMPurify) {
      e.preventDefault();
      const h = clean(window.DOMPurify.sanitize(html, { ALLOWED_TAGS: TAGS_FOR_PASTE, ALLOWED_ATTR: [] }));
      if (!document.execCommand("insertHTML", false, h)) insertAtCaret(el, h, null);
      return;
    }
    if (!text && html) { const d = document.createElement("div"); d.innerHTML = window.DOMPurify ? window.DOMPurify.sanitize(html) : ""; text = d.innerText || d.textContent || ""; }   // rich text only
    if (!text) return;   // nothing readable (a picture, RTF only): leave it to the browser
    e.preventDefault();
    if (!document.execCommand("insertText", false, text)) insertAtCaret(el, null, text);
  }
  function attach(el, toolbar) {
    // Remember where the caret was, so a toolbar button acts there even if the click moved the focus.
    let lastRange = null;
    document.addEventListener("selectionchange", () => {
      const s = window.getSelection();
      if (s && s.rangeCount && el.contains(s.getRangeAt(0).startContainer)) lastRange = s.getRangeAt(0).cloneRange();
    });
    const exec = (cmd) => {
      if (document.activeElement !== el) {
        el.focus();
        if (lastRange) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(lastRange); }
      }
      // Chrome can move the caret to the start of the line when a list is made: mark where it is, put it back after.
      const sel = window.getSelection();
      let mark = null;
      if (/List$/.test(cmd) && sel.rangeCount && sel.getRangeAt(0).collapsed && el.contains(sel.getRangeAt(0).startContainer)) {
        mark = document.createElement("span"); mark.setAttribute("data-caret", "1"); mark.textContent = "\u200b";
        sel.getRangeAt(0).insertNode(mark);
        const r = document.createRange(); r.setStartAfter(mark); r.collapse(true); sel.removeAllRanges(); sel.addRange(r);
      }
      document.execCommand(cmd, false, null);
      const m = el.querySelector("[data-caret]");
      if (m) {
        const t = document.createTextNode(""); m.parentNode.replaceChild(t, m);
        const r = document.createRange(); r.setStart(t, 0); r.collapse(true); sel.removeAllRanges(); sel.addRange(r);
      }
    };
    if (toolbar) toolbar.querySelectorAll("button[data-cmd]").forEach((b) => {
      b.addEventListener("mousedown", (e) => e.preventDefault());   // keep the caret in the editor
      b.addEventListener("click", () => exec(b.dataset.cmd));
    });
    const inList = () => { const s = window.getSelection(); let n = s && s.anchorNode; while (n && n !== el) { if (n.nodeName === "LI") return true; n = n.parentNode; } return false; };
    el.addEventListener("keydown", (e) => {
      if (e.key === "Tab") { e.preventDefault(); if (inList()) exec(e.shiftKey ? "outdent" : "indent"); else if (!e.shiftKey) document.execCommand("insertText", false, "    "); }
    });
    // Word's autoformat: "- " or "* " starts bullets, "1. " or "1) " starts numbering, at the start of a line.
    el.addEventListener("keyup", (e) => {
      if (e.key !== " " || inList()) return;
      const s = window.getSelection(); if (!s || !s.rangeCount) return;
      const r = s.getRangeAt(0), node = r.startContainer;
      if (node.nodeType !== 3 || (node.previousSibling && node.previousSibling.nodeName !== "BR")) return;
      const m = node.nodeValue.slice(0, r.startOffset).replace(/\u00a0/g, " ").match(/^(?:([-*])|1[.)]) $/);
      if (!m) return;
      node.nodeValue = node.nodeValue.slice(r.startOffset);
      const rr = document.createRange(); rr.setStart(node, 0); rr.collapse(true); s.removeAllRanges(); s.addRange(rr);
      document.execCommand(m[1] ? "insertUnorderedList" : "insertOrderedList", false, null);
    });
    el.addEventListener("paste", (e) => pasteInto(el, e, /<(ul|ol)\b/i, (h) => h));
    // Behave like a textarea for the rest of the page.
    Object.defineProperty(el, "value", {
      configurable: true,
      get: () => htmlToMd(el),
      set: (v) => { el.innerHTML = mdToHtml(String(v == null ? "" : v)); },
    });
    Object.defineProperty(el, "placeholder", {
      configurable: true,
      get: () => el.dataset.placeholder || "",
      set: (v) => { el.dataset.placeholder = v; },
    });
    // An editor left with only an empty line or list shows its placeholder again.
    el.addEventListener("input", () => { if (!el.textContent.trim() && !el.querySelector("li")) el.innerHTML = ""; });
    return el;
  }

  window.SPEC_RICH = { attach, htmlToMd, mdToHtml };
})();
