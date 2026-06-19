# 现状分析

## UA 实现

UA 源码位置：

- `agentic/references/understand-anything/understand-anything-plugin/packages/core/src/search.ts`
- `agentic/references/understand-anything/understand-anything-plugin/packages/core/src/__tests__/search.test.ts`

关键行为：

- 使用 `Fuse` 建索引。
- 字段权重：
  - `name`: 0.4
  - `tags`: 0.3
  - `summary`: 0.2
  - `languageNotes`: 0.1
- `threshold: 0.4`
- `includeScore: true`
- `ignoreLocation: true`
- `useExtendedSearch: true`
- 查询前将空白 token 用 ` | ` 连接，即 OR 查询。
- 支持按类型过滤和 limit。

## 当前 Cards 实现

本地实现位置：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsVisibleGraph.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsSearch.ts`
- `web/app/src/__tests__/codesets/ua-cards-search-mode.test.ts`

当前行为：

- fuzzy 模式使用 `directText.indexOf(query)`，本质是 normalized substring。
- semantic 模式在 fuzzy 基础上额外搜索 package/file/symbol/relation 上下文，并按 centrality 加权。
- hidden symbol 搜索结果会投影回文件卡片。
- `SearchMode` 已有 `fuzzy | semantic`。

## 差距

- fuzzy 模式不能处理 UA 测试中的 `auth contrl` 这类拼写误差。
- fuzzy 模式没有 UA 的字段权重概念。
- fuzzy 多词查询要求文本中出现完整连续字符串，不符合 UA 的 OR token 策略。
- 当前 `web/app` 尚未依赖 `fuse.js`。

## 结论

应新增一个 Cards 专用的 Fuse 搜索索引构建层，用 UA 的字段权重实现 fuzzy 模式；semantic 模式继续走现有图谱上下文 scoring。这样既对齐 UA 原生 fuzzy，又保留本项目额外图谱能力。
