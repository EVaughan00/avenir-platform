"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { EditedBody } from "@/components/post-body";
import { Badge, Button, Field, Loading, Notice } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { brand } from "@/lib/brand";
import { siteUrl } from "@/lib/env";
import type { AdminBlogPost } from "@/lib/types";
import { useUnsavedWarning } from "@/lib/unsaved";

const PostBody = dynamic(() => import("@/components/post-body"), { ssr: false, loading: Loading });

type Form = Record<"title" | "slug" | "excerpt" | "coverImageUrl" | "tags" | "authorName" | "metaTitle" | "metaDescription", string>;

const toForm = (post: AdminBlogPost | null): Form => ({
  title: post?.title ?? "",
  slug: post?.slug ?? "",
  excerpt: post?.excerpt ?? "",
  coverImageUrl: post?.coverImageUrl ?? "",
  tags: post?.tags.join(", ") ?? "",
  authorName: post?.authorName ?? brand.name,
  metaTitle: post?.metaTitle ?? "",
  metaDescription: post?.metaDescription ?? "",
});

/** The form as the API takes it. A new post's blank slug is left out, so the API makes one from the title. */
const toRequest = (form: Form) => ({
  ...form,
  slug: form.slug || undefined,
  coverImageUrl: form.coverImageUrl || null,
  tags: form.tags
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean),
  metaTitle: form.metaTitle || null,
  metaDescription: form.metaDescription || null,
});

/** Writes a new post (`post` null) or edits one. */
export function PostEditor({ post: initial }: { post: AdminBlogPost | null }) {
  const router = useRouter();
  const [post, setPost] = useState(initial);
  const [form, setForm] = useState(() => toForm(initial));
  // Set while the body has unsaved edits; the rich-text editor holds the body itself.
  const [body, setBody] = useState<EditedBody>();
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const saved = toForm(post);
  const dirty = body !== undefined || (Object.keys(form) as (keyof Form)[]).some((k) => form[k] !== saved[k]);
  const published = post?.status === "published";
  useUnsavedWarning(dirty);

  /** The post with every edit saved. */
  async function save(): Promise<AdminBlogPost> {
    if (post && !dirty) return post;
    const next = await (post
      ? api<AdminBlogPost>(`/v1/admin/blog/${post.id}`, { method: "PATCH", body: { ...toRequest(form), contentHtml: body?.html(), updatedAt: post.updatedAt } })
      : api<AdminBlogPost>("/v1/admin/blog", { method: "POST", body: { ...toRequest(form), contentHtml: body?.html() ?? "" } }));
    setPost(next);
    setForm(toForm(next));
    // The body can be edited while it saves; anything typed since is still unsaved.
    setBody((current) => (current === body ? undefined : current));
    // The new post's own address, so a reload opens it. The editor stays mounted.
    if (!post) window.history.replaceState(null, "", `/admin/blog/${next.id}`);
    return next;
  }

  const setStatus = async (action: "publish" | "unpublish", { id, updatedAt }: AdminBlogPost) =>
    setPost(await api<AdminBlogPost>(`/v1/admin/blog/${id}/${action}`, { method: "POST", body: { updatedAt } }));

  async function run(name: string, action: () => Promise<string | void>) {
    setBusy(name);
    setResult(null);
    try {
      const text = await action();
      if (text) setResult({ ok: true, text });
    } catch (err) {
      setResult({ ok: false, text: errorText(err) });
    } finally {
      setBusy(null);
    }
  }

  const onSave = () =>
    run("save", async () => {
      await save();
      return published ? "Saved. The live post updates within a minute or two." : "Draft saved.";
    });

  function onPublish() {
    if (!formRef.current!.reportValidity()) return;
    void run("publish", async () => {
      await setStatus("publish", await save());
      return "Published. The post appears on the site within a minute or two.";
    });
  }

  // Unsaved edits stay in the editor.
  const onUnpublish = () =>
    run("unpublish", async () => {
      await setStatus("unpublish", post!);
      return "Unpublished. The post leaves the site within a minute or two.";
    });

  function onDelete() {
    if (!confirm(`Delete “${post!.title}”? This can't be undone.`)) return;
    void run("delete", async () => {
      await api(`/v1/admin/blog/${post!.id}`, { method: "DELETE" });
      router.push("/admin/blog");
    });
  }

  // The rich-text editor has forms of its own, so it can't sit inside this one; the fields name it instead.
  const field = (name: keyof Form) => ({
    form: "post-form",
    name,
    className: "field",
    value: form[name],
    disabled: busy !== null,
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [name]: e.target.value })),
  });

  return (
    <div className="mx-auto max-w-3xl">
      <form
        id="post-form"
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          void onSave();
        }}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href="/admin/blog" className="text-sm text-muted hover:text-ink">
          ← Blog
        </Link>
        {post && <Badge tone={published ? "primary" : "neutral"}>{post.status}</Badge>}
        {published && siteUrl && (
          <a href={`${siteUrl}/blog/${post.slug}`} target="_blank" rel="noopener" className="text-sm text-primary underline underline-offset-2">
            View live post
          </a>
        )}
        {dirty && <span className="text-sm text-muted">Unsaved changes</span>}
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          {post && (
            <Button variant="ghost" className="text-danger!" onClick={onDelete} busy={busy === "delete"} disabled={busy !== null}>
              Delete
            </Button>
          )}
          {published && (
            <Button variant="secondary" onClick={onUnpublish} busy={busy === "unpublish"} disabled={busy !== null}>
              Unpublish
            </Button>
          )}
          <Button type="submit" form="post-form" variant={published ? "primary" : "secondary"} busy={busy === "save"} disabled={busy !== null || !dirty}>
            {published ? "Save changes" : "Save draft"}
          </Button>
          {!published && (
            <Button onClick={onPublish} busy={busy === "publish"} disabled={busy !== null}>
              Publish
            </Button>
          )}
        </div>
      </div>
      {result && (
        <div className="mt-4">
          <Notice tone={result.ok ? "success" : "error"}>{result.text}</Notice>
        </div>
      )}

      <h1 className="sr-only">{post ? "Edit post" : "New post"}</h1>
      <textarea
        {...field("title")}
        className="mt-8 field-sizing-content w-full resize-none bg-transparent text-3xl leading-tight font-bold tracking-tight outline-none placeholder:text-muted sm:px-12 sm:text-4xl/tight"
        rows={1}
        placeholder="Title"
        aria-label="Title"
        required
        maxLength={200}
        // A title is one line, however it wraps.
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
      />
      <div className="mt-4">
        <PostBody initialHtml={initial?.contentHtml ?? ""} onChange={setBody} />
      </div>

      {/* An invalid field can't show its message while the section is closed. */}
      <details className="card mt-10 px-5 py-4" onInvalidCapture={(e) => (e.currentTarget.open = true)}>
        <summary className="cursor-pointer font-medium">Post settings</summary>
        <div className="mt-5 grid gap-5 pb-1 sm:grid-cols-2">
          <Field label="Slug" hint={post ? "The post's address on the site. Changing it breaks existing links." : "The post's address on the site. Leave blank to make one from the title."}>
            <input {...field("slug")} required={post !== null} maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Lowercase letters, numbers and single hyphens" />
          </Field>
          <Field label="Author">
            <input {...field("authorName")} required maxLength={120} />
          </Field>
          <Field label="Excerpt" hint="A sentence or two for the blog's list of posts.">
            <textarea {...field("excerpt")} rows={3} maxLength={500} />
          </Field>
          <Field label="Tags" hint="Separate with commas.">
            <input {...field("tags")} />
          </Field>
          <Field label="Cover image URL" hint="A full https:// address.">
            <input {...field("coverImageUrl")} type="url" pattern="https?://.+" title="A full https:// address" maxLength={2048} />
          </Field>
          <Field label="SEO title" hint="Leave blank to use the title.">
            <input {...field("metaTitle")} maxLength={200} />
          </Field>
          <Field label="SEO description" hint="Leave blank to use the excerpt.">
            <textarea {...field("metaDescription")} rows={3} maxLength={500} />
          </Field>
        </div>
      </details>
    </div>
  );
}
