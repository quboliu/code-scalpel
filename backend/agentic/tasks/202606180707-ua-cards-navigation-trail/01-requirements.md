# 01 需求分析

## 背景

上一切片已经给 Cards 增加了“上一步”历史返回能力。UA 原生 `NodeInfo` 里不只是有 Back，还会在节点详情顶部展示最近 3 个历史节点和当前节点，用户能看见自己从哪里来，并能点击历史节点回跳。

## 目标

- 在 Cards 侧栏 Info 区域顶部展示 UA 风格的历史导航条。
- 展示最近访问上下文和当前上下文。
- 支持点击历史项直接回跳到对应上下文。
- 保留 Header 的“上一步”按钮。

## 非目标

- 不实现浏览器 Forward。
- 不接入 browser history。
- 不持久化历史。
- 不重做 Reading Trail；本任务是导航历史，不是阅读轨迹。

## 用户故事

作为 Cards 用户，我进入包、文件、符号后，能在侧栏看到最近访问路径，并点击其中一个历史项回到那个上下文。

## 影响范围

- `useCardsNavigation.ts`
- `CardsSidebar.tsx`
- 新增历史导航条组件
- `cardsNavigationHistory.ts`
- Cards locale 和 CSS
- 单测

## 验收

- 有历史时侧栏顶部显示 Back、最近历史项和当前项。
- 点击历史项能回到对应上下文。
- 点击 Back 等价于 Header 的“上一步”。
- 单测、构建、3000 部署和真实浏览器验证通过。
