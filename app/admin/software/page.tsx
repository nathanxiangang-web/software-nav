import { AdminShell } from "@/components/AdminShell";
import { AdminSoftwareForm } from "@/components/AdminSoftwareForm";
import { AdminSoftwareImport } from "@/components/AdminSoftwareImport";
import { getAdminSoftware, getCategories } from "@/lib/catalog";

export default async function AdminSoftwarePage() {
  const [items, categories] = await Promise.all([getAdminSoftware(), getCategories()]);
  const categoryOptions = categories.map(({ name, slug }) => ({ name, slug }));

  return (
    <AdminShell>
      <div className="grid gap-4">
        <div>
          <h1 className="text-2xl font-bold">软件管理</h1>
          <p className="mt-1 text-sm text-muted">维护软件基本信息、状态、分类、排序和主下载链接。</p>
        </div>

        <AdminSoftwareImport />
        <AdminSoftwareForm categories={categoryOptions} software={items} />
      </div>
    </AdminShell>
  );
}
