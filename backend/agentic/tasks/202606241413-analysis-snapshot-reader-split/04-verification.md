# 验证记录：拆出 analysis snapshot readmodel seam

## 静态验证

### 旧接口退场

命令：

```bash
rg -n "AnalysisReader|AnalysisAdapter|AnalysisFake|NewAnalysisAdapter|analysisReader|resolveProject\\(" pkg/api/graph pkg/graph/query pkg/graph/readmodel --glob '*.go'
```

结果：无匹配。`rg` 返回 1，代表未找到旧引用，符合预期。

### 新接口注入链

命令：

```bash
rg -n "SnapshotReader\\(\\)|snapshotReader|resolveSnapshotProject|NewSnapshotAdapter|SnapshotFake|SnapshotDiff\\(" pkg/api/graph pkg/graph/query pkg/graph/readmodel --glob '*.go'
```

结果：成功。匹配点覆盖：

- `pkg/api/graph/service.go`
- `pkg/api/graph/analysis_handler.go`
- `pkg/api/graph/service_readmodel_test.go`
- `pkg/api/graph/analysis_readmodel_test.go`
- `pkg/graph/query/snapshot.go`
- `pkg/graph/query/neo4jstore/snapshot_adapter.go`
- `pkg/graph/query/memstore/snapshot_fake.go`
- `pkg/graph/readmodel/model.go`
- `pkg/graph/readmodel/model_test.go`

## 自动化测试

```bash
go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/agent/tools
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

本切片完成了旧 `AnalysisReader` 的删除和 `SnapshotReader` 的接管。相关 endpoint 的注入路径、fake 调用记录、生产 readmodel wiring、API 层行为均已通过编译和回归测试验证。
