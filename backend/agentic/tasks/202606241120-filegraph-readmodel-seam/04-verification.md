# 验证记录：FileGraph readmodel seam 收口

## 验证范围

本次验证覆盖文件局部子图读取路径：

- `Service.GetFileGraph`
- `query.FileGraphReader`
- `neo4jstore.FileGraphAdapter`
- `memstore.FileGraphFake`
- `readmodel.Model.FileGraphReader`

## 静态复核

- 已复核 `pkg/api/graph/service.go` 中 `GetFileGraph` 不再直接调用 `s.neo4jClient.GetFileGraph`。
- 已复核新的调用路径集中在：
  - `query.FileGraphReader`
  - `neo4jstore.FileGraphAdapter`
  - `readmodel.Model.FileGraphReader`
  - `Service.fileGraphReader`
- 已复核 `maxExternal=50` 仍由 service 传入 reader。

## 自动化验证

### 目标包测试

命令：

```bash
go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api
```

结果：通过。

### 扩展包测试

命令：

```bash
go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel
```

结果：通过。

### 服务入口构建

命令：

```bash
go build -o /tmp/code-scalpel-server ./cmd/server
```

结果：通过。

### cmd 全量构建

命令：

```bash
go build ./cmd/...
```

结果：通过。

### 差异格式检查

命令：

```bash
git diff --check
```

结果：通过。

## 症状级验证说明

本切片没有启动 HTTP 服务和真实 Neo4j，因此未做 live HTTP 症状级验证。原因是改动目标是内部 readmodel seam 收口，handler route、query 参数、HTTP status 与 JSON DTO shape 未改变；本次用 service path 测试覆盖 `GetFileGraph` 经 fake `FileGraphReader` 的核心路径，并验证 `maxExternal=50`。

## 风险与遗留

- `FileGraphReader` 暂时仍返回 `neo4j.FileGraphResult`，DTO 归属后续需要独立清理。
- `GetProjectGraph`、`GetLayoutCommunities`、package graph、insight drilldown、QA schema/enrichment 仍存在 Neo4j 直连。
- handler 在 reader 未配置时仍按通用错误处理返回 500；生产路径当前通过 router 注入 readmodel。
