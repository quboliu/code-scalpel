# 03 方案设计

## 文档信息

- Task ID: 202606010548-studio-s5-publish-entrypoints
- 需求标题: Studio S5 入口深链与编辑器内公共发布
- 日期: 2026-06-01
- 负责人: Codex

## 1. 设计目标

- 在不改后端的前提下，把公共发布能力接入 Studio、Doc 和 Draw 的现有前端路径。
- 保留已有 Doc 自动保存、Export to Space 对话框、Draw 自动保存。
- 发布状态以服务端详情和 publish / unpublish 返回为准，避免前端猜测字段。
- 对 409 冲突提供明确可恢复反馈。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在页面组件内直接 fetch 新接口 | 改动少 | 分散鉴权、错误处理和类型，后续复用差 | 否 |
| B | 在 `api.ts` 增加类型化方法，页面只做状态管理 | 符合现有范式，错误处理一致 | 需要补类型 | 是 |
| C | 引入 React Query 管理发布状态 | 缓存和失效更系统 | 当前页面未使用，改动面扩大 | 否 |

## 3. 最终方案

### 3.1 方案说明

- `api.ts` 增加文档与图的 publish / unpublish 方法和最小返回类型。
- Studio 文档卡片改为跳 `/workbench/doc?doc=<id>`。
- Doc 页面用 `useSearchParams` 读取 `doc`，启动优先加载目标 id；无 query 时保留加载第一篇。
- Doc 页面维护 `publishState`，通过 `api.documents.get(docId)` 读取 `published_revision_id` 与 `has_unpublished_changes`，发布 / 下架后用返回值更新状态。
- Doc Shell 把原 `onPublish` 语义改为 `onExportToSpace`，新增公共发布 props。
- Draw Shell 维护 diagram publish state；activeId 变化后读取 `api.diagramSets.get(id)`；发布时先读取最新详情并用 `latest_version_no` 调 publish，409 时重取并重试一次，仍失败则 toast。
- Draw TopToolbar 新增可插入的 publish control，只有 active 图存在时由 shell 传入。
- i18n 新增公共发布、下架、未发布改动、冲突提示、导出到项目等文案；旧 `workbench.doc.shell.publish` 改为 Export to Space 文案或改用新 key。

### 3.2 选择理由

- 保持 API 访问集中，和现有 `fetchApi` / `ApiError` 行为一致。
- 页面级 state 足以覆盖当前 MVP，避免引入新的状态库复杂度。
- Props 拆清 Export to Space 与公共 Publish，可降低后续误用风险。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | API 封装与类型 | AFK | — | 6 | TypeScript build |
| S-2 | Studio 到 Doc 深链 | AFK | S-1 | 1 | 静态检查页面跳转与启动加载逻辑 |
| S-3 | Doc Export 改名与公共发布控件 | AFK | S-1,S-2 | 2,3,5 | build + 状态分支检查 |
| S-4 | Draw 公共发布控件 | AFK | S-1 | 4,5 | build + expected_version_no 路径检查 |
| S-5 | i18n 与验证文档 | AFK | S-3,S-4 | 2,3,4,5,6 | build 与交付核对 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | API 封装 | 新增 documents / diagramSets 的 publish / unpublish |
| 代码（页面级） | Doc 深链 | query `doc` 优先加载 |
| 代码（页面级） | Doc 发布态 | 详情读取 + publish / unpublish + toast |
| 代码（页面级） | Draw 发布态 | activeId 详情读取 + expected_version_no publish |
| 文案 | i18n | Export to Space 与公共发布相关文案 |
| 文档 | task docs | 记录分析、设计、验证和交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无后端接口变更；新增前端调用封装。
- 请求:
  - `POST /diagrams/:id/publish` body `{ expected_version_no: number }`
  - `POST /diagrams/:id/unpublish`
  - `POST /documents/:id/publish` body `{ expected_revision_id?: string }`
  - `POST /documents/:id/unpublish`
- 响应: 前端只依赖对应 published 指针和 `has_unpublished_changes`。
- 兼容性: 保留 `docCreation.publishDraft` 不改。

### 6.2 数据结构变更

- TypeScript 类型补充 `published_version_no`、`published_revision_id`、`has_unpublished_changes` 等可选字段。
- 不改运行时数据结构。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 旧 Export to Space API 与对话框保留。
- 前端兼容: 新控件只在有当前资产 id 时生效；Draw 无 active 图时不显示或不可用。
- 数据兼容: 不迁移数据。
- 部署兼容: 只需重新构建前端。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 返回字段 shape 与契约略有差异 | UI 无法正确更新状态 | 类型只声明必要字段；发布后可回退到详情刷新 | 浏览器错误和 toast |
| Draw 自动保存与发布并发 | 发布的版本不是用户期望最新版本 | 发布前读取详情；如果后端 409 则重取重试一次 | 409 toast 频率 |
| Doc 发布不带 expected_revision_id | 并发冲突检测弱于精确 revision | MVP 按要求允许不带；409 仍提示重试 | 用户反馈 |
| 顶栏空间不足 | 小屏按钮拥挤 | 保持按钮短文案、状态用小 badge | UI 冒烟 |

## 9. 回滚方案

### 9.1 回滚条件

- `npm run build` 不通过且无法在任务内修复。
- 发布控件引入明显运行时错误，影响 Doc / Draw 主编辑流程。

### 9.2 回滚步骤

1. 回退本任务修改的前端文件。
2. 保留或删除本任务文档时按实际交付状态记录。
3. 重新运行 `npm run build` 确认恢复。

### 9.3 回滚影响

- 公共发布入口不可用；已有后端能力不受影响。
- Doc Export to Space 文案可能回到旧 Publish，需另开小修复处理。

## 10. 验证方案

### 10.1 构建验证

- 在 `web/app` 执行 `npm run build`。

### 10.2 测试验证

- 以 TypeScript / lint 构建覆盖新增 props、类型和 i18n key。

### 10.3 冒烟验证

- 静态检查 Studio 文档跳转 URL。
- 静态检查 Doc `?doc=` 优先加载。
- 静态检查 Draw publish 读取 latest_version_no 并处理 409。

### 10.4 监控观察点

- 发布 / 下架请求失败 toast。
- 409 冲突 toast。
- Doc / Draw 启动加载错误。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只改前端与任务文档，不改后端、不 commit。
- 需补充事项: 若后端返回 publish response 外层包裹对象与契约不一致，需后续对齐类型或做兼容映射。
