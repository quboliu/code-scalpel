# 02 现状分析

## 文档信息

- Task ID: 202606181606-ua-cards-chat-context
- 需求标题: Cards 搜索补齐 UA Chat context 复制
- 日期: 2026-06-18
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsSearchBar.tsx` | 搜索输入、模式切换、结果下拉 | 是 |
| `CardsGraphView.tsx` | 持有搜索状态并传入 SearchBar | 是 |
| `cardsVisibleGraph.ts` | 搜索结果与高亮命中计算 | 是 |
| `cardsClipboard.ts` | 剪贴板复制封装 | 复用 |
| `locales.ts` | Cards 中英文文案 | 是 |

## 2. 当前数据流 / 调用链

```text
用户输入 query
  -> useCardsSearch 持有 query/mode/open
  -> buildSearchResults(model, query, locale, mode)
  -> CardsSearchBar 展示最多 5 条结果
  -> 点击结果 revealSelection
```

UA `context-builder` 的参考链路是：

```text
query
  -> SearchEngine.search(limit)
  -> 根据边扩展一跳节点
  -> 收集相关 layers
  -> formatContextForPrompt
```

## 3. 当前实现机制

- Cards 已有 fuzzy/semantic 搜索。
- Semantic 搜索会把 package、file、symbol、关系对端纳入搜索文本。
- 当前 `buildSearchResults` 固定返回 5 条，适合 UI，下游 Chat context 需要更多直接命中。
- Explain context 是选中节点级；本任务需要查询级。

## 4. 已知问题

- 没有“复制当前查询上下文”的 UI。
- 没有 Cards 版 `buildChatContext` / `formatContextForPrompt`。
- 搜索结果 limit 固定，不能被上下文生成复用。

## 5. 上下游影响

- 上游依赖: 当前 `CardsGraphModel` 和搜索模式。
- 下游影响: 剪贴板内容和 UI 按钮状态。

## 6. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 纯函数上下文生成、SearchBar 复制入口、locale、测试。
- 后续设计重点: 复用现有搜索和关系口径，不引入第二套搜索引擎。
