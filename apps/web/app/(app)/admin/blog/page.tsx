"use client";

import Link from "next/link";
import { Badge, Empty, LinkButton, Loading, Notice, PageHeader } from "@/components/ui";
import { errorText, useQuery } from "@/lib/api";
import { shortDate, time } from "@/lib/format";
import { useTimezone } from "@/lib/session";
import type { AdminBlogPostSummary } from "@/lib/types";

export default function BlogPage() {
  const timeZone = useTimezone();
  const { data, error } = useQuery<{ posts: AdminBlogPostSummary[] }>("/v1/admin/blog");

  return (
    <div>
      <PageHeader title="Blog" subtitle="Posts on your website, last edited first." action={<LinkButton href="/admin/blog/new">New post</LinkButton>} />
      {error ? (
        <Notice>{errorText(error)}</Notice>
      ) : !data ? (
        <Loading />
      ) : data.posts.length === 0 ? (
        <Empty>No posts yet.</Empty>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {data.posts.map((p) => (
            <li key={p.id}>
              <Link href={`/admin/blog/${encodeURIComponent(p.id)}`} className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3.5 hover:bg-tint focus-visible:-outline-offset-2">
                <span className="min-w-60 flex-1 font-medium">{p.title}</span>
                <span className="text-sm text-muted tnum">
                  Edited {shortDate(p.updatedAt, timeZone)}, {time(p.updatedAt, timeZone)}
                </span>
                <span className="w-20 text-right">
                  <Badge tone={p.status === "published" ? "primary" : "neutral"}>{p.status}</Badge>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
