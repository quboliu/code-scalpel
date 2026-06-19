# 方案设计

## 候选方案

### 方案一：继续手写模糊算法

优点是无新增依赖。缺点是会继续偏离 UA 源码，也难以稳定复刻 Fuse 的排序和 typo 容忍。

### 方案二：直接引入 Fuse.js 并封装 Cards 搜索索引

优点是与 UA 源码一致，行为可通过 UA search tests 映射验证。缺点是增加一个前端依赖，并需要控制索引构建成本。

### 方案三：把 UA `SearchEngine` 原样搬入

优点是代码形态最接近。缺点是 UA `GraphNode` 字段和本项目 `CardsSelection`/`CardsGraphModel` 不一致，硬搬会产生适配层重复。

## 最终方案

采用方案二。

新增 Cards 内部 Fuse 候选结构，例如：

- `nodeId`
- `selection`
- `label`
- `type`
- `detail`
- `name`
- `tags`
- `summary`
- `languageNotes`
- `directText`
- `semanticText`
- `centrality`

fuzzy 模式：

- 将 Cards selection/symbol 转为 Fuse 候选。
- 复用 UA 权重：`name/tags/summary/languageNotes = 0.4/0.3/0.2/0.1`。
- 复用 UA 查询策略：`query.trim().split(/\s+/).join(" | ")`。
- 将 Fuse score 转为当前 UI 的 `relevance`，保留 1 到 99 的百分制。
- 仍保留 hidden symbol 投影逻辑。

semantic 模式：

- 保持现有 `semanticScore` 逻辑，不改用户可见语义搜索能力。

性能策略：

- `buildSearchResults` 和 `buildSearchHits` 目前在 `useMemo` 内执行；本切片先在函数内构建临时索引，避免跨 render 状态复杂化。
- 后续如果真实大图性能不足，再把索引缓存到 `CardsGraphModel` 或独立 hook。

## 变更点

- `web/app/package.json` / `package-lock.json`：新增 `fuse.js`。
- `cardsVisibleGraph.ts`：引入 Fuse 配置和 fuzzy result/hit 构建。
- `ua-cards-search-mode.test.ts`：新增 UA 对标场景。

## 兼容性

- 搜索 UI props 不变。
- `CardsSearchResult` 类型不变。
- semantic 模式结果不回退。

## 回滚方案

回滚本任务 commit 即可恢复手写 fuzzy 搜索；lockfile 会一起恢复。

## 验证方案

- 目标搜索单测。
- `npx tsc --noEmit`
- `npm run lint`
- `npm run build`
- 部署 3000 后用真实浏览器搜索 typo query，确认下拉出现且 console error 为 0。
