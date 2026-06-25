# 需求分析：拆出 collaboration DTO 文件

## 背景

`pkg/api/doccreation/dto.go`、`dto_requests.go`、`dto_responses.go` 当前仍包含 collaborator 与 comment thread 协议。collaboration/comment request、response 和 mapper 分散在三个通用 DTO 文件里，维护协作者、评论线程、回复、resolve 响应时需要跨文件跳转。

## 目标

- 新增 collaboration DTO 文件，集中 collaborator / comment request、response 和 mapper。
- 保持现有 JSON contract、函数名、handler/service 调用点和测试行为不变。
- 继续降低通用 DTO 文件体积，提升协议 Module 的 Locality。

## 非目标

- 不调整 Document collaborator ACL 语义。
- 不调整 comment thread 业务流程。
- 不修改数据库 schema、handler 路由或 service 流程。
- 不处理统一资产模型 Phase 3+ 的 P 级重构。

## 用户故事

- 作为维护者，我希望修改协作者和评论线程协议时能在一个文件中看到 request、response 和 mapper。
- 作为维护者，我希望通用 DTO 文件不再混入 collaboration/comment 细节。
- 作为测试维护者，我希望现有 collaborator / comment service 测试继续覆盖同一组 Interface。

## 输入输出

- 输入：`dto.go`、`dto_requests.go`、`dto_responses.go` 中的 collaboration/comment DTO 和 mapper。
- 输出：新增 `dto_collaboration.go`，迁移 collaboration/comment 协议分组。

## 影响范围

- `pkg/api/doccreation/dto_collaboration.go`
- `pkg/api/doccreation/dto.go`
- `pkg/api/doccreation/dto_requests.go`
- `pkg/api/doccreation/dto_responses.go`

## 约束

- 必须保持包内符号名和 JSON tag 不变。
- 必须保持 handler、service、测试调用点不变。
- 必须先验证再提交推送。

## 风险

- comment thread mapper 内部调用 comment mapper，移动时必须保持同文件或同包可见。
- 协作 ACL 与统一资产模型相关，但本轮只移动 DTO，不调整权限语义。
- request / response 如果只移动一部分，会继续造成 Locality 断裂。

## 验收

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- 本切片提交并推送。
