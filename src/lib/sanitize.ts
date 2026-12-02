import sanitizeHtml from "sanitize-html";

/**
 * Server-side allow-list for document HTML. Documents are shared between users,
 * so anything stored must be safe to render in someone else's browser.
 * The list mirrors exactly what the editor can produce; anything else
 * (scripts, event handlers, iframes, images, tables) is stripped.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p", "br", "h1", "h2", "h3", "strong", "em", "u", "s", "code", "pre",
    "blockquote", "ul", "ol", "li", "hr", "a",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
    ol: ["start"],
    p: ["style"],
    h1: ["style"],
    h2: ["style"],
    h3: ["style"],
  },
  allowedStyles: {
    "*": { "text-align": [/^(left|right|center|justify)$/] },
  },
  allowedSchemes: ["http", "https", "mailto"],
  transformTags: {
    h4: "h3",
    h5: "h3",
    h6: "h3",
    b: "strong",
    i: "em",
    strike: "s",
    del: "s",
    a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer nofollow" }),
  },
};

export function sanitizeDocumentHtml(html: string): string {
  return sanitizeHtml(html, OPTIONS).trim();
}

export const EMPTY_DOCUMENT_HTML = "<p></p>";
