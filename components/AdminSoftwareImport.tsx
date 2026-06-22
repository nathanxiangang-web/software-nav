"use client";

import { FormEvent, useRef, useState } from "react";
import { FileDown, Loader2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";

type ImportSummary = {
  ok: boolean;
  total: number;
  created: number;
  updated: number;
  failed: number;
  results: Array<{ row: number; slug?: string; action: string; message?: string }>;
};

type Message = { type: "success" | "error"; text: string } | null;

const templateHeaders = [
  "name",
  "slug",
  "categorySlug",
  "shortDesc",
  "downloadTarget",
  "alistPath",
  "storageType",
  "isSigned",
  "signExpire",
  "tags",
  "status",
  "sortOrder"
];

const templateRow = [
  "示例软件",
  "example-tool",
  "must-have",
  "这里填写一句话简介",
  "https://example.com/download/example.exe",
  "/software/example/example.exe",
  "本地",
  "false",
  "0",
  "装机必备 免费",
  "published",
  "20"
];

function escapeCsv(value: string) {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function downloadTemplate() {
  const csv = [templateHeaders, templateRow].map((row) => row.map(escapeCsv).join(",")).join("\n");
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "software-import-template.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export function AdminSoftwareImport() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [message, setMessage] = useState<Message>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setMessage({ type: "error", text: "请选择 CSV 文件" });
      return;
    }

    setImporting(true);
    setMessage(null);
    setSummary(null);

    const formData = new FormData();
    formData.set("file", file);

    try {
      const response = await fetch("/api/admin/software/import", {
        method: "POST",
        body: formData
      });
      const result = (await response.json().catch(() => ({}))) as ImportSummary & { error?: string };

      if (!response.ok && !result.results) {
        setMessage({ type: "error", text: result.error || "导入失败" });
        return;
      }

      setSummary(result);
      setMessage({
        type: result.failed ? "error" : "success",
        text: `共 ${result.total} 行，新增 ${result.created}，更新 ${result.updated}，失败 ${result.failed}`
      });
      if (result.created || result.updated) router.refresh();
    } catch {
      setMessage({ type: "error", text: "导入失败，请稍后重试" });
    } finally {
      setImporting(false);
    }
  }

  const failedRows = summary?.results.filter((item) => item.action === "error").slice(0, 6) ?? [];

  return (
    <section className="rounded-[8px] border border-line bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">CSV 导入</h2>
          {message ? <p className={message.type === "error" ? "mt-1 text-sm text-red-600" : "mt-1 text-sm text-green-700"}>{message.text}</p> : null}
        </div>
        <button
          type="button"
          onClick={downloadTemplate}
          className="inline-flex items-center gap-1 rounded-[6px] border border-line px-3 py-2 text-sm font-semibold text-ink hover:bg-slate-50"
        >
          <FileDown className="h-4 w-4" />
          下载模板
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          name="file"
          type="file"
          accept=".csv,text/csv"
          className="min-w-[260px] rounded-[6px] border border-line px-3 py-2 text-sm file:mr-3 file:rounded-[4px] file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium"
        />
        <button
          type="submit"
          disabled={importing}
          className="inline-flex items-center gap-1 rounded-[6px] bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          导入
        </button>
      </form>

      {failedRows.length ? (
        <div className="mt-3 rounded-[6px] border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
          {failedRows.map((item) => (
            <div key={`${item.row}-${item.slug || "row"}`}>第 {item.row} 行：{item.message || "导入失败"}</div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
