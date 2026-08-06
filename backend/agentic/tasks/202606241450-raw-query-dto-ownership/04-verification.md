# 04 验证记录

## 文档信息

- Task ID: 202606241450-raw-query-dto-ownership
- 需求标题: 收口 Raw readmodel DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 验证范围

本轮验证覆盖 Raw Cypher readmodel seam、Neo4j adapter mapping、memstore fake、API graph service、unified QA panels 和 agent tools。HTTP JSON contract 没有新增字段或删除字段。

## 2. 静态检查

### 2.1 DTO 泄漏搜索

命令：

```bash
rg -n "neo4jclient\\.CypherQueryResult|neo4j\\.CypherQueryResult" pkg/graph/query pkg/api/graph pkg/agent --glob '*.go'
```

结果：

- 仅剩 `pkg/graph/query/neo4jstore/raw_adapter.go` 与 `raw_adapter_test.go` 使用 `neo4jclient.CypherQueryResult`。
- 这符合设计：Neo4j storage DTO 只允许出现在 Neo4j adapter 和 adapter mapping 单测里。

### 2.2 Diff 检查

命令：

```bash
git diff --check
```

结果：通过，无 whitespace error。

## 3. 自动化测试

### 3.1 目标包测试

命令：

```bash
go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/agent/tools
```

结果：通过。

覆盖点：

- `query.RawReader` 新返回类型可被 API graph / agent tools 编译使用。
- `RawFake` 仍拒绝 raw Cypher 并返回 `query.ErrRawUnsupported`。
- `neo4jstore` 新增 adapter mapping 单测通过。
- unified QA panel 的 cypher table / graph 回填测试通过。

### 3.2 API 与 agent 回归

命令：

```bash
go test -count=1 ./pkg/api/... ./pkg/agent/...
```

结果：通过。

### 3.3 构建验证

命令：

```bash
go build ./cmd/server
```

结果：通过。

## 4. 冒烟验证

本轮未启动服务做人工 HTTP 冒烟。原因：变更为内部 Go DTO ownership 收口，且已由 API graph / unified QA panel / agent tools 测试覆盖主要 contract。HTTP 输出字段保持原 `CypherQueryResponse`。

## 5. 风险复核

| 风险 | 验证结论 |
| --- | --- |
| QA panels 不识别新 typed result | 已迁移到 `*query.CypherQueryResult`，相关测试通过 |
| Adapter mapping 漏字段 | 新增 mapping 单测覆盖 `Columns` / `Rows` / `TotalRows` |
| query seam 仍泄漏 Neo4j Raw DTO | 静态搜索确认仅 adapter 层保留 Neo4j DTO |

## 6. 验证结论

本任务达到验收标准。Raw Cypher seam 已拥有 query DTO，底层 Neo4j DTO 被限制在 Neo4j adapter 内，现有 API/agent/QA panel 行为未发现回归。
