# 02 现状分析

## 文档信息

- Task ID: 202606010407-studio-frontend-page
- 需求标题: Studio 前端页（/studio）
- 日期: 2026-06-01
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/...`
- 关键服务: `web/app/src/lib/api.ts`
- 关键页面: `web/app/src/app/(dashboard)/diagram-sets/page.tsx`、`web/app/src/app/(dashboard)/doc-collections/page.tsx`、`web/app/src/app/(dashboard)/workbench/draw/page.tsx`、`web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- 配置位置: 无新增配置。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/lib/api.ts` | 统一 API client，`fetchApi` 注入 Bearer token 并做错误处理 | 是 |
| `web/app/src/lib/i18n.tsx` | 中英文文案表与 `useI18n()` | 是 |
| `web/app/src/components/layout/top-navbar.tsx` | 顶级导航 | 是 |
| `web/app/src/app/(dashboard)/diagram-sets/page.tsx` | dashboard 图集页风格参考 | 否 |
| `web/app/src/app/(dashboard)/workbench/draw/DrawShell.tsx` | 已支持 `#load-diagram=<id>` 深链 | 否 |
| `web/app/src/app/(dashboard)/workbench/doc/page.tsx` | Doc workbench 当前自选第一篇 draft，无 id 深链 | 否 |
| `docs/adr/0010-studio-user-creation-home.md` | Studio 产品与架构决策 | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户进入 dashboard 页面
  -> App Router 渲染 client page
  -> 页面调用 api.* 方法
  -> fetchApi 注入 Authorization 并请求 /api/v1/*
  -> 页面根据 loading/error/items 渲染
```

### 2.2 关键调用说明

- `api.ts` 中 `fetchApi<T>()` 统一走 `fetchRaw()`，后者读取 localStorage `token` 并拼接 `resolveApiBase()`。
- `api.diagramSets.list()` 已使用 `URLSearchParams` 拼 query，可作为 `studio.listAssets()` 的直接范式。
- Draw 深链接收端已在 `DrawShell` 中解析 hash `load-diagram`，调用 `api.diagramSets.get(id)` 加载图。
- Doc workbench 当前启动时拉 `api.docCreation.listDrafts()` 并选择第一篇，不接收 query/hash 指定文档。

## 3. 当前实现机制

### 3.1 功能行为

- 图集公共/管理视图在 `/diagram-sets`，不是「我的创作」聚合视图。
- 文档集合视图在 `/doc-collections`，也不是跨类型 Studio。
- `/workbench/draw` 与 `/workbench/doc` 是创作入口；Draw 已有从图集详情进入编辑器的深链协议。

### 3.2 关键逻辑

- 顶栏 `navItems` 是组件内数组，图标使用 lucide-react。
- i18n 是单文件 messages 表，`t(key, vars)` 支持简单 `{name}` 插值。
- dashboard 页面多用 `rounded-md/xl`、`border-border`、`bg-card/background`、小字号和网格卡片。

### 3.3 已有保护/约束

- `fetchApi` 对非 2xx 抛 `ApiError`，前端页面可显示 `error.message`。
- `resolveApiBase()` 处理本机与局域网访问时的 API host。
- TopNavbar 的 active 判断支持子路径。

## 4. 已知问题

- 当前没有 `/studio` 页面与导航入口。
- `studio.*` i18n namespace 已被旧 generation artifact 文案占用，新增页面文案需要更具体 key。
- Doc workbench 不支持按 id 深链，本任务不能修改其内部逻辑。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- API client、i18n、TopNavbar、dashboard App Router 页面。

### 5.2 相关接口

- 后端已就绪：`GET /api/v1/studio/assets?type=all|diagram|doc&status=all|draft|published&q=&page=&page_size=`。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 前端不直接访问表；只消费接口返回 `{ items, total, page, page_size }`。

## 6. 上下游影响

### 6.1 上游依赖

- 后端 Studio API 必须按约定返回 owner 隔离后的资产列表。
- 认证 token 仍由 localStorage `token` 提供。

### 6.2 下游影响

- 用户可从顶栏进入 `/studio`。
- 图资产卡片会进入 Draw 深链；文档资产卡片暂进入 Doc workbench 默认行为。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，缺少 Studio 前端入口与页面。
- 主要缺口: API client、文案、导航、页面状态与交互。
- 后续设计重点: 复用现有 API/fetch/i18n/导航范式；控制范围，不改 workbench 内部。
