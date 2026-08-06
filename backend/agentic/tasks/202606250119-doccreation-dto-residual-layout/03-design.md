# 方案设计：拆分 DTO 残余职责

## 候选方案

### 方案 A：保留 `dto.go` 和 `dto_responses.go`

不再改动残余文件。

- 优点：零代码改动。
- 缺点：文件名与职责不匹配，DTO 层收口不完整。

### 方案 B：只移动 `templateVersionRecord`

新增 `template_version_record.go`，但保留 helper 和 `ErrorResponse` 原文件。

- 优点：修正最明显的非 DTO 概念混入。
- 缺点：`dto.go` / `dto_responses.go` 仍是历史泛名。

### 方案 C：完整收口残余职责

新增：

- `template_version_record.go`：`templateVersionRecord`
- `dto_helpers.go`：`rawOrDefault`、`uuidString`、`formatTime`、`timeString`
- `dto_error.go`：`ErrorResponse`

删除 `dto.go` 和 `dto_responses.go`。

## 最终方案

采用方案 C。它让每个剩余符号都有明确 Module 归属，并完成 DTO 文件布局的最后收口。

## Module / Interface / Adapter 说明

- `template_version_record.go` 是写作范式版本查询记录 Module。
- `dto_helpers.go` 是 DTO 映射 helper Module。
- `dto_error.go` 是 handler 错误响应 DTO Module。
- Interface 是现有符号名、JSON tag、helper 行为和时间格式。
- Implementation 只是同包内文件归属移动。
- 本轮不涉及 Adapter，也不新增 seam。
- 预期 Leverage：所有 DTO mapper 和 handler 继续复用同一符号。
- 预期 Locality：残余职责从历史泛名文件移到准确命名文件。

## 实施切片

1. 创建任务文档。
2. 新增 `template_version_record.go`、`dto_helpers.go`、`dto_error.go`。
3. 删除 `dto.go` 和 `dto_responses.go`。
4. 运行 gofmt、符号分布检查、测试和构建。
5. 补齐验证与交付文档，提交并推送。

## 兼容性

- 包名不变，符号仍在 `doccreation` 包内。
- JSON tag 不变。
- Handler、service、测试无需改调用点。

## 回滚方案

本切片为纯布局重构，可直接 revert commit。由于不改 schema、路由或业务语义，无数据回滚需求。

## 验证方案

- `gofmt -w pkg/api/doccreation/template_version_record.go pkg/api/doccreation/dto_helpers.go pkg/api/doccreation/dto_error.go`
- `rg -n "ErrorResponse|templateVersionRecord|rawOrDefault|uuidString|formatTime|timeString\\(" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
