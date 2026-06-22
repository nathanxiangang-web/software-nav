import { AdminShell } from "@/components/AdminShell";
import { getCategories } from "@/lib/catalog";

export default async function AdminCategoriesPage() {
  const categories = await getCategories();

  return (
    <AdminShell>
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-bold">分类管理</h1>
        <p className="mt-1 text-sm text-muted">维护分类名称、slug、图标、说明和显示顺序。</p>
      </div>
      <div className="overflow-hidden rounded-[8px] border border-line bg-white shadow-sm">
        <table className="w-full min-w-[680px] border-collapse text-sm">
          <thead className="bg-slate-50 text-left text-xs text-muted">
            <tr>
              <th className="px-4 py-3">分类名称</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">图标</th>
              <th className="px-4 py-3">排序</th>
              <th className="px-4 py-3">说明</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {categories.map((category) => (
              <tr key={category.slug}>
                <td className="px-4 py-3 font-medium">{category.name}</td>
                <td className="px-4 py-3">{category.slug}</td>
                <td className="px-4 py-3">{category.icon}</td>
                <td className="px-4 py-3">{category.sortOrder}</td>
                <td className="px-4 py-3 text-muted">{category.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
    </AdminShell>
  );
}
