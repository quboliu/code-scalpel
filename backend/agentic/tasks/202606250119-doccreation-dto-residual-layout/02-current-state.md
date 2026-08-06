# 现状分析：DTO 残余文件

## 当前实现位置

- `dto.go`：
  - `templateVersionRecord`
  - `rawOrDefault`
  - `uuidString`
  - `formatTime`
  - `timeString`
- `dto_responses.go`：
  - `ErrorResponse`

## 调用范围

- `templateVersionRecord` 被 `templates.go`、`references.go`、`plans_generation.go`、`proposal_render.go`、`evidence.go`、`dto_paradigm.go` 和相关测试使用。
- `rawOrDefault`、`uuidString`、`formatTime`、`timeString` 被多个 DTO mapper、少量 handler 和 service 复用。
- `ErrorResponse` 被各 handler 和 `handler_helpers.go` 复用。

## 问题

- `dto.go` 文件名过于泛化，实际已经不承载具体 DTO 协议 Module。
- `templateVersionRecord` 是写作范式版本查询记录，不是 DTO。
- `dto_responses.go` 只剩 `ErrorResponse`，文件名比职责宽。
- 保留历史泛名会降低后续重构的 Locality 和可导航性。

## 结论

本轮适合做纯文件归属收口：把符号移动到职责明确的小文件，删除历史泛名文件。该切片不改变任何 Interface 或业务语义。
