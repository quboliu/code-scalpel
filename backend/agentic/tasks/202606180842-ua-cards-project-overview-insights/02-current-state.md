# 现状分析

## UA 原生实现

参考文件：`agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/ProjectOverview.tsx`。

UA 原生 Project Overview 包含：

- 项目名称与描述。
- 统计卡片：nodes、edges、layers、types。
- 文件类别 breakdown：code、config、docs、infra、data、domain。
- `project.languages` 与 `project.frameworks` chips。
- 节点类型分布进度条。
- 节点复杂度分布：simple、moderate、complex。
- 连接最多节点。
- 平均连接数。
- analyzed date。
- Guided Tour 入口。

## 本地 Cards 实现

参考文件：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsProjectOverviewPanel.tsx`。

当前已有：

- 基础标题和项目规模摘要。
- 统计卡片：nodes、edges、layers、types。
- Project Tour 卡片与层级步骤。
- 节点类型分布。
- 层级分布。
- 连接最多节点。
- 平均连接数。

当前缺失：

- 语言 / 文件类型 chips。
- 文件类别 breakdown。
- 复杂度分布。
- analyzed date 与 frameworks 真实来源。

## 可复用逻辑

`cardsVisibleGraph.ts` 中已有 `complexityForNode` 私有函数，用于复杂度筛选：

- layer：按 `symbolCount` 与 `packageCount`。
- package：按 `symbolCount`、文件数与 `spread`。
- file：按 `loc` 与 `symbolCount`。
- symbol：按 `degree` 与 `loc`。

Project Overview 应复用同一逻辑，避免概览和筛选器显示不一致。

## 约束

- `CardsGraphModel` 没有 `project.languages`、`project.frameworks`、`project.analyzedAt` 字段。
- 当前可可靠推导的是文件扩展名、文件路径类型、复杂度、节点类型和连接度。
- 不应为了视觉对齐展示假日期或假框架。
