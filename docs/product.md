# 电脑常用软件导航站需求文档 V1

## 一、项目名称

电脑常用软件导航站

## 二、项目定位

本项目用于搭建一个类似 360 软件宝库、腾讯软件中心风格的电脑常用软件导航网站。

网站主要面向 Windows 用户，提供常用软件的分类展示、搜索、简介、官方下载入口、网盘下载入口等功能。

项目重点不是做复杂教程站，也不是传统软件下载站，而是做一个干净、直观、可后台维护的软件导航库。

## 三、核心目标

1. 用户打开网站后，可以一眼看到常用软件。
2. 软件按照分类展示，例如装机必备、办公软件、压缩解压、远程控制、系统工具、运维工具等。
3. 每个软件只做简单介绍，不做复杂安装教程。
4. 下载按钮不直接暴露真实 Alist / 网盘链接。
5. 真实下载链接通过后台维护，不需要每次修改源代码。
6. 用户点击下载按钮后，进入本站下载接口，由后端查询数据库后 302 重定向到真实下载地址。
7. 前端下载按钮点击后进入 10 秒冷却。
8. 后端增加下载限流、防刷、日志记录。
9. 后台可以管理软件、分类、标签、下载链接。

## 四、目标用户

1. 普通 Windows 用户。
2. 需要重装系统后快速查找常用软件的用户。
3. 需要办公、截图、解压、远程控制、PDF、网盘、系统工具的用户。
4. 站长本人用于整理和维护常用软件下载入口。

## 五、前端风格要求

前端风格参考 360 软件宝库、腾讯软件中心：

1. 首页信息密度高。
2. 软件分类入口明显。
3. 软件卡片密集排列。
4. 常用软件一眼能看到。
5. 下载按钮清晰。
6. 页面整体简洁，不要广告、弹窗、下载器诱导。

整体风格要求：

* 浅色背景。
* 白色卡片。
* 分类清晰。
* 搜索框明显。
* 按钮突出。
* 软件图标、名称、简介、下载按钮清楚展示。

## 六、技术选型

### 6.1 前端

* Next.js
* TypeScript
* Tailwind CSS
* shadcn/ui
* Lucide Icons

### 6.2 后端

* Next.js API Routes / Route Handlers
* Prisma ORM

### 6.3 数据库

第一版使用 MySQL。

后续如搜索和数据分析需求增强，可考虑 PostgreSQL 或增加搜索服务。

### 6.4 部署

* Linux 服务器
* Docker Compose
* Caddy 或 Nginx 反向代理
* HTTPS
* 后期可开启 HTTP/3 / QUIC

### 6.5 下载存储

* 文件存储在 Alist 挂载的网盘中。
* 本站不直接存放大文件安装包。
* 本站数据库只保存下载链接。
* 前台不直接展示真实下载链接。

## 七、网站页面规划

### 7.1 首页

首页包含：

1. 顶部导航栏。
2. 网站 Logo。
3. 搜索框。
4. 热门关键词。
5. 快捷分类。
6. 装机必备软件区。
7. 热门推荐软件区。
8. 按分类展示软件区。
9. 页脚信息。

首页推荐分类：

* 装机必备
* 浏览器
* 办公软件
* 压缩解压
* 输入法
* PDF工具
* 截图录屏
* 影音播放
* 下载工具
* 网盘同步
* 远程控制
* 系统工具
* 安全工具
* 开发工具
* 运维工具

首页软件卡片字段：

* 软件图标
* 软件名称
* 软件分类
* 软件性质
* 一句话简介
* 推荐指数
* 下载按钮
* 详情按钮

### 7.2 分类页

路径示例：

```text
/category/archive
/category/office
/category/system-tools
```

分类页包含：

1. 分类名称。
2. 分类说明。
3. 分类下软件列表。
4. 标签筛选。
5. 排序功能。

排序方式：

* 默认排序
* 推荐优先
* 最新更新
* 下载最多
* 名称排序

### 7.3 软件详情页

路径示例：

```text
/software/7-zip
/software/potplayer
/software/todesk
```

详情页字段：

```text
软件名称：
软件分类：
适用系统：
软件性质：
推荐指数：
主要作用：
官方下载：
网盘下载：
注意事项：
替代软件：
软件标签：
更新时间：
```

详情页不需要复杂安装教程。

### 7.4 搜索页

路径示例：

```text
/search?q=pdf
/search?q=远程控制
```

搜索范围：

1. 软件名称。
2. 软件简介。
3. 软件分类。
4. 软件标签。
5. 软件性质。

第一版可使用 MySQL LIKE 搜索。

后期可升级 Meilisearch。

### 7.5 下载接口

下载接口不展示页面，主要负责跳转。

默认下载接口：

```text
GET /download/[softwareSlug]
```

示例：

```text
/download/7-zip
```

作用：

* 下载该软件的主下载链接。

指定下载链接接口：

```text
GET /download/link/[id]
```

示例：

```text
/download/link/1001
```

作用：

* 下载指定下载链接。

## 八、后台管理功能

后台路径：

```text
/admin
```

### 8.1 后台登录

后台必须登录后才能访问。

第一版只需要一个管理员账号。

登录要求：

1. 用户名 + 密码登录。
2. 密码必须加密存储。
3. 未登录访问后台，自动跳转登录页。
4. 后台 API 必须校验登录状态。

### 8.2 后台首页

后台首页展示统计信息：

1. 软件总数。
2. 分类总数。
3. 标签总数。
4. 下载链接总数。
5. 今日下载次数。
6. 总下载次数。
7. 异常请求数量。
8. 最近新增软件。
9. 下载最多软件。

### 8.3 软件管理

软件管理功能：

1. 软件列表。
2. 新增软件。
3. 编辑软件。
4. 删除软件。
5. 搜索软件。
6. 按分类筛选。
7. 按标签筛选。
8. 设置是否热门。
9. 设置是否装机必备。
10. 设置发布状态。

软件字段：

```text
软件名称
URL别名 slug
软件图标
软件分类
适用系统
软件性质
推荐指数
一句话简介
注意事项
替代软件
标签
是否装机必备
是否热门
排序值
发布状态
```

发布状态：

```text
draft：草稿
published：已发布
hidden：隐藏
```

### 8.4 分类管理

分类字段：

```text
分类名称
分类 slug
分类图标
分类说明
排序值
是否显示
```

### 8.5 标签管理

标签字段：

```text
标签名称
标签 slug
```

常见标签：

```text
免费
开源
无广告
国产软件
国外软件
装机必备
办公
运维
截图
PDF
远程控制
浏览器
系统工具
```

### 8.6 下载链接管理

这是本项目核心功能。

每个软件可以配置多个下载链接。

下载链接字段：

```text
所属软件
按钮名称
链接类型
真实目标地址
目标类型
是否主下载
是否启用
排序值
下载次数
最后检查时间
最后检查状态
后台备注
```

链接类型：

```text
alist
official
github
backup
store
winget
other
```

目标类型：

```text
url
command
```

示例：

```text
按钮名称：立即下载
链接类型：alist
目标类型：url
真实目标地址：https://alist.example.com/d/software/7zip/7z-x64.exe
是否主下载：是
是否启用：是
```

如果是 WinGet 命令：

```text
按钮名称：WinGet安装
链接类型：winget
目标类型：command
真实目标地址：winget install 7zip.7zip
```

当目标类型为 command 时，前台显示为“复制命令”，不走下载跳转。

### 8.7 下载链接隐藏要求

前台页面不能直接暴露真实下载链接。

前台按钮只能指向本站内部接口：

```text
/download/[softwareSlug]
/download/link/[id]
```

后台列表中默认不完整显示真实地址，只显示域名和部分路径。

例如：

```text
https://alist.example.com/d/soft...7z.exe
```

点击编辑后才能查看完整链接。

## 九、下载逻辑设计

### 9.1 默认下载流程

用户点击软件卡片上的“立即下载”按钮。

流程：

```text
用户点击下载
↓
访问 /download/[softwareSlug]
↓
后端查询 software 表
↓
后端查询该软件的主下载链接
↓
判断链接是否启用
↓
执行后端限流检查
↓
写入下载日志
↓
下载次数 +1
↓
返回 302 重定向到真实下载链接
```

### 9.2 指定链接下载流程

用户在详情页点击多个下载按钮。

例如：

```text
官方下载
网盘下载
备用下载
```

按钮分别指向：

```text
/download/link/1001
/download/link/1002
/download/link/1003
```

后端根据 download_links.id 查询真实链接并跳转。

### 9.3 302 重定向说明

第一版使用 302 重定向，不做服务端代理下载。

原因：

1. 不消耗本站服务器下载带宽。
2. 适合大文件下载。
3. 实现简单。
4. 后台可以集中维护链接。

注意：

1. 前台源码不会暴露真实链接。
2. 但高级用户通过浏览器开发者工具或下载器仍可能看到最终跳转地址。
3. 如果要彻底隐藏真实地址，需要服务端代理下载，但会消耗服务器带宽，第一版不做。

## 十、下载限制设计

### 10.1 前端限制

用户点击下载按钮后：

1. 按钮进入 10 秒冷却。
2. 冷却期间按钮禁用。
3. 显示倒计时。
4. 防止普通用户连续点击。

示例：

```text
立即下载
↓
请等待 10 秒
↓
请等待 9 秒
↓
恢复按钮
```

### 10.2 后端限制

前端限制不能作为安全措施，后端必须做真实限制。

后端限制规则：

1. 同一 IP 下载同一个软件，30 秒内最多 1 次。
2. 同一 IP 全站下载，1 分钟内最多 10 次。
3. 同一 IP 全站下载，1 小时内最多 100 次。
4. 明显异常 User-Agent 直接拦截。
5. 下载链接不存在或未启用，返回 404。
6. 请求过于频繁，返回 429。
7. 明显恶意请求，返回 403。

异常 User-Agent 示例：

```text
curl
wget
python-requests
scrapy
```

### 10.3 IP 获取规则

获取用户真实 IP 时，按优先级读取：

```text
cf-connecting-ip
x-real-ip
x-forwarded-for
remote address
```

如果使用 Cloudflare，优先读取：

```text
cf-connecting-ip
```

### 10.4 下载日志

每次下载请求都要写入日志。

包括成功和拦截请求。

日志字段：

```text
softwareId
downloadLinkId
ip
userAgent
referer
status
reason
createdAt
```

status：

```text
allowed
blocked
```

reason 示例：

```text
ok
same_software_cooldown
ip_minute_limit
ip_hour_limit
bad_user_agent
link_not_found
link_disabled
```

只有 status=allowed 的请求才增加下载次数。

## 十一、数据库设计

### 11.1 users 管理员表

字段：

```text
id
username
passwordHash
role
createdAt
updatedAt
```

### 11.2 categories 分类表

字段：

```text
id
name
slug
icon
description
sortOrder
isVisible
createdAt
updatedAt
```

### 11.3 tags 标签表

字段：

```text
id
name
slug
createdAt
updatedAt
```

### 11.4 software 软件表

字段：

```text
id
name
slug
icon
shortDesc
system
license
rating
notice
isRecommended
isHot
sortOrder
status
categoryId
createdAt
updatedAt
```

### 11.5 software_tags 软件标签关联表

字段：

```text
softwareId
tagId
```

### 11.6 software_alternatives 替代软件关联表

字段：

```text
softwareId
alternativeId
```

### 11.7 download_links 下载链接表

字段：

```text
id
softwareId
label
type
target
targetKind
isPrimary
isActive
sortOrder
downloadCount
lastCheckedAt
lastStatus
remark
createdAt
updatedAt
```

### 11.8 download_logs 下载日志表

字段：

```text
id
softwareId
downloadLinkId
ip
userAgent
referer
status
reason
createdAt
```

### 11.9 settings 系统配置表

字段：

```text
id
key
value
description
createdAt
updatedAt
```

可配置项示例：

```text
download_same_software_cooldown_seconds = 30
download_ip_limit_per_minute = 10
download_ip_limit_per_hour = 100
block_bad_user_agents = true
require_referer = false
```

## 十二、Prisma 模型要求

项目使用 Prisma 管理数据库模型。

数据库使用 MySQL。

Prisma schema 需要包含：

```text
User
Category
Tag
Software
SoftwareTag
SoftwareAlternative
DownloadLink
DownloadLog
Setting
```

关系要求：

1. 一个分类可以有多个软件。
2. 一个软件属于一个分类。
3. 一个软件可以有多个标签。
4. 一个标签可以关联多个软件。
5. 一个软件可以有多个替代软件。
6. 一个软件可以有多个下载链接。
7. 一个下载链接可以有多条下载日志。

## 十三、API 设计

### 13.1 前台接口

获取软件列表：

```text
GET /api/software
```

获取软件详情：

```text
GET /api/software/[slug]
```

搜索软件：

```text
GET /api/search?q=关键词
```

获取分类列表：

```text
GET /api/categories
```

下载默认链接：

```text
GET /download/[slug]
```

下载指定链接：

```text
GET /download/link/[id]
```

### 13.2 后台接口

登录：

```text
POST /api/admin/login
```

退出：

```text
POST /api/admin/logout
```

软件管理：

```text
GET /api/admin/software
POST /api/admin/software
PUT /api/admin/software/[id]
DELETE /api/admin/software/[id]
```

分类管理：

```text
GET /api/admin/categories
POST /api/admin/categories
PUT /api/admin/categories/[id]
DELETE /api/admin/categories/[id]
```

标签管理：

```text
GET /api/admin/tags
POST /api/admin/tags
PUT /api/admin/tags/[id]
DELETE /api/admin/tags/[id]
```

下载链接管理：

```text
GET /api/admin/download-links
POST /api/admin/download-links
PUT /api/admin/download-links/[id]
DELETE /api/admin/download-links/[id]
```

下载日志：

```text
GET /api/admin/download-logs
```

系统配置：

```text
GET /api/admin/settings
PUT /api/admin/settings
```

## 十四、安全要求

1. 后台必须登录才能访问。
2. 后台 API 必须校验管理员身份。
3. 密码不能明文存储。
4. Cookie 必须设置 httpOnly。
5. 生产环境必须开启 HTTPS。
6. 下载接口必须限流。
7. 不能在前端源码中暴露真实下载链接。
8. 后台真实链接展示需要做脱敏处理。
9. 删除操作需要二次确认。
10. 禁止非管理员访问后台数据。
11. 下载链接必须校验 URL 格式。
12. 不提供盗版软件、破解补丁、激活工具下载。

## 十五、SEO 要求

每个软件详情页应生成基础 SEO 信息：

```text
title：软件名称 + 下载 / 软件介绍
description：软件一句话简介
keywords：软件名称、分类、标签
```

分类页也需要基础 SEO：

```text
title：分类名称 + 常用软件推荐
description：该分类下常用软件列表
```

第一版不需要复杂 SEO 插件。

## 十六、日志与统计

第一版统计内容：

1. 总下载次数。
2. 每个软件下载次数。
3. 每个下载链接下载次数。
4. 今日下载次数。
5. 最近下载日志。
6. 被限流次数。
7. 异常 User-Agent 次数。

后台可查看下载日志列表。

下载日志支持筛选：

```text
按软件筛选
按 IP 筛选
按状态筛选
按日期筛选
```

## 十七、部署要求

### 17.1 开发环境

建议使用 Linux 开发环境。

```text
Node.js
pnpm
MySQL
Prisma
Docker
Git
```

### 17.2 生产环境

推荐：

```text
Linux 服务器
Docker Compose
Next.js App
MySQL
Caddy / Nginx
Alist
```

### 17.3 Docker 服务

Docker Compose 至少包含：

```text
app
mysql
caddy 或 nginx
```

后期可增加：

```text
redis
meilisearch
```

## 十八、项目目录建议

```text
software-nav/
├── app/
│   ├── page.tsx
│   ├── category/[slug]/page.tsx
│   ├── software/[slug]/page.tsx
│   ├── search/page.tsx
│   ├── download/[slug]/route.ts
│   ├── download/link/[id]/route.ts
│   └── admin/
│
├── components/
│   ├── SoftwareCard.tsx
│   ├── CategoryNav.tsx
│   ├── DownloadButton.tsx
│   └── AdminLayout.tsx
│
├── lib/
│   ├── prisma.ts
│   ├── auth.ts
│   ├── rate-limit.ts
│   └── download.ts
│
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│
├── public/
│   └── icons/
│
├── docs/
│   ├── product.md
│   ├── database.md
│   ├── download-flow.md
│   └── admin.md
│
├── docker-compose.yml
├── Dockerfile
├── Caddyfile
├── .env.example
└── README.md
```

## 十九、第一版功能范围

V1 必须完成：

1. 首页。
2. 分类页。
3. 软件详情页。
4. 搜索页。
5. 后台登录。
6. 软件管理。
7. 分类管理。
8. 标签管理。
9. 下载链接管理。
10. Alist 下载链接后台维护。
11. `/download/[slug]` 302 跳转。
12. `/download/link/[id]` 302 跳转。
13. 前端下载按钮 10 秒冷却。
14. 后端基础限流。
15. 下载日志。
16. 下载次数统计。
17. Docker Compose 部署。

V1 暂不做：

1. 用户注册。
2. 评论系统。
3. 会员系统。
4. 付费下载。
5. 服务端代理下载。
6. AI 推荐。
7. Web3。
8. 复杂权限系统。
9. 复杂安装教程。
10. 自动抓取软件版本。

## 二十、后续版本规划

### V2

1. Redis 限流。
2. Meilisearch 搜索。
3. 链接健康检查。
4. 图标上传。
5. 下载 token。
6. IP 黑名单。
7. 后台下载报表。
8. 首页缓存优化。

### V3

1. AI 软件推荐。
2. 自动识别软件分类和标签。
3. 自动检测软件官网版本。
4. 软件更新提醒。
5. 用户收藏。
6. 贡献提交审核。
7. CDN 和 HTTP/3 优化。

## 二十一、验收标准

V1 验收标准：

1. 用户可以访问首页并看到软件卡片。
2. 用户可以通过分类查找软件。
3. 用户可以搜索软件。
4. 用户可以打开软件详情页。
5. 用户点击下载按钮后，不直接暴露真实 Alist 链接。
6. 用户点击下载后，由 `/download` 接口跳转到后台配置的真实链接。
7. 管理员可以在后台新增软件。
8. 管理员可以在后台修改软件下载链接。
9. 管理员修改链接后，前台下载按钮立即使用新链接。
10. 前端下载按钮有 10 秒冷却。
11. 后端存在 IP 限流。
12. 下载请求会写入日志。
13. 后台可以查看软件下载次数。
14. 项目可以通过 Docker Compose 在 Linux 上运行。
15. 不需要修改源代码即可新增软件和修改下载链接。

## 二十二、核心原则

1. 前台简单直观。
2. 后台维护方便。
3. 下载链接不写死。
4. 真实链接不直接暴露在前端源码。
5. 不做盗版和破解资源。
6. 第一版先跑通核心流程。
7. 后期再做搜索、限流、统计和体验增强。
