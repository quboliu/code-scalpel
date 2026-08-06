# 03 方案设计

## 最终方案

新增 `cardsNavigationHistory.ts`，把导航上下文建模成纯数据：

```ts
type CardsNavigationContext = {
    activeLayerId: string | null
    activePackageId: string | null
    selectedNodeId: string | null
}
```

`useCardsNavigation` 在每次进入新上下文前把当前上下文 push 到历史栈；点击历史返回时 pop 并恢复完整上下文。

## 关键规则

- 只有上下文发生变化才 push。
- 相邻重复上下文不 push。
- 历史栈最大长度先设为 50，贴近 UA `MAX_HISTORY`。
- `showProjectOverview()`、`showLayerOverview()`、`focusProjectNode()`、`revealSelection()`、`onNodeClick()` 里发生上下文跳转时记录历史。
- 普通清除选中也记录历史，避免用户从节点详情清空后无法回到该节点。
- 历史返回本身不再 push 当前上下文。

## UI

- Header 保留现有父级返回按钮：`返回概览` / `返回包`。
- Header 新增历史返回按钮：`上一步`。
- 有历史时启用；无历史时不显示，避免工具栏噪声。
- 使用 `History` / `Undo2` 类 lucide 图标。

## 测试

- `cardsNavigationHistory` 纯函数单测：
  - 不重复 push 相同上下文。
  - push 后 pop 能恢复上一上下文。
  - 超过 50 条会截断最旧记录。

## 风险与兼容

- 历史栈过度记录可能让“上一步”太碎；先通过相邻去重控制。
- 原有父级返回保留，用户仍能快速回到概览或包。
- 不接入 browser history，避免和 Next 路由冲突。
