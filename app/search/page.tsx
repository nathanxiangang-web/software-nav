import Link from "next/link";
import { Search } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SoftwareCard } from "@/components/SoftwareCard";
import { getCategories, searchSoftware } from "@/lib/catalog";

type PageProps = {
  searchParams: Promise<{ q?: string }>;
};

export default async function SearchPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const [categories, results] = await Promise.all([getCategories(), query ? searchSoftware(query) : Promise.resolve([])]);

  return (
    <>
      <SiteHeader categories={categories} />
      <main className="mx-auto max-w-7xl px-4 py-5">
        <section className="rounded-[8px] border border-line bg-white p-5 shadow-sm">
          <div className="text-xs text-muted">
            <Link href="/" className="hover:text-brand-700">
              首页
            </Link>
            <span className="mx-2">/</span>
            <span>搜索</span>
          </div>
          <h1 className="mt-3 flex items-center gap-2 text-2xl font-bold">
            <Search className="h-6 w-6 text-brand-600" />
            搜索结果
          </h1>
          <p className="mt-2 text-sm text-muted">{query ? `关键词：${query}，共找到 ${results.length} 个软件。` : "请输入软件名称、分类、标签或软件性质进行搜索。"}</p>
        </section>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {results.map((item) => (
            <SoftwareCard key={item.slug} item={item} />
          ))}
        </div>

        {query && results.length === 0 && (
          <div className="mt-4 rounded-[8px] border border-line bg-white p-8 text-center text-sm text-muted shadow-sm">
            暂时没有匹配的软件，可以换一个关键词试试。
          </div>
        )}
      </main>
    </>
  );
}

