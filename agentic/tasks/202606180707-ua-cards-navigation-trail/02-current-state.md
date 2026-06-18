# 02 现状分析

## Cards 当前状态

上一任务已新增：

- `CardsNavigationContext`
- `navigationHistory`
- `goHistoryBack`
- Header `ua-cards-history-back`

但是历史只以一个 Header 按钮存在，用户看不到历史栈内容，也不能像 UA 那样点击历史节点直接跳回。

## UA 对照

UA 最新源码路径：

```text
agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/NodeInfo.tsx
```

UA `NodeInfo` 顶部在 `historyNodes.length > 0` 时渲染：

- Back 按钮，调用 `goBackNode`
- 最近 3 个历史节点按钮，调用 `navigateToHistoryIndex`
- 当前节点文本

## 差距

- Cards 还没有 `goHistoryIndex(index)`。
- Cards 还没有把历史上下文解析成人类可读标题。
- Cards 侧栏没有历史导航条。
