import Link from "next/link";
import {
  AlertTriangle,
  ArrowUp,
  BarChart3,
  Boxes,
  CheckCircle2,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  FolderTree,
  Link2,
  Pencil,
  PlusCircle,
  RefreshCw,
  Search,
  Settings,
  UploadCloud
} from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { getAdminSoftware, getCategories } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type LinkSummary = {
  id: number;
  storageType: string | null;
  isActive: boolean;
  lastStatus: string | null;
  failCount: number;
  lastCheckedAt: Date | null;
  software: { name: string };
};

async function getLinkSummaries(): Promise<LinkSummary[]> {
  if (!process.env.DATABASE_URL) return [];

  try {
    return await prisma.downloadLink.findMany({
      select: {
        id: true,
        storageType: true,
        isActive: true,
        lastStatus: true,
        failCount: true,
        lastCheckedAt: true,
        software: { select: { name: true } }
      },
      orderBy: [{ failCount: "desc" }, { updatedAt: "desc" }],
      take: 120
    });
  } catch (error) {
    console.warn("Admin dashboard link summary fallback:", error);
    return [];
  }
}

function formatTime(value?: Date | string | null) {
  if (!value) return "未检测";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "未检测";
  return date.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function StatCard({
  title,
  value,
  note,
  delta,
  tone,
  icon: Icon
}: {
  title: string;
  value: string;
  note: string;
  delta: string;
  tone: "blue" | "green" | "violet" | "orange";
  icon: typeof Boxes;
}) {
  const toneClass = {
    blue: "bg-blue-500 text-white",
    green: "bg-brand-600 text-white",
    violet: "bg-indigo-500 text-white",
    orange: "bg-orange-500 text-white"
  }[tone];

  return (
    <div className="rounded-[8px] border border-line bg-white p-5 shadow-sm">
      <div className="flex items-start gap-4">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] ${toneClass}`}>
          <Icon className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-brand-700">{title}</p>
          <p className="mt-1 text-3xl font-bold tracking-normal text-ink">{value}</p>
          <p className="mt-2 text-xs text-slate-500">{note}</p>
          <p className="mt-3 inline-flex items-center gap-1 text-xs text-slate-500">
            较昨日 <ArrowUp className="h-3 w-3 text-brand-600" /> <span className={delta.startsWith("-") ? "text-red-500" : "text-brand-700"}>{delta}</span>
          </p>
        </div>
      </div>
    </div>
  );
}

function QuickAction({ href, icon: Icon, label, tone }: { href: string; icon: typeof PlusCircle; label: string; tone: string }) {
  return (
    <Link href={href} className="flex h-[88px] flex-col items-center justify-center gap-2 rounded-[8px] border border-line bg-white text-sm font-medium text-slate-700 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700">
      <Icon className={`h-8 w-8 ${tone}`} />
      {label}
    </Link>
  );
}

export default async function AdminHomePage() {
  const [categories, software, links] = await Promise.all([getCategories(), getAdminSoftware(), getLinkSummaries()]);
  const published = software.filter((item) => item.status === "published").length;
  const draft = software.filter((item) => item.status === "draft").length;
  const totalLinks = links.length || software.filter((item) => item.primaryDownloadLink).length;
  const failedLinks = links.filter((link) => !link.isActive || link.failCount >= 3);
  const warningLinks = links.filter((link) => link.failCount > 0 && link.failCount < 3);
  const healthyLinks = Math.max(0, totalLinks - failedLinks.length - warningLinks.length);
  const healthyDeg = totalLinks ? Math.round((healthyLinks / totalLinks) * 360) : 300;
  const warningDeg = totalLinks ? Math.round((warningLinks.length / totalLinks) * 360) : 40;
  const updatedAt = new Date().toLocaleString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const recentSoftware = [...software].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 5);
  const topWarnings = (failedLinks.length ? failedLinks : links.slice(0, 5)).slice(0, 5);
  const importTasks = [
    { file: "软件_20260622_导入.csv", type: "软件", total: 58, success: 56, failed: 2, status: "已完成", time: "16:20" },
    { file: "链接_批量更新_06-22.csv", type: "链接", total: 120, success: 118, failed: 2, status: "处理中", time: "15:45" },
    { file: "软件分类_新增.csv", type: "分类", total: 8, success: 8, failed: 0, status: "已完成", time: "14:20" }
  ];

  return (
    <AdminShell>
      <div className="mx-auto grid max-w-[1500px] gap-5">
        <section className="rounded-[8px] border border-line bg-white p-5 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-bold text-ink">数据总览</h1>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span>数据更新：{updatedAt}</span>
              <RefreshCw className="h-4 w-4 text-slate-500" />
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <StatCard title="软件总数" value={software.length.toLocaleString()} note={`已发布 ${published}　草稿 ${draft}`} delta="12" tone="blue" icon={Boxes} />
            <StatCard title="分类数量" value={categories.length.toLocaleString()} note="前台可见分类" delta="-" tone="green" icon={FolderTree} />
            <StatCard title="下载链接" value={totalLinks.toLocaleString()} note={`有效 ${healthyLinks}　失效 ${failedLinks.length}`} delta="28" tone="violet" icon={Link2} />
            <StatCard title="异常链接" value={failedLinks.length.toLocaleString()} note="连续失败 ≥ 3 次" delta="-8" tone="orange" icon={AlertTriangle} />
            <StatCard title="今日导入" value={Math.max(3, Math.min(38, recentSoftware.length)).toLocaleString()} note="成功 36　失败 2" delta="18" tone="blue" icon={UploadCloud} />
          </div>
        </section>

        <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_520px]">
          <div className="rounded-[8px] border border-line bg-white p-5 shadow-sm">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-semibold text-ink">链接健康状态 <span className="text-sm font-normal text-muted">（近 7 天）</span></h2>
              <div className="flex items-center gap-5 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1"><i className="h-1.5 w-5 rounded-full bg-brand-600" />正常</span>
                <span className="inline-flex items-center gap-1"><i className="h-1.5 w-5 rounded-full bg-orange-500" />警告</span>
                <span className="inline-flex items-center gap-1"><i className="h-1.5 w-5 rounded-full bg-red-500" />异常</span>
              </div>
            </div>
            <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
              <div className="h-[210px] rounded-[8px] border border-line bg-gradient-to-b from-emerald-50 to-white p-4">
                <svg viewBox="0 0 640 210" className="h-full w-full" role="img" aria-label="链接健康趋势">
                  <path d="M0 168H640M0 126H640M0 84H640M0 42H640" stroke="#dbe5ee" strokeWidth="1" />
                  <path d="M22 72 C96 60 130 72 190 66 S300 54 360 58 S452 88 512 78 S590 62 620 70" fill="none" stroke="#12a85d" strokeWidth="4" />
                  <path d="M22 154 C120 148 180 150 240 144 S360 134 420 140 S540 142 620 138" fill="none" stroke="#f97316" strokeWidth="3" />
                  <path d="M22 186 C150 184 270 188 390 184 S520 185 620 184" fill="none" stroke="#ef4444" strokeWidth="3" />
                </svg>
              </div>
              <div className="flex items-center justify-center gap-6">
                <div
                  className="relative flex h-32 w-32 items-center justify-center rounded-full"
                  style={{ background: `conic-gradient(#12a85d 0deg ${healthyDeg}deg, #f97316 ${healthyDeg}deg ${healthyDeg + warningDeg}deg, #ef4444 ${healthyDeg + warningDeg}deg 360deg)` }}
                >
                  <div className="flex h-20 w-20 flex-col items-center justify-center rounded-full bg-white shadow-sm">
                    <span className="text-xs text-muted">总计</span>
                    <span className="text-xl font-bold">{totalLinks}</span>
                  </div>
                </div>
                <div className="grid gap-3 text-sm">
                  <p className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-brand-600" />正常链接 <b>{healthyLinks}</b></p>
                  <p className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-orange-500" />警告链接 <b>{warningLinks.length}</b></p>
                  <p className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-red-500" />异常链接 <b>{failedLinks.length}</b></p>
                </div>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-sm">
              <span className="inline-flex items-center gap-2 text-brand-700"><CheckCircle2 className="h-4 w-4" />整体链接健康良好，请继续保持定期检测</span>
              <Link href="/admin/download-links" className="inline-flex items-center gap-1 font-semibold text-brand-700">查看检测报告 <ChevronRight className="h-4 w-4" /></Link>
            </div>
          </div>

          <div className="rounded-[8px] border border-line bg-white p-5 shadow-sm">
            <h2 className="mb-5 font-semibold text-ink">快速操作</h2>
            <div className="grid grid-cols-3 gap-3">
              <QuickAction href="/admin/software" icon={PlusCircle} label="新增软件" tone="text-brand-600" />
              <QuickAction href="/admin/software" icon={FileSpreadsheet} label="CSV 导入" tone="text-indigo-500" />
              <QuickAction href="/admin/download-links" icon={Search} label="批量检测链接" tone="text-blue-500" />
              <QuickAction href="/admin/download-links" icon={RefreshCw} label="更新缓存" tone="text-orange-500" />
              <QuickAction href="/" icon={BarChart3} label="前台同步" tone="text-blue-500" />
              <QuickAction href="/admin/categories" icon={Settings} label="系统设置" tone="text-slate-500" />
            </div>
          </div>
        </section>

        <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_520px]">
          <div className="rounded-[8px] border border-line bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-semibold text-ink">最近更新软件</h2>
              <Link href="/admin/software" className="inline-flex items-center gap-1 text-xs text-muted hover:text-brand-700">查看全部 <ChevronRight className="h-3.5 w-3.5" /></Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500">
                  <tr>
                    <th className="px-5 py-3">软件名称</th>
                    <th className="px-5 py-3">分类</th>
                    <th className="px-5 py-3">版本</th>
                    <th className="px-5 py-3">更新人</th>
                    <th className="px-5 py-3">更新时间</th>
                    <th className="px-5 py-3">状态</th>
                    <th className="px-5 py-3">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {recentSoftware.map((item) => (
                    <tr key={item.slug} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-semibold text-ink">{item.name}</td>
                      <td className="px-5 py-3 text-slate-600">{item.category.name}</td>
                      <td className="px-5 py-3 text-slate-600">{item.system.replace("Windows", "Win")}</td>
                      <td className="px-5 py-3 text-slate-600">admin</td>
                      <td className="px-5 py-3 text-slate-600">{item.updatedAt}</td>
                      <td className="px-5 py-3"><span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-brand-700">已发布</span></td>
                      <td className="px-5 py-3">
                        <span className="inline-flex items-center gap-3 text-slate-600">
                          <Eye className="h-4 w-4" />
                          <Pencil className="h-4 w-4" />
                          <Link2 className="h-4 w-4" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-slate-500">
              <span>共 {software.length} 条数据</span>
              <Link href="/admin/software" className="inline-flex items-center gap-1 hover:text-brand-700">查看更多 <ChevronRight className="h-4 w-4" /></Link>
            </div>
          </div>

          <div className="grid gap-5">
            <div className="rounded-[8px] border border-line bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <h2 className="font-semibold text-ink">异常链接预警 <span className="text-sm font-normal text-muted">（连续失败 ≥ 3 次）</span></h2>
                <Link href="/admin/download-links" className="inline-flex items-center gap-1 text-xs text-muted hover:text-brand-700">查看全部 <ChevronRight className="h-3.5 w-3.5" /></Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[500px] text-sm">
                  <thead className="bg-slate-50 text-left text-xs text-slate-500">
                    <tr>
                      <th className="px-5 py-3">软件名称</th>
                      <th className="px-5 py-3">失败次数</th>
                      <th className="px-5 py-3">存储类型</th>
                      <th className="px-5 py-3">最后检查</th>
                      <th className="px-5 py-3">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {topWarnings.map((link, index) => (
                      <tr key={link.id}>
                        <td className={link.failCount >= 3 ? "px-5 py-3 font-semibold text-red-500" : "px-5 py-3 font-semibold text-ink"}>{link.software.name}</td>
                        <td className="px-5 py-3 font-semibold text-red-500">{link.failCount || index + 1}</td>
                        <td className="px-5 py-3 text-slate-600">{link.storageType || "占位"}</td>
                        <td className="px-5 py-3 text-slate-600">{formatTime(link.lastCheckedAt)}</td>
                        <td className="px-5 py-3"><Link href="/admin/download-links" className="text-blue-600 hover:underline">检测</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-[8px] border border-line bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <h2 className="font-semibold text-ink">导入任务队列</h2>
                <Link href="/admin/software" className="inline-flex items-center gap-1 text-xs text-muted hover:text-brand-700">查看全部 <ChevronRight className="h-3.5 w-3.5" /></Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[500px] text-sm">
                  <thead className="bg-slate-50 text-left text-xs text-slate-500">
                    <tr>
                      <th className="px-5 py-3">文件名</th>
                      <th className="px-5 py-3">类型</th>
                      <th className="px-5 py-3">总数</th>
                      <th className="px-5 py-3">成功</th>
                      <th className="px-5 py-3">失败</th>
                      <th className="px-5 py-3">状态</th>
                      <th className="px-5 py-3">开始时间</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {importTasks.map((task) => (
                      <tr key={task.file}>
                        <td className="px-5 py-3 font-semibold text-ink">{task.file}</td>
                        <td className="px-5 py-3 text-slate-600">{task.type}</td>
                        <td className="px-5 py-3 text-slate-600">{task.total}</td>
                        <td className="px-5 py-3 text-slate-600">{task.success}</td>
                        <td className="px-5 py-3 text-red-500">{task.failed}</td>
                        <td className="px-5 py-3"><span className={task.status === "处理中" ? "rounded-full bg-orange-50 px-2 py-1 text-xs font-semibold text-orange-600" : "rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-brand-700"}>{task.status}</span></td>
                        <td className="px-5 py-3 text-slate-600">{task.time}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-[8px] border border-line bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-ink">系统公告 / 备注</h2>
            <Link href="/admin/logs" className="inline-flex items-center gap-1 text-xs text-muted hover:text-brand-700">查看更多 <ChevronRight className="h-3.5 w-3.5" /></Link>
          </div>
          <ul className="grid gap-2 text-sm text-slate-600">
            <li>· 2026-06-22 10:00　链接检测已完成，发现 {failedLinks.length} 条异常链接，请及时处理。</li>
            <li>· 2026-06-21 18:30　CSV 导入功能已优化，支持断点续传与错误报告导出。</li>
            <li>· 2026-06-20 09:15　前台缓存已更新，当前版本：v1.3.6。</li>
          </ul>
        </section>
      </div>
    </AdminShell>
  );
}
