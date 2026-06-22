import Link from "next/link";
import { ChevronRight, Flame, Star } from "lucide-react";
import { IconBadge } from "@/components/IconBadge";
import type { PublicSoftware } from "@/lib/types";

export function RankList({ items }: { items: PublicSoftware[] }) {
  return (
    <aside className="overflow-hidden rounded-[8px] border border-line bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="inline-flex items-center gap-2 font-semibold text-ink">
          <Flame className="h-4 w-4 fill-orange-500 text-orange-500" />
          热门排行
        </h2>
        <Link href="/search?q=热门" className="inline-flex items-center gap-1 text-xs text-muted hover:text-brand-700">
          更多 <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <ol className="divide-y divide-line">
        {items.slice(0, 10).map((item, index) => (
          <li key={item.slug}>
            <Link href={`/software/${item.slug}`} className="flex h-[54px] items-center gap-3 px-5 hover:bg-slate-50">
              <span className={index < 3 ? "w-5 text-center text-sm font-bold text-orange-600" : "w-5 text-center text-sm font-semibold text-amber-700"}>{index + 1}</span>
              <IconBadge label={item.icon} color={item.iconColor} className="h-8 w-8 text-xs" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{item.name}</span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {item.rating.toFixed(1)}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </aside>
  );
}
