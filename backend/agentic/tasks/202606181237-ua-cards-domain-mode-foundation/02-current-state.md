# 现状分析

## UA 原生实现

参考文件：

- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/DomainGraphView.tsx`
- `DomainClusterNode.tsx`
- `FlowNode.tsx`
- `StepNode.tsx`
- `App.tsx`

UA 行为：

- Header 在 `domainGraph` 存在时显示 `domain / structural` toggle。
- `viewMode === "domain"` 时渲染 `DomainGraphView`。
- Domain overview：domain node + cross domain edges。
- Domain detail：flow node + step node，返回按钮回 overview。
- Domain node 双击进入 detail，点击选中节点。

## 本地 Cards 现状

参考文件：

- `CardsHeader.tsx`
- `CardsGraphView.tsx`
- `cardsModel.ts`

当前行为：

- Header 有 `modeToggle`，但 `structural` 固定 active，`domain` 没有 onClick。
- GraphView 只有一个结构图分支。
- Cards model 已有 layer/package/file，可派生 domain/flow/step 的 UI 数据。

## 可复用能力

- React Flow 已在 Cards 使用。
- `revealNode(nodeId)` 可把 layer/package/file/symbol 定位到现有信息面板。
- `CardsLayer` 已有 packages；`CardsPackage` 已有 files。
- CSS theme token 可直接复用。

## 约束

- 领域模式是派生视图，不是后端真实业务领域图。
- 首版 detail 需要限制 file step 数量，避免大 package 展开过多。
