# 01 需求分析

## 文档信息

- Task ID: 202606010548-studio-s5-publish-entrypoints
- 需求标题: Studio S5 入口深链与编辑器内公共发布
- 日期: 2026-06-01
- 负责人: Codex
- 关联需求/工单: 用户对话中的“实施任务 S5”

## 1. 需求背景

### 1.1 业务背景

Studio 的资产列表、后端发布闭环、Draw 服务端持久化与 Doc 工作台已具备基础能力。当前缺口在于用户从 Studio 进入资产后无法稳定打开目标文档，且编辑器内还没有面向公共库的发布与下架入口。

### 1.2 触发原因

后端已经提供图和文的 publish / unpublish 契约，需要前端把入口、状态读取和操作控件接起来。同时 Doc 工作台已有名为 Publish 的按钮，但实际含义是导出到 Codeset 文件树，需改名为 Export to Space，避免与公共发布混淆。

### 1.3 当前痛点

- Studio 文档卡片点击只进入 Doc 工作台默认页，无法按文档 id 深链打开。
- Doc 编辑器内“Publish”按钮语义与新公共发布冲突。
- Doc 和 Draw 编辑器内缺少公共发布态展示、发布、下架和未发布改动提示。
- Draw 发布接口要求 expected_version_no，前端必须从当前服务端图详情读取后再提交。

## 2. 目标与非目标

### 2.1 目标

- 新增前端 API 封装：diagramSets.publish / unpublish、documents.publish / unpublish。
- Studio 文档卡片深链到 `/workbench/doc?doc=<id>`，Doc 工作台按 query 参数打开目标文档。
- Doc 工作台保留导出到 Space 对话框，但按钮文案改为 Export to Space。
- Doc 工作台新增公共发布 / 下架控件，展示发布态与未发布改动。
- Draw 工作台新增仅对服务端 active 图可用的公共发布 / 下架控件，并处理 expected_version_no 与 409。
- 中英文文案走 i18n，不新增硬编码业务文案。
- 在 `web/app` 运行 `npm run build`。

### 2.2 非目标

- 不修改后端接口、数据库、权限模型或发布规则。
- 不改变 Doc 自动保存、Doc Export to Space 对话框、Draw 服务端自动保存机制。
- 不实现公共库浏览页或分享页。
- 不臆造后端字段；仅使用用户提供契约和现有详情字段。

## 3. 用户故事

1. 作为 Studio 用户，我希望点击文档卡片后打开对应文档，以便从资产列表直接继续编辑目标内容。
2. 作为 Doc 编辑用户，我希望把当前文档发布到公共库或下架，以便控制公共可见版本。
3. 作为 Doc 编辑用户，我希望现有导出到项目文件树的操作被标为 Export to Space，以便与公共发布区分。
4. 作为 Draw 编辑用户，我希望把当前服务端图发布到公共库或下架，以便复用和公开图资产。
5. 作为 Draw 编辑用户，我希望看到未发布改动提示，以便知道当前编辑内容是否已同步到公开版本。
6. 作为前端维护者，我希望 API 调用类型化并复用现有 fetchApi 机制，以便后续调用一致、可维护。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 点击 Studio 文档卡片、点击 Doc / Draw 发布或下架按钮、点击原导出按钮。
- 系统输入: URL query `doc`、当前 document id、当前 diagram activeId、服务端详情返回的发布指针和未发布改动字段。
- 依赖输入: 后端 `/api/v1/diagrams/:id`、`/api/v1/diagrams/:id/publish`、`/api/v1/diagrams/:id/unpublish`、`/api/v1/documents/:id`、`/api/v1/documents/:id/publish`、`/api/v1/documents/:id/unpublish`。

### 4.2 输出

- 页面输出: Doc / Draw 顶栏新增公共发布控件、发布态、未发布改动提示；Doc 导出按钮改名。
- 数据输出: 前端请求 publish / unpublish 后更新本地发布态。
- 日志/指标输出: 无新增埋点；失败通过 toast 给用户反馈。

## 5. 影响范围

### 5.1 涉及模块

- `web/app/src/lib/api.ts`
- Studio 资产页
- Doc 工作台页面与 Shell 顶栏
- Draw Shell 与 TopToolbar
- i18n 文案表

### 5.2 涉及接口

- 新增前端调用封装，不新增后端接口。
- Draw publish 必须带 `expected_version_no`。
- Doc publish MVP 不带 `expected_revision_id`，但 API 封装保留可选参数。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 不改数据结构；只消费现有发布态字段。

### 5.5 涉及部署/运维

- 仅前端构建产物变化。

## 6. 约束条件

- 技术约束: Next.js 14 / React 18 / TypeScript / Tailwind；复用现有 fetchApi、ApiError、toast、i18n。
- 时间约束: 当前任务内完成最小闭环。
- 兼容性约束: 保持 Doc 自动保存、Export to Space、Draw 自动保存行为不退化。
- 安全/权限约束: 发布权限由后端判断，前端不绕过鉴权。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Doc query 深链与默认加载第一篇竞态 | 可能仍加载第一篇而非目标文档 | 中 | 启动 effect 以 query 为优先输入，只有无 query 时才加载第一篇 |
| Draw 发布时 latest_version_no 缺失或非数字 | 后端 publish 缺 expected_version_no 导致失败 | 中 | 发布前读取详情并校验 latest_version_no；失败 toast |
| 409 冲突提示不清楚 | 用户不知道如何恢复 | 中 | 对 ApiError 409 使用“内容已变化，请重试”文案；Draw 可重取并重试一次 |
| 发布后状态没有刷新 | UI 显示旧状态 | 中 | 使用 publish / unpublish 返回或详情刷新更新本地发布态 |
| Doc 的 Export to Space 与公共 Publish 混排 | 用户误点 | 低 | 文案、按钮色彩和状态提示区分 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | API 封装 | `api.diagramSets.publish/unpublish` 与 `api.documents.publish/unpublish` 存在且类型化 | 6 |
| AC-2 | Doc 深链 | Studio doc 卡片跳 `/workbench/doc?doc=<id>`，Doc 启动优先加载该 id | 1 |
| AC-3 | Export to Space 改名 | 原 Doc `onPublish` 导出按钮显示 Export to Space / 导出到项目，不再显示公共发布语义 | 3 |
| AC-4 | Doc 公共发布 | Doc 顶栏可发布、下架，展示已发布和未发布改动，409 有专门提示 | 2,5 |
| AC-5 | Draw 公共发布 | 有 activeId 时显示/启用发布控件，发布前读取 latest_version_no，成功后状态更新，下架可用 | 4,5 |
| AC-6 | i18n | 新增/调整中英文文案均走 i18n key | 2,3,4,5 |
| AC-7 | 构建 | `npm run build` 在 `web/app` 通过 | 6 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 后端 publish / unpublish 返回形状以用户契约为准，前端只使用 published 指针与 has_unpublished_changes。
- 是否存在阻塞: 无。
