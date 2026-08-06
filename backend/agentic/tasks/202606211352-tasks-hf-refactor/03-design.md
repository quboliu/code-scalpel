# 03 方案设计

## 文档信息

- Task ID: 202606211352-tasks-hf-refactor
- 需求标题: Tasks 子页面 HF 化展示重构
- 日期: 2026-06-21
- 负责人: Codex

## 1. 设计目标

- 让目标页面与 `codesets`、`tasks`、`studio` 金标准保持一致：`PageHeader`、左侧 faceted `FilterRail`、密集内容区、统一按钮和空态。
- 所有业务功能保留，不改 API 与数据流。
- 例程页面文案接入 i18n，保留 EN/ZH。
- 避免 amber/yellow/gold 主题化，主操作继续使用默认黑色 `Button`。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在每个目标页面内直接复用 `hf/` 组件，保留现有业务 hook 和 handler | 范围最小，功能风险低，符合 presentation-only | 页面内会有少量重复辅助函数 | 采用 |
| B | 先抽新的 Tasks 专属页面框架和数据表组件 | 长期复用更强 | 触及范围大，容易影响其它页面，超出本次限制 | 不采用 |
| C | 修改全局布局或 Tasks layout 统一承载所有页头 | 结构更集中 | 用户要求不动其它页面或全局，可能改变总览页 | 不采用 |

## 3. 最终方案

### 3.1 方案说明

- `tasks/all`: 用 `PageHeader` 加刷新动作；类型/状态/语言筛选转为 `FilterRail`，内容区保留搜索、移动端筛选折叠、active chips 和 `TaskRow`。
- `tasks/agent`: 用 `PageHeader`、`AssetGrid`、`AssetCard` 呈现摘要和最近会话；工具统计保留表格但改为 HF 中性边框密集表；Token 与 workflow 改为中性/密集面板。
- `tasks/routines`: 用 `PageHeader`、KPI `AssetCard`、`FilterRail` 和密集行呈现例程；保留 create form、fork、trigger、pause/play、delete；新增类型/来源/状态筛选和搜索只作用于本地展示。
- `tasks/routines/[id]`: 用 `PageHeader`、信息卡片、指令面板、运行历史密集行；保留轮询与“查看轨迹”链接。
- `tasks/services`: 用 `PageHeader` 和 `AssetCard`/中性卡片呈现服务、快捷入口、Worker 池、指标；保留外部链接与刷新。
- `i18n`: 补充例程列表、详情、表单、状态与操作文案的 EN/ZH key。

### 3.2 选择理由

- 直接复用现有 `hf/` 组件可满足“借皮不借骨”和“不可丢功能”。
- 不抽公共新框架，避免扩大影响面。
- 新增筛选只在例程页本地完成，不改变后端契约。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 全部任务页 HF 化 | AFK | — | 1,5 | 静态检查搜索、筛选、`TaskRow`、停止/打开仍存在 |
| S-2 | Agent 与 Services 观测页 HF 化 | AFK | — | 2,5 | 静态检查轮询 query、刷新、链接、表格/卡片内容仍存在 |
| S-3 | 例程列表与详情 HF 化 + i18n | AFK | — | 3,4,5 | 静态检查 create/update/trigger/remove/fork、详情历史和 EN/ZH key |
| S-4 | 文档与验证闭环 | AFK | S-1,S-2,S-3 | 5 | 记录未运行 build/npm 的原因和人工审查结果 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（页面展示） | 五个目标页面改为 HF 页面骨架 | 保留原 hook、query、mutation、handler |
| 代码（i18n） | 补充 routine 相关 key | 支持 EN/ZH |
| 接口 | 无 | 不改请求/响应 |
| 配置 | 无 | 不改 Tailwind、Next 配置、全局 CSS |
| 文档 | 任务闭环文档 | 满足 AGENTS 工作流 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 既有 API client 调用保持不变。

### 6.2 数据结构变更

- 无。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是，业务数据和操作不变。
- 前端兼容: 页面结构和 CSS class 改变；路由、查询参数和操作入口保留。
- 数据兼容: 无影响。
- 部署兼容: 无影响。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 代码未构建导致类型错误遗漏 | reviewer 构建失败 | 做静态阅读和局部 TS 语法自查 | reviewer build 输出 |
| 本地筛选新增导致用户找不到例程 | 展示结果误过滤 | 提供清除筛选、移动端 FilterRail 和搜索框 | 页面筛选结果 |
| 颜色去金后语义弱化 | 降级/失败状态不清楚 | 失败用 red/rose，成功用 emerald，运行用 cyan，来源用 neutral/violet/sky | 截图审查 |

## 9. 回滚方案

### 9.1 回滚条件

- 页面构建失败且无法快速修复。
- reviewer 截图发现关键功能入口消失。
- i18n 出现大量 key 泄漏。

### 9.2 回滚步骤

1. 回滚本任务修改的目标页面和 `i18n.tsx`。
2. 保留任务文档，记录未闭环原因。
3. 重新按单页切片修复并验证。

### 9.3 回滚影响

- 回滚后仅恢复旧 UI；任务、例程、服务功能仍按原实现工作。

## 10. 验证方案

### 10.1 构建验证

- 用户明确禁止运行 build/npm，因此本任务不执行构建。

### 10.2 测试验证

- 不运行 npm/test。用静态审查确认 import、handler 和数据流未删除。

### 10.3 冒烟验证

- 不启动本地服务，不截图。reviewer 后续 build/deploy/screenshot。
- 本任务交付前做代码层冒烟清单：每页 query、mutation、筛选、操作入口保留。

### 10.4 监控观察点

- 页面 console error、React hydration、轮询请求、SSE live stream、例程 mutation toast、外部服务链接。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅目标页面展示和 i18n 文案。
- 需补充事项: 无需扩展 `hf/` 组件，若实现中发现必须扩展，会在交付说明单独记录。
