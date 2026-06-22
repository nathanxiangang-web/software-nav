import { AdminShell } from "@/components/AdminShell";
import { getMockDownloadTargets } from "@/lib/mock-data";
import { maskTarget } from "@/lib/utils";

export default function AdminDownloadLinksPage() {
  const links = getMockDownloadTargets();

  return (
    <AdminShell>
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-bold">下载链接管理</h1>
        <p className="mt-1 text-sm text-muted">真实地址仅后台维护，列表默认脱敏显示。</p>
      </div>
      <div className="overflow-hidden rounded-[8px] border border-line bg-white shadow-sm">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead className="bg-slate-50 text-left text-xs text-muted">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">软件</th>
              <th className="px-4 py-3">按钮名称</th>
              <th className="px-4 py-3">目标类型</th>
              <th className="px-4 py-3">真实目标脱敏</th>
              <th className="px-4 py-3">状态</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {links.map((link) => (
              <tr key={link.id}>
                <td className="px-4 py-3">{link.id}</td>
                <td className="px-4 py-3">{link.softwareSlug}</td>
                <td className="px-4 py-3">{link.label}</td>
                <td className="px-4 py-3">{link.targetKind}</td>
                <td className="px-4 py-3 font-mono text-xs">{maskTarget(link.target)}</td>
                <td className="px-4 py-3">{link.isActive ? "启用" : "停用"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
    </AdminShell>
  );
}
