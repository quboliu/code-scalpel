# 方案设计

## 候选方案

### 方案 A：在 Graph module 构造函数中自动装配 Neo4j readmodel

`graph.NewService` 接收 Neo4j client 后内部直接创建 `readmodel.NewNeo4j`。

优点：

- 调用方不需要额外显式注入。
- 可以一次性修复遗漏调用点。

缺点：

- 把生产 adapter 隐藏进 Graph module 构造函数，削弱 seam 的可见性。
- 当前 readmodel seam 的设计意图是由 composition root 装配 adapter，此方案会让接口与实现重新耦合。
- 不利于后续删除 Graph service 中残留 Neo4j 字段，因为构造函数会继续承担具体 adapter 创建职责。

### 方案 B：在 worker composition root 显式注入 readmodel adapter

在 `cmd/worker/main.go` 中引入 `pkg/graph/readmodel`，创建 `readmodel.NewNeo4j(neo4j)`，并通过 `.WithReadModel(...)` 注入给 Graph insights prebuilder。

优点：

- 与 API router 当前装配方式一致。
- 保持 seam 清晰：Graph module 只声明需要 readmodel，composition root 决定使用哪一个 adapter。
- 变更范围最小，验证成本低。

缺点：

- 仍保留 `graphapi.NewService(db, neo4j, cfg.Graph)` 中的 Neo4j 参数，构造函数清理需要后续独立切片完成。

## 最终方案

采用方案 B。

## 实施切片

1. 在 worker imports 中加入 `pkg/graph/readmodel`。
2. 在创建 `insightsPrebuilder` 前创建 `graphReadModel := readmodel.NewNeo4j(neo4j)`。
3. 将 `insightsPrebuilder` 改成 `graphapi.NewService(db, neo4j, cfg.Graph).WithReadModel(graphReadModel)`。
4. 运行 worker 构建与 Graph/worker 相关测试。

## 接口与数据结构变更

- 无公共接口变更。
- 无数据库结构变更。
- 无配置项变更。

## 兼容性

- worker 原有 `InsightsPrebuilder` interface 不变。
- API router 已使用相同装配方式，本次对 HTTP 行为无影响。

## 回滚方案

如 worker 构建或启动异常，回滚 `cmd/worker/main.go` 中新增 import 与 `.WithReadModel` 注入即可。

## 验证方案

- `go build ./cmd/worker`
- `go test -count=1 ./pkg/api/graph ./pkg/worker ./pkg/graph/readmodel`
- 如时间允许，补跑更宽范围 Graph/API query 测试。
