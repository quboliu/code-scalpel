# 01 需求分析

## 文档信息

- Task ID: 202606010407-studio-frontend-page
- 需求标题: Studio 前端页（/studio）
- 日期: 2026-06-01
- 负责人: Codex
- 关联需求/工单: 用户对话「实施任务 S3b：Studio 前端页（/studio）」

## 1. 需求背景

### 1.1 业务背景

Studio 是当前用户「我的创作」之家，用来跨类型聚合本人创建的 DiagramSet 图与 Document 文档。根据 ADR `docs/adr/0010-studio-user-creation-home.md`，Studio 是顶级导航同级项，不强制作为首页；Draw / Doc workbench 退化为纯编辑器，发布动作留在编辑器内。

### 1.2 触发原因

后端已提供 owner 隔离后的聚合接口 `GET /api/v1/studio/assets`，前端需要补齐导航入口、API client、i18n 文案与 `/studio` 页面。

### 1.3 当前痛点

- 用户没有一个聚合视图查看自己的图与文档创作。
- 图与文档入口分散在各自页面或 workbench，缺少跨类型筛选、搜索和继续编辑入口。
- 顶部导航没有 Studio 入口。

## 2. 目标与非目标

### 2.1 目标

- 在 `web/app/src/lib/api.ts` 增加类型化 `api.studio.listAssets(params)`。
- 在 `web/app/src/lib/i18n.tsx` 增加 `layout.studio` 与 Studio 页面中英文文案。
- 在 `web/app/src/components/layout/top-navbar.tsx` 增加 `/studio` 顶级导航项。
- 新建 `web/app/src/app/(dashboard)/studio/page.tsx`，实现跨类型列表、筛选、搜索、分页、创建入口、卡片点击进入编辑器，以及空/错/载态。

### 2.2 非目标

- 不改后端接口、数据结构、权限或 owner 隔离逻辑。
- 不改 Draw / Doc workbench 内部逻辑。
- 不为 Doc workbench 自行增加按 id 深链；仅保留 TODO 指向 S5。
- 不新增创作实体、标签、发布流程或公共库逻辑。

## 3. 用户故事（User Stories）

1. 作为已登录创作者，我希望在 Studio 看到自己所有图与文档，以便从一个入口继续创作。
2. 作为已登录创作者，我希望按类型、状态和搜索关键字筛选创作，以便快速找到目标资产。
3. 作为已登录创作者，我希望点击图卡片进入 Draw 并加载对应图，以便继续编辑已有 DiagramSet。
4. 作为已登录创作者，我希望点击文档卡片进入 Doc workbench，以便继续文档创作。
5. 作为已登录创作者，我希望从 Studio 新建图或文档，以便不必先理解具体 workbench 路由。
6. 作为已登录创作者，我希望看到草稿、已发布和未发布改动状态，以便判断下一步是否需要发布。
7. 作为已登录创作者，我希望在没有创作或加载失败时看到清楚提示和下一步动作，以便继续操作。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 类型筛选、状态筛选、搜索关键字、分页/加载更多、卡片点击、新建菜单选择。
- 系统输入: `GET /api/v1/studio/assets?type=&status=&q=&page=&page_size=` 响应。
- 依赖输入: 本地 JWT 由现有 `fetchApi` 注入 Authorization header。

### 4.2 输出

- 页面/接口输出: `/studio` 页面展示当前用户资产卡片、状态、更新时间、空/错/载态。
- 数据输出: 无新增持久化数据。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/components/layout/top-navbar.tsx`
- `web/app/src/app/(dashboard)/studio/page.tsx`

### 5.2 涉及接口

- 新增前端调用：`GET /studio/assets`（由 `resolveApiBase()` 归一到 `/api/v1/studio/assets`）。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无前端本地存储新增；只读取后端返回字段。

### 5.5 涉及部署/运维

- 仅前端代码变更，随 web app 构建发布。

## 6. 约束条件

- 技术约束: Next.js 14 App Router、React 18、TypeScript、Tailwind；严格类型，不臆造后端字段。
- 时间约束: 本任务只完成 S3b 页面，不包含 S5 Doc 深链。
- 兼容性约束: 保留现有 `/workbench/draw#load-diagram=<id>` 协议；Doc 暂跳 `/workbench/doc`。
- 安全/权限约束: 依赖后端 owner 隔离；前端不得绕过现有 auth header 注入。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Studio i18n 命名空间已有 generation 相关 key | 页面文案语义混淆或覆盖旧文案 | 中 | 新增 key 使用 `studio.assets.*` 前缀，不复用旧 `studio.status.*` |
| Doc workbench 无 id 深链 | 点击文档不能直接打开指定文档 | 高 | 按需求只跳 `/workbench/doc`，代码 TODO 标注待 S5 接 `?doc=<id>` |
| 后端运行环境不可用 | 无法做真实接口冒烟 | 中 | 至少执行 TypeScript / build 验证；交付中记录未验证项 |
| 分页与筛选状态交互不一致 | 用户看到旧页或重复资产 | 中 | 筛选/搜索变化重置页码与列表；加载更多按 page 追加 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | API client | `api.studio.listAssets` 类型化调用 `/studio/assets` 并支持 type/status/q/page/page_size | US-1, US-2 |
| AC-2 | i18n | `layout.studio` 与 Studio 页面文案均有中英 key，组件无硬编码中文 UI 文案 | US-1 至 US-7 |
| AC-3 | 导航 | 顶部导航新增 `/studio`，位置靠近创作类入口，active 状态正常 | US-1 |
| AC-4 | 列表与筛选 | `/studio` 可加载资产，支持类型、状态、debounce 搜索和分页/加载更多 | US-1, US-2 |
| AC-5 | 卡片信息 | 卡片展示标题、kind/engine、状态、未发布改动标记、相对更新时间 | US-6 |
| AC-6 | 路由行为 | 图跳 `/workbench/draw#load-diagram=<id>`；文档跳 `/workbench/doc` 并保留 S5 TODO | US-3, US-4 |
| AC-7 | 新建入口与状态 | 新建菜单跳 Draw/Doc；空、加载、错误状态可用 | US-5, US-7 |
| AC-8 | 验证 | 至少通过前端类型/构建检查，若无法冒烟需说明原因 | 全部 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户进一步确认；Doc 深链明确不在本期。
- 是否存在阻塞: 暂无。
