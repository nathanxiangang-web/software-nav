import Link from "next/link";
import {
  Archive,
  BriefcaseBusiness,
  Camera,
  ChevronRight,
  Code2,
  Download,
  FileText,
  Film,
  Globe,
  MonitorUp,
  PackageOpen,
  Search,
  ServerCog,
  Settings,
  ShieldCheck,
  Sparkles,
  Star
} from "lucide-react";
import { CategoryNav } from "@/components/CategoryNav";
import { IconBadge } from "@/components/IconBadge";
import { RankList } from "@/components/RankList";
import { SiteHeader } from "@/components/SiteHeader";
import { getHomeData } from "@/lib/catalog";
import type { Category, PublicSoftware } from "@/lib/types";

export const dynamic = "force-dynamic";

const hotWords = ["微信", "7-Zip", "Chrome", "Everything", "ToDesk", "WPS Office"];
const categoryIcons = {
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

function SearchHero({ items }: { items: PublicSoftware[] }) {
  return (
    <section className="overflow-hidden rounded-[8px] border border-emerald-100 bg-gradient-to-br from-emerald-50 via-white to-sky-50 shadow-sm">
      <div className="grid gap-7 p-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:p-9">
        <div className="flex min-w-0 flex-col justify-center">
          <h1 className="text-[30px] font-bold leading-tight tracking-normal text-ink sm:text-[34px]">
            电脑常用软件<span className="text-brand-700">一站导航</span>
          </h1>
          <p className="mt-4 max-w-2xl text-[15px] leading-7 text-slate-600">
            精选实用、安全、纯净的电脑软件，覆盖装机必备、办公、压缩、系统、开发等多种类型，让找软件更简单。
          </p>
          <form action="/search" className="mt-7 flex max-w-2xl overflow-hidden rounded-[8px] border border-brand-200 bg-white shadow-sm focus-within:border-brand-500">
            <input name="q" className="min-w-0 flex-1 px-5 py-4 text-sm outline-none" placeholder="搜索软件、分类或标签" />
            <button type="submit" className="flex w-16 items-center justify-center bg-brand-600 text-white hover:bg-brand-700" aria-label="搜索">
              <Search className="h-6 w-6" />
            </button>
          </form>
          <div className="mt-5 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-700">热门搜索：</span>
            {hotWords.map((word) => (
              <Link key={word} href={`/search?q=${encodeURIComponent(word)}`} className="rounded-[6px] border border-line bg-white px-3 py-1.5 text-slate-600 shadow-sm hover:border-brand-200 hover:text-brand-700">
                {word}
              </Link>
            ))}
          </div>
        </div>

        <div>
          <h2 className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-ink">
            <Sparkles className="h-4 w-4 fill-brand-600 text-brand-600" />
            今日推荐
          </h2>
          <div className="grid grid-cols-3 gap-3">
            {items.slice(0, 6).map((item) => (
              <Link key={item.slug} href={`/software/${item.slug}`} className="rounded-[8px] border border-white bg-white/95 p-3 text-center shadow-sm transition hover:-translate-y-0.5 hover:bg-white hover:shadow-md">
                <IconBadge label={item.icon} color={item.iconColor} className="mx-auto h-12 w-12 text-base" />
                <span className="mt-2 block truncate text-xs font-semibold text-ink">{item.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function SoftwarePortalCard({ item }: { item: PublicSoftware }) {
  return (
    <article className="group rounded-[8px] border border-line bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-100 hover:shadow-soft">
      <div className="flex items-start gap-3">
        <IconBadge label={item.icon} color={item.iconColor} className="h-12 w-12 text-base" />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <Link href={`/software/${item.slug}`} className="truncate text-base font-bold text-ink group-hover:text-brand-700">
              {item.name}
            </Link>
            <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-xs text-amber-500">
              <Star className="h-3.5 w-3.5 fill-current" />
              {item.rating.toFixed(1)}
            </span>
          </div>
          <p className="mt-2 line-clamp-2 min-h-[40px] text-xs leading-5 text-muted">{item.shortDesc}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <Link href={`/category/${item.category.slug}`} className="max-w-[110px] truncate rounded-[5px] bg-sky-50 px-2 py-1 text-xs text-sky-700 hover:bg-sky-100">
          {item.category.name}
        </Link>
        <Link href={`/download/${item.slug}`} className="inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-emerald-50 px-3 text-xs font-semibold text-brand-700 hover:bg-brand-600 hover:text-white">
          <Download className="h-4 w-4" />
          下载
        </Link>
      </div>
    </article>
  );
}

function FeaturedPanel({ items }: { items: PublicSoftware[] }) {
  return (
    <section className="overflow-hidden rounded-[8px] border border-line bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="inline-flex items-center gap-2 font-semibold text-ink">
          <Sparkles className="h-4 w-4 fill-amber-400 text-amber-400" />
          特色推荐
        </h2>
        <Link href="/search?q=推荐" className="inline-flex items-center gap-1 text-xs text-muted hover:text-brand-700">
          更多 <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="grid gap-0 divide-y divide-line">
        {items.slice(0, 2).map((item) => (
          <Link key={item.slug} href={`/software/${item.slug}`} className="flex items-center gap-3 px-5 py-4 hover:bg-slate-50">
            <IconBadge label={item.icon} color={item.iconColor} className="h-10 w-10 text-sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-ink">{item.name}</span>
              <span className="block truncate text-xs text-muted">{item.shortDesc}</span>
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </Link>
        ))}
      </div>
    </section>
  );
}

function RequestCard() {
  return (
    <section className="overflow-hidden rounded-[8px] border border-emerald-100 bg-gradient-to-br from-emerald-100 via-emerald-50 to-sky-50 p-6 shadow-sm">
      <div className="grid grid-cols-[1fr_112px] gap-4">
        <div>
          <h2 className="text-xl font-bold text-brand-800">找不到想要的软件？</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">提交软件需求，我们尽快为你收录！</p>
          <Link href="/search?q=%E8%BD%AF%E4%BB%B6%E9%9C%80%E6%B1%82" className="mt-5 inline-flex rounded-[6px] bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
            提交需求
          </Link>
        </div>
        <div className="flex items-end justify-center text-brand-600">
          <PackageOpen className="h-24 w-24" />
        </div>
      </div>
    </section>
  );
}

function MoreCategories({ categories }: { categories: Category[] }) {
  return (
    <section className="rounded-[8px] border border-line bg-white p-4 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold text-ink">更多分类</h2>
        <Link href="/category/must-have" className="inline-flex items-center gap-1 text-xs text-muted hover:text-brand-700">
          更多 <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5 xl:grid-cols-9">
        {categories.filter((category) => category.slug !== "must-have").slice(0, 9).map((category) => {
          const Icon = categoryIcons[category.icon as keyof typeof categoryIcons] ?? Sparkles;
          return (
            <Link key={category.slug} href={`/category/${category.slug}`} className="flex h-16 flex-col items-center justify-center gap-2 rounded-[8px] border border-line bg-white text-xs font-medium text-slate-700 hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700">
              <Icon className="h-5 w-5 text-brand-600" />
              <span className="max-w-full truncate px-2">{category.name}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export default async function HomePage() {
  const { categories, recommended, hot } = await getHomeData();
  const primary = recommended.slice(0, 12);

  return (
    <>
      <SiteHeader categories={categories} />
      <main className="mx-auto max-w-[1536px] px-6 py-6">
        <section className="grid items-start gap-5 xl:grid-cols-[230px_minmax(0,1fr)_356px]">
          <CategoryNav categories={categories} />

          <div className="grid gap-5">
            <SearchHero items={primary} />

            <section className="rounded-[8px] border border-line bg-white p-4 shadow-sm">
              <div className="mb-4 flex items-center justify-between px-1">
                <h2 className="inline-flex items-center gap-2 text-lg font-semibold text-ink">
                  <Sparkles className="h-5 w-5 fill-brand-600 text-brand-600" />
                  装机必备
                </h2>
                <Link href="/category/must-have" className="inline-flex items-center gap-1 text-xs text-muted hover:text-brand-700">
                  更多 <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {primary.map((item) => (
                  <SoftwarePortalCard key={item.slug} item={item} />
                ))}
              </div>
            </section>

            <MoreCategories categories={categories} />
          </div>

          <aside className="grid gap-5 xl:sticky xl:top-24">
            <RankList items={hot} />
            <FeaturedPanel items={recommended} />
            <RequestCard />
          </aside>
        </section>
      </main>
      <footer className="border-t border-line py-5 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-[1536px] flex-wrap items-center justify-center gap-6 px-6">
          <Link href="/search?q=%E5%85%B3%E4%BA%8E" className="hover:text-brand-700">关于本站</Link>
          <Link href="/search?q=%E4%BD%BF%E7%94%A8%E6%9D%A1%E6%AC%BE" className="hover:text-brand-700">使用条款</Link>
          <Link href="/search?q=%E9%9A%90%E7%A7%81" className="hover:text-brand-700">隐私政策</Link>
          <span>© 2026 软件导航 · 官方/网盘入口统一维护</span>
        </div>
      </footer>
    </>
  );
}
