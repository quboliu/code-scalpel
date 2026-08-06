# Cards NodeInfo 身份卡对标需求

## 背景

Understand Anything 原生 `NodeInfo` 在点击节点后，会先展示节点类型、复杂度、标题、摘要、文件路径、焦点按钮、连接与子节点信息。当前 Cards 信息面板已经有 metrics 和一跳关系说明，但顶部身份区更偏工程统计，缺少 UA 风格的类型 / 复杂度 badge、节点摘要和方向化连接概览。

## 目标

- 增强 Cards 点击节点后的信息面板，使其更接近 UA `NodeInfo` 的阅读结构。
- 在不改后端数据结构的前提下，基于现有 `CardsSelection` 推导类型、复杂度、摘要、路径和连接方向。
- 保留现有 `CardsRelationshipPanel`，不另起一套关系路径解释。
- 完整支持中英文。

## 非目标

- 不实现 UA knowledge/domain 专用 meta，例如 wikilinks、business rules、flows。
- 不改路网边绘制和点击高亮算法。
- 不新增后端字段。

## 用户故事

- 作为用户，我点击 package、file 或 symbol 后，能先看到一个清晰的节点身份卡，知道它是什么、复杂度如何、位于哪里、关系数量如何。
- 作为用户，我仍然可以继续使用已有一跳关系列表查看路径解释和跳转。

## 验收标准

- 节点选中面板顶部出现类型 badge 与复杂度 badge。
- package/file/symbol/layer 都有可读摘要。
- 文件和符号显示源码路径，且保留打开代码按钮。
- 面板显示 incoming / outgoing / children 或 related 的小型连接摘要。
- 中英文文案完整。
- 构建、单测、部署和浏览器症状验证通过。
