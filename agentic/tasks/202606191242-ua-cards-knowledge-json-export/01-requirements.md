# 01 需求分析

## 文档信息

- Task ID: 202606191242-ua-cards-knowledge-json-export
- 需求标题: Cards Knowledge 模式导出 UA KnowledgeGraph JSON
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: UA Cards 视图全量对标持续迭代

## 1. 需求背景

### 1.1 业务背景

Understand Anything 的 Export JSON 导出当前知识图谱数据。Cards 视图已经接入 native UA-shaped KnowledgeGraph，但 Header 的 ExportMenu 仍主要围绕 structural ReactFlow 实例导出。

### 1.2 触发原因

源码对照发现 `CardsExportMenu` 位于外层 `ReactFlowProvider` 下，Knowledge 模式的 canvas 使用内层 provider。现有 Graph JSON 导出读取的是外层 ReactFlow 节点/边，不一定代表当前 Knowledge 视图。

### 1.3 当前痛点

- Knowledge 模式下，用户点击 Graph JSON 可能拿到 structural graph，而不是 native KnowledgeGraph。
- UA 原生的 JSON 导出语义是“当前知识图谱”，Cards 目前语义不清。
- 缺少针对 KnowledgeGraph JSON export payload 的单测。

## 2. 目标与非目标

### 2.1 目标

- Knowledge 模式下，Graph JSON 导出 UA-shaped KnowledgeGraph 数据。
- 导出的 JSON 包含 project/stats/nodes/edges/tour 等可复用字段。
- 保持 structural 模式现有 JSON/CSV/PNG/SVG 导出不退化。

### 2.2 非目标

- 本轮不实现 Knowledge 模式 PNG/SVG 导出。
- 本轮不重构 ReactFlow provider 架构。
- 本轮不改变导出菜单视觉布局。

## 3. 用户故事

1. 作为 Knowledge 模式用户，我希望导出 JSON 时拿到当前 KnowledgeGraph，以便离线审阅或交给 agent 分析。
2. 作为维护者，我希望导出 payload 有单测，以便后续改 KnowledgeGraph 模型时能发现兼容性问题。
3. 作为 structural 模式用户，我希望现有导出行为不变，以便旧工作流不受影响。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 点击 ExportMenu 中的 Graph JSON。
- 系统输入: `graphViewMode`、`knowledgeGraph`、structural model、ReactFlow viewport。
- 依赖输入: 浏览器下载能力。

### 4.2 输出

- Knowledge 模式: `code-scalpel-cards-knowledge-graph.json`。
- Structural/Domain 模式: 保持现有 `code-scalpel-cards-graph.json`。
- 数据输出: 无后端持久化。

## 5. 影响范围

### 5.1 涉及模块

- `CardsExportMenu.tsx`
- `CardsHeader.tsx`
- `CardsMobileControls.tsx`
- `CardsGraphView.tsx`
- `cardsExportPayloads.ts`
- `ua-cards-export-menu.test.ts`

### 5.2 涉及接口

- 无后端接口变更。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 无持久化数据变更。

### 5.5 涉及部署/运维

- 需要前端构建与部署到 3000。

## 6. 约束条件

- 技术约束: 不引入新依赖；不重构 provider。
- 时间约束: 小闭环优先修正 JSON 语义。
- 兼容性约束: structural 导出 snapshot 不变。
- 安全/权限约束: 导出只包含已加载到前端的图数据。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Knowledge 模式下 PNG/SVG 仍非当前图 | 用户可能误解 | 中 | 本任务明确只修 JSON；后续独立处理 active canvas export |
| 导出 payload 过大 | 浏览器下载耗时 | 中 | JSON 只做必要字段，不包含索引 Map |
| props 传递遗漏移动端 | 移动端导出不一致 | 低 | Header 与 MobileControls 同步传递 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Knowledge JSON payload | 单测确认导出包含 knowledge stats/nodes/edges/tour 且不包含运行时 Map | 1,2 |
| AC-2 | Knowledge 模式菜单行为 | `graphViewMode === knowledge` 且有 graph 时导出 knowledge JSON | 1 |
| AC-3 | Structural 兼容 | 既有 export tests 继续通过 | 3 |
| AC-4 | 部署验证 | 前端构建、部署、desktop/mobile smoke 通过 | 1,3 |

## 9. 结论

- 是否进入现状分析: 是
- 需确认事项: Knowledge PNG/SVG 另行处理
- 是否存在阻塞: 无
