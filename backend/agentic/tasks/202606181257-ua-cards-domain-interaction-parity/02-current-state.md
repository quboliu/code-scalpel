# 现状分析

## UA 当前实现

参考路径：

- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/DomainClusterNode.tsx`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/DomainGraphView.tsx`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/store.ts`

关键行为：

- `DomainClusterNode` 内部直接绑定 `onClick={() => selectNode(data.domainId)}`。
- `DomainClusterNode` 内部直接绑定 `onDoubleClick={() => navigateToDomain(data.domainId)}`。
- `DomainGraphView` 读取 `activeDomainId`，为空时展示领域总览，非空时展示领域详情。
- 返回按钮调用 `clearActiveDomain()`。

## 本地当前实现

参考路径：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsDomainGraphCanvas.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsDomainNodes.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainGraph.ts`

当前行为：

- `CardsDomainGraphCanvas` 在 React Flow 外层绑定 `onNodeClick` 和 `onNodeDoubleClick`。
- 第一次真实浏览器验证发现 `onNodeDoubleClick` 未稳定进入详情。
- 为了闭环上一任务，当前单击领域节点会直接设置 `activeDomainId` 并进入详情。

## 问题

- 单击进入详情偏离 UA 源码语义。
- 进入详情依赖画布层节点事件，不如 UA 的节点组件内部事件稳定。
- 选中态只靠结构导航侧栏，没有在领域卡片样式层明确表达。

## 上下游

- 上游：Cards graph model 派生出的 domain/flow/step 节点。
- 下游：Cards sidebar 信息面板、navigation history、真实浏览器操作。
