# 01 需求分析

## 文档信息

- Task ID: 202606191323-ua-cards-knowledge-cache-singleflight
- 需求标题: Cards UA KnowledgeGraph full-response cache 与 singleflight
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: UA Cards 视图全量对标持续迭代

## 1. 需求背景

Cards Knowledge 视图已经使用后端 UA-shaped knowledge read model。当前后端只缓存 Neo4j facts 转换出的 `GraphResponse`，每次请求仍会重新合并 lexicon、insights snapshot、space documents 等 semantic assets。冷缓存并发时也没有 singleflight，可能放大 Neo4j 与 Postgres 查询。

## 2. 目标与非目标

### 2.1 目标

- 缓存最终 `CardsUaKnowledgeGraphResponse` full response。
- 同一 project/version 冷缓存并发只执行一次构建。
- cache hit 不再重复查 semantic assets。
- 保持既有权限校验和 cache invalidation。

### 2.2 非目标

- 本轮不修改 knowledge 版本键策略。
- 本轮不做 payload budget。
- 本轮不改 API schema。

## 3. 用户故事

1. 作为用户，我希望 Cards Knowledge 首次打开后再次进入更快。
2. 作为运维者，我希望多人并发访问同一项目时不会重复打 Neo4j 与 DB。
3. 作为维护者，我希望 Knowledge cache 与现有 project cache invalidation 统一。

## 4. 影响范围

- `pkg/api/graph/service.go`
- `pkg/api/graph/knowledge_graph.go`
- 后端 focused tests

## 5. 风险点

| 风险点 | 影响 | 概率 | 应对 |
| --- | --- | --- | --- |
| 缓存 response 被调用方修改 | 后续读到污染数据 | 低 | 当前 handler 只 JSON 序列化，不修改；后续若有变更再补 deep copy |
| 版本键仍不够准 | cache 仍可能被非 code analysis job 影响 | 中 | 版本键任务后续独立处理 |
| singleflight 返回类型断言错误 | panic | 低 | 类型检查并返回错误 |

## 6. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | full-response cache | 第二次同 key 请求命中 `CardsUaKnowledgeGraphResponse` cache |
| AC-2 | singleflight | 同 key 构建路径通过 singleflight 包裹 |
| AC-3 | invalidation | `InvalidateProjectCaches` 会清理 knowledge full-response cache |
| AC-4 | 验证闭环 | 后端 focused tests、构建/相关测试通过 |

## 7. 结论

- 是否进入现状分析: 是
- 是否存在阻塞: 无
