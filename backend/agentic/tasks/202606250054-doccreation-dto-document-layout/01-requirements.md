# 需求分析：拆出 core Document DTO 文件

## 背景

`pkg/api/doccreation/dto.go`、`dto_requests.go`、`dto_responses.go` 经过多轮拆分后仍保留 core Document 协议。Document request、Document / Revision response 与 mapper 分散在三个通用 DTO 文件中，维护文档创建、更新、恢复、fork 和 revision 响应时仍需要跨文件跳转。

## 目标

- 新增 core Document DTO 文件，集中 Document request、Document / Revision response 和 mapper。
- 保持现有 JSON contract、函数名、handler/service 调用点和测试行为不变。
- 继续降低通用 DTO 聚合文件的体积与认知负担。

## 非目标

- 不调整 Document / Revision 业务语义。
- 不调整 Draft 历史路由别名。
- 不移动 `PublishDraftRequest` 与 PublishedSpace 响应；这组属于 Export to Space / Space 协议，留给后续切片。
- 不修改数据库 schema、handler 路由或 service 流程。

## 用户故事

- 作为维护者，我希望修改 Document 创建、更新、恢复和 fork 的 request 时能在一个文件里定位相关协议结构。
- 作为维护者，我希望修改 Document / Revision response 或 mapper 时不再穿过 Plan、Proposal、collaboration 等无关 DTO。
- 作为测试维护者，我希望现有 Document mapper 测试继续覆盖同一组 Interface。

## 输入输出

- 输入：`dto.go`、`dto_requests.go`、`dto_responses.go` 中的 core Document DTO 和 mapper。
- 输出：新增 `dto_document.go`，迁移 core Document 协议分组。

## 影响范围

- `pkg/api/doccreation/dto_document.go`
- `pkg/api/doccreation/dto.go`
- `pkg/api/doccreation/dto_requests.go`
- `pkg/api/doccreation/dto_responses.go`

## 约束

- 必须保持包内符号名和 JSON tag 不变。
- 必须保持 handler、service、测试调用点不变。
- 必须先验证再提交推送。

## 风险

- Source document response 与 core Document response 名字相近，移动时不能遗漏。
- `PublishDraftRequest` 虽然位于 request 文件相邻位置，但属于 Space export 协议，不应混入本轮。
- mapper 移动后 imports 可能需要清理。

## 验收

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- 本切片提交并推送。
