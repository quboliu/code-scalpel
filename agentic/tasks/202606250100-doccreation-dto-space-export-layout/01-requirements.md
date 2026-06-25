# 需求分析：拆出 Export to Space DTO 文件

## 背景

上一轮已把 core Document DTO 拆出，但 Export to Space 协议仍留在通用 `dto.go`、`dto_requests.go`、`dto_responses.go` 中。`CONTEXT.md` 已明确旧 `PublishDraftToSpace` 的 canonical 语义是 **Export to Space**：把独立 Document 归入某个 Codeset 的 Space，与私有到公共的 Publish 不同。

## 目标

- 新增 Export to Space DTO 文件，集中 Space export request、response 和 mapper。
- 保持现有 JSON contract、函数名、handler/service 调用点和测试行为不变。
- 继续降低通用 DTO 文件体积，提升协议 Module 的 Locality。

## 非目标

- 不改 `PublishDraftToSpace` 等历史代码标识符。
- 不调整 Export to Space 的业务语义。
- 不调整 Publish / Market / public visibility 语义。
- 不修改数据库 schema、handler 路由或 service 流程。

## 用户故事

- 作为维护者，我希望修改 Document 导出到 Codeset Space 的协议时能在一个文件里看到 request、response 和 mapper。
- 作为维护者，我希望避免把 Export to Space 与真正的 Publish 混在通用 DTO 文件中。
- 作为测试维护者，我希望现有 PublishedSpace mapper 测试继续覆盖同一组 Interface。

## 输入输出

- 输入：`dto.go`、`dto_requests.go`、`dto_responses.go` 中的 Export to Space DTO 和 mapper。
- 输出：新增 `dto_space_export.go`，迁移 Export to Space 协议分组。

## 影响范围

- `pkg/api/doccreation/dto_space_export.go`
- `pkg/api/doccreation/dto.go`
- `pkg/api/doccreation/dto_requests.go`
- `pkg/api/doccreation/dto_responses.go`

## 约束

- 必须保持包内符号名和 JSON tag 不变。
- 必须保持 handler、service、测试调用点不变。
- 必须先验证再提交推送。

## 风险

- “Publish” 历史命名容易与真正 Publish 混淆，文档必须用 Export to Space 解释语义。
- `PublishedSpaceItemResponse` 与 Space model 字段较多，移动时不能漏字段或改 JSON tag。
- mapper 移动后 imports 可能需要清理。

## 验收

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- 本切片提交并推送。
