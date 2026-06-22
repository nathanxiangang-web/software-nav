import Link from "next/link";
import { ChevronDown, DownloadCloud, Search, ShieldCheck } from "lucide-react";
import type { Category } from "@/lib/types";

const preferredNav = ["must-have", "browser", "office", "archive", "system-tools", "ops", "developer"];

export function SiteHeader({ categories }: { categories: Category[] }) {
  const ordered = [
    ...preferredNav
      .map((slug) => categories.find((category) => category.slug === slug))
      .filter((category): category is Category => Boolean(category)),
    ...categories.filter((category) => !preferredNav.includes(category.slug))
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/95 shadow-sm backdrop-blur">
      <div className="mx-auto flex h-[72px] max-w-[1536px] items-center gap-5 px-6">
        <Link href="/" className="flex shrink-0 items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-[8px] bg-brand-600 text-white shadow-sm">
            <DownloadCloud className="h-6 w-6" />
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block text-xl font-bold text-ink">软件导航</span>
            <span className="block text-xs text-muted">电脑常用软件一站导航</span>
          </span>
        </Link>

        <nav className="hidden min-w-0 flex-1 items-center justify-center gap-1 text-sm text-slate-700 lg:flex">
          <Link className="rounded-[6px] px-3 py-6 font-semibold text-brand-700 shadow-[inset_0_-3px_0_#12a85d]" href="/">
            首页
          </Link>
          {ordered.slice(0, 7).map((category) => (
            <Link key={category.slug} className="rounded-[6px] px-3 py-2.5 font-medium hover:bg-slate-100 hover:text-brand-700" href={`/category/${category.slug}`}>
              {category.name}
            </Link>
          ))}
          <Link className="inline-flex items-center gap-1 rounded-[6px] px-3 py-2.5 font-medium hover:bg-slate-100 hover:text-brand-700" href="/category/must-have">
            更多 <ChevronDown className="h-3.5 w-3.5" />
          </Link>
        </nav>

        <form action="/search" className="ml-auto hidden w-[310px] shrink-0 items-center xl:flex">
          <div className="flex w-full overflow-hidden rounded-[7px] border border-line bg-white shadow-sm focus-within:border-brand-500">
            <input name="q" placeholder="搜索软件、分类或标签" className="min-w-0 flex-1 px-4 text-sm outline-none" />
            <button type="submit" className="flex h-10 w-12 items-center justify-center bg-brand-600 text-white hover:bg-brand-700" aria-label="搜索">
              <Search className="h-5 w-5" />
            </button>
          </div>
        </form>

        <span className="hidden shrink-0 items-center gap-2 text-xs font-medium leading-5 text-slate-600 2xl:inline-flex">
          <ShieldCheck className="h-5 w-5 text-brand-600" />
          <span>
            官方/网盘入口统一维护
            <span className="block text-slate-500">安全 · 纯净 · 可靠</span>
          </span>
        </span>
      </div>
    </header>
  );
}
