// @vitest-environment jsdom
import { BlockNoteEditor } from "@blocknote/core";
import { describe, expect, it } from "vitest";
import { sanitizeHtml } from "../../api/src/lib/html.js";
import { editorOptions, toBlocks, toHtml } from "@/lib/post-html";

/** Opens stored HTML in the editor and saves it, as the API stores it. */
const resave = (html: string) => sanitizeHtml(toHtml(BlockNoteEditor.create({ ...editorOptions, initialContent: toBlocks(html) })));

const link = (href: string, text: string) => `<a href="${href}" rel="noopener">${text}</a>`;

/** Each is stored exactly as the editor saves it. */
const POSTS = {
  headings: "<h2>Two</h2><h3>Three</h3><h4>Four</h4>",
  marks: "<p>a <strong>b</strong> <em>c</em> <u>d</u> <s>e</s> <code>f &#x3C; g</code><br>next line</p>",
  "nested lists": "<ul><li><p>a</p><ul><li><p>b</p><ol><li><p>c</p></li></ol></li></ul></li><li><p>d</p></li></ul><p>Then</p><ol start=\"3\"><li><p>x</p></li><li><p>y</p></li></ol>",
  links: `<p>${link("https://a.co/?b=1&#x26;c=2", "one")} ${link("/#contact", "two")} <strong>${link("mailto:a@b.co", "three")}</strong></p>`,
  quote: "<blockquote>One <strong>bold</strong><br>Two</blockquote>",
  code: "<pre><code>if (a &#x3C; b) {\n\n  return;\n}</code></pre>",
  table: `<table><tbody><tr><th colspan="1" rowspan="1"><p>Plan</p></th><th colspan="1" rowspan="1"><p>Price</p></th></tr><tr><td colspan="1" rowspan="1"><p><strong>Basic</strong></p></td><td colspan="1" rowspan="1"><p>${link("https://a.co", "$5")}</p></td></tr></tbody></table>`,
  images: '<img src="https://a.co/x.png" alt="A cat &#x26; a dog"><figure><img src="/y.png" alt="Alt" width="300"><figcaption>A "caption"</figcaption></figure><img src="/z.png" alt="">',
  divider: "<p>a</p><hr><p>b</p>",
};

describe("post HTML", () => {
  it.each(Object.entries(POSTS))("survives the editor and the sanitizer: %s", (_name, html) => {
    expect(resave(html)).toBe(html);
  });

  it("keeps everything in a post loaded from Markdown", () => {
    const loaded = '<p><img src="/x.png" alt="Alt"></p>\n<ul>\n<li>a <del>b</del><ul>\n<li>c</li>\n</ul>\n</li>\n</ul>\n<table>\n<thead>\n<tr>\n<th>A</th>\n</tr>\n</thead>\n<tbody><tr>\n<td>1</td>\n</tr>\n</tbody></table>\n<blockquote><p>q</p></blockquote>\n';
    const saved = resave(sanitizeHtml(loaded));
    expect(saved).toBe(
      '<img src="/x.png" alt="Alt"><ul><li><p>a <s>b</s></p><ul><li><p>c</p></li></ul></li></ul><table><tbody><tr><th colspan="1" rowspan="1"><p>A</p></th></tr><tr><td colspan="1" rowspan="1"><p>1</p></td></tr></tbody></table><blockquote>q</blockquote>',
    );
    expect(resave(saved)).toBe(saved);
  });

  it("tidies what the editor leaves behind", () => {
    const editor = BlockNoteEditor.create({
      ...editorOptions,
      initialContent: [
        { type: "paragraph", content: [{ type: "link", href: "https:///#contact", content: "a" }] },
        { type: "paragraph" },
        { type: "heading" },
        { type: "image" },
        { type: "image", props: { url: "https://a.co/x.png", name: "x.png" } },
      ],
    });
    expect(sanitizeHtml(toHtml(editor))).toBe(`<p>${link("/#contact", "a")}</p><h2></h2><img src="https://a.co/x.png" alt="">`);
  });
});
