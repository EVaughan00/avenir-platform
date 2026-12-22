import type { DocumentReference, Transaction } from "firebase-admin/firestore";
import { z } from "zod";
import { badRequest, conflict, notFound } from "./lib/errors.js";
import { db } from "./lib/firebase.js";
import { sanitizeHtml } from "./lib/html.js";
import type { AdminBlogPost, AdminBlogPostSummary, BlogPost, BlogPostSummary } from "./types.js";

/** `posts/{id}`: a blog post. Timestamps are UTC ISO strings. */
type PostDoc = Omit<AdminBlogPost, "id">;

const MAX_SLUG = 100;
/** Under Firestore's 1 MiB limit for a document, with room for the other fields. */
const MAX_HTML_BYTES = 900_000;

const fields = z.object({
  title: z.string().trim().min(1).max(200),
  slug: z
    .string()
    .max(MAX_SLUG)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens"),
  excerpt: z.string().trim().max(500),
  /** Sanitized here, so every write is, whoever sends it. */
  contentHtml: z
    .string()
    .max(500_000)
    .transform(sanitizeHtml)
    .refine((html) => Buffer.byteLength(html) <= MAX_HTML_BYTES, "The post is too long"),
  coverImageUrl: z.url({ protocol: /^https?$/, error: "Use a full http(s) URL" }).max(2048).nullable(),
  tags: z
    .array(z.string().trim().min(1).max(50))
    .max(20)
    .transform((tags) => [...new Set(tags)]),
  authorName: z.string().trim().min(1).max(120),
  /** SEO overrides; the public post falls back to the title and excerpt. */
  metaTitle: z.string().trim().max(200).nullable(),
  metaDescription: z.string().trim().max(500).nullable(),
});

/** The version a change is based on, so an editor left open does not overwrite or publish newer work. */
export const PostVersion = z.object({ updatedAt: z.string() });

/** An edit: any of the fields. */
export const PostChanges = fields.partial().extend(PostVersion.shape);

/** A new post. Without a slug, it gets one from its title. */
export const PostInput = fields.extend({
  slug: fields.shape.slug.optional(),
  excerpt: fields.shape.excerpt.default(""),
  coverImageUrl: fields.shape.coverImageUrl.default(null),
  tags: fields.shape.tags.default([]),
  metaTitle: fields.shape.metaTitle.default(null),
  metaDescription: fields.shape.metaDescription.default(null),
});
export type PostInput = z.infer<typeof PostInput>;

const SUMMARY_FIELDS = ["slug", "title", "excerpt", "coverImageUrl", "authorName", "tags", "publishedAt", "updatedAt", "status", "createdAt"] as const satisfies (keyof PostDoc)[];

const posts = () => db().collection("posts");
/**
 * `postSlugs/{slug}` names the post that uses the slug. Firestore cannot make a field unique, so a transaction that
 * takes a slug reads and writes this document, and two posts can never hold the same one.
 */
const slugRef = (slug: string) => db().collection("postSlugs").doc(slug);

/** The post's document. An id Firestore did not generate names nothing. */
function postRef(id: string): DocumentReference {
  if (!/^[A-Za-z0-9]{20}$/.test(id)) throw notFound("Post not found");
  return posts().doc(id);
}

async function read(tx: Transaction, ref: DocumentReference): Promise<PostDoc> {
  const post = (await tx.get(ref)).data() as PostDoc | undefined;
  if (!post) throw notFound("Post not found");
  return post;
}

async function readVersion(tx: Transaction, ref: DocumentReference, updatedAt: string): Promise<PostDoc> {
  const post = await read(tx, ref);
  if (post.updatedAt !== updatedAt) throw conflict("This post was changed somewhere else since you opened it. Reload to get the latest version.");
  return post;
}

const slugTaken = async (tx: Transaction, slug: string) => (await tx.get(slugRef(slug))).exists;

const slugify = (title: string) =>
  title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, MAX_SLUG - 5)
    .replace(/^-+|-+$/g, "") || "post";

/** The title's slug, suffixed `-2`, `-3` and so on until free. */
async function freeSlug(tx: Transaction, title: string): Promise<string> {
  const base = slugify(title);
  let slug = base;
  for (let n = 2; await slugTaken(tx, slug); n++) slug = `${base}-${n}`;
  return slug;
}

// --- public reads --------------------------------------------------------------

const toSummary = ({ id, slug, title, excerpt, coverImageUrl, authorName, tags, publishedAt, updatedAt }: AdminBlogPostSummary): BlogPostSummary => ({
  id,
  slug,
  title,
  excerpt,
  coverImageUrl,
  authorName,
  tags,
  publishedAt,
  updatedAt,
});

/** A published post's place in the list: newest first, the id settling ties. */
const position = (p: AdminBlogPostSummary) => `${p.publishedAt} ${p.id}`;

/**
 * Published posts, newest first, one page at a time. They are sorted here rather than in the query, which would need a
 * composite index; a business's blog is small.
 */
export async function publishedPosts({ limit, cursor }: { limit: number; cursor?: string | undefined }): Promise<{ posts: BlogPostSummary[]; nextCursor: string | null }> {
  const after = cursor === undefined ? null : Buffer.from(cursor, "base64url").toString();
  if (after !== null && !/^\d{4}-\d\d-\d\dT[\d:.]+Z \w+$/.test(after)) throw badRequest("Invalid cursor");
  const found = await posts().where("status", "==", "published").select(...SUMMARY_FIELDS).get();
  const rest = found.docs
    .map((d) => ({ id: d.id, ...d.data() }) as AdminBlogPostSummary)
    .filter((p) => after === null || position(p) < after)
    .sort((a, b) => (position(a) < position(b) ? 1 : -1));
  const page = rest.slice(0, limit);
  return { posts: page.map(toSummary), nextCursor: rest.length > limit ? Buffer.from(position(page.at(-1)!)).toString("base64url") : null };
}

/** One published post. A draft's slug is not found. */
export async function publishedPost(slug: string): Promise<BlogPost> {
  const [doc] = (await posts().where("slug", "==", slug).limit(1).get()).docs;
  const post = doc?.data() as PostDoc | undefined;
  if (!doc || post?.status !== "published") throw notFound("Post not found");
  return { ...toSummary({ id: doc.id, ...post }), contentHtml: post.contentHtml, metaTitle: post.metaTitle || post.title, metaDescription: post.metaDescription || post.excerpt };
}

// --- authoring -----------------------------------------------------------------

/** Every post, drafts included, last edited first. */
export async function adminPosts(): Promise<AdminBlogPostSummary[]> {
  const found = await posts().orderBy("updatedAt", "desc").select(...SUMMARY_FIELDS).get();
  return found.docs.map((d) => ({ id: d.id, ...d.data() }) as AdminBlogPostSummary);
}

export async function adminPost(id: string): Promise<AdminBlogPost> {
  const post = (await postRef(id).get()).data() as PostDoc | undefined;
  if (!post) throw notFound("Post not found");
  return { id, ...post };
}

/** A new draft. */
export async function createPost(input: PostInput): Promise<AdminBlogPost> {
  const ref = posts().doc();
  return db().runTransaction(async (tx) => {
    if (input.slug && (await slugTaken(tx, input.slug))) throw conflict("Another post uses this slug");
    const slug = input.slug ?? (await freeSlug(tx, input.title));
    const now = new Date().toISOString();
    const post: PostDoc = { ...input, slug, status: "draft", publishedAt: null, createdAt: now, updatedAt: now };
    tx.set(slugRef(slug), { postId: ref.id });
    tx.set(ref, post);
    return { id: ref.id, ...post };
  });
}

/** Edits any of the fields; the status stays as it is. */
export async function updatePost(id: string, { updatedAt, ...changes }: z.infer<typeof PostChanges>): Promise<AdminBlogPost> {
  const ref = postRef(id);
  return db().runTransaction(async (tx) => {
    const before = await readVersion(tx, ref, updatedAt);
    const slug = changes.slug ?? before.slug;
    if (slug !== before.slug) {
      if (await slugTaken(tx, slug)) throw conflict("Another post uses this slug");
      tx.delete(slugRef(before.slug));
      tx.set(slugRef(slug), { postId: id });
    }
    const post: PostDoc = { ...before, ...changes, slug, updatedAt: new Date().toISOString() };
    tx.set(ref, post);
    return { id, ...post };
  });
}

/** Publishes a post or returns it to draft. `publishedAt` is set on the first publish and kept. */
export async function setPostStatus(id: string, status: PostDoc["status"], updatedAt: string): Promise<AdminBlogPost> {
  const ref = postRef(id);
  return db().runTransaction(async (tx) => {
    const before = await readVersion(tx, ref, updatedAt);
    if (before.status === status) return { id, ...before };
    const now = new Date().toISOString();
    const post: PostDoc = { ...before, status, publishedAt: before.publishedAt ?? now, updatedAt: now };
    tx.set(ref, post);
    return { id, ...post };
  });
}

export async function deletePost(id: string): Promise<void> {
  const ref = postRef(id);
  await db().runTransaction(async (tx) => {
    const { slug } = await read(tx, ref);
    tx.delete(slugRef(slug));
    tx.delete(ref);
  });
}
