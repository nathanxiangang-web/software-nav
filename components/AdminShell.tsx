"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  Boxes,
  ChevronDown,
  Database,
  Download,
  FileSpreadsheet,
  FolderTree,
  Home,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck
} from "lucide-react";

const nav = [
  { href: "/admin", label: "首页", icon: Home },
  { href: "/admin/software", label: "软件管理", icon: Boxes },
  { href: "/admin/categories", label: "分类管理", icon: FolderTree },
  { href: "/admin/download-links", label: "下载链接", icon: Download },
  { href: "/admin/software", label: "CSV导入", icon: FileSpreadsheet },
  { href: "/admin/download-links", label: "链接检测", icon: Search },
  { href: "/admin/logs", label: "访问日志", icon: BarChart3 },
  { href: "/admin/categories", label: "系统设置", icon: Settings }
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="fixed inset-x-0 top-0 z-30 flex h-16 items-center border-b border-line bg-white/95 px-5 shadow-sm backdrop-blur">
        <Link href="/admin" className="flex w-[260px] shrink-0 items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-brand-600 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <span className="text-xl font-bold tracking-normal">软件导航管理后台</span>
        </Link>
        <button className="hidden h-9 w-9 items-center justify-center rounded-[6px] text-slate-600 hover:bg-slate-100 lg:inline-flex" aria-label="折叠菜单">
          <Menu className="h-5 w-5" />
        </button>
        <form action="/admin/software" className="ml-8 hidden w-[340px] lg:block">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="h-10 w-full rounded-[7px] border border-line bg-white pl-11 pr-4 text-sm outline-none focus:border-brand-500" placeholder="搜索软件名称 / 标签 / 分类" />
          </div>
        </form>
        <div className="ml-auto flex items-center gap-4">
          <span className="hidden items-center gap-2 rounded-[6px] bg-emerald-50 px-3 py-2 text-xs font-semibold text-brand-700 sm:inline-flex">
            <span className="h-2 w-2 rounded-full bg-brand-600" />
            生产环境
          </span>
          <button className="relative hidden h-9 w-9 items-center justify-center rounded-[6px] border border-transparent text-slate-700 hover:border-line hover:bg-slate-50 sm:inline-flex" aria-label="通知">
            <Bell className="h-5 w-5" />
            <span className="absolute -right-1 -top-1 rounded-full bg-red-500 px-1.5 text-[10px] font-bold leading-4 text-white">12</span>
          </button>
          <div className="hidden h-8 w-px bg-line sm:block" />
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-700 text-sm font-bold text-white">A</span>
            <span className="hidden text-sm font-medium sm:inline">admin</span>
            <ChevronDown className="h-4 w-4 text-slate-500" />
          </div>
          <form action="/api/admin/logout" method="post">
            <button className="inline-flex h-9 items-center gap-1 rounded-[6px] border border-line px-3 text-sm hover:bg-slate-50" type="submit">
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">退出</span>
            </button>
          </form>
        </div>
      </header>

      <aside className="fixed bottom-0 left-0 top-16 z-20 hidden w-56 border-r border-line bg-white lg:block">
        <nav className="grid gap-2 p-3">
          {nav.map((item) => {
            const active =
              item.href === "/admin"
                ? pathname === item.href
                : pathname.startsWith(item.href) && item.label !== "CSV导入" && item.label !== "链接检测" && item.label !== "系统设置";
            return (
              <Link
                key={`${item.label}-${item.href}`}
                href={item.href}
                className={[
                  "flex h-11 items-center gap-3 rounded-[7px] px-3 text-sm transition",
                  active ? "bg-brand-50 font-semibold text-brand-700" : "text-slate-700 hover:bg-brand-50 hover:text-brand-700"
                ].join(" ")}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="absolute bottom-5 left-3 right-3 rounded-[8px] border border-emerald-100 bg-emerald-50 p-4 text-sm text-brand-800">
          <div className="flex items-center gap-2 font-semibold">
            <Database className="h-4 w-4" />
            前台同步正常
          </div>
          <p className="mt-2 text-xs text-slate-600">最后同步：1 分钟前</p>
        </div>
      </aside>

      <main className="pt-16 lg:pl-56">
        <div className="p-5 lg:p-6">{children}</div>
      </main>
    </div>
  );
}
