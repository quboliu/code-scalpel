# 需求分析：收口 DTO 残余文件

## 背景

经过多轮 DTO 分组拆分，`pkg/api/doccreation/dto.go` 已只剩 `templateVersionRecord` 与共享响应映射 helper，`dto_responses.go` 也只剩 `ErrorResponse`。这两个文件名已经不能准确表达内部职责，继续保留会降低 Module 命名的可读性。

## 目标

- 删除历史泛名 `dto.go` 和 `dto_responses.go`。
- 新增 `template_version_record.go`，承载跨写作范式、generation、evidence、proposal render 使用的 `templateVersionRecord`。
- 新增 `dto_helpers.go`，承载 `rawOrDefault`、`uuidString`、`formatTime`、`timeString`。
- 新增 `dto_error.go`，承载通用 `ErrorResponse`。
- 保持所有符号名、JSON contract、调用点和行为不变。

## 非目标

- 不重命名 `templateVersionRecord`。
- 不调整错误响应结构。
- 不调整 helper 语义或时间格式。
- 不修改 handler、service、测试调用点。

## 用户故事

- 作为维护者，我希望残余文件名能准确表达内部职责，避免以为 `dto.go` 仍是 DTO 总入口。
- 作为维护者，我希望模板查询记录从 DTO 文件中移出，降低写作范式路径与协议 DTO 的概念混杂。
- 作为维护者，我希望共享 helper 有稳定归属，后续 DTO mapper 继续复用同一套格式化逻辑。

## 输入输出

- 输入：`dto.go` 中的 `templateVersionRecord` 与 helper、`dto_responses.go` 中的 `ErrorResponse`。
- 输出：`template_version_record.go`、`dto_helpers.go`、`dto_error.go`，并删除 `dto.go` 与 `dto_responses.go`。

## 影响范围

- `pkg/api/doccreation/template_version_record.go`
- `pkg/api/doccreation/dto_helpers.go`
- `pkg/api/doccreation/dto_error.go`
- `pkg/api/doccreation/dto.go`
- `pkg/api/doccreation/dto_responses.go`

## 约束

- 必须保持符号名不变，避免扩大到调用点改名。
- 必须保持 helper 行为不变。
- 必须先验证再提交推送。

## 风险

- `templateVersionRecord` 使用范围广，移动时必须确保同包编译仍可见。
- helper 被多个 DTO mapper 和少量 handler/service 使用，移动时不能丢 import。
- 删除 `dto_responses.go` 时必须保留 `ErrorResponse` 的 JSON tag。

## 验收

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- 本切片提交并推送。
