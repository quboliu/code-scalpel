# 01 需求分析

## 文档信息

- Task ID: `202606181055-ua-cards-edge-category-filters`
- 需求标题: Cards 边过滤器对齐 UA 边类别语义
- 日期: 2026-06-18
- 负责人: Codex
- 关联需求/工单: Cards 视图全量对标 Understand Anything

## 1. 需求背景

### 1.1 业务背景

Cards 视图正在逐步接入 Understand Anything 的 UI 与交互。过滤器是 UA dashboard 的核心工作流之一，用于按节点类型、复杂度、层级和边类别收窄当前图。

### 1.2 触发原因

当前 Cards 的 FilterPanel 标题已经叫“边类别”，但实际列出和过滤的是底层原始 `relType`，没有对齐 UA 的 `structural / behavioral / data-flow / dependencies / semantic / infrastructure / domain / knowledge` 类别语义。

### 1.3 当前痛点

- UI 文案与过滤语义不一致：用户看到的是“边类别”，实际操作的是原始边类型。
- 过滤器难以和 UA 源码逐项对标。
- 后续 DomainGraph / KnowledgeGraph 视图接入时，缺少统一的边类别抽象。

## 2. 目标与非目标

### 2.1 目标

- 引入 UA 同构的边类别集合。
- 将 Cards 边过滤从原始 relType 升级为类别过滤。
- 未知 relType 不被误删，保持 UA `getEdgeCategory() === null` 时直接保留的语义。
- 给边类别过滤纯函数补测试。

### 2.2 非目标

- 不改变后端图谱 schema。
- 不重做整体 FilterPanel 视觉。
- 不实现 DomainGraph / KnowledgeGraph 专用视图。
- 不改变节点类型、复杂度、层级过滤语义。

## 3. 用户故事

1. 作为代码地图使用者，我希望按 UA 的边类别筛选关系，以便快速隐藏结构、行为或数据流类关系。
2. 作为开发者，我希望 Cards 的过滤状态与 UA 源码概念一致，以便后续继续移植 UA 视图模式。
3. 作为维护者，我希望未知关系类型不会因为类别映射缺失而消失，以便兼容现有图谱数据。

## 4. 输入与输出

### 4.1 输入

- 用户输入: FilterPanel 中的边类别 checkbox。
- 系统输入: Cards model 中的关系 `relType` 和聚合边 `relType` 列表。
- 依赖输入: UA 源码中的 `EDGE_CATEGORY_MAP`。

### 4.2 输出

- 页面输出: FilterPanel 显示 UA 边类别，不再直接显示原始 relType 列表。
- 数据输出: 可见边集合按启用类别过滤。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及模块

- Cards FilterPanel。
- Cards 过滤状态和可见图计算。
- Cards 过滤相关单元测试。

### 5.2 涉及接口

- 无后端接口变更。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 无持久化数据变更。

### 5.5 涉及部署/运维

- 需要重新构建并部署 3000 前端。

## 6. 约束条件

- 技术约束: 必须保留当前 Cards 数据模型，不引入后端迁移。
- 兼容性约束: 未知 relType 不能被类别过滤误删。
- 安全/权限约束: 无新增权限面。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 类别映射不完整 | 某些边过滤行为与用户预期不一致 | 中 | 采用 UA 原始映射，未知类型默认保留 |
| 聚合边包含多个 relType | 单一类别过滤可能误删聚合边 | 中 | 聚合边按“任一 relType 命中启用类别即保留”处理 |
| 过滤 structural 后层级边消失 | 图结构可读性降低 | 低 | 这是 UA 类别语义下的预期行为，用户可重置 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | UI 显示边类别 | FilterPanel 边类别区显示 UA 8 类，而不是原始 relType | 1 |
| AC-2 | 类别过滤生效 | 关闭 behavioral 后 `calls` 边被隐藏，structural 边仍保留 | 1 |
| AC-3 | 未知类型兼容 | 未知 relType 在类别过滤下保持可见 | 3 |
| AC-4 | 聚合边语义正确 | 聚合边只要包含一个启用类别就保留 | 1, 2 |
| AC-5 | 真实页面可用 | 3000 Cards 页面打开过滤器无 console error | 1 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 否。
