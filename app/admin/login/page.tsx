import { DownloadCloud } from "lucide-react";

type PageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function LoginPage({ searchParams }: PageProps) {
  const params = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-page px-4">
      <form action="/api/admin/login" method="post" className="w-full max-w-sm rounded-[8px] border border-line bg-white p-6 shadow-soft">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-brand-600 text-white">
            <DownloadCloud className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-bold">后台登录</h1>
            <p className="text-xs text-muted">电脑常用软件导航站</p>
          </div>
        </div>

        {params.error && <div className="mb-4 rounded-[6px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">用户名或密码错误。</div>}

        <label className="grid gap-1 text-sm">
          用户名
          <input name="username" className="h-10 rounded-[6px] border border-line px-3 outline-none focus:border-brand-500" autoComplete="username" required />
        </label>
        <label className="mt-4 grid gap-1 text-sm">
          密码
          <input name="password" type="password" className="h-10 rounded-[6px] border border-line px-3 outline-none focus:border-brand-500" autoComplete="current-password" required />
        </label>
        <button className="mt-6 h-10 w-full rounded-[6px] bg-brand-600 font-semibold text-white hover:bg-brand-700" type="submit">
          登录
        </button>
      </form>
    </main>
  );
}

