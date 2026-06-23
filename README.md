# 电脑常用软件导航站

一个面向 Windows 用户的软件导航库，风格参考 360 软件宝库、腾讯软件中心。V1 重点跑通软件展示、分类搜索、隐藏真实下载链接、后台维护和下载日志。

## 当前范围

- 前台：首页、分类页、详情页、搜索页。
- 下载：`/download/[slug]` 和 `/download/link/[id]`，前端冷却，后端基础限流。
- 后台：登录入口、数据总览、软件/分类/标签/下载链接/日志页面。
- 数据库：Prisma + MySQL schema。
- 部署：Docker Compose + MySQL，支持 GitHub Container Registry 镜像发布。

## 文档

- `docs/product.md`：完整产品需求。
- `docs/database.md`：数据库和 Prisma 约束。
- `docs/download-flow.md`：下载跳转、限流和日志约束。
- `docs/admin.md`：后台功能和权限约束。

## 本地开发命令

```bash
npm install
npm run prisma:generate
npm run dev
```

## Docker Compose 一键部署

推荐发布到 GitHub Container Registry，然后在新机器只拉镜像运行。

1. 复制环境变量模板：

```bash
cp .env.example .env
```

2. 修改 `.env`：

```bash
APP_IMAGE=ghcr.io/nathanxiangang-web/software-nav:latest
APP_PUBLIC_URL=http://你的服务器IP:3000
MYSQL_PASSWORD=改成强密码
MYSQL_ROOT_PASSWORD=改成强密码
ADMIN_PASSWORD_HASH=改成 bcrypt 密码哈希
ADMIN_SESSION_SECRET=改成长随机字符串
```

3. 启动：

```bash
docker compose up -d
```

默认会启动 `mysql` 和 `app`，访问 `http://服务器IP:3000`。

如果需要 Caddy 反代：

```bash
docker compose --profile proxy up -d
```

## 本地构建镜像

没有 GHCR 镜像时，可以在源码目录本地构建：

```bash
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

## GitHub 镜像发布

仓库已包含 `.github/workflows/docker-image.yml`。推送到 `main` / `master` 或创建 `v*.*.*` 标签后，GitHub Actions 会自动构建并发布镜像到：

```text
ghcr.io/nathanxiangang-web/software-nav:latest
ghcr.io/nathanxiangang-web/software-nav:sha-xxxxxxx
```

首次使用 GHCR 时，可能需要在 GitHub 包页面把镜像可见性调为 Public，或在部署机器先执行 `docker login ghcr.io`。

## 容器启动行为

- `RUN_DB_PUSH=true`：容器启动时执行 `prisma db push`，用于首次部署自动建表。
- `RUN_DB_SEED=false`：默认不写入种子数据，需要时可改成 `true`。
- 后续正式化建议补 Prisma migrations，再把 `RUN_DB_PUSH` 改成迁移流程。

## 生产注意事项

- 不要提交 `.env`、真实数据库密码、真实后台密码哈希或 session secret。
- 下载链接表可以继续保留占位数据，后续在后台替换真实链接。
- 当前仍是 V1/MVP，适合先上 GitHub 后按 issue 慢慢补链接检测、批量替换域名、账号权限等功能。
