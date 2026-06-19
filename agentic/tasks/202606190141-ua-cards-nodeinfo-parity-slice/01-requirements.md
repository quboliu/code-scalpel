# 需求分析

## 背景

当前任务是在独立 worktree 和分支内，对齐 Understand Anything（UA）原版 NodeInfo 与本仓库 Cards 详情面板的交互细节。主线已在 `main` 的 `937b8504`，主仓库存在他人未提交改动，本任务不得触碰主仓库工作区，也不得在仓库内部创建 worktree。

指定的 `agentic/references/understand-anything` 目录在本 worktree 中不存在；根据既有调研文档，UA 参考源码实际位于 `reference/项目参考/Understand-Anything/`。本任务以该路径下原版 `NodeInfo.tsx` 加本仓库已移植的 `_v2/components/NodeInfo.tsx` 作为对照来源。

## 目标

补齐 Cards NodeInfo / InfoPanel 的一个小而完整 UA 细节切片：在详情面板的一跳关系区域中增加 UA 式的 related grouping，让用户能先按出入方向和关系类型理解连接，再点击具体关联节点跳转。

## 非目标

- 不修改 `CardsGraphView`。
- 不改 Cards 图谱构建、布局或 selection 状态机。
- 不引入新的后端接口或数据结构迁移。
- 不一次性补齐历史、层级、child relation 的全部 UA 差异。
- 不 push、不 merge main。

## 用户故事

作为查看 Cards 图谱的开发者，我选中 package、file 或 symbol 后，希望详情面板的一跳关系不是单一长列表，而是先按入边 / 出边与关系类型分组，这样我能更快判断当前节点是调用别人、被别人引用，还是存在聚合关系。

## 输入输出

- 输入：现有 `CardsSelection`、`CardsGraphModel` 与 locale。
- 输出：`CardsRelationshipPanel` 渲染分组后的一跳关系列表；每组展示方向、关系类型与数量，组内行保持现有路径说明、实体路径、范围、聚合标识与点击跳转。

## 影响范围

- `CardsRelationshipPanel` 组件。
- Cards 面板样式。
- locale 文案。
- 目标单测。
- 任务文档。

## 约束

- 先完成 01/02/03/04/05/commands 文档，再改代码。
- 文档使用新加坡中文。
- 只在外部 worktree 中改动。
- 优先 panel / lib / test 范围，不触碰 `CardsGraphView`。
- 保持现有点击 `onPick` 行为与空态行为。

## 风险

- 分组可能改变测试查询方式或快照式假设。
- 多层聚合边来自不同 slice，若去重或排序变化，会影响用户看到的前 12 条关系。
- CSS 新增分组容器可能造成窄宽侧栏排版拥挤。

## 验收标准

- 详情面板一跳关系按方向和关系类型分组展示。
- 分组显示数量，组内关系仍可点击跳转。
- 空态仍显示原本无关系提示。
- 不修改 `CardsGraphView`。
- 目标单测覆盖分组与点击行为。
- 跑目标测试和必要 lint/typecheck，并记录结果。
