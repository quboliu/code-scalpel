# 01 需求分析

## 文档信息

- Task ID: 202606191256-ua-cards-active-view-pathfinder
- 需求标题: Cards PathFinder 对齐 active view 语义
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: UA Cards 视图全量对标持续迭代

## 1. 需求背景

### 1.1 业务背景

Understand Anything 的交互强调“当前视图里的节点与关系”。Cards 视图已经有 structural、domain、knowledge 三种模式，但 PathFinder 弹窗仍使用 structural ReactFlow 的节点/边。

### 1.2 触发原因

前端只读审计发现：用户在 Knowledge 或 Domain 模式中点击 PathFinder 时，UI 文案显示“current view”，但实际候选节点与路径计算来自 structural 图。这会造成用户看着 KnowledgeGraph，却查到另一张图的路径。

### 1.3 当前痛点

- Knowledge 模式下 PathFinder 不查当前 KnowledgeGraph。
- Domain 模式下 PathFinder 可能误导用户，以为路径来自 domain graph。
- PathFinder modal 与 structural ReactFlow node 类型耦合，难以支持不同 active view。

## 2. 目标与非目标

### 2.1 目标

- Structural 模式保持现有路径查找行为。
- Knowledge 模式使用当前 `CardsKnowledgeGraph` 的 nodes/edges 查路径。
- Domain 模式在没有可靠 active domain slice 之前，不再悄悄查 structural 图；显示清晰禁用原因。
- PathFinder modal 改为消费通用 path source，而不是强耦合 `Node<CardsNodeData>`。

### 2.2 非目标

- 本轮不实现 Domain 原生 active slice PathFinder。
- 本轮不改 DomainGraphCanvas 的内部 drill-in 状态架构。
- 本轮不改变路径算法为加权或有向最短路；仍保持当前无权 BFS。

## 3. 用户故事

1. 作为 Knowledge 模式用户，我希望 PathFinder 的候选节点和路径来自我正在看的 KnowledgeGraph。
2. 作为 Domain 模式用户，我希望系统明确告诉我当前模式暂不支持路径查找，而不是悄悄查另一张图。
3. 作为维护者，我希望 PathFinder 数据源抽象可复用，后续 Domain 原生图接入时不需要重写 modal。

## 4. 输入与输出

### 4.1 输入

- 当前 `graphViewMode`
- Structural `viewNodes/viewEdges`
- Knowledge `CardsKnowledgeGraph`
- 当前选中节点 `selectedNodeId`

### 4.2 输出

- PathFinder 弹窗中的候选节点列表。
- 找到路径后的 `PathFinderResult`。
- 不支持当前视图时的禁用说明。

## 5. 影响范围

### 5.1 涉及模块

- `CardsPathFinderModal.tsx`
- `cardsPathFinder.ts`
- `CardsGraphView.tsx`
- `locales.ts`
- PathFinder 相关 focused tests

### 5.2 涉及接口

无后端接口变更。

### 5.3 涉及配置

无配置变更。

### 5.4 涉及数据/存储

无持久化数据变更。

### 5.5 涉及部署/运维

需要前端构建并部署到 3000。

## 6. 约束条件

- 不把 Domain 模式伪装成已支持；没有 active slice 状态前应 fail closed。
- 不引入新依赖。
- 保持 keyboard shortcut 打开 PathFinder 的行为，但弹窗内部要按 active view 显示支持状态。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Knowledge 节点数量较大 | 下拉列表较长 | 中 | 本轮保持现状；后续可加节点搜索 |
| selectedNodeId 在不同视图语义不同 | 默认 from 节点可能为空 | 中 | 仅当 selected node 属于当前 path source 时自动选中 |
| Domain 用户失去旧 PathFinder | 短期少一个功能 | 中 | 明确说明暂不支持，避免错误结果；后续 Domain 原生图切片补齐 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Structural 兼容 | structural 模式 PathFinder 仍可查路径并高亮 structural 图 | 3 |
| AC-2 | Knowledge active view | knowledge 模式候选节点来自 KnowledgeGraph，结果边/点 id 为 knowledge id | 1 |
| AC-3 | Domain fail closed | domain 模式不再使用 structural 候选节点，显示不支持原因且查找按钮不可用 | 2 |
| AC-4 | 验证闭环 | focused tests、build、desktop/mobile smoke 通过并部署到 3000 | 1,2,3 |

## 9. 结论

- 是否进入现状分析: 是
- 需确认事项: Domain 完整支持留给 Domain 原生图/active slice 后续任务
- 是否存在阻塞: 无
