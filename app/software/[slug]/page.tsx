import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Info, Tags } from "lucide-react";
import { DownloadButton } from "@/components/DownloadButton";
import { IconBadge } from "@/components/IconBadge";
import { SiteHeader } from "@/components/SiteHeader";
import { getCategories, getSoftwareBySlug } from "@/lib/catalog";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const item = await getSoftwareBySlug(slug);
  if (!item) {
    return {};
  }

  return {
    title: `${item.name} 下载 / 软件介绍`,
    description: item.shortDesc,
    keywords: [item.name, item.category.name, ...item.tags]
  };
}

export default async function SoftwarePage({ params }: PageProps) {
  const { slug } = await params;
  const [categories, item] = await Promise.all([getCategories(), getSoftwareBySlug(slug)]);

  if (!item) {
    notFound();
  }

  return (
    <>
      <SiteHeader categories={categories} />
      <main className="mx-auto max-w-5xl px-4 py-5">
        <section className="rounded-[8px] border border-line bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <IconBadge label={item.icon} color={item.iconColor} className="h-16 w-16 text-xl" />
            <div className="min-w-0 flex-1">
              <div className="text-xs text-muted">
                <Link href="/" className="hover:text-brand-700">
                  首页
                </Link>
                <span className="mx-2">/</span>
                <Link href={`/category/${item.category.slug}`} className="hover:text-brand-700">
                  {item.category.name}
                </Link>
              </div>
              <h1 className="mt-2 text-2xl font-bold">{item.name}</h1>
              <p className="mt-2 text-sm leading-6 text-muted">{item.shortDesc}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {item.downloadLinks?.map((link) => (
                  <DownloadButton key={link.id} href={link.href} command={link.command} label={link.label} />
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="mt-4 grid gap-4 lg:grid-cols-[1fr_280px]">
          <div className="rounded-[8px] border border-line bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
              <Info className="h-5 w-5 text-brand-600" />
              软件信息
            </h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <InfoRow label="软件名称" value={item.name} />
              <InfoRow label="软件分类" value={item.category.name} />
              <InfoRow label="适用系统" value={item.system} />
              <InfoRow label="软件性质" value={item.license} />
              <InfoRow label="推荐指数" value={`${item.rating} / 5`} />
              <InfoRow label="更新时间" value={item.updatedAt} />
            </dl>

            <div className="mt-6">
              <h3 className="font-semibold">主要作用</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{item.shortDesc}</p>
            </div>

            {item.notice && (
              <div className="mt-6 rounded-[8px] border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                <strong>注意事项：</strong>
                {item.notice}
              </div>
            )}
          </div>

          <aside className="grid gap-4">
            <div className="rounded-[8px] border border-line bg-white p-4 shadow-sm">
              <h2 className="mb-3 flex items-center gap-2 font-semibold">
                <Tags className="h-4 w-4 text-brand-600" />
                软件标签
              </h2>
              <div className="flex flex-wrap gap-2">
                {item.tags.map((tag) => (
                  <Link key={tag} href={`/search?q=${encodeURIComponent(tag)}`} className="rounded-[6px] bg-slate-100 px-2.5 py-1 text-xs text-slate-600 hover:bg-brand-50 hover:text-brand-700">
                    {tag}
                  </Link>
                ))}
              </div>
            </div>

            <div className="rounded-[8px] border border-line bg-white p-4 shadow-sm">
              <h2 className="mb-3 flex items-center gap-2 font-semibold">
                <CalendarDays className="h-4 w-4 text-brand-600" />
                替代软件
              </h2>
              <div className="grid gap-2">
                {item.alternatives?.length ? (
                  item.alternatives.map((alternative) => (
                    <Link key={alternative.slug} href={`/software/${alternative.slug}`} className="flex items-center gap-2 rounded-[6px] p-2 hover:bg-slate-50">
                      <IconBadge label={alternative.icon} color={alternative.iconColor} className="h-8 w-8 text-xs" />
                      <span className="text-sm font-medium">{alternative.name}</span>
                    </Link>
                  ))
                ) : (
                  <p className="text-sm text-muted">暂无替代软件。</p>
                )}
              </div>
            </div>
          </aside>
        </section>
      </main>
    </>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[8px] bg-slate-50 p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 font-medium text-ink">{value}</dd>
    </div>
  );
}

