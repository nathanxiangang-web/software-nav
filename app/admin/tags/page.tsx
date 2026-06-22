import { AdminShell } from "@/components/AdminShell";
import { getPublishedSoftware } from "@/lib/catalog";

export default async function AdminTagsPage() {
  const software = await getPublishedSoftware();
  const tags = [...new Set(software.flatMap((item) => item.tags))].sort();

  return (
    <AdminShell>
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-bold">标签管理</h1>
        <p className="mt-1 text-sm text-muted">维护标签名称和 slug，供搜索和筛选使用。</p>
      </div>
      <div className="rounded-[8px] border border-line bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <span key={tag} className="rounded-[6px] bg-slate-100 px-3 py-1.5 text-sm text-slate-700">
              {tag}
            </span>
          ))}
        </div>
      </div>
    </div>
    </AdminShell>
  );
}
