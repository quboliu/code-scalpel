# 方案设计

## 候选方案

### 方案 A：只补 query DTO 分支，保留 Neo4j 分支

- 优点：最保守。
- 缺点：Neo4j typed result 依赖继续存在，seam 没有真正收口。

### 方案 B：删除 Neo4j typed result 分支，统一使用 query DTO

- 优点：符合当前 agent tool 返回契约；QA panel accumulator 不再依赖持久化 DTO。
- 缺点：如果未来还有未迁移的 legacy tool 返回 Neo4j DTO，会失去 panel backfill。但当前证据显示 QA whitelist 内 tools 已走 query readers。

### 方案 C：在 panel 内新增 Neo4j-to-query 映射层

- 优点：保留兼容。
- 缺点：把 adapter 逻辑放在 API panel 内，Locality 变差，且重复已有 `neo4jstore` 映射。

## 最终方案

采用方案 B：

- 删除 `neo4jclient` import。
- `observeStepComplete` 只 type-switch query DTO：
  - `[]query.EntitySummary`
  - `[]query.PackageSummary`
  - `[]query.CallerInfo`
  - `[]query.ImplementorInfo`
  - `[]query.InterfaceInfo`
  - `*query.CypherQueryResult`
  - `*rag.HybridRetrieveResult`
- 合并 `addEntitySummaries` / `addQueryEntitySummaries` 为一个 query DTO 版本。
- 测试夹具改用 query DTO，并更新测试命名/注释。

## 实施切片

1. Panel 逻辑切片：移除 Neo4j typed result 分支和 import。
2. 测试切片：替换 test fixture 类型为 query DTO。
3. 验证切片：搜索无 Neo4j typed result 残留，运行 QA panel 目标测试和 API/agent 回归。

## 接口与数据结构变更

- 无 HTTP/SSE JSON shape 变更。
- Go 内部 typed result 支持面从 Neo4j DTO 收口为 query DTO。

## 兼容性

当前 agent graph tools 已返回 query DTO，因此 runtime path 保持兼容。`execute_cypher` 的 serialized map shape 解析保留。

## 回滚

回滚本提交即可恢复 Neo4j typed result 兼容分支；无数据迁移。

## 验证方案

- `rg` 确认 `unified_qa_panels.go` 无 `neo4jclient` / `pkg/graph/neo4j`。
- `go test -count=1 ./pkg/api/graph -run 'TestPanel'`
- `go test -count=1 ./pkg/api/graph ./pkg/agent/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
