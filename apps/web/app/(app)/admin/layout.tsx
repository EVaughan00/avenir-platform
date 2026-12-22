"use client";

import type { ReactNode } from "react";
import { Notice } from "@/components/ui";
import { useSession } from "@/lib/session";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { me } = useSession();
  if (me?.role !== "admin") return <Notice tone="info">This area is for studio staff.</Notice>;
  return children;
}
