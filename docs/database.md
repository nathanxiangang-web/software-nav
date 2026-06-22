# 数据库设计说明

本文从 `docs/product.md` 拆分而来，作为数据库、Prisma 模型和后续迁移的实现约束。

## 技术约束

- V1 数据库使用 MySQL。
- ORM 使用 Prisma。
- 真实下载地址只存数据库，不写死在前端源码。
- 后台可维护软件、分类、标签、替代软件、下载链接、系统配置和下载日志。

## 表清单

### users

管理员表。

| 字段 | 说明 |
| --- | --- |
| id | 主键 |
| username | 登录用户名，唯一 |
| passwordHash | 加密后的密码 |
| role | 管理员角色 |
| createdAt | 创建时间 |
| updatedAt | 更新时间 |

### categories

软件分类表。

| 字段 | 说明 |
| --- | --- |
| id | 主键 |
| name | 分类名称 |
| slug | URL 别名，唯一 |
| icon | 分类图标 |
| description | 分类说明 |
| sortOrder | 排序值 |
| isVisible | 是否显示 |
| createdAt | 创建时间 |
| updatedAt | 更新时间 |

### tags

软件标签表。

| 字段 | 说明 |
| --- | --- |
| id | 主键 |
| name | 标签名称 |
| slug | 标签 slug，唯一 |
| createdAt | 创建时间 |
| updatedAt | 更新时间 |

### software

软件主表。

| 字段 | 说明 |
| --- | --- |
| id | 主键 |
| name | 软件名称 |
| slug | URL 别名，唯一 |
| icon | 软件图标或图标标识 |
| shortDesc | 一句话简介 |
| system | 适用系统 |
| license | 软件性质 |
| rating | 推荐指数 |
| notice | 注意事项 |
| isRecommended | 是否装机必备 |
| isHot | 是否热门 |
| sortOrder | 排序值 |
| status | draft / published / hidden |
| categoryId | 所属分类 |
| createdAt | 创建时间 |
| updatedAt | 更新时间 |

### software_tags

软件和标签关联表。

| 字段 | 说明 |
| --- | --- |
| softwareId | 软件 ID |
| tagId | 标签 ID |

### software_alternatives

替代软件关联表。

| 字段 | 说明 |
| --- | --- |
| softwareId | 当前软件 ID |
| alternativeId | 替代软件 ID |

### download_links

下载链接表，是隐藏真实链接和后续做链接健康检查的核心表。

| 字段 | 说明 |
| --- | --- |
| id | 主键 |
| softwareId | 所属软件 |
| label | 按钮名称 |
| type | alist / official / github / backup / store / winget / other |
| targetUrl | 当前实际跳转链接或命令，数据库列名 target_url |
| alistPath | AList 文件路径，数据库列名 alist_path |
| storageType | 115 / 移动云盘 / 本地 / OSS 等存储类型，数据库列名 storage_type |
| isSigned | 是否带 sign，数据库列名 is_signed |
| signExpire | sign 过期时间，0 表示不失效，数据库列名 sign_expire |
| targetKind | url / command |
| isPrimary | 是否主下载 |
| isActive | 是否启用 |
| sortOrder | 排序值 |
| downloadCount | 下载次数 |
| lastCheckedAt | 最后检查时间，数据库列名 last_checked_at |
| lastStatus | 最后检查状态，数据库列名 last_status |
| failCount | 连续失败次数，数据库列名 fail_count |
| remark | 后台备注 |
| createdAt | 创建时间 |
| updatedAt | 更新时间 |

这些字段为后续功能预留：每日检查链接、连续失败 3 次标红、批量重新生成 AList 链接、批量替换域名。
### download_logs

下载日志表。成功和被拦截的请求都要记录。

| 字段 | 说明 |
| --- | --- |
| id | 主键 |
| softwareId | 软件 ID |
| downloadLinkId | 下载链接 ID |
| ip | 客户端 IP |
| userAgent | User-Agent |
| referer | Referer |
| status | allowed / blocked |
| reason | ok / 限流原因 / 拦截原因 |
| createdAt | 创建时间 |

### settings

系统配置表。

| 字段 | 说明 |
| --- | --- |
| id | 主键 |
| key | 配置键，唯一 |
| value | 配置值 |
| description | 配置说明 |
| createdAt | 创建时间 |
| updatedAt | 更新时间 |

## 关系要求

- 一个分类可以有多个软件。
- 一个软件属于一个分类。
- 一个软件可以有多个标签。
- 一个标签可以关联多个软件。
- 一个软件可以有多个替代软件。
- 一个软件可以有多个下载链接。
- 一个下载链接可以有多条下载日志。

## 初始配置项

```text
download_same_software_cooldown_seconds = 30
download_ip_limit_per_minute = 10
download_ip_limit_per_hour = 100
block_bad_user_agents = true
require_referer = false
```


### download_link_checks

用于记录每一次下载链接检查或测速结果，保留历史数据，方便后续做趋势、告警和失败排查。

| 字段 | 说明 |
| --- | --- |
| id | 主键 |
| downloadLinkId | 关联 download_links，可为空，数据库列名 download_link_id |
| softwareId | 关联 software，可为空，数据库列名 software_id |
| targetUrl | 本次实际测速链接，数据库列名 target_url |
| status | ok / failed |
| httpStatus | HTTP 状态码，数据库列名 http_status |
| latencyMs | 本次请求总耗时毫秒，数据库列名 latency_ms |
| bytesRead | 实际读取字节数，数据库列名 bytes_read |
| speedBytesPerSec | 估算读取速度，数据库列名 speed_bytes_per_sec |
| checkedAt | 检查时间，数据库列名 checked_at |
| errorMessage | 失败原因，数据库列名 error_message |

配合 download_links 的 lastCheckedAt、lastStatus、failCount 使用：最近状态写主表，完整历史写 download_link_checks。

### download_rate_limits

用于保存后端限流状态，不依赖前端 localStorage，也不依赖进程内存。下载接口会先查这张表，再决定是否允许跳转。

| 字段 | 说明 |
| --- | --- |
| scopeKey | 限流键，例如 ip:192.168.5.12 或 ip:192.168.5.12:software:1，数据库列名 scope_key |
| scopeType | ip / software，数据库列名 scope_type |
| ip | 客户端 IP |
| softwareId | 关联软件 ID，数据库列名 software_id |
| minuteStartedAt | 分钟窗口开始时间，数据库列名 minute_started_at |
| minuteCount | 分钟窗口内请求次数，数据库列名 minute_count |
| hourStartedAt | 小时窗口开始时间，数据库列名 hour_started_at |
| hourCount | 小时窗口内请求次数，数据库列名 hour_count |
| lastAllowedAt | 最近一次允许下载时间，数据库列名 last_allowed_at |
| lastSeenAt | 最近一次命中限流逻辑时间，数据库列名 last_seen_at |
| lastReason | 最近一次判定原因，数据库列名 last_reason |

当前策略：同一软件 2 秒内的浏览器重复请求会继续跳转但不重复计数；2 秒后到 30 秒内再次请求会拦截；IP 每分钟最多 10 次、每小时最多 100 次。
