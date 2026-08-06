# 05 交付总结

本任务已闭环。Cards Domain 视图现在有原生 UA DomainGraph 后端 endpoint、前端 optional source、adapter、native canvas 接入、Domain PathFinder、Domain tour、Domain JSON export，并保留旧 projection fallback。

核心改动：

- 后端新增 `GET /api/v1/projects/:id/graph/domain`，从 Neo4j code facts 派生 UA `domain/flow/step` read model。
- 前端新增 `cardsUaDomainApi`、`cardsUaDomainAdapter`，与 Knowledge source 一样 fail-open，非法 graph 或修正项进入 warning issue。
- `CardsGraphPage` 并行加载 MapGeoJSON、KnowledgeGraph、DomainGraph。
- `CardsDomainGraphCanvas` 支持 native/fallback 双路径；native overview 避免浏览器端 ELK 大图卡死，改用确定性概览布局。
- Domain 模式 PathFinder 使用 native graph 全量候选；Export 可导出 `code-scalpel-cards-domain-graph.json`；Learn/Tour 可展示 native domain tour。
- 测试覆盖新增 adapter/API、PathFinder、Export，并跑过 Cards parity 与 Domain 专项浏览器验证。

验收结论：

- `3000` 已部署最新前端，`8080` 已部署最新后端。
- 真实项目 `971fb8c1-fad7-4a8a-b181-33132db7f064` 的 DomainGraph endpoint 返回 `700` 节点、`1173` 边。
- 真实浏览器 Domain 模式渲染 `107` 个 overview domain 节点、`580` 条 overview 边；Domain PathFinder 显示“领域图”，候选项来自 native 700 节点。
- console error 为 0。

未纳入本任务的后续项：

- DomainGraph 语义增强仍待接入 Lexicon/Profile selected version。
- Domain overview 目前是确定性静态概览布局；后续可升级为后端预计算大图布局或 worker-side layout。
- Domain 右侧详情 panel 仍沿用现有结构/Knowledge panel 能力，后续可补 Domain 专属解释。
