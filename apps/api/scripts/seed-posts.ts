import { readdirSync, readFileSync } from "node:fs";
import { marked } from "marked";
import { parse } from "yaml";
import { adminPosts, createPost, PostInput } from "../src/posts.js";
import type { AdminBlogPost } from "../src/types.js";

/** `seed/blog/*.md`: YAML front matter (title, slug, excerpt, tags, author and so on), then the body in Markdown, which the blog stores as HTML. */
function readPosts() {
  const dir = new URL("../../../seed/blog/", import.meta.url);
  return readdirSync(dir)
    .filter((file) => file.endsWith(".md"))
    .sort()
    .map((file) => {
      const [, frontMatter, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(readFileSync(new URL(file, dir), "utf8")) ?? [];
      const meta = (parse(frontMatter ?? "") ?? {}) as Record<string, unknown>;
      const result = PostInput.required({ slug: true }).safeParse({
        title: meta.title,
        slug: meta.slug,
        excerpt: meta.excerpt,
        contentHtml: body && marked.parse(body, { async: false }),
        coverImageUrl: meta.cover_image_url,
        tags: meta.tags,
        authorName: meta.author_name,
        metaTitle: meta.meta_title,
        metaDescription: meta.meta_description,
      });
      if (!result.success) throw new Error(`seed/blog/${file}: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
      return result.data;
    });
}

/** Creates the seed posts the blog does not have yet, by slug, as drafts. Returns the new ones; a dry run creates none. */
export async function createSeedPosts({ dryRun = false } = {}): Promise<AdminBlogPost[]> {
  const seeds = readPosts();
  const existing = new Set((await adminPosts()).map((p) => p.slug));
  const created: AdminBlogPost[] = [];
  for (const post of seeds) {
    if (existing.has(post.slug)) {
      console.log(`skipped ${post.slug} (already exists)`);
      continue;
    }
    if (!dryRun) created.push(await createPost(post));
    console.log(`${dryRun ? "would create" : "created"} ${post.slug} (draft)`);
  }
  return created;
}
