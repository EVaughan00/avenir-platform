"use client";

import { en } from "@blocknote/core/locales";
import { BlockNoteView } from "@blocknote/mantine";
import {
  DragHandleMenu,
  FormattingToolbar,
  FormattingToolbarController,
  getFormattingToolbarItems,
  RemoveBlockItem,
  SideMenu,
  SideMenuController,
  useCreateBlockNote,
} from "@blocknote/react";
import { siteUrl } from "@/lib/env";
import { editorOptions, toBlocks, toHtml } from "@/lib/post-html";
import "@blocknote/mantine/style.css";
import "./post-body.css";

/** An image's name is its alt text, so the button that edits it says so. */
const altText = { image: "Describe the image (alt text)" };
const { file_rename } = en.formatting_toolbar;
const dictionary = {
  ...en,
  formatting_toolbar: {
    ...en.formatting_toolbar,
    file_rename: { tooltip: { ...file_rename.tooltip, ...altText }, input_placeholder: { ...file_rename.input_placeholder, ...altText } },
  },
};

/** Buttons that do nothing a post keeps: alignment, and a file's download and preview. */
const HIDDEN = /^(textAlign|fileDownload|filePreview)/;
const Toolbar = () => <FormattingToolbar>{getFormattingToolbarItems().filter((item) => !HIDDEN.test(String(item.key)))}</FormattingToolbar>;

/** The block menu without its colors. */
const BlockMenu = () => (
  <DragHandleMenu>
    <RemoveBlockItem>Delete</RemoveBlockItem>
  </DragHandleMenu>
);
const BlockSideMenu = () => <SideMenu dragHandleMenu={BlockMenu} />;

/** An edited body, turned into HTML only when it is saved. */
export type EditedBody = { html: () => string };

/** The rich-text editor for a post's body. `initialHtml` is read once. */
export default function PostBody({ initialHtml, onChange }: { initialHtml: string; onChange: (body: EditedBody) => void }) {
  const editor = useCreateBlockNote({
    ...editorOptions,
    dictionary,
    domAttributes: { editor: { "aria-label": "Post body" } },
    initialContent: toBlocks(initialHtml),
    // A root-relative image is a path on the marketing site.
    resolveFileUrl: async (url) => (/^\/(?!\/)/.test(url) ? siteUrl + url : url),
  });
  return (
    <BlockNoteView className="post-body" editor={editor} theme="light" formattingToolbar={false} sideMenu={false} onChange={() => onChange({ html: () => toHtml(editor) })}>
      <FormattingToolbarController formattingToolbar={Toolbar} />
      <SideMenuController sideMenu={BlockSideMenu} />
    </BlockNoteView>
  );
}
