# 03 方案设计

## 文档信息

- Task ID: 202606010407-studio-frontend-page
- 需求标题: Studio 前端页（/studio）
- 日期: 2026-06-01
- 负责人: Codex

## 1. 设计目标

- 用最小前端增量补齐 Studio 聚合页。
- 保持与现有 dashboard 视觉和 API client 范式一致。
- 筛选、搜索、分页逻辑简单可预测。
- 明确保留 Doc 深链限制，不把 S5 工作偷做进本任务。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 直接在 `/studio/page.tsx` 用 `api.studio.listAssets()` 管理本页状态 | 改动少，符合任务范围，容易验证 | 后续若多个页面复用需再抽 hook | 采用 |
| B | 先抽 `useStudioAssets` hook 与组件目录 | 复用性更好 | 本期只有一个页面，抽象会增加文件和决策面 | 不采用 |
| C | 复用图集/文档已有 hooks 再前端合并 | 无需新增 API client | 违背后端聚合接口设计，也可能破坏 owner/status 语义 | 不采用 |

## 3. 最终方案

### 3.1 方案说明

- 在 API client 新增 Studio 类型：资产 kind、status、列表参数与响应。
- 新增 `api.studio.listAssets(params)`，用 `URLSearchParams` 只发送有值参数。
- i18n 增加 `layout.studio` 与 `studio.assets.*` 页面文案，避免覆盖旧 generation `studio.status.*`。
- 顶栏在创作类入口附近加入 `/studio`，图标用 `LayoutGrid`。
- `/studio` client page 自持状态：
  - `type/status/searchInput/debouncedSearch/page/items/total/loading/error`
  - type/status 或 debounce 搜索变化时重置列表并请求第一页
  - 「加载更多」递增 page 并追加 items
- 卡片点击：
  - diagram: `/workbench/draw#load-diagram=<id>`
  - doc: `/workbench/doc`，注释 TODO 待 S5 接 `?doc=<id>` 深链。

### 3.2 选择理由

- 本任务是单页前端接入，直接页面状态比提前抽 hook 更清楚。
- 后端已负责 owner 隔离与跨类型聚合，前端不做二次聚合。
- `studio.assets.*` key 避免与现有 Studio generation 文案混用。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | API 与类型化契约 | AFK | — | US-1, US-2 | TypeScript 编译 |
| S-2 | i18n 与导航入口 | AFK | S-1 | US-1 | 页面构建、顶栏路由可见 |
| S-3 | Studio 列表与筛选搜索 | AFK | S-1, S-2 | US-1, US-2, US-6 | 构建与页面逻辑检查 |
| S-4 | 新建、跳转、状态与分页 | AFK | S-3 | US-3, US-4, US-5, US-7 | 构建与路由检查 |
| S-5 | 验证与闭环文档 | AFK | S-4 | 全部 | `npm run build` 或可用的前端检查 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Studio API client | 新增 listAssets 类型和调用 |
| 代码（UI） | Studio 页面 | 新增 `/studio` 页面，含筛选、搜索、卡片、分页、新建菜单 |
| 代码（导航） | TopNavbar | 新增 `/studio` 顶级导航项 |
| 接口 | 前端消费 `GET /studio/assets` | 后端接口不变 |
| 配置 | 无 | 不新增环境变量 |
| 部署 | 无 | 常规前端构建发布 |
| 文档 | task 文档 | 按仓库纪律落盘 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 前端新增调用 `/studio/assets`。
- 请求: `type?: all|diagram|doc`、`status?: all|draft|published`、`q?: string`、`page?: number`、`page_size?: number`。
- 响应: `{ items: StudioAsset[], total, page, page_size }`。
- 兼容性: 不改变后端与现有前端调用。

### 6.2 数据结构变更

- 新增前端 TypeScript 类型：
  - `StudioAssetKind = 'diagram' | 'doc'`
  - `StudioAssetStatus = 'draft' | 'published'`
  - `StudioAsset`
  - `StudioListAssetsParams`
  - `StudioListAssetsResponse`

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 现有页面、接口不变。
- 前端兼容: 新增路由和导航项；不会改变 `/diagram-sets`、`/doc-collections`、`/workbench/*` 行为。
- 数据兼容: 无数据写入。
- 部署兼容: 只需前端重新构建。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| API 返回异常或字段缺失 | 页面报错或卡片空白 | 类型只使用约定字段；错误态展示可重试 | 浏览器 console、HTTP 状态 |
| 搜索请求过于频繁 | 接口压力和闪烁 | 输入 debounce 后再请求 | 请求频率 |
| i18n key 与旧 Studio key 冲突 | 文案误用 | 使用 `studio.assets.*` | 页面文案 |
| Doc 点击不能指定文档 | 用户可能进入默认文档 | 明示代码 TODO，交付记录 S5 后续 | 后续 S5 issue |

## 9. 回滚方案

### 9.1 回滚条件

- `/studio` 页面构建失败或运行时阻断前端主流程。
- 顶栏新增项导致布局明显溢出且短时间无法修复。

### 9.2 回滚步骤

1. 删除 `/studio` 页面文件。
2. 移除 `api.studio` 类型与调用。
3. 移除 `layout.studio` / `studio.assets.*` 文案与 TopNavbar nav item。

### 9.3 回滚影响

- 回到没有 Studio 前端入口的状态；不影响后端和现有 workbench。

## 10. 验证方案

### 10.1 构建验证

- 在 `web/app` 执行 `npm run build`。

### 10.2 测试验证

- 若 build 受外部环境限制，至少执行 `npx tsc --noEmit` 或记录失败原因。

### 10.3 冒烟验证

- 可用时启动前端并访问 `/studio`。
- 若后端不可用，确认加载/错误态能渲染，不宣称真实接口冒烟通过。

### 10.4 监控观察点

- `/api/v1/studio/assets` HTTP 状态、前端 console、页面空/错/载态。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅改 `web/app/src` 前端与 `agentic/tasks` 任务文档；不 commit。
- 需补充事项: Doc 指定文档深链留待 S5。
