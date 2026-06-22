# 下载流程设计说明

本文从 `docs/product.md` 拆分而来，作为下载按钮、下载路由、限流和日志的实现约束。

## 核心原则

- 前台不能直接展示真实 Alist、网盘或官方下载地址。
- 前台按钮只允许指向本站内部接口：
  - `/download/[softwareSlug]`
  - `/download/link/[id]`
- V1 使用 302 重定向，不做服务端代理下载。
- 只有 `status=allowed` 的下载请求才增加下载次数。
- `targetKind=command` 的链接不走 302 下载，前台显示为复制命令。

## 默认下载流程

```text
用户点击软件卡片上的立即下载
↓
访问 /download/[softwareSlug]
↓
后端查询 software
↓
后端查询该软件的主下载链接
↓
判断软件发布状态和链接启用状态
↓
执行后端限流和 User-Agent 检查
↓
写入下载日志
↓
下载次数 +1
↓
返回 302 重定向到真实下载地址
```

## 指定链接下载流程

```text
用户在详情页点击官方下载 / 网盘下载 / 备用下载
↓
访问 /download/link/[id]
↓
后端查询 download_links.id
↓
判断链接是否存在、是否启用、目标类型是否为 url
↓
执行后端限流和 User-Agent 检查
↓
写入下载日志
↓
下载次数 +1
↓
返回 302 重定向到真实下载地址
```

## 前端冷却

下载按钮点击后：

- 进入 10 秒冷却。
- 冷却期间禁用按钮。
- 显示倒计时，例如 `请等待 9 秒`。
- 冷却只用于改善体验，不能作为安全措施。

## 后端限流

V1 基础规则：

- 同一 IP 下载同一个软件，30 秒内最多 1 次。
- 同一 IP 全站下载，1 分钟内最多 10 次。
- 同一 IP 全站下载，1 小时内最多 100 次。
- 明显异常 User-Agent 直接拦截。
- 下载链接不存在或未启用，返回 404。
- 请求过于频繁，返回 429。
- 明显恶意请求，返回 403。

异常 User-Agent 示例：

```text
curl
wget
python-requests
scrapy
```

## IP 获取优先级

```text
cf-connecting-ip
x-real-ip
x-forwarded-for
remote address
```

使用 Cloudflare 时，优先使用 `cf-connecting-ip`。

## 日志字段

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

`reason` 常见取值：

```text
ok
same_software_cooldown
ip_minute_limit
ip_hour_limit
bad_user_agent
link_not_found
link_disabled
```

## 302 说明

V1 不代理下载，原因：

- 不消耗本站服务器下载带宽。
- 适合大文件。
- 实现简单。
- 后台可以集中维护链接。

注意：普通前台源码不会暴露真实地址，但高级用户仍可能通过浏览器开发者工具或下载器看到最终跳转地址。彻底隐藏真实地址需要服务端代理下载，V1 暂不做。

