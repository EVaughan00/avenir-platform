import type { Metadata } from "next";
import Link from "next/link";
import { content } from "@/content";
import { listPosts, postDate } from "@/lib/blog";
import { brand } from "@/lib/brand";
import { shareImage, siteUrl } from "@/lib/env";

const { blog } = content;
const url = `${siteUrl}/blog`;

export const metadata: Metadata = {
  title: blog.title,
  description: blog.body,
  alternates: { canonical: url },
  openGraph: { title: blog.title, description: blog.body, url, siteName: brand.name, type: "website", locale: "en_US", images: [shareImage] },
  twitter: { card: "summary_large_image", title: blog.title, description: blog.body },
};

export default async function BlogPage() {
  const posts = await listPosts();
  return (
    <div className="wrap max-w-4xl py-16 md:py-24">
      <h1 className="heading">{blog.title}</h1>
      <p className="mt-4 text-lg leading-relaxed text-muted">{blog.body}</p>
      {posts.length === 0 ? (
        <p className="card mt-12 px-6 py-12 text-center text-muted">{blog.empty}</p>
      ) : (
        <ul className="mt-10 divide-y divide-line border-y border-line">
          {posts.map((p) => (
            <li key={p.id} className="group relative flex flex-col gap-5 py-8 sm:flex-row sm:items-start sm:gap-8">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">
                  <time dateTime={p.publishedAt}>{postDate(p.publishedAt)}</time>
                </p>
                <h2 className="mt-2 text-2xl font-bold leading-tight">
                  {/* The link covers the whole entry. */}
                  <Link href={`/blog/${p.slug}`} className="transition after:absolute after:inset-0 group-hover:text-primary">
                    {p.title}
                  </Link>
                </h2>
                {p.excerpt && <p className="mt-3 leading-relaxed text-muted">{p.excerpt}</p>}
              </div>
              {p.coverImageUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- covers can be on any host, which next/image does not allow
                <img src={p.coverImageUrl} alt="" loading="lazy" className="aspect-video w-full rounded-xl object-cover ring-1 ring-line max-sm:order-first sm:w-56" />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
