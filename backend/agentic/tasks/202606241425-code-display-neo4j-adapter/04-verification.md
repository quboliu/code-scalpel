# 验证记录：补齐 CodeDisplayReader Neo4j adapter

## 静态验证

### direct client 注入退场

命令：

```bash
rg -n "Code:\s*client|\*neo4j\.Client itself satisfies query\.CodeDisplayReader" pkg/graph/readmodel pkg/graph/query --glob '*.go'
```

结果：无匹配。`rg` 返回 1，表示 `Code: client` 和旧临时注释已消失，符合预期。

### 新 adapter wiring

命令：

```bash
rg -n "NewCodeDisplayAdapter|CodeDisplayAdapter|Code:\s*neo4jstore\.NewCodeDisplayAdapter" pkg/graph/readmodel pkg/graph/query/neo4jstore --glob '*.go'
```

结果：成功。匹配点覆盖：

- `pkg/graph/query/neo4jstore/code_display_adapter.go`
- `pkg/graph/readmodel/model.go`

## 自动化测试

```bash
go test -count=1 ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/api/graph
```

结果：通过。

```bash
go test -count=1 ./pkg/api/... ./pkg/agent/...
```

结果：通过。

## 构建验证

```bash
go build ./cmd/server
```

结果：通过。

## Diff 检查

```bash
git diff --check
```

结果：通过。

## 验证结论

`CodeDisplayReader` 现在由 `neo4jstore.CodeDisplayAdapter` 和 `memstore.CodeDisplayFake` 两个 adapter 支撑，生产 `readmodel.NewNeo4j` 不再直接注入 `*neo4j.Client`。Cards CodeGraph 的 HTTP 行为、projection DTO 和 builder 均未改变。
