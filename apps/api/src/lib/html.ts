import { fromHtml } from "hast-util-from-html";
import { sanitize, type Schema } from "hast-util-sanitize";
import { toHtml } from "hast-util-to-html";

/** What a post can contain: the blocks and marks of the web app's editor (`apps/web/lib/post-html.ts`), and nothing else. */
const schema: Schema = {
  tagNames: ["h1", "h2", "h3", "h4", "h5", "h6", "p", "br", "hr", "ul", "ol", "li", "a", "strong", "em", "u", "s", "del", "blockquote", "code", "pre", "table", "thead", "tbody", "tr", "th", "td", "img", "figure", "figcaption"],
  attributes: { a: ["href"], img: ["src", "alt", "width"], ol: ["start"], th: ["colSpan", "rowSpan"], td: ["colSpan", "rowSpan"] },
  protocols: { href: ["http", "https", "mailto"], src: ["http", "https"] },
  required: { a: { rel: "noopener" } },
  strip: ["script", "style"],
};

/** HTML that is safe to put on a page. Other tags leave their text behind; relative URLs pass. */
export const sanitizeHtml = (html: string): string => toHtml(sanitize(fromHtml(html, { fragment: true }), schema));
