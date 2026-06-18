# 现状分析

## UA 对照

UA 源码 `understand-anything-plugin/src/explain-builder.ts` 的核心流程：

- 根据 path 或 `path:function` 找到目标节点。
- 收集目标的 contains 子节点。
- 收集目标和子节点的一跳相关节点。
- 收集相关边。
- 按 Markdown 输出 Deep Dive prompt。

UA dashboard 的 `NodeInfo.tsx` 则负责展示节点类型、复杂度、文件路径、关系、领域元数据和子节点。

## 本地当前实现

本地 Cards 已有：

- `CardsGraphModel`
  - `layers` / `packages` / `files` / `symbols`
  - `relations`
  - `nodeToSelection`
  - `neighborsByNode`
  - `edgeIdsByNode`
- `InfoPanel`
  - 无选择时展示总览指标。
  - layer/package/file/symbol 分支展示指标、子节点、源码位置和关系面板。
  - `NodeIdentityCard` 展示身份、复杂度、summary、路径和 Focus 按钮。
- `CardsRelationshipPanel`
  - 已基于同一套 `CardsRelation` 展示一跳关系。

## 缺口

- 没有 UA 风格的 explain prompt 生成器。
- 信息面板不能一键复制当前节点的结构化解释上下文。
- 关系展示是 UI 列表，没有面向 LLM 的 Markdown 格式输出。

## 关键约束

- 不能新增另一套路网或关系算法。
- prompt 必须复用当前 `CardsGraphModel.relations`。
- 对非渲染符号导致的 aggregated relation，需要在文本里保留提示。
