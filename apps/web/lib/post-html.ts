import { BlockNoteEditor, BlockNoteSchema, createHeadingBlockSpec, defaultBlockSpecs, defaultStyleSpecs, filenameFromURL } from "@blocknote/core";

const { paragraph, bulletListItem, numberedListItem, quote, codeBlock, table, image, divider } = defaultBlockSpecs;
const { bold, italic, underline, strike, code } = defaultStyleSpecs;

/** What a post can contain. The API's sanitizer (`apps/api/src/lib/html.ts`) keeps exactly this. */
export const schema = BlockNoteSchema.create({
  blockSpecs: {
    paragraph,
    // The post's title is the page's h1.
    heading: createHeadingBlockSpec({ levels: [2, 3, 4], defaultLevel: 2, allowToggleHeadings: false }),
    bulletListItem,
    numberedListItem,
    quote,
    codeBlock,
    table,
    image,
    divider,
  },
  styleSpecs: { bold, italic, underline, strike, code },
});

type PostBlock = typeof schema.Block;
type Editor = BlockNoteEditor<typeof schema.blockSchema, typeof schema.inlineContentSchema, typeof schema.styleSchema>;

export const editorOptions = { schema, tables: { headers: true } };

/** The editor's blocks for a post's HTML; undefined for an empty post. */
export const toBlocks = (html: string) => (html ? BlockNoteEditor.create(editorOptions).tryParseHTMLToBlocks(html) : undefined);

/** Leaves out images with no address yet, and the file name an image gets as its alt text until someone writes one. */
const finished = (blocks: PostBlock[]): PostBlock[] =>
  blocks.flatMap((block) => {
    const children = finished(block.children);
    if (block.type !== "image") return { ...block, children };
    const { url, name } = block.props;
    return url ? { ...block, children, props: { ...block.props, name: name === filenameFromURL(url) ? "" : name } } : [];
  });

/** The post as HTML. */
export const toHtml = (editor: Editor) =>
  editor
    .blocksToHTMLLossy(finished(editor.document))
    // An empty block holds U+FFFC, which a page would show as a box. Blank lines are left out.
    .replace(/<p[^>]*>\uFFFC<\/p>|\uFFFC/g, "")
    // The link box puts "https://" before a path on the site, such as "/#contact".
    .replaceAll('href="https:///', 'href="/');
