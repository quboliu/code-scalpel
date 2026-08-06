# 方案设计：拆出 trace DTO 文件

## 候选方案

### 方案 A：只拆 trace response 类型和 mapper

新增 `pkg/api/doccreation/dto_trace.go`，移动 trace response 类型和 trace mapper。通用 helper 继续留在 `dto.go`。

优点：

- 改动小，行为风险低。
- 同时降低 `dto.go` 和 `dto_responses.go` 噪音。
- Trace 协议结构和 mapper 获得更好的 Locality。
- 不新增 Interface，也不改变调用点。

缺点：

- DTO 聚合问题只缓解一部分，DLP / web / diagram 仍待后续拆分。

### 方案 B：一次性按业务组拆全部 DTO

把 document、diagram、trace、DLP、web、template、paradigm 等 DTO 全部拆成多个文件。

优点：

- 可一次性降低热点文件尺寸。

缺点：

- 改动面过大，review 和回归定位成本高。
- 容易混入多个业务组的 JSON contract 风险。

## 最终方案

采用方案 A。Trace 是连续成组的响应 contract，已有测试覆盖，适合作为小步闭环切片。后续可按同样模式继续拆 DLP / web / diagram DTO。

## 实施切片

1. 新增 `pkg/api/doccreation/dto_trace.go`。
2. 从 `dto_responses.go` 移动：
   - `DocCreationTraceSessionResponse`
   - `DocCreationTraceStepResponse`
   - `DocCreationTraceEventResponse`
   - `DocCreationTraceEdgeResponse`
   - `ProposalTraceResponse`
3. 从 `dto.go` 移动：
   - `toTraceSessionResponse`
   - `toTraceStepResponse`
   - `toTraceEventResponse`
   - `toTraceEdgeResponse`
4. `gofmt` 并运行验证。

## Interface 与数据结构变更

无外部 Interface 变更，无 JSON contract 变更，无数据库结构变更。

## 兼容性

类型名、字段、JSON tag 与 mapper 行为原样移动。调用方处于同一 package，文件位置变化不影响编译后的 Interface。

## 回滚

如验证失败，回滚本任务提交即可恢复原文件布局；未涉及数据迁移或运行时配置。

## 验证方案

- `rg` 核对 trace DTO 符号位置。
- `gofmt -w pkg/api/doccreation/dto.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/dto_trace.go`
- `wc -l` 观察文件尺寸变化。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
