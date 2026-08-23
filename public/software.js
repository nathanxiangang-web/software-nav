const tones = { exe: "violet", msi: "violet", apk: "green", zip: "amber", rar: "amber", "7z": "amber", iso: "blue", img: "blue" };

function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "未知大小";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index > 1 ? 1 : 0)} ${units[index]}`;
}

function formatDate(value) {
  if (!value) return "未知";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
}

function addMeta(container, label, value, link = false) {
  if (!value) return;
  const wrapper = document.createElement("div");
  const caption = document.createElement("span"); caption.textContent = label;
  const content = link ? document.createElement("a") : document.createElement("strong"); content.textContent = value;
  if (link) { content.href = value; content.target = "_blank"; content.rel = "noopener noreferrer"; }
  wrapper.append(caption, content); container.append(wrapper);
}

function renderMarkdown(container, markdown, fallback) {
  const source = String(markdown || "").trim();
  if (!source) { const p = document.createElement("p"); p.className = "description-placeholder"; p.textContent = fallback; container.append(p); return; }
  let list = null;
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) { list = null; continue; }
    const heading = line.match(/^(#{2,3})\s+(.+)$/);
    if (heading) { list = null; const element = document.createElement(heading[1].length === 2 ? "h2" : "h3"); element.textContent = heading[2]; container.append(element); continue; }
    const bullet = line.match(/^[-*]\s+(.+)$/);
    if (bullet) { if (!list) { list = document.createElement("ul"); container.append(list); } const item = document.createElement("li"); item.textContent = bullet[1]; list.append(item); continue; }
    list = null; const p = document.createElement("p"); p.textContent = line.replace(/^#\s+/, ""); container.append(p);
  }
}

function renderAsset(asset, compact = false) {
  const row = document.createElement("div"); row.className = `asset-row${compact ? " compact" : ""}`;
  const info = document.createElement("div");
  const name = document.createElement("strong"); name.textContent = asset.name;
  const meta = document.createElement("span");
  meta.textContent = [formatSize(asset.size), String(asset.extension || "文件").toUpperCase(), asset.architecture, asset.packageType, formatDate(asset.modified)].filter(Boolean).join(" · ");
  info.append(name, meta);
  if (asset.status === "available") {
    const download = document.createElement("a"); download.href = asset.downloadUrl; download.setAttribute("aria-label", `下载 ${asset.name}`); download.innerHTML = "下载 <span>↓</span>"; row.append(info, download);
  } else { const state = document.createElement("small"); state.className = "asset-unavailable"; state.textContent = "暂不可下载"; row.append(info, state); }
  return row;
}

function releaseCard(release) {
  const card = document.createElement("article"); card.className = "release-card";
  const head = document.createElement("div");
  const title = document.createElement("h3"); title.textContent = release.version === "unknown" ? "版本待确认" : `v${release.version}`;
  const chips = document.createElement("div"); chips.className = "release-chips";
  for (const label of [release.isRecommended && "推荐", release.isLatest && "最新", release.channel !== "stable" && release.channel].filter(Boolean)) { const chip = document.createElement("span"); chip.textContent = label; chips.append(chip); }
  head.append(title, chips); card.append(head);
  const available = release.assets.filter((asset) => asset.status === "available");
  if (!available.length) { const empty = document.createElement("p"); empty.textContent = "此版本暂无可用文件"; card.append(empty); }
  else for (const asset of available) card.append(renderAsset(asset, true));
  return card;
}

function renderSoftware(item) {
  document.title = `${item.name} · 软件港`;
  document.querySelector("#breadcrumbName").textContent = item.name;
  document.querySelector("#detailCategory").textContent = item.category;
  document.querySelector("#detailStatus").textContent = item.publisher || (item.description ? "资料完整" : "待补说明");
  document.querySelector("#detailName").textContent = item.name;
  document.querySelector("#detailSummary").textContent = item.summary || "暂无软件说明";
  const icon = document.querySelector("#detailIcon"); icon.classList.add(tones[item.extension] || "slate"); icon.querySelector("span").textContent = String(item.extension || "FILE").slice(0, 5).toUpperCase();
  const primary = document.querySelector("#primaryDownload");
  if (item.downloadUrl) { primary.href = item.downloadUrl; primary.setAttribute("aria-label", `下载 ${item.name}`); }
  else { primary.removeAttribute("href"); primary.classList.add("disabled"); primary.textContent = "暂无可用下载"; }
  document.querySelector("#primaryFileMeta").textContent = `${item.version === "unknown" ? "版本待确认" : `v${item.version}`} · ${formatSize(item.size)} · ${String(item.extension || "文件").toUpperCase()}`;

  const tags = document.querySelector("#detailTags");
  for (const value of item.tags || []) { const tag = document.createElement("span"); tag.textContent = value; tags.append(tag); }
  const meta = document.querySelector("#detailMeta");
  addMeta(meta, "推荐版本", item.version === "unknown" ? "待确认" : item.version);
  addMeta(meta, "发布者", item.publisher || "未标注"); addMeta(meta, "架构", item.architecture || "未标注"); addMeta(meta, "许可", item.license || "未标注"); addMeta(meta, "更新时间", formatDate(item.modified)); addMeta(meta, "官方网站", item.homepage, true);
  renderMarkdown(document.querySelector("#descriptionContent"), item.description, "该软件尚未添加完整说明，可由管理员在后台补充。");

  const currentAssets = (item.assets || []).filter((asset) => asset.status === "available");
  document.querySelector("#assetCount").textContent = `${currentAssets.length} 个文件`;
  for (const asset of currentAssets) document.querySelector("#assetList").append(renderAsset(asset));
  document.querySelector("#releaseCount").textContent = `${item.releases.length} 个版本`;
  for (const release of item.releases) document.querySelector("#releaseList").append(releaseCard(release));
  document.querySelector("#detailMain").hidden = false;
}

function identifierFromLocation() {
  const match = location.pathname.match(/^\/software\/([^/]+)\/?$/);
  if (match) { try { return decodeURIComponent(match[1]); } catch { return ""; } }
  return new URLSearchParams(location.search).get("id") || "";
}

async function init() {
  const identifier = identifierFromLocation();
  if (!identifier) return showError("详情链接格式无效。");
  try {
    const response = await fetch(`/api/software/${encodeURIComponent(identifier)}`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `服务返回 ${response.status}`);
    renderSoftware(data);
  } catch (error) { showError(error.message); }
}

function showError(message) { document.querySelector("#detailErrorText").textContent = message; document.querySelector("#detailError").hidden = false; }
init();
