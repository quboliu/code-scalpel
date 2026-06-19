# 设计方案

## 候选方案

### 方案 A：为 Knowledge 模式新增独立搜索框

优点：局部实现简单。

缺点：与 UA 原生统一 SearchBar 思路不一致，也会让 Cards 视图出现两套搜索状态。

结论：不采用。

### 方案 B：扩展现有 Cards 搜索模型，按 view mode 切换数据源

优点：复用现有 UI、键盘交互和移动端入口；结构图和 Knowledge 图只差 producer 与 reveal 逻辑；符合 UA store 搜索结果驱动图层高亮的模式。

缺点：需要把 `CardsSearchResult.selection` 从强制字段改为可选，并修正调用点。

结论：采用。

## 最终方案

1. 扩展 `CardsSearchResult`：
   - 新增 `scope: 'structure' | 'knowledge'`。
   - `selection` 改为可选，仅结构图结果拥有。
2. 新增 Knowledge 搜索 helper：
   - `buildCardsKnowledgeSearchResults(graph, query, locale, mode, limit)`。
   - `buildCardsKnowledgeSearchHits(graph, query, mode)`。
   - 输入来自 `CardsKnowledgeGraph`，候选文本包括 label、subtitle、detail、kind、tags、meta.path、meta.excerpt、meta.content、meta.sourceKind、meta.category。
   - fuzzy 模式使用 Fuse.js；semantic 模式使用本地 token coverage 加权，作为无 embedding 时的确定性 fallback。
3. `CardsGraphView` 根据 `graphViewMode` 选择搜索源：
   - structural/domain：保留 `buildSearchHits/buildSearchResults`。
   - knowledge：使用 Knowledge 搜索 helper。
4. `CardsSearchBar.onReveal`：
   - `result.selection` 存在时走 `revealSelectionWithDetail`。
   - `result.scope === 'knowledge'` 时调用 `focusProjectNode(result.nodeId)` 或 `revealNode(result.nodeId)`，保持 Knowledge selection 和 NavigationHistory。
5. `CardsKnowledgeGraphCanvas` 增加 `searchHitIds` prop：
   - 节点数据增加 `isSearchHit`。
   - 搜索中非命中节点弱化，但选中/邻居节点仍保留可读性。
   - DOM 暴露 `data-search-hit`，便于症状级验证。
6. CSS 增加 `knowledgeNodeSearchHit`。
7. 新增 Knowledge 展示文本清理 helper，搜索下拉和 KnowledgeInfoPanel 复用同一套逻辑，把 `/tmp/.../source/pkg/...` 规整为 `pkg/...`。

## 兼容性

- 结构图搜索结果仍带 `selection`，现有 reveal 行为不变。
- Chat context 使用结构图搜索时需过滤无 selection 的结果；本切片默认 Knowledge 模式不复用结构图 chat context。
- SearchBar 对结果类型无感，只展示统一字段。

## 验证方案

- 前端单测：
  - Knowledge search helper 能命中 label/path/excerpt/tags。
  - CardsGraphView Knowledge 模式搜索后下拉展示结果并点击选中。
  - 结构图 search/tour 既有测试通过。
- 构建：`cd web/app && npm run build`。
- 部署：`docker compose -f deployments/docker-compose.yml up -d --build frontend`。
- 症状级验证：真实 3000 页面进入 Cards Knowledge 模式，搜索 `dto`，断言搜索结果出现、画布节点 `data-search-hit=true`、点击结果后 `data-selected=true`、console error 为 0。
- 路径展示验证：搜索结果和 KnowledgeInfoPanel 文本均不包含 `/tmp/job` 或 `/source/` 临时目录前缀。

## 回滚方案

本切片只改前端读模型和 UI。若出现问题，回滚提交即可恢复结构图搜索和 Knowledge tour；后端数据不受影响。
