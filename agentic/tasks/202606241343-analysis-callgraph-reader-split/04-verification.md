# 04 验证记录

## 文档信息

- Task ID: 202606241343-analysis-callgraph-reader-split
- 需求标题: 从 legacy AnalysisReader 拆出 Graph analysis 调用图端点
- 日期: 2026-06-24
- 负责人: Codex

## 1. 验证范围

本次验证覆盖 Graph analysis 调用图端点迁移、Graph service `CallGraphReader` 注入、legacy `AnalysisReader` 方法删除、fake/adapter 编译兼容，以及 API / Agent 相关包的回归测试。

## 2. 静态验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| legacy AnalysisReader 调用图方法残留检查 | `rg -n "GetCallers\|GetCallees\|GetCallPath\|GetCallHotspots" pkg/graph/query/analysis.go pkg/graph/query/neo4jstore/analysis_adapter.go pkg/graph/query/memstore/analysis_fake.go pkg/graph/query/memstore/analysis_fake_test.go` | 通过，退出码 1，目标文件无残留 |
| call graph seam 使用面检查 | `rg -n "resolveCallGraphProject\|CallGraphReader\\(\\)\|callGraphReader\|Callers\\(\|Callees\\(\|CallPath\\(\|CallHotspots\\(" pkg/api/graph pkg/graph/query --glob '*.go'` | 通过，四个调用图端点走 `resolveCallGraphProject` |
| whitespace 检查 | `git diff --check` | 通过 |

## 3. 测试验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 目标包测试 | `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/agent/tools` | 通过 |
| API / Agent 回归测试 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |

## 4. 构建验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| server 编译 | `go build ./cmd/server` | 通过 |

## 5. 验证结论

本切片验证通过。Graph analysis 的调用图端点已迁到 `CallGraphReader`，旧 `AnalysisReader` 相关调用图方法已删除，HTTP 外部路由和 JSON 结构保持兼容。
