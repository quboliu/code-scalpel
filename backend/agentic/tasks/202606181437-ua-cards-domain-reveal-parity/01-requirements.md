# 需求分析

## 背景

Cards 视图正在对标 Understand Anything 的原生 dashboard。上一切片已经让领域模式接入 Cards 既有筛选状态，但搜索、选中和领域详情仍没有完全闭环：搜索结果调用结构视图的 `revealSelection` 后，右侧信息面板会更新，领域画布却不一定自动进入对应领域详情。

## 目标

- 在 Cards 的领域模式中，搜索或侧栏 reveal 到 package/file/symbol 时，领域画布应自动进入对应 layer/domain 的详情视图。
- 被 reveal 的 package/file 即使不在领域详情默认 top-N 摘要中，也必须出现在领域图里。
- 选中 package/file/symbol 时，领域图上对应的 flow/step 要有选中态。
- 保持结构视图现有导航、搜索、筛选和历史行为不退化。

## 非目标

- 本任务不新增符号级领域节点。
- 本任务不改 UA 风格主题、右侧信息面板结构、路径查找算法。
- 本任务不改变原地图视图。

## 用户故事

- 作为用户，我在 Cards 领域模式下搜索一个 package，点击搜索结果后，应看到该 package 所属领域详情，并看到对应 flow 被选中。
- 作为用户，我在 Cards 领域模式下搜索一个文件，点击搜索结果后，应看到该文件所在领域详情，并看到对应 step 被选中。
- 作为用户，我搜索一个符号时，即使领域图还没有符号节点，也应至少定位到该符号所在文件 step。

## 输入输出

- 输入：`CardsGraphModel`、`selectedNodeId`、搜索结果、领域模式切片。
- 输出：自动定位后的领域 overview/detail slice、被 pin 的 package/file、领域节点选中态。

## 影响范围

- `CardsDomainGraphCanvas`
- `cardsDomainGraph`
- `ua-cards-domain-mode` 测试

## 约束

- 继续复用现有 Cards navigation，不引入与结构视图割裂的第二套搜索状态。
- 领域详情默认仍保持摘要式 top-N，只有 reveal 命中项才被额外 pin。
- 所有落盘文档使用新加坡中文。

## 风险

- 自动进入领域详情可能和“返回领域总览”发生状态拉扯。
- pin 逻辑如果写得不清楚，可能破坏 top-N 摘要的稳定顺序。
- 符号还没有领域节点，必须明确用文件 step 作为代理选中。

## 验收

- 单测覆盖 package/file/symbol reveal 的领域详情定位和 pinned item。
- 浏览器验证：搜索文件后能进入领域详情，且对应 step 可见并处于选中态。
- 生产构建通过，3000 部署可访问，console error 为 0。
