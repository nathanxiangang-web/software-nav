import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const categories = [
  { name: "装机必备", slug: "must-have", icon: "Sparkles", description: "重装系统后优先安装的常用软件。", sortOrder: 1 },
  { name: "浏览器", slug: "browser", icon: "Globe", description: "常用网页浏览器和浏览增强工具。", sortOrder: 2 },
  { name: "办公软件", slug: "office", icon: "BriefcaseBusiness", description: "文档、表格、协作和办公效率工具。", sortOrder: 3 },
  { name: "压缩解压", slug: "archive", icon: "Archive", description: "压缩包创建、解压和格式转换工具。", sortOrder: 4 },
  { name: "PDF 工具", slug: "pdf", icon: "FileText", description: "PDF 阅读、编辑、转换和签署工具。", sortOrder: 5 },
  { name: "截图录屏", slug: "capture", icon: "Camera", description: "截图、标注、录屏和素材采集工具。", sortOrder: 6 },
  { name: "远程控制", slug: "remote-control", icon: "MonitorUp", description: "远程桌面、协助维护和跨设备控制。", sortOrder: 7 },
  { name: "系统工具", slug: "system-tools", icon: "Settings", description: "清理、搜索、硬件检测和系统维护工具。", sortOrder: 8 },
  { name: "开发工具", slug: "developer", icon: "Code2", description: "编辑器、运行环境和开发辅助工具。", sortOrder: 9 },
  { name: "运维工具", slug: "ops", icon: "ServerCog", description: "SSH、终端、抓包、网络诊断和运维效率工具。", sortOrder: 10 }
] as const;

const placeholderSoftware = [
  { name: "7-Zip", slug: "7-zip", icon: "7Z", iconColor: "#2563eb", categorySlug: "archive", system: "Windows 10 / 11", license: "开源免费", rating: 5, shortDesc: "轻量、免费、支持多格式的压缩解压工具。", notice: "建议从官网或可信镜像下载，避免第三方捆绑包。", isRecommended: true, isHot: true, sortOrder: 1, status: "published", tags: ["免费", "开源", "无广告", "装机必备"] },
  { name: "Google Chrome", slug: "google-chrome", icon: "C", iconColor: "#16a34a", categorySlug: "browser", system: "Windows 10 / 11", license: "免费", rating: 5, shortDesc: "主流浏览器，兼容性好，插件生态丰富。", notice: null, isRecommended: true, isHot: true, sortOrder: 2, status: "published", tags: ["免费", "浏览器", "国外软件"] },
  { name: "WPS Office", slug: "wps-office", icon: "W", iconColor: "#dc2626", categorySlug: "office", system: "Windows 10 / 11", license: "免费 / 会员", rating: 4, shortDesc: "常用国产办公套件，适合文档、表格和演示。", notice: null, isRecommended: true, isHot: true, sortOrder: 3, status: "published", tags: ["国产软件", "办公", "装机必备"] },
  { name: "微信", slug: "wechat", icon: "微", iconColor: "#22c55e", categorySlug: "must-have", system: "Windows 10 / 11", license: "免费", rating: 5, shortDesc: "桌面端即时通讯和文件传输工具。", notice: null, isRecommended: true, isHot: true, sortOrder: 4, status: "published", tags: ["免费", "装机必备", "聊天"] },
  { name: "Everything", slug: "everything", icon: "E", iconColor: "#f59e0b", categorySlug: "system-tools", system: "Windows 10 / 11", license: "免费", rating: 5, shortDesc: "极速文件名搜索工具，适合快速定位本机文件。", notice: null, isRecommended: true, isHot: true, sortOrder: 5, status: "published", tags: ["免费", "无广告", "系统工具", "装机必备"] },
  { name: "Snipaste", slug: "snipaste", icon: "S", iconColor: "#0ea5e9", categorySlug: "capture", system: "Windows 10 / 11", license: "免费 / 付费", rating: 4, shortDesc: "截图、贴图和标注工具，适合高频截图场景。", notice: null, isRecommended: true, isHot: false, sortOrder: 6, status: "published", tags: ["截图", "效率", "无广告"] },
  { name: "ToDesk", slug: "todesk", icon: "T", iconColor: "#2563eb", categorySlug: "remote-control", system: "Windows 10 / 11", license: "免费 / 付费", rating: 4, shortDesc: "远程控制和远程协助工具，适合日常维护。", notice: null, isRecommended: false, isHot: true, sortOrder: 7, status: "published", tags: ["远程控制", "国产软件"] },
  { name: "PotPlayer", slug: "potplayer", icon: "P", iconColor: "#7c3aed", categorySlug: "must-have", system: "Windows 10 / 11", license: "免费", rating: 4, shortDesc: "功能丰富的本地视频播放器。", notice: null, isRecommended: true, isHot: false, sortOrder: 8, status: "published", tags: ["影音播放", "免费"] },
  { name: "VS Code", slug: "vscode", icon: "VS", iconColor: "#0284c7", categorySlug: "developer", system: "Windows 10 / 11", license: "免费", rating: 5, shortDesc: "主流代码编辑器，插件生态完整。", notice: null, isRecommended: false, isHot: true, sortOrder: 9, status: "published", tags: ["开发工具", "免费", "国外软件"] },
  { name: "MobaXterm", slug: "mobaxterm", icon: "M", iconColor: "#0891b2", categorySlug: "ops", system: "Windows 10 / 11", license: "免费 / 付费", rating: 4, shortDesc: "集成 SSH、SFTP、终端和远程会话管理的运维工具。", notice: null, isRecommended: false, isHot: false, sortOrder: 10, status: "published", tags: ["运维", "SSH", "远程控制"] }
] as const;

const placeholderTargets = [
  { softwareSlug: "7-zip", label: "立即下载", type: "official", targetKind: "url", target: "https://www.7-zip.org/a/7z2409-x64.exe", isPrimary: true },
  { softwareSlug: "7-zip", label: "WinGet 安装", type: "winget", targetKind: "command", target: "winget install 7zip.7zip", isPrimary: false },
  { softwareSlug: "google-chrome", label: "立即下载", type: "official", targetKind: "url", target: "https://www.google.com/chrome/", isPrimary: true },
  { softwareSlug: "wps-office", label: "立即下载", type: "official", targetKind: "url", target: "https://www.wps.cn/", isPrimary: true },
  { softwareSlug: "wechat", label: "立即下载", type: "official", targetKind: "url", target: "https://pc.weixin.qq.com/", isPrimary: true },
  { softwareSlug: "everything", label: "立即下载", type: "official", targetKind: "url", target: "https://www.voidtools.com/", isPrimary: true },
  { softwareSlug: "snipaste", label: "立即下载", type: "official", targetKind: "url", target: "https://www.snipaste.com/", isPrimary: true },
  { softwareSlug: "todesk", label: "立即下载", type: "official", targetKind: "url", target: "https://www.todesk.com/", isPrimary: true },
  { softwareSlug: "potplayer", label: "立即下载", type: "official", targetKind: "url", target: "https://potplayer.daum.net/", isPrimary: true },
  { softwareSlug: "vscode", label: "立即下载", type: "official", targetKind: "url", target: "https://code.visualstudio.com/", isPrimary: true },
  { softwareSlug: "mobaxterm", label: "立即下载", type: "official", targetKind: "url", target: "https://mobaxterm.mobatek.net/", isPrimary: true }
] as const;

const settings = [
  ["download_same_software_cooldown_seconds", "30", "同一 IP 下载同一个软件的冷却秒数"],
  ["download_ip_limit_per_minute", "10", "同一 IP 全站每分钟下载次数"],
  ["download_ip_limit_per_hour", "100", "同一 IP 全站每小时下载次数"],
  ["block_bad_user_agents", "true", "是否拦截明显异常 User-Agent"],
  ["require_referer", "false", "是否要求下载请求带 Referer"]
] as const;

function tagSlug(value: string) {
  return value
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || `tag-${Buffer.from(value).toString("hex").slice(0, 12)}`;
}

async function attachTags(softwareId: number, tags: readonly string[]) {
  for (const tag of tags) {
    const record = await prisma.tag.upsert({
      where: { slug: tagSlug(tag) },
      update: { name: tag },
      create: { name: tag, slug: tagSlug(tag) }
    });

    await prisma.softwareTag.upsert({
      where: { softwareId_tagId: { softwareId, tagId: record.id } },
      update: {},
      create: { softwareId, tagId: record.id }
    });
  }
}

async function main() {
  const password = process.env.ADMIN_PASSWORD || "admin123456";
  const passwordHash = await bcrypt.hash(password, 10);

  await prisma.user.upsert({
    where: { username: process.env.ADMIN_USERNAME || "admin" },
    update: { passwordHash },
    create: {
      username: process.env.ADMIN_USERNAME || "admin",
      passwordHash,
      role: "admin"
    }
  });

  for (const category of categories) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: category,
      create: category
    });
  }

  for (const item of placeholderSoftware) {
    const existing = await prisma.software.findUnique({ where: { slug: item.slug } });
    if (existing) continue;

    const category = await prisma.category.findUniqueOrThrow({ where: { slug: item.categorySlug } });
    const created = await prisma.software.create({
      data: {
        name: item.name,
        slug: item.slug,
        icon: item.icon,
        iconColor: item.iconColor,
        shortDesc: item.shortDesc,
        system: item.system,
        license: item.license,
        rating: item.rating,
        notice: item.notice,
        isRecommended: item.isRecommended,
        isHot: item.isHot,
        sortOrder: item.sortOrder,
        status: item.status,
        categoryId: category.id
      }
    });

    await attachTags(created.id, item.tags);
  }

  for (const target of placeholderTargets) {
    const owner = await prisma.software.findUnique({ where: { slug: target.softwareSlug } });
    if (!owner) continue;

    const duplicate = await prisma.downloadLink.findFirst({
      where: {
        softwareId: owner.id,
        label: target.label,
        targetKind: target.targetKind
      }
    });
    if (duplicate) continue;

    const primaryExists = target.isPrimary
      ? await prisma.downloadLink.findFirst({ where: { softwareId: owner.id, isPrimary: true } })
      : null;

    await prisma.downloadLink.create({
      data: {
        softwareId: owner.id,
        label: target.label,
        type: target.type,
        targetKind: target.targetKind,
        targetUrl: target.target,
        storageType: target.targetKind === "url" ? "官方" : "本地",
        isSigned: false,
        signExpire: 0,
        isPrimary: target.isPrimary && !primaryExists,
        isActive: true,
        lastStatus: "placeholder",
        failCount: 0
      }
    });
  }

  for (const [key, value, description] of settings) {
    await prisma.setting.upsert({
      where: { key },
      update: { value, description },
      create: { key, value, description }
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
