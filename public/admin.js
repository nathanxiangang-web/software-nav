const $ = (selector) => document.querySelector(selector);
const state = {
  offset: 0, limit: 20, loading: false, previewJobId: null, currentSoftware: null,
  alistSettings: null, editingConnection: false
};

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index > 1 ? 1 : 0)} ${units[index]}`;
}
function formatDate(value) { return value ? new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(value)) : "尚未同步"; }
function syncLabel(value) { return ({ idle: "尚未同步", running: "扫描中", preview: "等待确认", success: "运行正常", error: "同步失败" })[value] || value || "未知"; }
function escapeHtml(value) { return String(value ?? "").replace(/[&<>\"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]); }

async function api(url, options = {}) {
  const response = await fetch(url, { cache: "no-store", credentials: "same-origin", ...options });
  const data = await response.json();
  if (response.status === 401) { showLogin("管理会话已失效，请重新登录"); throw new Error(data.error || "未登录"); }
  if (!response.ok) throw new Error(data.error || `请求失败（${response.status}）`);
  return data;
}
const jsonOptions = (method, body) => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

function showLogin(message = "") { $("#loginView").hidden = false; $("#dashboardView").hidden = true; $("#logoutButton").hidden = true; $("#sessionState").textContent = "未登录"; $("#loginMessage").textContent = message; $("#adminPassword").value = ""; }
function showDashboard() { $("#loginView").hidden = true; $("#dashboardView").hidden = false; $("#logoutButton").hidden = false; $("#sessionState").textContent = "管理员已登录"; }
function setSyncStatus(kind, chip) { $("#statusDot").className = `status-dot ${kind}`; $("#statusChip").textContent = chip; }
function showSyncResult(kind, primary, secondary = "") {
  const box = $("#syncResult"); box.className = `sync-result ${kind}`; box.replaceChildren();
  const strong = document.createElement("strong"); strong.textContent = primary; box.append(strong);
  if (secondary) { const span = document.createElement("span"); span.textContent = secondary; box.append(span); }
  box.hidden = false;
}

function renderOverview({ overview, categories, recentSyncs }) {
  $("#metricSoftware").textContent = overview.software; $("#metricCategories").textContent = `${categories.length} 个分类`;
  $("#metricReleases").textContent = overview.releases; $("#metricAssets").textContent = overview.assets;
  $("#metricSize").textContent = `可用文件共 ${formatBytes(overview.totalBytes)}`; $("#metricReview").textContent = overview.review; $("#metricMissing").textContent = `${overview.missing} 个失效文件`;
  const categoryFilter = $("#categoryFilter"); const selected = categoryFilter.value;
  categoryFilter.replaceChildren(new Option("全部分类", ""), ...categories.map((category) => new Option(category.name, category.name))); categoryFilter.value = selected;
  const max = Math.max(...categories.map((item) => item.count), 1);
  $("#categoryBars").replaceChildren(...categories.map((item) => {
    const row = document.createElement("div"), label = document.createElement("div"), bar = document.createElement("i");
    label.append(Object.assign(document.createElement("span"), { textContent: item.name }), Object.assign(document.createElement("strong"), { textContent: item.count }));
    bar.style.setProperty("--bar-width", `${item.count / max * 100}%`); row.append(label, bar); return row;
  }));
  $("#syncHistory").replaceChildren(...recentSyncs.map((run) => {
    const item = document.createElement("div"), dot = document.createElement("i"), copy = document.createElement("div"), change = document.createElement("small");
    copy.append(Object.assign(document.createElement("strong"), { textContent: `${run.totalFiles} 个文件 · ${run.status}` }), Object.assign(document.createElement("span"), { textContent: formatDate(run.finishedAt || run.startedAt) }));
    change.textContent = `+${run.added} / 更新 ${run.updated} / 移动 ${run.moved}`; item.append(dot, copy, change); return item;
  }));
}

function renderStatus(data) {
  $("#alistState").textContent = data.credentialConfigured ? "已连接" : "未配置"; $("#sourcePath").textContent = data.sourcePath; $("#lastSyncAt").textContent = formatDate(data.lastSync.finishedAt);
  $("#appHealth").textContent = "正常"; $("#databaseHealth").textContent = `PostgreSQL · ${data.database.overview.software} 个软件`;
  $("#credentialMode").textContent = data.credentialMode === "account" ? "专用账号" : data.credentialMode === "token" ? "固定令牌" : "未配置"; $("#syncState").textContent = syncLabel(data.lastSync.state);
  const automatic = data.automaticSync;
  $("#automaticSyncState").textContent = automatic?.enabled ? `每 ${automatic.intervalHours} 小时` : "未启用";
  $("#nextSyncAt").textContent = automatic?.enabled ? formatDate(automatic.nextRunAt) : "未启用";
  setSyncStatus(data.lastSync.state === "error" ? "error" : data.lastSync.state === "running" ? "working" : data.lastSync.state === "preview" ? "warning" : "success", syncLabel(data.lastSync.state));
  $("#syncButton").disabled = !data.credentialConfigured || data.lastSync.state === "running";
}
function renderAListSettings(data) {
  state.alistSettings = data;
  $("#alistUrl").value = data.baseUrl || ""; $("#alistPath").value = data.sourcePath || "/软件"; $("#alistUsername").value = data.username || "";
  $("#connectionDot").className = `status-dot ${data.configured ? "success" : "warning"}`; $("#connectionChip").textContent = data.configured ? (data.credentialSource === "database" ? "已加密保存" : "环境配置") : "未连接";
  $("#savedAlistUrl").textContent = data.baseUrl || "—"; $("#savedAlistPath").textContent = data.sourcePath || "—"; $("#savedAlistUsername").textContent = data.username || "—";
  $("#savedPasswordState").textContent = data.credentialSource === "database" ? "已加密保存" : "由环境配置提供";
  $("#alistSummary").hidden = !data.configured || state.editingConnection;
  $("#alistForm").hidden = data.configured && !state.editingConnection;
  $("#alistPassword").required = !data.configured;
  $("#alistPassword").placeholder = data.configured ? "留空则沿用已加密保存的密码" : "输入 AList 密码";
  $("#saveConnectionButton").textContent = data.configured ? "保存修改" : "添加连接";
  $("#cancelConnectionButton").hidden = !data.configured;
}
function connectionPayload() { return { baseUrl: $("#alistUrl").value.trim(), sourcePath: $("#alistPath").value.trim(), username: $("#alistUsername").value.trim(), password: $("#alistPassword").value }; }

async function updateAListConnection(save) {
  const buttons = [$("#testConnectionButton"), $("#testSavedConnectionButton"), $("#saveConnectionButton")], message = $("#connectionMessage"); buttons.forEach((button) => { button.disabled = true; });
  message.className = "form-message connection-message working"; message.textContent = save ? "正在验证并保存连接…" : "正在验证 AList 登录和目录权限…";
  try {
    const data = await api(`/api/admin/alist/${save ? "save" : "test"}`, jsonOptions("POST", connectionPayload()));
    message.className = "form-message connection-message success";
    const reused = data.passwordReused ? "，已沿用保存的密码" : "";
    message.textContent = save ? `连接修改已保存${reused}` : `连接成功，可读取 ${data.sourcePath}${reused}`;
    if (save) { state.editingConnection = false; $("#alistPassword").value = ""; await loadDashboard(); }
  }
  catch (error) { message.className = "form-message connection-message error"; message.textContent = error.message; }
  finally { buttons.forEach((button) => { button.disabled = false; }); }
}

function softwareRow(item) {
  const row = document.createElement("tr");
  row.innerHTML = `<td><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.publisher || item.slug)}</small></td><td>${escapeHtml(item.category)}</td><td>${item.releaseCount} / ${item.assetCount}<small>${escapeHtml(item.recommendedVersion || item.latestVersion || "版本待确认")}</small></td><td><span class="metadata-badge ${escapeHtml(item.status)}">${escapeHtml(item.status)}</span></td><td><button class="table-action" data-edit-software="${item.id}">管理</button><a href="/software/${encodeURIComponent(item.slug)}" target="_blank" rel="noopener">查看 ↗</a></td>`;
  return row;
}
async function loadSoftware() {
  const params = new URLSearchParams({ limit: state.limit, offset: state.offset });
  if ($("#softwareSearch").value.trim()) params.set("q", $("#softwareSearch").value.trim()); if ($("#categoryFilter").value) params.set("category", $("#categoryFilter").value); if ($("#statusFilter").value) params.set("status", $("#statusFilter").value);
  const data = await api(`/api/admin/software?${params}`); $("#softwareRows").replaceChildren(...data.items.map(softwareRow)); $("#softwareCount").textContent = `${data.total} 条`;
  const start = data.total ? data.offset + 1 : 0, end = Math.min(data.offset + data.items.length, data.total); $("#pageSummary").textContent = `显示 ${start}–${end}，共 ${data.total} 条`; $("#prevPage").disabled = data.offset === 0; $("#nextPage").disabled = data.offset + data.items.length >= data.total;
}

function reviewRow(item) {
  const row = document.createElement("article"); row.className = "review-row";
  row.innerHTML = `<div><strong>${escapeHtml(item.softwareName)} · ${escapeHtml(item.version)}</strong><span>${escapeHtml(item.filename)}</span><small>${escapeHtml(item.category)} · ${formatBytes(item.size)} · 置信度 ${escapeHtml(item.confidence)}</small></div><div><button data-review-edit="${item.softwareId}">检查</button><button class="primary-small" data-review-confirm="${item.id}">确认发布</button></div>`;
  return row;
}
async function loadReviews() { const data = await api("/api/admin/reviews?limit=100"); $("#reviewCount").textContent = `${data.total} 项`; $("#reviewRows").replaceChildren(...data.items.map(reviewRow)); if (!data.items.length) $("#reviewRows").innerHTML = '<p class="empty-admin">当前没有待确认文件</p>'; }

function editorMarkup(item) {
  return `<section class="editor-section"><h3>软件资料</h3><div class="editor-grid"><label>显示名称<input data-field="displayName" value="${escapeHtml(item.name)}"></label><label>发布者<input data-field="publisher" value="${escapeHtml(item.publisher)}"></label><label>分类<input data-field="category" value="${escapeHtml(item.category)}"></label><label>Slug<input data-field="slug" value="${escapeHtml(item.slug)}"></label><label class="wide">摘要<textarea data-field="summary">${escapeHtml(item.summary)}</textarea></label><label class="wide">详细说明<textarea rows="8" data-field="description">${escapeHtml(item.description)}</textarea></label><label>官网<input data-field="homepage" value="${escapeHtml(item.homepage)}"></label><label>许可<input data-field="license" value="${escapeHtml(item.license)}"></label></div><button type="button" class="primary-small" data-save-software="${item.id}">保存软件资料</button></section>
  <section class="editor-section"><h3>版本与文件</h3><div class="editor-grid new-release"><label>新增版本<input data-new-release="version" placeholder="例如 26.4"></label><label>通道<select data-new-release="channel"><option>stable</option><option>beta</option><option>nightly</option><option>lts</option></select></label><button type="button" class="primary-small" data-create-release="${item.id}">新建版本</button></div>${item.releases.map((release) => `<article class="editor-release" data-release="${release.id}"><div class="editor-grid"><label>版本<input data-release-field="version" value="${escapeHtml(release.version)}"></label><label>通道<select data-release-field="channel"><option ${release.channel === "stable" ? "selected" : ""}>stable</option><option ${release.channel === "beta" ? "selected" : ""}>beta</option><option ${release.channel === "nightly" ? "selected" : ""}>nightly</option><option ${release.channel === "lts" ? "selected" : ""}>lts</option></select></label><label class="check"><input type="checkbox" data-release-field="isRecommended" ${release.isRecommended ? "checked" : ""}>设为推荐版本</label><button type="button" data-save-release="${release.id}">保存版本</button></div>${release.assets.map((asset) => `<div class="editor-asset" data-asset="${asset.id}"><strong>${escapeHtml(asset.filename)}</strong><label>架构<input data-asset-field="architecture" value="${escapeHtml(asset.architecture === "unknown" ? "" : asset.architecture)}" placeholder="x64 / arm64"></label><label>包类型<input data-asset-field="packageType" value="${escapeHtml(asset.packageType === "unknown" ? "" : asset.packageType)}"></label><label>语言<input data-asset-field="language" value="${escapeHtml(asset.language)}"></label><label>变体<input data-asset-field="variant" value="${escapeHtml(asset.variant)}"></label><button type="button" class="primary-small" data-save-asset="${asset.id}">${asset.reviewStatus === "pending" ? "确认并发布" : "保存文件"}</button></div>`).join("")}</article>`).join("")}</section>`;
}
async function openSoftware(id) { const item = await api(`/api/admin/software/${id}`); state.currentSoftware = item; $("#editorTitle").textContent = `管理 ${item.name}`; $("#editorContent").innerHTML = editorMarkup(item); if (!$("#editorDialog").open) $("#editorDialog").showModal(); }
function valuesWithin(root, selector, prefix) { return Object.fromEntries([...root.querySelectorAll(selector)].map((input) => [input.dataset[prefix], input.type === "checkbox" ? input.checked : input.value])); }

async function handleEditorClick(event) {
  const createButton = event.target.closest("[data-create-release]");
  if (createButton) { const root = createButton.closest(".editor-section"); await api(`/api/admin/software/${createButton.dataset.createRelease}/releases`, jsonOptions("POST", valuesWithin(root, "[data-new-release]", "newRelease"))); return refreshEditor(createButton.dataset.createRelease, "版本已创建"); }
  const softwareButton = event.target.closest("[data-save-software]");
  if (softwareButton) { const root = softwareButton.closest(".editor-section"); await api(`/api/admin/software/${softwareButton.dataset.saveSoftware}`, jsonOptions("PUT", valuesWithin(root, "[data-field]", "field"))); return refreshEditor(softwareButton.dataset.saveSoftware, "软件资料已保存"); }
  const releaseButton = event.target.closest("[data-save-release]");
  if (releaseButton) { const root = releaseButton.closest("[data-release]"); await api(`/api/admin/releases/${releaseButton.dataset.saveRelease}`, jsonOptions("PUT", valuesWithin(root, "[data-release-field]", "releaseField"))); return refreshEditor(state.currentSoftware.id, "版本已保存"); }
  const assetButton = event.target.closest("[data-save-asset]");
  if (assetButton) { const root = assetButton.closest("[data-asset]"); const patch = valuesWithin(root, "[data-asset-field]", "assetField"); patch.confirmed = true; await api(`/api/admin/assets/${assetButton.dataset.saveAsset}`, jsonOptions("PUT", patch)); return refreshEditor(state.currentSoftware.id, "文件已确认"); }
}
async function refreshEditor(id, message) { await openSoftware(id); showSyncResult("success", message); await Promise.all([loadSoftware(), loadReviews()]); }

function renderSyncChanges(data) {
  const list = $("#syncChanges"); list.hidden = false;
  list.innerHTML = data.changes.filter((change) => change.type !== "UNCHANGED").slice(0, 100).map((change) => `<div><span class="change-type ${change.type.toLowerCase()}">${change.type}</span><code>${escapeHtml(change.newPath || change.oldPath)}</code><small>${escapeHtml(change.confidence)}</small></div>`).join("") || "<p>没有需要应用的变化</p>";
}
async function scan() {
  $("#syncButton").disabled = true; $("#applySyncButton").hidden = true; setSyncStatus("working", "扫描中"); showSyncResult("working", "正在读取 AList 目录", "扫描完成后会显示差异，不会自动应用");
  try { const preview = await api("/api/admin/sync/scan", { method: "POST" }); state.previewJobId = preview.jobId; const changes = await api(`/api/admin/sync/${preview.jobId}/changes`); renderSyncChanges(changes); $("#applySyncButton").hidden = false; showSyncResult("success", `扫描完成：${preview.totalFiles} 个文件`, `新增 ${preview.added} · 更新 ${preview.updated} · 移动 ${preview.moved} · 待缺失 ${preview.missingCandidate} · 待确认 ${preview.review}`); setSyncStatus("warning", "等待确认"); }
  catch (error) { showSyncResult("error", "扫描失败，现有目录未改变", error.message); setSyncStatus("error", "需处理"); }
  finally { $("#syncButton").disabled = false; }
}
async function applyPreview() {
  if (!state.previewJobId) return;
  $("#applySyncButton").disabled = true; showSyncResult("working", "正在应用预览变更", "本次写入将在一个数据库事务中完成");
  try { const data = await api("/api/admin/sync/apply", jsonOptions("POST", { jobId: state.previewJobId })); showSyncResult("success", "同步已应用", `新增 ${data.added} · 更新 ${data.updated} · 移动 ${data.moved} · 缺失 ${data.missing}`); state.previewJobId = null; $("#applySyncButton").hidden = true; $("#syncChanges").hidden = true; await loadDashboard(); }
  catch (error) { showSyncResult("error", "应用失败，事务已回滚", error.message); }
  finally { $("#applySyncButton").disabled = false; }
}

async function loadDashboard() {
  if (state.loading) return; state.loading = true; $("#refreshButton").disabled = true;
  try { const [dashboard, status, alist] = await Promise.all([api("/api/admin/dashboard"), api("/api/admin/status"), api("/api/admin/alist")]); renderOverview(dashboard); renderStatus(status); renderAListSettings(alist); await Promise.all([loadSoftware(), loadReviews()]); $("#lastUpdated").textContent = `数据更新于 ${new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`; }
  finally { state.loading = false; $("#refreshButton").disabled = false; }
}
async function login(event) { event.preventDefault(); const button = $("#loginButton"); button.disabled = true; $("#loginMessage").textContent = "正在验证…"; try { await api("/api/admin/login", jsonOptions("POST", { username: $("#adminUsername").value, password: $("#adminPassword").value })); $("#adminPassword").value = ""; showDashboard(); await loadDashboard(); } catch (error) { $("#loginMessage").textContent = error.message; } finally { button.disabled = false; } }

let searchTimer;
$("#loginForm").addEventListener("submit", login); $("#alistForm").addEventListener("submit", (event) => { event.preventDefault(); updateAListConnection(true); }); $("#testConnectionButton").addEventListener("click", () => updateAListConnection(false));
$("#testSavedConnectionButton").addEventListener("click", () => updateAListConnection(false));
$("#editConnectionButton").addEventListener("click", () => { state.editingConnection = true; $("#connectionMessage").textContent = ""; renderAListSettings(state.alistSettings); $("#alistUrl").focus(); });
$("#cancelConnectionButton").addEventListener("click", () => { state.editingConnection = false; $("#alistPassword").value = ""; $("#connectionMessage").textContent = ""; renderAListSettings(state.alistSettings); });
$("#logoutButton").addEventListener("click", async () => { await fetch("/api/admin/logout", { method: "POST" }); showLogin(); }); $("#refreshButton").addEventListener("click", loadDashboard); $("#refreshReviews").addEventListener("click", loadReviews); $("#syncButton").addEventListener("click", scan); $("#applySyncButton").addEventListener("click", applyPreview);
$("#softwareRows").addEventListener("click", (event) => { const button = event.target.closest("[data-edit-software]"); if (button) openSoftware(button.dataset.editSoftware); });
$("#reviewRows").addEventListener("click", async (event) => { const edit = event.target.closest("[data-review-edit]"); if (edit) return openSoftware(edit.dataset.reviewEdit); const confirm = event.target.closest("[data-review-confirm]"); if (confirm) { await api(`/api/admin/assets/${confirm.dataset.reviewConfirm}`, jsonOptions("PUT", { confirmed: true })); await loadDashboard(); } });
$("#editorContent").addEventListener("click", (event) => { handleEditorClick(event).catch((error) => showSyncResult("error", "保存失败", error.message)); });
$("#softwareSearch").addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { state.offset = 0; loadSoftware(); }, 250); }); $("#categoryFilter").addEventListener("change", () => { state.offset = 0; loadSoftware(); }); $("#statusFilter").addEventListener("change", () => { state.offset = 0; loadSoftware(); }); $("#prevPage").addEventListener("click", () => { state.offset = Math.max(0, state.offset - state.limit); loadSoftware(); }); $("#nextPage").addEventListener("click", () => { state.offset += state.limit; loadSoftware(); });

(async () => { try { const session = await api("/api/admin/session"); if (session.authenticated) { showDashboard(); await loadDashboard(); } else showLogin(); } catch { showLogin("无法连接管理服务"); } })();
