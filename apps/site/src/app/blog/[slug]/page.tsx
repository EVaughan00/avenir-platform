import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { content } from "@/content";
import { getPost, listPosts, postDate, postHtml } from "@/lib/blog";
import { brand } from "@/lib/brand";
import { shareImage, siteUrl } from "@/lib/env";
import { jsonLdHtml, postJsonLd } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

/** Posts published by the time of the build; later ones render on their first visit. */
export async function generateStaticParams() {
  return (await listPosts()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost((await params).slug);
  if (!post) return {};
  const { metaTitle: title, metaDescription: description } = post;
  const url = `${siteUrl}/blog/${post.slug}`;
  const images = [post.coverImageUrl ?? shareImage];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: brand.name,
      type: "article",
      locale: "en_US",
      images,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      authors: [post.authorName],
      tags: post.tags,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function PostPage({ params }: Props) {
  const post = await getPost((await params).slug);
  if (!post) notFound();
  const { blog, cta } = content;
  return (
    <article className="wrap max-w-3xl py-12 md:py-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(postJsonLd(post)) }} />
      <Link href="/blog" className="text-sm font-medium text-muted transition hover:text-ink">
        ← {blog.title}
      </Link>
      <h1 className="mt-6 text-[clamp(2rem,5vw,3rem)] font-bold leading-[1.1]">{post.title}</h1>
      <p className="mt-5 text-sm text-muted">
        {post.authorName && `${post.authorName} · `}
        <time dateTime={post.publishedAt}>{postDate(post.publishedAt)}</time>
      </p>
      {post.coverImageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- covers can be on any host, which next/image does not allow
        <img src={post.coverImageUrl} alt="" className="mt-8 w-full rounded-2xl ring-1 ring-line" />
      )}
      {/* The API sanitizes the HTML. */}
      <div className="post-body mt-10" dangerouslySetInnerHTML={{ __html: postHtml(post.contentHtml) }} />
      {post.tags.length > 0 && (
        <ul className="mt-12 flex flex-wrap gap-2" aria-label={blog.tagsLabel}>
          {post.tags.map((t) => (
            <li key={t} className="rounded-full bg-surface px-3 py-1 text-sm font-medium text-muted ring-1 ring-line">
              {t}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-12 border-t border-line pt-8">
        <Link href="/#contact" className="btn btn-primary">
          {cta}
        </Link>
      </div>
    </article>
  );
}
