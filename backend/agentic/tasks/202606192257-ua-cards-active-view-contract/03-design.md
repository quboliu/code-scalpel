# 方案设计

## 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 只在 `CardsGraphView` 的 view switch handler 清理 selection | 改动小 | History/search/detail 仍不 source-aware | 不采用 |
| B | 把 `graphViewMode` 纳入 `CardsNavigationContext`，history 存完整 context | 语义清晰，后续切片可复用 | 需要迁移 history helper 与测试 | 采用 |
| C | 引入全局 Zustand store | 更接近 UA | 改动过大，当前切片会拖慢并行 | 暂不采用 |

## 最终方案

- `CardsNavigationContext` 增加 `graphViewMode`。
- `nodeHistory: string[]` 改为 `navigationHistory: CardsNavigationContext[]`。
- 新增 source-aware push/pop/jump helper，保留去重和 50 条上限。
- `useCardsNavigation(model, graphViewMode)` 接收当前 view，返回 `setGraphViewModeContext(nextMode)` 或 `syncGraphViewMode(nextMode)` 类 handler。
- active view 切换规则：
  - `structural -> domain/knowledge`：保留 selected node 仅当目标 graph 后续判定仍可解释；否则调用方可清理。导航层先记录 mode。
  - `domain/knowledge -> structural`：如果 node id 不是 structural selection，清理 selection，避免右侧显示 project/structural 错误详情。
  - layer/package state 只属于 structural；进入 domain/knowledge 时 context 中保留但不作为详情 source，回 structural 时可恢复最近 structural context。
- `CardsGraphView` 的 `graphViewMode` 变化通过 navigation handler 执行，history strip 可描述 source。

## 实施切片

1. 改造 `cardsNavigationHistory.ts` 类型和 helper。
2. 改造 `useCardsNavigation.ts`，把 history 从 node id 栈升级为 context 栈。
3. 改造 `CardsGraphView.tsx` 传入 `graphViewMode` 并使用 source-aware mode change handler。
4. 更新 `ua-cards-navigation-history.test.ts`。

## 验证方案

- focused: `npm test -- ua-cards-navigation-history.test.ts`
- 合并后由总控任务跑更大的 Cards suite 与 build。

## 回滚

若出现 structural 导航回归，可回滚本切片 commit；其余 worker 不依赖本切片前不应合并到 main。

