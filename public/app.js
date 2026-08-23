const state = { catalog: null, category: "全部", query: "" };
const elements = {
  grid: document.querySelector("#catalogGrid"),
  categoryRow: document.querySelector("#categoryRow"),
  resultsCount: document.querySelector("#resultsCount"),
  emptyState: document.querySelector("#emptyState"),
  clearFilters: document.querySelector("#clearFilters"),
  search: document.querySelector("#searchInput")
};

const extensionColors = {
  exe: "violet", msi: "violet", apk: "green", zip: "amber", rar: "amber", "7z": "amber",
  iso: "blue", img: "blue", pdf: "red", doc: "blue", docx: "blue", txt: "slate",
  ttf: "rose", otf: "rose", woff: "rose", js: "amber", py: "blue", ps1: "blue"
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
}

function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "未知大小";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / (1024 ** index)).toFixed(index > 1 ? 1 : 0)} ${units[index]}`;
}

function formatSync(value) {
  if (!value) return "尚未同步";
  const date = new Date(value);
  const today = new Date();
  const prefix = date.toDateString() === today.toDateString() ? "今天" : `${date.getMonth() + 1}月${date.getDate()}日`;
  return `${prefix} ${date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`;
}

function card(item) {
  const ext = item.extension || "FILE";
  const tone = extensionColors[ext] || "slate";
  const details = [item.version && `v${item.version}`, item.architecture, ext ? ext.toUpperCase() : "文件"].filter(Boolean).join(" · ");
  const summary = item.summary || "暂无软件说明";
  return `<article class="software-card">
    <a class="card-main" href="/software/${encodeURIComponent(item.slug || item.id)}" aria-label="查看 ${escapeHtml(item.name)} 详情">
      <div class="file-icon ${tone}"><span>${escapeHtml(ext.slice(0, 4).toUpperCase())}</span></div>
      <div class="card-content">
        <div class="card-tags"><span>${escapeHtml(item.category)}</span><span>${formatSize(item.size)}</span>${item.metadataStatus === "legacy" ? '<span class="metadata-missing">待补说明</span>' : ""}</div>
        <h3 title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</h3>
        <p title="${escapeHtml(summary)}">${escapeHtml(summary)}</p>
        <small>${escapeHtml(details)}</small>
      </div>
    </a>
    <a class="download-button" href="${escapeHtml(item.downloadUrl)}" rel="nofollow" aria-label="下载 ${escapeHtml(item.name)}">下载 <span>↓</span></a>
  </article>`;
}

function filteredItems() {
  const words = state.query.toLocaleLowerCase("zh-CN").split(/\s+/).filter(Boolean);
  return state.catalog.items.filter((item) => {
    if (state.category !== "全部" && item.category !== state.category) return false;
    const haystack = `${item.name} ${item.category} ${item.folder} ${item.extension} ${item.summary || ""} ${item.version || ""} ${(item.tags || []).join(" ")}`.toLocaleLowerCase("zh-CN");
    return words.every((word) => haystack.includes(word));
  });
}

function render() {
  const items = filteredItems();
  elements.grid.innerHTML = items.map(card).join("");
  const firstSyncPending = state.catalog.items.length === 0 && !state.catalog.syncedAt;
  elements.resultsCount.textContent = firstSyncPending ? "等待管理员首次同步" : `显示 ${items.length} / ${state.catalog.items.length} 个软件`;
  const emptyTitle = elements.emptyState.querySelector("h3");
  const emptyCopy = elements.emptyState.querySelector("p");
  emptyTitle.textContent = firstSyncPending ? "等待首次同步" : "没有匹配的资源";
  emptyCopy.textContent = firstSyncPending ? "配置 AList 令牌后，在管理页一键导入资源目录。" : "换一个关键词，或尝试其他分类。";
  elements.emptyState.hidden = items.length !== 0;
  elements.clearFilters.hidden = state.category === "全部" && !state.query;
  for (const button of elements.categoryRow.querySelectorAll("button")) {
    button.classList.toggle("active", button.dataset.category === state.category);
  }
}

function renderCategories(categories) {
  elements.categoryRow.innerHTML = ["全部", ...categories].map((category) =>
    `<button type="button" data-category="${escapeHtml(category)}">${escapeHtml(category)}</button>`
  ).join("");
  elements.categoryRow.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-category]");
    if (!button) return;
    state.category = button.dataset.category;
    render();
  });
}

function showLoadError(message) {
  elements.resultsCount.textContent = "资源目录暂不可用";
  elements.grid.innerHTML = `<div class="load-error"><strong>未能读取资源</strong><p>${escapeHtml(message)}</p></div>`;
}

async function init() {
  try {
    const response = await fetch("/api/catalog", { cache: "no-store" });
    if (!response.ok) throw new Error(`服务返回 ${response.status}`);
    state.catalog = await response.json();
    document.querySelector("#heroTotal").textContent = state.catalog.items.length;
    document.querySelector("#statFiles").textContent = state.catalog.items.length;
    document.querySelector("#statCategories").textContent = state.catalog.categories.length;
    document.querySelector("#statUpdated").textContent = formatSync(state.catalog.syncedAt);
    renderCategories(state.catalog.categories);
    render();
  } catch (error) {
    showLoadError(error.message);
  }
}

elements.search.addEventListener("input", () => { state.query = elements.search.value.trim(); render(); });
elements.clearFilters.addEventListener("click", () => {
  state.query = ""; state.category = "全部"; elements.search.value = ""; render();
});
document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault(); elements.search.focus();
  }
});

init();
