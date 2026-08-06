# 02 现状分析 — graph-explorer-fusion

> 完整的三视图现状调研（very thorough Explore 报告）已在会话中沉淀，此处摘关键事实。

## 路由与视图

- 分发器 `src/app/(dashboard)/codesets/[id]/graph/page.tsx`（46 行）：`?view=` → `map` / `cards` / 默认 `graph`。
- 默认视图 `_components/GraphEntityView.tsx`（329 行）：**纯 DOM 三栏列表**（左类型分面硬编码 10 色 / 中搜索+分页列表 / 右 RelationsPanel），react-query（queryKey 前缀 `visual-graph-*`），无任何图引擎。i18n 硬编码中英混杂。
- 视图切换 tab 在 `[id]/layout.tsx:89-98`（AnimatedSegmentedSwitch，testId `graph-view-*`）。
- cards（React Flow）与 map（MapLibre）子树独立，本任务不碰。

## 数据层

- `src/lib/api.ts` 的 `api.graph.*`（2383-2576 行）已有约 40 端点封装；graph 路由现仅消费 catalogSummary / catalogEntities / entityRelations。
- **后端新六件套**（202607041311 已上线）：`GET /graph/{schema,statistics,search,neighbors,subgraph}`、`GET /graph/analysis/all-paths`——`api.ts` 尚无封装，本任务补。
- `analysis.*` 22 个端点（complexity/dead-code/call-hotspots/circular-deps/call-path…）封装齐全但 graph 路由零消费——洞察叠加层直接用。
- `bookmarks.*` CRUD 齐全（绑定 `node_qname`）；`query(cypher)` 已封装（注意 429）。
- ID 命名空间：catalog / search / subgraph / neighbors / graph 主端点全部 **elementId**；bookmarks 用 qualified_name。

## 相关既有资产

- `@antv/g6` v5.0.25 已在依赖；`src/components/kg-graph/GraphRenderer.tsx`（488 行）是 G6 v5 死代码先例（App 内无 import），可参考 API 用法但不复用。
- CodeMirror 全家桶已在依赖（Console 用）；zustand 5 全仓在用但 graph 路由零使用。
- i18n：全局 `messages/{en,zh}.json`；顶层 `"graph"` key（en.json:477 起）是旧引擎遗留孤儿块（全仓无消费者），本任务改写复用该命名空间。

## 已知问题（与本任务相关）

- 默认视图 typeColors 硬编码、无 i18n——升级时统一。
- `graph/[...legacy]/`、`graph/catalog/` 空目录残留。
- statistics 的 nodes_by_type 含基类 `Entity`（8943/9006），前端需过滤。

## 上下游影响

- `[id]/layout.tsx` 的 tab 不需改（默认 tab 即探索器）。
- Cody 页面上下文、files 页面对 analysis 端点的既有消费不受影响。
