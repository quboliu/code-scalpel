# 方案设计：集中 collaboration DTO Module

## 候选方案

### 方案 A：只移动 response 类型

只从 `dto_responses.go` 拆出 collaborator/comment response。

- 优点：改动较小。
- 缺点：request 和 mapper 仍分散，Locality 提升不完整。

### 方案 B：移动完整 collaboration/comment 协议分组

新增 `dto_collaboration.go`，集中：

- `UpsertCollaboratorRequest`
- `CreateCommentThreadRequest`
- `ReplyCommentRequest`
- `DocumentCollaboratorResponse`
- `ListCollaboratorsResponse`
- `DocumentCommentResponse`
- `DocumentCommentThreadResponse`
- `ListCommentThreadsResponse`
- `toCollaboratorResponse`
- `toCommentResponse`
- `toCommentThreadResponse`

### 方案 C：连同 collaborator/comment service 一起移动

把 service 或 handler 也并入同一文件布局调整。

- 优点：更彻底。
- 缺点：扩大行为面；本轮目标是低风险 DTO 布局切片。

## 最终方案

采用方案 B。它把完整协议 Interface 集中到一个文件，同时保持 handler、service 和测试调用点不变。

## Module / Interface / Adapter 说明

- `dto_collaboration.go` 是 collaboration/comment 协议 Module。
- Interface 是 request / response 类型、mapper 函数名和 JSON tag。
- Implementation 是 collaborator/comment models 到 response 的字段映射、anchor JSON fallback、resolve 时间格式化。
- 本轮不涉及 Adapter，也不新增 seam。
- 预期 Leverage：handler、service、测试继续使用原符号。
- 预期 Locality：协作者和评论线程协议变化集中在一个文件。

## 实施切片

1. 创建任务文档。
2. 新增 `dto_collaboration.go`，迁移 collaboration/comment request、response 和 mapper。
3. 从 `dto.go`、`dto_requests.go`、`dto_responses.go` 删除已迁移定义。
4. 运行 gofmt、符号分布检查、测试和构建。
5. 补齐验证与交付文档，提交并推送。

## 兼容性

- 包名不变，迁移的符号仍在 `doccreation` 包内。
- JSON tag 不变。
- Handler、service、测试无需改调用点。

## 回滚方案

本切片为纯布局重构，可直接 revert commit。由于不改 schema、路由或业务语义，无数据回滚需求。

## 验证方案

- `gofmt -w pkg/api/doccreation/dto.go pkg/api/doccreation/dto_requests.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/dto_collaboration.go`
- `rg -n "UpsertCollaboratorRequest|CreateCommentThreadRequest|ReplyCommentRequest|DocumentCollaboratorResponse|ListCollaboratorsResponse|DocumentCommentResponse|DocumentCommentThreadResponse|ListCommentThreadsResponse|toCollaboratorResponse|toCommentResponse|toCommentThreadResponse" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
