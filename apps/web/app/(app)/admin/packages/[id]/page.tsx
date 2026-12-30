"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { PackageEditor } from "@/components/package-editor";
import { Loading, Notice } from "@/components/ui";
import { errorText, useQuery } from "@/lib/api";
import type { AdminPackage, Service } from "@/lib/types";

/** `/admin/packages/new` or `/admin/packages/<id>`. */
export default function PackagePage() {
  // useParams returns the segment still URL-encoded.
  const id = decodeURIComponent(useParams<{ id: string }>().id);
  const { data, error, refetch } = useQuery<{ packages: AdminPackage[]; services: Service[] }>("/v1/admin/packages");
  const pkg = data?.packages.find((p) => p.id === id) ?? null;

  if (error) return <Notice>{errorText(error)}</Notice>;
  if (!data) return <Loading />;
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/admin/packages" className="text-sm text-muted hover:text-ink">
        ← Packages
      </Link>
      {id !== "new" && !pkg ? (
        <Notice>This package doesn&apos;t exist.</Notice>
      ) : (
        <PackageEditor key={pkg?.updatedAt ?? "new"} pkg={pkg} services={data.services} currency={data.packages.find((p) => p.price)?.price?.currency ?? "usd"} reload={refetch} />
      )}
    </div>
  );
}
