# 02 现状分析

## 当前 Cards 实现

`useCardsNavigation.ts` 持有：

- `selectedNodeId`
- `activeLayerId`
- `activePackageId`
- `expandedFileIdsByPackage`

当前 `goBack()` 只做固定父级返回：

- 如果在 package detail，则清空 `activePackageId`。
- 如果在 layer detail，则清空 `activeLayerId`。
- 同时清空 `selectedNodeId`。

当前 `revealSelection()` 可以从任意 selection 推导 layer/package/file/symbol 所在上下文，但不会记录历史。搜索结果和 pathfinder 都调用该能力，因此它是接入历史栈的关键路径。

## UA 对照

UA 最新源码 commit：`f6a4fa36ccaf5b7edbc50d2006ee07beaf488c5e`。

UA 有节点选择历史：

- `nodeHistory: string[]`
- `MAX_HISTORY = 50`
- `goBackNode`
- `navigateToHistoryIndex`
- `NodeInfo` 顶部 Back 和历史节点按钮

UA 没有通用 drill-in 层级历史栈；Cards 需要在 UA 基础上补强。

## 当前缺口

- 父级返回和历史返回混在 `goBack()` 一个概念里。
- 搜索、路径、sidebar reveal 进入新上下文时无法回到来源上下文。
- Header 没有单独历史返回入口。
