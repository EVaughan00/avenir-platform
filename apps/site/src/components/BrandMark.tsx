import Image from "next/image";
import { brand } from "@/lib/brand";
import mark from "../../public/brand/avenir-mark.png";

/** The Avenir "A" mark and wordmark. The mark is pre-sized for 3x screens, so it skips the image optimizer. */
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <span className={`flex items-center gap-2.5 font-display text-lg font-bold tracking-[0.08em] uppercase ${className}`}>
      <Image src={mark} alt="" className="h-7 w-auto" unoptimized priority />
      {brand.name}
    </span>
  );
}
