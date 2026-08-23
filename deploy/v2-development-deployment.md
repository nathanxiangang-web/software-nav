# 软件港 V2 开发环境部署检查单

目标环境：`192.168.5.15`，systemd 服务 `software-harbor.service`，应用目录 `/opt/software-harbor`，PostgreSQL 数据库 `software_harbor`。

## 影响范围

- 首次启动 V2 会执行数据库迁移版本 2，新建 `software_v2`、`software_release`、`software_asset`、`sync_job`、`sync_change`、`audit_log` 等表。
- 迁移会把现有 V1 软件和文件复制到 V2 表，并记录稳定映射。
- V1 的 `software`、`assets`、`sync_runs` 不删除、不改名，验证期继续保留。
- Web 服务重启期间会有数秒不可访问；不会修改 AList 或网盘文件。
- V2 上线后的目录同步改为“扫描预览 → 确认应用”。

## 部署前

1. 记录当前服务状态与健康检查结果。
2. 用 `pg_dump -Fc` 备份整个 `software_harbor` 数据库，并校验备份文件非空。
3. 归档当前 `/opt/software-harbor`，排除 `node_modules` 和运行日志。
4. 将新版本上传到同目录旁的临时目录，安装锁定依赖并运行测试。

## 切换与验证

1. 短暂停止 `software-harbor.service`。
2. 原子切换应用目录后启动服务；V2 迁移由单实例、数据库顾问锁保护。
3. 检查 `/api/health`、`/api/catalog`、`/admin.html`。
4. 验证 V1 表仍存在，迁移版本为 2，V2 软件/版本/文件数量合理。
5. 后台只执行一次“扫描目录并预览”，先检查差异，不立即应用。
6. 确认新增、移动、待确认和缺失候选符合预期后，再应用预览。

## 回滚

- 仅应用异常：停止服务，切回旧应用归档，重新启动；V1 表仍完整，可由旧版继续读取。
- 数据也需完全回退：先停止服务，再从部署前 `pg_dump` 恢复整个数据库。该步骤会覆盖部署后的后台编辑和同步结果，必须单独确认。
- V2 新表在验证期不主动删除，避免将可恢复问题变成不可恢复问题。

## 验收标准

- 健康检查返回 PostgreSQL 正常。
- 首页软件数量与 V1 迁移数量一致或有可解释差异。
- 软件卡片可进入 `/software/<slug>`，详情包含推荐下载和历史版本。
- 管理后台可查看 Software / Release / Asset 数量、待确认中心和同步历史。
- 同一目录连续扫描时，第二次以 `UNCHANGED` 为主；首次缺失仅为 `MISSING_CANDIDATE`，连续第二次才为 `MISSING`。
