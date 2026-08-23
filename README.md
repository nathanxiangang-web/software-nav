# 软件港

以 AList 为文件底座、PostgreSQL 为业务数据底座的软件下载站。后端递归同步指定软件目录，把结构化索引写入 PostgreSQL；访客下载时由后端实时获取 AList 当前有效直链并重定向浏览器，不让 EC2 中转文件流，也不向浏览器暴露 AList 账号凭据。

## 功能

- Software → Release → Asset 三级数据模型，一个软件可维护多个版本和多个下载文件
- 点击软件卡片进入稳定的 `/software/<slug>` 详情页，展示推荐版本、文件与历史版本
- 点击下载时实时提取 AList 临时直链并重定向，文件流由浏览器直接连接网盘
- 兼容“分类/软件/文件”和“分类/软件/版本/文件”两种目录结构
- 搜索、分类筛选、版本、简介和文件大小展示
- 管理页采用“扫描预览 → 确认应用”，展示新增、更新、移动、恢复和缺失候选
- 可按固定间隔自动扫描并事务应用；默认关闭，公网编排配置为每 6 小时执行一次
- 连续两次扫描缺失才标记失效；扫描失败不触发批量缺失
- 低置信度和未知版本进入待确认中心，管理员确认后发布
- 后台可维护软件资料、版本推荐项、架构、包类型、语言和变体；人工字段不会被后续同步覆盖
- PostgreSQL 事务更新、版本化迁移、审计日志、连接池、同步互斥、超时保护和最大目录深度
- 后台独立账号登录；AList 专用账号在后台验证后加密保存
- PostgreSQL 是唯一支持的数据库，避免后续业务增长时再迁移底座
- Node.js 22.5 及以上，运行时依赖使用锁定的 `pg` 驱动

## 软件目录规范

推荐结构：

```text
软件/
└─ 网络工具/
   └─ Everything/
      ├─ 1.5.0.1393/
      │  ├─ Everything-1.5.0.1393.x64.zip
      │  └─ Everything-1.5.0.1393.x86.zip
      └─ 软件说明.md
```

`软件说明.md` 使用 Markdown，并可在顶部添加结构化字段：

```markdown
---
name: Everything
version: 1.5.0.1393
platform: Windows
arch: x64
license: 免费软件
homepage: https://www.voidtools.com/
tags: [文件搜索, 系统工具]
featured: false
---

Everything 是一款轻量、快速的 Windows 文件名搜索工具。
```

完整模板见 `data/software-description.example.md`。推荐使用“分类/软件/版本/文件”；暂未建立版本子目录时，可在软件说明中填写 `version`，或让系统从文件名识别。无法可靠识别的软件不会猜测发布，而是进入后台待确认中心。

## V2 数据迁移

V2 新建 `software_v2`、`software_release`、`software_asset` 等表，并按稳定映射导入 V1 数据。原 `software`、`assets`、`sync_runs` 表不会被删除或改名，可在验证期保留。迁移与 V1 导入均为幂等操作，重复启动不会重复创建业务记录。

## 本地启动

先准备 PostgreSQL 数据库和专用账号：

```sql
CREATE ROLE software_harbor LOGIN PASSWORD '替换为随机长密码';
CREATE DATABASE software_harbor OWNER software_harbor;
```

PowerShell：

```powershell
$env:DATABASE_URL = "postgresql://software_harbor:数据库密码@127.0.0.1:5432/software_harbor"
$env:ADMIN_USERNAME = "admin"
$env:ADMIN_PASSWORD_HASH = "使用 src/security.js 生成的 scrypt 哈希"
$env:ADMIN_SESSION_SECRET = "一段随机会话密钥"
$env:CREDENTIAL_ENCRYPTION_KEY = "32 字节随机密钥的 Base64"
npm start
```

打开 `http://127.0.0.1:8787`，管理页为 `http://127.0.0.1:8787/admin.html`。

## 配置

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | 监听地址；局域网访问使用 `0.0.0.0` |
| `PORT` | `8787` | HTTP 端口 |
| `DATABASE_URL` | 无 | PostgreSQL 连接地址，必填 |
| `DATABASE_SSL` | `disable` | `disable` 或校验证书的 `require` |
| `DATABASE_POOL_MAX` | `10` | PostgreSQL 最大连接池大小 |
| `ALIST_BASE_URL` | `https://pan.netioi.com` | AList 外部地址 |
| `ALIST_SOURCE_PATH` | `/软件` | 相对于 AList 专用用户基准目录的软件根目录 |
| `ALIST_CLIENT_ID` | `software-harbor` | AList 稳定设备标识 |
| `ALIST_PATH_PASSWORD` | 空 | AList 元信息目录密码（如有） |
| `ADMIN_USERNAME` | `admin` | 软件港后台管理员账号 |
| `ADMIN_PASSWORD_HASH` | 空 | 管理员密码的 scrypt 哈希，生产环境必填 |
| `ADMIN_SESSION_SECRET` | 空 | 管理会话签名密钥，生产环境必填 |
| `CREDENTIAL_ENCRYPTION_KEY` | 空 | 加密 AList 凭据的 32 字节 Base64 密钥 |
| `ALIST_TIMEOUT_MS` | `20000` | 单次 AList 请求超时 |
| `ALIST_MAX_DEPTH` | `12` | 最大递归深度 |
| `AUTO_SYNC_ENABLED` | `false` | 是否启用自动扫描并应用 |
| `AUTO_SYNC_INTERVAL_HOURS` | `6` | 自动同步间隔，范围 1–168 小时 |
| `AUTO_SYNC_RUN_ON_STARTUP` | `false` | 应用启动时是否立即同步；关闭时等待一个完整间隔 |

建议在 AList 创建一个只对 `SoftwareWeb` 目录有读取权限的专用用户。登录软件港后台后，在“AList 连接设置”填写地址、同步目录、专用账号和密码；后端会先验证登录与目录读取权限，再用 AES-256-GCM 加密保存到 PostgreSQL。浏览器和管理 API 不会返回 AList 密码。

软件港后台账号与 AList 账号相互独立。管理员登录后只保存签名的 8 小时 HttpOnly 会话 Cookie，不保存原始密码。

## Linux 部署

仓库包含 [systemd 服务模板](deploy/software-harbor.service)。服务使用独立的 `software-harbor` 系统用户；PostgreSQL 使用独立数据库和最小权限账号。生产入口前建议使用 Nginx/Caddy 提供 HTTPS，并对 `/admin.html` 和 `/api/admin/*` 再加一层访问控制。

公网容器部署可使用项目根目录的 [Docker Compose 配置](docker-compose.yml)，完整步骤见 [公网容器部署说明](deploy/public-container-deployment.md)。软件港以第二个独立 Compose 项目运行，应用与 PostgreSQL 不映射宿主机端口，只通过现有 Traefik 暴露 HTTPS。

## 验证

```bash
npm test
curl http://127.0.0.1:8787/api/health
```

数据库集成测试默认跳过；指定一个可清空数据的专用测试库后运行：

```powershell
$env:TEST_DATABASE_URL = "postgresql://software_harbor_test:测试密码@127.0.0.1:5432/software_harbor_test"
npm test
```
