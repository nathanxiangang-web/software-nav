import Link from "next/link";
import {
  Archive,
  BriefcaseBusiness,
  Camera,
  Code2,
  Download,
  FileText,
  Film,
  Globe,
  MonitorUp,
  ServerCog,
  Settings,
  ShieldCheck,
  Sparkles
} from "lucide-react";
import type { Category } from "@/lib/types";

const icons = {
  Archive,
  BriefcaseBusiness,
  Camera,
  Code2,
  Download,
  FileText,
  Film,
  Globe,
  MonitorUp,
  ServerCog,
  Settings,
  ShieldCheck,
  Sparkles
};

export function CategoryNav({ categories }: { categories: Category[] }) {
  return (
    <aside className="overflow-hidden rounded-[8px] border border-line bg-white shadow-sm lg:sticky lg:top-24">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="text-base font-semibold text-ink">软件分类</h2>
        <Link href="/category/must-have" className="text-xs text-muted hover:text-brand-700">
          更多
        </Link>
      </div>
      <nav className="grid gap-1 p-3">
        {categories.map((category, index) => {
          const Icon = icons[category.icon as keyof typeof icons] ?? Sparkles;
          const active = index === 0;
          return (
            <Link
              key={category.slug}
              href={`/category/${category.slug}`}
              className={[
                "flex h-11 items-center gap-3 rounded-[6px] border-l-4 px-3 text-sm transition",
                active
                  ? "border-brand-600 bg-brand-50 font-semibold text-brand-700"
                  : "border-transparent text-slate-700 hover:bg-brand-50 hover:text-brand-700"
              ].join(" ")}
            >
              <Icon className="h-4 w-4 shrink-0 text-brand-600" />
              <span className="truncate">{category.name}</span>
            </Link>
          );
        })}
      </nav>
      <div className="m-3 rounded-[8px] bg-gradient-to-br from-emerald-50 to-sky-50 p-4 text-sm text-brand-800">
        <div className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="h-5 w-5" />
          安全 · 纯净 · 可靠
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-600">所有软件均来自官方或可信来源</p>
        <Link href="/search?q=%E5%AE%89%E5%85%A8" className="mt-3 inline-block text-xs font-semibold text-brand-700">
          了解更多 &gt;
        </Link>
      </div>
    </aside>
  );
}
