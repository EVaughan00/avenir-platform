import { content } from "@/content";
import { apiUrl, basePath } from "@/lib/env";

/** Shapes from docs/api.md. */
export type PostSummary = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverImageUrl: string | null;
  authorName: string;
  tags: string[];
  publishedAt: string;
  updatedAt: string;
};

export type Post = PostSummary & { contentHtml: string; metaTitle: string; metaDescription: string };

/** How long pages reuse the API's answer, so publishing shows up within about a minute without a redeploy. */
const REVALIDATE_SECONDS = 30;

const get = (path: string) => fetch(apiUrl + path, { next: { revalidate: REVALIDATE_SECONDS }, signal: AbortSignal.timeout(10000) });

async function fetchPosts(): Promise<PostSummary[]> {
  const posts: PostSummary[] = [];
  let cursor: string | null = null;
  do {
    const res: Response = await get(`/v1/blog?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    if (!res.ok) throw new Error(`GET /v1/blog ${res.status}`);
    const page = (await res.json()) as { posts: PostSummary[]; nextCursor: string | null };
    posts.push(...page.posts);
    cursor = page.nextCursor;
  } while (cursor);
  return posts;
}

/**
 * Every published post, newest first. When the blog can't be read, a build (or `next dev`) goes on with no posts. On the
 * running site the error is thrown instead, so Next keeps serving each page as it last rendered and tries again.
 */
export async function listPosts(): Promise<PostSummary[]> {
  try {
    return await fetchPosts();
  } catch (err) {
    if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") throw err;
    console.warn("Blog posts are not available:", err);
    return [];
  }
}

/**
 * A published post, or null when there is none with this slug. The list decides: Next's fetch cache keeps a post's last
 * good answer when the API starts answering 404, so on its own the post's route would serve an unpublished post forever.
 */
export async function getPost(slug: string): Promise<Post | null> {
  if (!(await listPosts()).some((p) => p.slug === slug)) return null;
  const res = await get(`/v1/blog/${encodeURIComponent(slug)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET /v1/blog/${slug} ${res.status}`);
  return (await res.json()) as Post;
}

/** "December 19, 2026", in the business's time zone. */
export const postDate = (iso: string) => new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: content.blog.timeZone }).format(new Date(iso));

/**
 * A post's HTML, which the API has sanitized, fitted to this site: root-relative links and images get the base path,
 * and each table a box that scrolls sideways on a phone. Text has its "<" escaped, so the patterns only match tags.
 */
export function postHtml(html: string): string {
  return html
    .replace(/(<(?:a|img) [^>]*?(?:href|src)=")\/(?!\/)/g, `$1${basePath}/`)
    // Home is the base path without a trailing slash: "/platform#contact".
    .replaceAll(`href="${basePath}/#`, `href="${basePath || "/"}#`)
    .replaceAll("<table>", '<div class="table-scroll" role="region" aria-label="Table" tabindex="0"><table>')
    .replaceAll("</table>", "</table></div>");
}
