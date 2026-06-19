# 01 需求分析

## 文档信息

- Task ID: 202606191011-ua-cards-container-focus-fit
- 需求标题: Cards container 展开后视口聚焦
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: UA Cards 全量对标持续迭代

## 1. 需求背景

Cards 视图已经完成 layer container 聚合和 expanded container 内部布局。下一步需要对齐 Understand Anything 的 container 展开体验：用户点击展开 container 后，视口应自动聚焦到该 container，避免用户在大图中手动寻找。

## 2. 目标与非目标

### 2.1 目标

- 点击 collapsed container 展开时，记录一个 pending focus container。
- React Flow 渲染到 expanded container 后，自动将视口居中到该 container。
- 只在展开时触发，不在折叠时误触发。
- 切换 layer/package/overview 后清理 pending focus，避免跨视图乱跳。

### 2.2 非目标

- 不实现 UA 的完整 async layout cache。
- 不改变现有滚轮/触控板缩放逻辑。
- 不改变 Map 视图。

## 3. 用户故事

1. 作为代码地图使用者，我希望展开 container 后视口自动定位到它，以便马上查看内部 package。
2. 作为代码地图使用者，我希望折叠 container 不导致视口跳动，以便操作稳定。
3. 作为维护者，我希望该行为复用 React Flow fit 组件，以便不引入新的全局状态系统。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 点击 container。
- 系统输入: container expanded state、当前 visible nodes。

### 4.2 输出

- 页面输出: 展开后 container 居中或近似居中到视口。
- 数据输出: 无持久化变更。

## 5. 影响范围

- `CardsGraphView`
- `CardsGraphCanvas`
- `CardsNodes`/container toggle 数据流
- Cards container tests

## 6. 约束条件

- 只在 structural graph view 生效。
- 不能打断 tour fit 或 selected node fit 的既有行为。
- pending focus 必须在执行后清理。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| fit 早于 node materialize | 无法定位 | 中 | 组件等待 `getNode` ready 后再 setCenter |
| 与 selected/tour fit 冲突 | 视口跳动 | 中 | tour 高亮时不触发；pending focus 只来自 container 展开 |
| 跨 layer pending 残留 | 跳到不存在节点 | 低 | active view 切换时清理 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 展开后视口聚焦 | puppeteer 测得 expanded container 中心接近 viewport 中心 | US-1 |
| AC-2 | pending 被清理 | 聚焦后 pending 状态清空，不重复触发 | US-2 |
| AC-3 | 回归通过 | 测试、构建、3000 冒烟通过 | US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
