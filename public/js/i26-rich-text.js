// Shared by the composer, preview, and public news cards.
export function sanitizeConnectorHtml(html = "") {
  const template = document.createElement("template");
  template.innerHTML = String(html);
  const allowed = new Set(["A", "B", "BR", "EM", "I", "LI", "OL", "P", "DIV", "STRONG", "U", "S", "UL", "H3", "H4", "BLOCKQUOTE", "CODE"]);
  const discard = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH", "TEMPLATE"]);
  function clean(parent) {
    for (let node of Array.from(parent.childNodes)) {
      if (node.nodeType === 3) continue;
      if (node.nodeType !== 1 || discard.has(node.tagName)) { node.remove(); continue; }
      clean(node);
      // Office/Google Docs and browser editing commands often use inline styles.
      const style = node.style;
      const marks = [];
      if (style.fontWeight === "bold" || Number(style.fontWeight) >= 600) marks.push("strong");
      if (style.fontStyle === "italic") marks.push("em");
      if (/underline/.test(style.textDecoration)) marks.push("u");
      if (/line-through/.test(style.textDecoration)) marks.push("s");
      const align = ["left", "center", "right", "justify"].includes(style.textAlign) ? style.textAlign : "";
      const href = node.getAttribute("href");
      const start = node.tagName === "OL" ? node.getAttribute("start") : null;
      for (const attr of Array.from(node.attributes)) node.removeAttribute(attr.name);
      if (/^H[1-6]$/.test(node.tagName) && !allowed.has(node.tagName)) {
        const heading = document.createElement("h3");
        heading.append(...node.childNodes); node.replaceWith(heading); node = heading;
      }
      for (const mark of marks) {
        const wrapper = document.createElement(mark);
        wrapper.append(...node.childNodes); node.append(wrapper);
      }
      if (!allowed.has(node.tagName)) { node.replaceWith(...node.childNodes); continue; }
      if (align && /^(P|DIV|H3|H4|BLOCKQUOTE|LI)$/.test(node.tagName)) node.style.textAlign = align;
      if (start && /^-?\d+$/.test(start)) node.setAttribute("start", start);
      if (node.tagName === "A") {
        let url;
        try { url = new URL(href || "", window.location.origin); } catch {}
        if (!href || !url || !["https:", "http:", "mailto:", "tel:"].includes(url.protocol)) {
          node.replaceWith(...node.childNodes); continue;
        }
        node.setAttribute("href", url.href);
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      }
    }
  }
  clean(template.content);
  return template.innerHTML.trim();
}
