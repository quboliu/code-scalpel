# 方案设计

## 候选方案

### 方案 A：保持现状

不拆 `dto.go`。优点是零改动；缺点是继续保留 request / response / mapper 混杂的大文件。

### 方案 B：先拆全部 request DTO

新增 `dto_requests.go`，移动所有 `*Request` 类型和 `CreatePlanRequest` 相关注释。`dto.go` 继续保留 response DTO、内部 record 与 mapper。

### 方案 C：一次性按业务簇拆全 DTO

把 Document / Plan / Proposal / DLP / 写作范式等 DTO 一次拆到多个文件。优点是最终形态更接近目标；缺点是变更面大，容易混入 response 与 mapper 调整，验证成本更高。

## 最终方案

采用方案 B。

理由：

- request DTO 是天然内聚的输入契约簇。
- 变更面小，只需要新增 `encoding/json` import。
- 不触碰 response mapper，降低行为漂移风险。

## 实施切片

1. 新增 `pkg/api/doccreation/dto_requests.go`。
2. 移动所有 request DTO。
3. 保留 `CreatePlanRequest` 的 `References` / `Command` 注释。
4. 清理并格式化 Go 文件。
5. 运行验证命令。

## 变更点

- 新增文件：`pkg/api/doccreation/dto_requests.go`
- 修改文件：`pkg/api/doccreation/dto.go`

## 接口 / 数据结构变更

无。类型名、字段、tag 和调用方式均保持不变。

## 兼容性

HTTP 请求体契约保持不变；同包调用不受影响。

## 回滚方案

如验证失败，将 request DTO 放回 `dto.go` 并删除 `dto_requests.go`。无数据库或公开契约变更，回滚风险低。

## 验证方案

- `rg -n "^type .*Request" pkg/api/doccreation/dto*.go`
- `gofmt -w pkg/api/doccreation/dto.go pkg/api/doccreation/dto_requests.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
