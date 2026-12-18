import sanitizeHtml from "sanitize-html";

export function renderMail(text: string, html?: string, signature?: string | null) {
  const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const content = html ? sanitizeHtml(html, {
    allowedTags: ["p", "br", "b", "strong", "i", "em", "s", "del", "strike", "a", "code", "pre", "blockquote", "ul", "ol", "li", "hr", "h1", "h2", "h3"],
    allowedAttributes: { a: ["href"] },
    allowedSchemes: ["https", "http", "mailto", "tel"],
    allowProtocolRelative: false,
  }) : escape(text);
  const footer = signature ? "\n\n--\n" + signature : "";
  return {
    text: text + footer,
    html: `<div style="font-family:system-ui,sans-serif;font-size:14px;line-height:1.5;white-space:pre-wrap">${content}${escape(footer)}</div>`,
  };
}
