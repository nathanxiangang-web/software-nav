import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SoftwareCard } from "@/components/SoftwareCard";
import { getCategories, getSoftwareByCategory } from "@/lib/catalog";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getSoftwareByCategory(slug);
  if (!data) {
    return {};
  }

  return {
    title: `${data.category.name} 常用软件推荐`,
    description: data.category.description
  };
}

export default async function CategoryPage({ params }: PageProps) {
  const { slug } = await params;
  const [categories, data] = await Promise.all([getCategories(), getSoftwareByCategory(slug)]);

  if (!data) {
    notFound();
  }

  return (
    <>
      <SiteHeader categories={categories} />
      <main className="mx-auto max-w-7xl px-4 py-5">
        <div className="mb-4 rounded-[8px] border border-line bg-white p-5 shadow-sm">
          <div className="text-xs text-muted">
            <Link href="/" className="hover:text-brand-700">
              首页
            </Link>
            <span className="mx-2">/</span>
            <span>{data.category.name}</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold">{data.category.name}</h1>
          <p className="mt-2 text-sm text-muted">{data.category.description}</p>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-[8px] border border-line bg-white p-3 shadow-sm">
          {["默认排序", "推荐优先", "最新更新", "下载最多", "名称排序"].map((item, index) => (
            <button key={item} className={index === 0 ? "rounded-[6px] bg-brand-600 px-3 py-1.5 text-sm font-medium text-white" : "rounded-[6px] px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"}>
              {item}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.items.map((item) => (
            <SoftwareCard key={item.slug} item={item} />
          ))}
        </div>
      </main>
    </>
  );
}

