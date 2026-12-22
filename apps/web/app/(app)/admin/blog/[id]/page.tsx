"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { PostEditor } from "@/components/post-editor";
import { Loading, Notice } from "@/components/ui";
import { errorText, useQuery } from "@/lib/api";
import type { AdminBlogPost } from "@/lib/types";

/** `/admin/blog/new` or `/admin/blog/<id>`. */
export default function PostPage() {
  // From the address when the page opens, not the route param: saving a new post changes the address under the open
  // editor, and the browser's back button returns to that address with the param still "new".
  const pathname = usePathname();
  const [id] = useState(() => pathname.split("/").pop());
  const isNew = id === "new";
  const { data, error } = useQuery<AdminBlogPost>(isNew ? null : `/v1/admin/blog/${id}`);

  if (error) return <Notice>{errorText(error)}</Notice>;
  if (!isNew && !data) return <Loading />;
  return <PostEditor post={data ?? null} />;
}
