import { AdminShell } from "@/components/AdminShell";

export default function AdminLogsPage() {
  return (
    <AdminShell>
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-bold">下载日志</h1>
        <p className="mt-1 text-sm text-muted">接入 MySQL 后展示 allowed / blocked 下载请求，并支持按软件、IP、状态、日期筛选。</p>
      </div>
      <div className="rounded-[8px] border border-line bg-white p-8 text-center text-sm text-muted shadow-sm">
        当前未连接数据库，下载路由会先把日志写入服务端输出；配置 MySQL 后写入 download_logs 表。
      </div>
    </div>
    </AdminShell>
  );
}
