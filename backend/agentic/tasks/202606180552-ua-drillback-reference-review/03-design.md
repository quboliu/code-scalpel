# 03 方案设计

## 执行方式

采用两个子任务：

1. `ua-source-refresh-agent`：只负责更新本地 UA 参考仓库并报告 commit。
2. `ua-drillback-review-agent`：基于更新后的 UA 源码审查 drill-in 返回能力。

主 agent 负责汇总结果、落盘交付文档，不在本任务中改产品代码。

## 证据要求

- 不能只凭 UI 直觉判断，必须引用源码路径和关键变量 / 函数。
- 区分“返回上一节点历史”和“返回上一层级 breadcrumb”两类能力。
- 区分 UA 原生能力和 Code Scalpel Cards 当前已有能力。

## 预期输出

- UA 更新前后 commit。
- UA 返回能力矩阵。
- Cards 后续功能建议：
  - 必补项。
  - 可延后项。
  - 需要保持与 UA 一致的交互入口。

## Cards 后续建议

### 必须做

- 引入显式导航状态和历史栈，例如 `{ level, layerId, packageId, fileId, symbolId }`。
- 每次从包、文件、符号、搜索结果、跨包 portal 进入新上下文前，push 当前上下文。
- Back pop 回精确上一个上下文，而不是只按固定父级返回。
- Breadcrumb 负责层级跳转，例如“概览 / 层 / 包 / 文件 / 符号”。
- 明确区分两种返回：
  - 层级返回：返回概览、返回包。
  - 历史返回：返回上一个节点 / 卡片 / 上下文。

### 可延后

- Browser `pushState` / `popstate` 深链。
- Forward 历史。
- 跨刷新持久化。
- 多级 breadcrumb 任意点击。
- 大量展开容器的历史恢复。
