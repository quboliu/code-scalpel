# UA Knowledge 搜索与高亮对标需求

## 背景

Cards 视图已经有结构图搜索，UA 原生 dashboard 也有统一的 SearchBar：输入 query 后，store 生成 `searchResults`，图上高亮命中节点，点击结果会导航/选中对应节点。当前本仓结构图已具备 `CardsSearchBar`、`buildSearchHits`、`buildSearchResults`，但 Knowledge 模式仍不消费搜索结果，搜索结果也只能返回结构图 `CardsSelection`，无法点击 Knowledge 节点。

上一切片已经接入 Knowledge 原生 tour。下一步需要把 Knowledge 模式纳入同一套搜索、高亮和聚焦链路。

## 目标

- Cards Knowledge 模式下，顶部搜索框可搜索 Knowledge 节点。
- 搜索下拉结果展示 Knowledge 节点类型、标题、详情与相关度。
- 输入搜索词后，Knowledge 画布高亮命中节点，并弱化非命中节点。
- 点击 Knowledge 搜索结果时，选中并聚焦该 Knowledge 节点，右侧展示 KnowledgeInfoPanel。
- Knowledge 搜索结果与详情面板展示路径时，不暴露 `/tmp/job.../source/` 这类临时工作目录前缀。
- 保持结构图现有搜索功能不退化。
- 搜索 UI 继续复用现有 `CardsSearchBar`，不新增第二套搜索框。

## 非目标

- 本切片不接入向量数据库或真正 embedding semantic search。
- 本切片不新增后端搜索 API。
- 本切片不做跨视图自动切换；用户在 Knowledge 模式搜索 Knowledge 节点，在结构图模式搜索结构图节点。
- 本切片不重写命令面板。

## 用户故事

1. 作为用户，我切到 Knowledge 模式后输入 `dto`，希望图上相关 Knowledge 卡片被高亮，搜索下拉展示相关节点。
2. 作为用户，我点击一个搜索结果，希望画布选中这个 Knowledge 节点，并且右侧显示这个节点的信息。
3. 作为用户，我清空搜索词后，希望图上的搜索高亮恢复正常，不影响选中态和 tour 态。

## 输入输出

- 输入：当前 Cards KnowledgeGraph 的节点、边、query、搜索模式。
- 输出：`CardsSearchResult[]` 与 `Set<nodeId>` 搜索命中集合。

## 影响范围

- 前端：Cards search 类型、Knowledge graph search helpers、CardsGraphView、CardsKnowledgeGraphCanvas、样式与测试。
- 后端：无数据库或 API 变更。

## 风险

- `CardsSearchResult` 当前强依赖 `CardsSelection`，需要兼容结构图调用点。
- Search hit、选中态、邻居态、tour 态叠加时不能互相覆盖。
- Knowledge 图节点较多，搜索应限制下拉结果数量，并避免每帧重建昂贵索引。

## 验收

- Knowledge 模式输入搜索词后，搜索下拉出现 Knowledge 节点结果。
- Knowledge 画布命中节点带搜索高亮，非命中节点弱化。
- 点击 Knowledge 搜索结果后，节点被选中，邻居和边沿用现有一跳高亮逻辑，右侧 KnowledgeInfoPanel 出现。
- 搜索下拉与 KnowledgeInfoPanel 不展示临时路径前缀，只展示仓库内相对路径。
- 结构图搜索相关测试继续通过。
- 真实 3000 页面 Knowledge 搜索路径通过 Puppeteer 症状级验证，console error 为 0。
