# 03 方案设计

## 1. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 继续只缓存 GraphResponse | 改动最小 | semantic assets 仍重复查 | 不采用 |
| B | 新增 full-response cache + singleflight | 解决核心放大问题 | 增加一个 cache map | 采用 |
| C | 持久化 UA native graph | 最彻底 | 涉及 schema/worker/版本策略 | 后续 |

## 2. 最终方案

- `Service` 新增:
  - `cardsUaKnowledgeCache map[string]cardsUaKnowledgeCacheEntry`
  - `cardsUaKnowledgeGroup singleflight.Group`
- 新增 cache entry:
  - `response CardsUaKnowledgeGraphResponse`
  - `expiresAt time.Time`
- `GetCardsUaKnowledgeGraph`:
  1. 权限校验和版本计算保持不变。
  2. 先查 full-response cache。
  3. miss 后用 `cardsUaKnowledgeGroup.Do(cacheKey, func(){...})` 构建。
  4. group 内二次查 full-response cache。
  5. 构建时仍可复用 existing `graphCache` 存 Neo4j facts。
  6. merge semantic assets 后写入 full-response cache。
- cleanup 和 invalidation 同步处理新 cache。

## 3. 实施切片

1. 任务文档。
2. Service struct/cache helper/cleanup/invalidation。
3. Knowledge endpoint 构建路径接入 full-response cache + singleflight。
4. focused tests 或至少现有相关测试。
5. 交付文档、commit、push。

## 4. 兼容性

- API response schema 不变。
- TTL 使用 `graphCacheTTL`。
- 权限校验仍在 cache 前执行，不泄露跨用户数据。

## 5. 回滚方案

回滚本任务提交即可恢复旧 cache 路径。

## 6. 验证方案

- `go test ./pkg/api/graph -run 'Knowledge|CardsUa'`
- `go test ./pkg/api/graph -run TestGraph`
- 如 focused test 不足，补充 cache helper 单测。
