# 方案设计：CodeDisplayReader 生产 adapter 收口

## 候选方案

### 方案 A：保留 `Code: client`

- 优点：无代码改动。
- 缺点：生产组合根继续知道 `neo4j.Client` 直接满足 `CodeDisplayReader`，seam 不完整；后续 DTO ownership 迁移时需要再次清理散点。

### 方案 B：新增 `CodeDisplayAdapter`

- 优点：与其他 `neo4jstore` adapter 一致，storage client 知识集中在生产 adapter Module 内；`CodeDisplayReader` seam 由 Neo4j adapter 和 memstore fake 两个 adapter 共同支撑。
- 缺点：新增一个薄 adapter，但它是组合根收口，不改变行为。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `pkg/graph/query/neo4jstore/code_display_adapter.go`。
2. adapter 持有 `*neo4j.Client` 并委派 `ReadCodeDisplayProjection`。
3. `readmodel.NewNeo4j` 使用 `neo4jstore.NewCodeDisplayAdapter(client)`。
4. 删除 `*neo4j.Client itself satisfies query.CodeDisplayReader` 的临时注释。
5. 更新命令记录、验证文档和交付总结。

## 变更点

- 新增：
  - `pkg/graph/query/neo4jstore/code_display_adapter.go`
- 修改：
  - `pkg/graph/readmodel/model.go`
  - 本任务目录文档

## 接口与数据结构

- `query.CodeDisplayReader` 不变。
- `neo4j.CodeDisplayProjection` 与 `neo4j.CodeDisplayBudget` 不变。
- HTTP 响应 DTO 不变。

## 兼容性

本切片只改变生产 wiring 的 concrete adapter。外部路由、缓存 key、ETag、JSON schema 和 Neo4j 读取逻辑保持不变。

## 回滚方案

如验证失败，回滚本 commit 即可恢复 `Code: client` 直接注入。该改动不涉及数据库、HTTP contract 或数据迁移。

## 验证方案

- 静态搜索确认 `Code: client` 和旧临时注释消失。
- 静态搜索确认 `NewCodeDisplayAdapter` 出现在生产 readmodel wiring。
- `go test -count=1 ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/api/graph`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
