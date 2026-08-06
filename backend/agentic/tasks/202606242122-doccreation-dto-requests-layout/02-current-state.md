# 现状分析

## 当前实现位置

`pkg/api/doccreation/dto.go` 当前包含：

- `ErrorResponse`
- HTTP request DTO：`CreateDocumentRequest`、`UpdateDocumentRequest`、`CreatePlanRequest` 等
- HTTP response DTO：Document / Revision / Proposal / Plan / Preset / Collaborator / Comment / Publish / Diagram / Trace / Template / 写作范式 / DLP / Web Search
- 内部 `templateVersionRecord`
- `toXResponse` 转换函数
- `rawOrDefault`、`uuidString`、`formatTime`、`timeString`

## 关键路径

handler 文件通过 request DTO 绑定 HTTP body；service 层也直接接收这些 request DTO。response DTO 与 mapper 则服务于 handler 的输出拼装。

## 已知问题

Request DTO、response DTO 与 mapper 的变更原因不同：

- request DTO 跟随 HTTP 输入契约变化。
- response DTO 跟随前端展示契约变化。
- mapper 跟随 model 到 response 的映射规则变化。

三者混在一个 1400+ 行文件中，导致定位和审查成本高。

## 影响上下游

本次仅在同 package 内移动类型定义。Go 编译单元会合并同包文件，handler、service、测试引用类型名不需要改动。

## 架构判断

`dto_requests.go` 不是新的外部 interface，只是把 HTTP 输入契约集中起来，提升 locality。它通过减少 `dto.go` 的混杂职责，为后续更深的 response / mapper 拆分降低风险。
