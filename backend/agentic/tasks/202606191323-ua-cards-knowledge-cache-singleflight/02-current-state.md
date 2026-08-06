# 02 现状分析

## 1. 当前实现

- `GetCardsUaKnowledgeGraph`
  - 权限校验。
  - `buildProjectVersion` 得到 version。
  - `cards-knowledge:<project>:<version>` 命中 `graphCache` 时，仅复用 `GraphResponse`。
  - 每次都会调用 `buildCardsUaKnowledgeGraphWithSemanticAssets`，重新查 semantic assets 并 merge。
- `Service`
  - 已有 `snapshotGroup singleflight.Group`，只用于 insights。
  - 没有 knowledge 专用 full response cache。
- `InvalidateProjectCaches`
  - 清理 graph/insights/drilldown/catalog/entity relation cache。

## 2. 问题根因

Knowledge endpoint 的 cache 粒度停在 raw `GraphResponse`，而真正返回给前端的是 `CardsUaKnowledgeGraphResponse`。semantic merge 在 cache hit 路径仍重复执行。并发冷启动时，多个请求会同时进入 Neo4j facts 查询和 semantic merge。

## 3. 可用基础

- 已有 `graphCacheTTL`、cleanup 和 `singleflight` 依赖。
- `CardsUaKnowledgeGraphResponse` 是纯 DTO，可直接作为内存 cache value。
- `InvalidateProjectCaches` 通过 project id substring 清理项目级 cache。

## 4. 结论

应新增专用 `cardsUaKnowledgeCache` 和 `cardsUaKnowledgeGroup`，cache key 使用 `cards-knowledge-response:<project>:<version>`。构建函数内部二次检查 cache，避免 singleflight 等待后重复构建。
