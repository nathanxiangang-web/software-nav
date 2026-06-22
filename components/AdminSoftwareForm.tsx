"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Edit3, Loader2, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { maskTarget } from "@/lib/utils";
import type { Category, PublicSoftware } from "@/lib/types";

type CategoryOption = Pick<Category, "name" | "slug">;
type Message = { type: "success" | "error"; text: string } | null;

function normalizeSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function setField(form: HTMLFormElement, name: string, value: string | number | boolean | undefined | null) {
  const field = form.elements.namedItem(name);
  if (!field) return;

  if (field instanceof HTMLInputElement) {
    if (field.type === "checkbox") {
      field.checked = Boolean(value);
      return;
    }
    field.value = value == null ? "" : String(value);
    return;
  }

  if (field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) {
    field.value = value == null ? "" : String(value);
  }
}

function statusText(status: string) {
  if (status === "published") return "已发布";
  if (status === "draft") return "草稿";
  if (status === "hidden") return "隐藏";
  return status;
}

export function AdminSoftwareForm({ categories, software }: { categories: CategoryOption[]; software: PublicSoftware[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const editableSoftware = useMemo(() => software.filter((item) => item.isDatabaseBacked), [software]);
  const editingItem = software.find((item) => item.id === editingId && item.isDatabaseBacked);

  function resetCreateMode() {
    formRef.current?.reset();
    setEditingId(null);
    setName("");
    setSlug("");
    setSlugTouched(false);
    setMessage(null);
    setOpen(true);
  }

  function fillForm(item: PublicSoftware) {
    const form = formRef.current;
    if (!form) return;
    const link = item.primaryDownloadLink;

    setField(form, "name", item.name);
    setField(form, "slug", item.slug);
    setField(form, "categorySlug", item.category.slug);
    setField(form, "status", item.status);
    setField(form, "shortDesc", item.shortDesc);
    setField(form, "icon", item.icon);
    setField(form, "iconColor", item.iconColor);
    setField(form, "license", item.license);
    setField(form, "rating", item.rating);
    setField(form, "sortOrder", item.sortOrder);
    setField(form, "system", item.system);
    setField(form, "tags", item.tags.join(" "));
    setField(form, "downloadTarget", link?.targetUrl || "");
    setField(form, "downloadType", link?.type || "alist");
    setField(form, "downloadTargetKind", link?.targetKind || "url");
    setField(form, "downloadLabel", link?.label || "立即下载");
    setField(form, "alistPath", link?.alistPath || "");
    setField(form, "storageType", link?.storageType || "本地");
    setField(form, "signExpire", link?.signExpire ?? 0);
    setField(form, "isRecommended", item.isRecommended);
    setField(form, "isHot", item.isHot);
    setField(form, "isSigned", link?.isSigned || false);
  }

  function startEdit(item: PublicSoftware) {
    if (!item.isDatabaseBacked) return;
    setOpen(true);
    setEditingId(item.id);
    setName(item.name);
    setSlug(item.slug);
    setSlugTouched(true);
    setMessage(null);
    window.setTimeout(() => fillForm(item), 0);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const isEditing = editingId != null;

    try {
      const response = await fetch(isEditing ? `/api/admin/software/${editingId}` : "/api/admin/software", {
        method: isEditing ? "PUT" : "POST",
        body: formData
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        setMessage({ type: "error", text: result.error || (isEditing ? "修改失败" : "新增失败") });
        return;
      }

      setMessage({ type: "success", text: isEditing ? `已保存 ${result.software?.name || "软件"}` : `已新增 ${result.software?.name || "软件"}` });
      if (!isEditing) {
        form.reset();
        setName("");
        setSlug("");
        setSlugTouched(false);
      }
      router.refresh();
    } catch {
      setMessage({ type: "error", text: "保存失败，请稍后重试" });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: PublicSoftware) {
    if (!item.isDatabaseBacked || deletingId != null) return;

    const confirmed = window.confirm(`确认删除「${item.name}」？\n\n删除后该软件、标签关联和下载链接会从数据库移除，下载日志会保留。`);
    if (!confirmed) return;

    setDeletingId(item.id);
    setMessage(null);

    try {
      const response = await fetch(`/api/admin/software/${item.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        setMessage({ type: "error", text: result.error || "删除失败" });
        return;
      }

      if (editingId === item.id) {
        formRef.current?.reset();
        setEditingId(null);
        setName("");
        setSlug("");
        setSlugTouched(false);
        setOpen(true);
      }

      setMessage({ type: "success", text: `已删除 ${result.software?.name || item.name}` });
      router.refresh();
    } catch {
      setMessage({ type: "error", text: "删除失败，请稍后重试" });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="grid gap-4">
      <section className="rounded-[8px] border border-line bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">{editingId ? "编辑软件" : "新增软件"}</h2>
            {message ? <p className={message.type === "error" ? "mt-1 text-sm text-red-600" : "mt-1 text-sm text-green-700"}>{message.text}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={editingId ?? ""}
              onChange={(event) => {
                const id = Number(event.target.value);
                const item = editableSoftware.find((candidate) => candidate.id === id);
                if (item) startEdit(item);
                if (!event.target.value) resetCreateMode();
              }}
              className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500"
            >
              <option value="">新增模式</option>
              {editableSoftware.map((item) => (
                <option key={item.id} value={item.id}>
                  编辑：{item.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={resetCreateMode}
              className="inline-flex items-center gap-1 rounded-[6px] border border-line px-3 py-2 text-sm font-semibold text-ink hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
              新增
            </button>
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              className="inline-flex items-center gap-1 rounded-[6px] bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <Plus className="h-4 w-4" />
              {open ? "收起" : editingId ? "展开编辑" : "新增软件"}
            </button>
          </div>
        </div>

        {editingItem?.primaryDownloadLink?.lastStatus ? (
          <div className="mt-3 rounded-[6px] border border-line bg-slate-50 px-3 py-2 text-sm text-muted">
            主链接状态：{editingItem.primaryDownloadLink.lastStatus}，失败次数：{editingItem.primaryDownloadLink.failCount}，最后检查：{editingItem.primaryDownloadLink.lastCheckedAt || "-"}
          </div>
        ) : null}

        {open ? (
          <form ref={formRef} onSubmit={handleSubmit} className="mt-4 grid gap-4">
            <div className="grid gap-3 md:grid-cols-4">
              <label className="grid gap-1 text-sm font-medium text-ink">
                软件名称
                <input
                  name="name"
                  value={name}
                  onChange={(event) => {
                    const next = event.target.value;
                    setName(next);
                    if (!slugTouched && !editingId) setSlug(normalizeSlug(next));
                  }}
                  required
                  className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500"
                />
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                Slug
                <input
                  name="slug"
                  value={slug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    setSlug(normalizeSlug(event.target.value));
                  }}
                  required
                  pattern="[a-z0-9-]+"
                  className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500"
                />
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                分类
                <select name="categorySlug" required className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500">
                  {categories.map((category) => (
                    <option key={category.slug} value={category.slug}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                状态
                <select name="status" defaultValue="published" className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500">
                  <option value="published">已发布</option>
                  <option value="draft">草稿</option>
                  <option value="hidden">隐藏</option>
                </select>
              </label>
            </div>

            <label className="grid gap-1 text-sm font-medium text-ink">
              一句话简介
              <textarea name="shortDesc" required rows={2} className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500" />
            </label>

            <div className="grid gap-3 md:grid-cols-5">
              <label className="grid gap-1 text-sm font-medium text-ink">
                图标文字
                <input name="icon" maxLength={4} className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500" />
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                图标色
                <input name="iconColor" type="color" defaultValue="#12a85d" className="h-[38px] rounded-[6px] border border-line px-2 py-1" />
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                授权
                <input name="license" defaultValue="免费" className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500" />
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                评分
                <input name="rating" type="number" min={1} max={5} defaultValue={4} className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500" />
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                排序
                <input name="sortOrder" type="number" defaultValue={0} className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500" />
              </label>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <label className="grid gap-1 text-sm font-medium text-ink md:col-span-2">
                系统要求
                <input name="system" defaultValue="Windows 10 / 11" className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500" />
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                标签
                <input name="tags" placeholder="压缩 解压 免费" className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500" />
              </label>
            </div>

            <div className="grid gap-3 md:grid-cols-5">
              <label className="grid gap-1 text-sm font-medium text-ink md:col-span-2">
                实际跳转链接
                <input name="downloadTarget" type="url" className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500" />
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                目标类型
                <select name="downloadTargetKind" defaultValue="url" className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500">
                  <option value="url">URL</option>
                  <option value="command">命令</option>
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                链接类型
                <select name="downloadType" defaultValue="alist" className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500">
                  <option value="alist">AList</option>
                  <option value="official">官网</option>
                  <option value="github">GitHub</option>
                  <option value="backup">备用</option>
                  <option value="store">商店</option>
                  <option value="winget">WinGet</option>
                  <option value="other">其他</option>
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                按钮文案
                <input name="downloadLabel" defaultValue="立即下载" className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500" />
              </label>
            </div>

            <div className="grid gap-3 md:grid-cols-4">
              <label className="grid gap-1 text-sm font-medium text-ink md:col-span-2">
                AList 路径
                <input name="alistPath" className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500" />
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                存储类型
                <select name="storageType" defaultValue="本地" className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500">
                  <option value="本地">本地</option>
                  <option value="115">115</option>
                  <option value="移动云盘">移动云盘</option>
                  <option value="OSS">OSS</option>
                  <option value="官方">官方</option>
                  <option value="其他">其他</option>
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium text-ink">
                Sign 失效秒数
                <input name="signExpire" type="number" min={0} defaultValue={0} className="rounded-[6px] border border-line px-3 py-2 text-sm outline-none focus:border-brand-500" />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <div className="flex flex-wrap gap-4 text-sm text-ink">
                <label className="inline-flex items-center gap-2">
                  <input name="isRecommended" type="checkbox" className="h-4 w-4 rounded border-line" />
                  装机必备
                </label>
                <label className="inline-flex items-center gap-2">
                  <input name="isHot" type="checkbox" className="h-4 w-4 rounded border-line" />
                  热门
                </label>
                <label className="inline-flex items-center gap-2">
                  <input name="isSigned" type="checkbox" className="h-4 w-4 rounded border-line" />
                  带 sign
                </label>
              </div>
              <button
                type="submit"
                disabled={saving || categories.length === 0}
                className="inline-flex items-center gap-1 rounded-[6px] bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {editingId ? "保存修改" : "保存新增"}
              </button>
            </div>
          </form>
        ) : null}
      </section>

      <div className="overflow-hidden rounded-[8px] border border-line bg-white shadow-sm">
        <table className="w-full min-w-[980px] border-collapse text-sm">
          <thead className="bg-slate-50 text-left text-xs text-muted">
            <tr>
              <th className="px-4 py-3">软件名称</th>
              <th className="px-4 py-3">分类</th>
              <th className="px-4 py-3">性质</th>
              <th className="px-4 py-3">推荐</th>
              <th className="px-4 py-3">状态</th>
              <th className="px-4 py-3">主链接</th>
              <th className="px-4 py-3">检查</th>
              <th className="px-4 py-3">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {software.map((item) => {
              const link = item.primaryDownloadLink;
              return (
                <tr key={`${item.isDatabaseBacked ? "db" : "mock"}-${item.slug}`}>
                  <td className="px-4 py-3 font-medium">{item.name}</td>
                  <td className="px-4 py-3">{item.category.name}</td>
                  <td className="px-4 py-3">{item.license}</td>
                  <td className="px-4 py-3">{item.isRecommended ? "装机必备" : item.isHot ? "热门" : "-"}</td>
                  <td className="px-4 py-3">{statusText(item.status)}</td>
                  <td className="max-w-[220px] px-4 py-3 font-mono text-xs">{link?.targetUrl ? maskTarget(link.targetUrl) : "-"}</td>
                  <td className="px-4 py-3">
                    {link?.lastStatus ? `${link.lastStatus} / ${link.failCount}` : item.isDatabaseBacked ? "未检查" : "内置"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {item.isDatabaseBacked ? (
                        <>
                          <button type="button" onClick={() => startEdit(item)} disabled={deletingId === item.id} className="inline-flex items-center gap-1 text-brand-700 hover:underline disabled:cursor-not-allowed disabled:text-muted">
                            <Edit3 className="h-4 w-4" />
                            编辑
                          </button>
                          <button type="button" onClick={() => handleDelete(item)} disabled={deletingId != null} className="inline-flex items-center gap-1 text-red-600 hover:underline disabled:cursor-not-allowed disabled:text-muted">
                            {deletingId === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            删除
                          </button>
                        </>
                      ) : (
                        <span className="text-muted">内置示例</span>
                      )}
                      <Link className="text-brand-700 hover:underline" href={`/software/${item.slug}`}>
                        查看
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

