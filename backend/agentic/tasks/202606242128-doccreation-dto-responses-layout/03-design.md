# 方案设计

## 候选方案

### 方案 A：保持现状

不拆 response DTO。优点是零改动；缺点是 `dto.go` 仍然混杂输出契约和 mapper。

### 方案 B：统一拆出 response DTO

新增 `dto_responses.go`，移动 `ErrorResponse` 与所有 `*Response` 类型。`dto.go` 保留 `templateVersionRecord`、mapper 和 helper。

### 方案 C：按业务簇拆 response DTO

将 Document / Plan / Proposal / Trace / DLP / Web Search / 写作范式等 response DTO 分成多个文件。优点是更细；缺点是当前 mapper 仍集中，先按“输出契约”统一拆能降低变更复杂度。

## 最终方案

采用方案 B。

理由：

- 输出契约是天然内聚簇。
- 纯同包类型移动，风险低。
- 与已完成的 `dto_requests.go` 形成对称结构。

## 实施切片

1. 新增 `pkg/api/doccreation/dto_responses.go`。
2. 移动 `ErrorResponse` 与所有 `*Response` 类型。
3. 调整 imports：`dto_responses.go` 需要 `encoding/json` 与 `pkg/paradigm`；`dto.go` 若不再直接使用 `paradigm` 则移除该 import。
4. 运行 gofmt、类型定位、测试、构建与 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/dto_responses.go`
- 修改文件：`pkg/api/doccreation/dto.go`

## 接口 / 数据结构变更

无。类型名、字段、tag 和调用方式均保持不变。

## 兼容性

HTTP response 契约保持不变；同包调用不受影响。

## 回滚方案

如验证失败，将 response DTO 放回 `dto.go` 并删除 `dto_responses.go`。无数据库或公开契约变更，回滚风险低。

## 验证方案

- `rg -n "^type (ErrorResponse|.*Response)" pkg/api/doccreation/dto*.go`
- `gofmt -w pkg/api/doccreation/dto.go pkg/api/doccreation/dto_responses.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
