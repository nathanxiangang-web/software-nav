import Link from "next/link";
import { Star } from "lucide-react";
import { DownloadButton } from "@/components/DownloadButton";
import { IconBadge } from "@/components/IconBadge";
import type { PublicSoftware } from "@/lib/types";

export function SoftwareCard({ item, compact }: { item: PublicSoftware; compact?: boolean }) {
  return (
    <article className="group flex min-h-[136px] flex-col justify-between rounded-[8px] border border-line bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-100 hover:shadow-soft">
      <div className="flex gap-3">
        <IconBadge label={item.icon} color={item.iconColor} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link href={`/software/${item.slug}`} className="truncate text-[15px] font-semibold text-ink group-hover:text-brand-700">
              {item.name}
            </Link>
            <span className="inline-flex items-center gap-0.5 text-xs text-amber-500">
              <Star className="h-3.5 w-3.5 fill-current" />
              {item.rating}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 min-h-[40px] text-xs leading-5 text-muted">{item.shortDesc}</p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <Link
          href={`/category/${item.category.slug}`}
          className="max-w-[110px] truncate rounded-[6px] bg-slate-100 px-2 py-1 text-xs text-slate-600"
        >
          {item.category.name}
        </Link>
        <div className="flex items-center gap-2">
          {!compact && (
            <Link
              href={`/software/${item.slug}`}
              className="rounded-[6px] border border-line px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-brand-100 hover:text-brand-700"
            >
              详情
            </Link>
          )}
          <DownloadButton href={`/download/${item.slug}`} compact label="下载" />
        </div>
      </div>
    </article>
  );
}

