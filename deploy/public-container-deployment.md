# 软件港公网容器部署

软件港作为第二个独立 Compose 项目部署到 `/opt/alist-web`。它不修改现有 `/opt/my-servers/docker-compose.yml`，只复用现有 Traefik 的外部网络 `my-servers_app-net`。

## 服务拓扑

```text
公网 80/443（现有主编排）
    │
 Traefik ── soft.netioi.com ── software-harbor:8787
                                      │
                         software-harbor-db:5432
                                      │
                          ./postgres-data
```

应用端口和 PostgreSQL 端口均不映射到宿主机。应用只接受 Traefik 转发，数据库只在内部 Docker 网络中可达。

## 首次准备

保留现有主编排不变，将完整软件港项目放到：

```text
/opt/alist-web
```

生成生产环境密钥时，后台密码通过标准输入传给脚本，不写入 shell 历史：

```bash
cd /opt/alist-web
read -rsp '软件港后台密码: ' ADMIN_PASSWORD
printf '%s' "$ADMIN_PASSWORD" | docker run --rm -i \
  -v "$PWD:/app:ro" \
  node:22-alpine node /app/deploy/generate-production-env.mjs soft.netioi.com > .env
unset ADMIN_PASSWORD
chmod 600 .env
```

`.env` 包含数据库随机密码、管理员密码哈希、会话签名密钥和 AList 凭据加密密钥。不要上传或提交该文件。
变量结构可参考项目根目录的 `.env.production.example`，但示例值不可直接用于生产环境。

PostgreSQL 18 Alpine 使用 UID/GID 70。首次启动前运行幂等的目录准备脚本：

```bash
sudo /opt/alist-web/deploy/prepare-host.sh
```

## 配置检查与启动

```bash
cd /opt/alist-web
docker compose config --quiet
docker compose build app
docker compose up -d db app
docker compose ps db app
curl -fsS https://soft.netioi.com/api/health
```

首次启动使用空数据库。登录 `https://soft.netioi.com/admin.html` 后，在后台填写 AList 专用账号和密码，保存并执行一次同步即可重建软件目录索引。

公网 Compose 默认启用每 6 小时自动同步。应用启动后等待 6 小时再执行第一次自动任务；任务会扫描目录并在同一流程中事务应用，低置信度文件仍进入待确认中心。自动任务不会修改 AList 中的文件，可在后台状态中查看下次执行时间。

## 数据备份

不能把运行中的 PostgreSQL 数据目录直接当成一致性备份。应先生成逻辑备份，再由现有 Rclone 备份任务复制：

```bash
sudo /opt/alist-web/deploy/backup-postgres.sh
```

建议把该命令加入宿主机每日定时任务。备份文件保存在 `/opt/alist-web/backups`，脚本默认保留 14 天。

## 更新

```bash
cd /opt/alist-web
docker compose build --pull app
docker compose up -d --no-deps app
curl -fsS https://soft.netioi.com/api/health
```

软件港和 PostgreSQL 已排除 Watchtower 自动更新，避免未经验证的应用重建或数据库大版本变化。

## 回滚

更新前保存项目目录、当前 compose 和一份 PostgreSQL 逻辑备份。应用代码回滚后重新构建：

```bash
cd /opt/alist-web
docker compose build app
docker compose up -d --no-deps app
```

如果仅应用容器启动失败，停止 `software-harbor` 不会影响 AList、Traefik、Portainer、3x-ui 或数据库：

```bash
docker compose stop app
```

数据库恢复属于覆盖操作，应在确认备份文件和维护窗口后单独执行。
