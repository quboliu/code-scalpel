# 需求分析：拆出 diagram asset DTO 文件

## 背景

`pkg/api/doccreation/dto.go` 与 `dto_responses.go` 仍然聚合多个协议分组。diagram asset 相关 request、response 与 mapper 分散在 `dto_requests.go`、`dto_responses.go`、`dto.go` 三处，维护 Workbench Doc 保存图资产、DiagramSet 响应或版本响应时需要跨文件搜索。

## 目标

- 新增 diagram asset DTO 文件，集中 diagram asset request、response 和 mapper。
- 保持现有 JSON contract、函数名、handler 调用点、测试行为不变。
- 继续降低 `doccreation` DTO 聚合文件的认知负担。

## 非目标

- 不调整 DiagramSet / DiagramSetVersion 数据模型。
- 不调整 owner / visibility / fork / publish 语义。
- 不修改 handler、service 或数据库 schema。
- 不处理统一资产模型 Phase 3+ 的 P 级重构。

## 用户故事

- 作为维护者，我希望修改 `SaveProposalDiagramAsset` 的协议形状时能在一个文件里找到 request、response 和 mapper。
- 作为维护者，我希望阅读通用 `dto.go` 时不再被 DiagramSet 资产映射细节打断。
- 作为测试维护者，我希望现有 `dto_test.go` 中 diagram asset mapper 测试继续覆盖同一组 Interface。

## 输入输出

- 输入：`dto.go`、`dto_responses.go`、`dto_requests.go` 中的 diagram asset DTO 和 mapper。
- 输出：新增 `dto_diagram.go`，迁移 diagram asset 协议分组。

## 影响范围

- `pkg/api/doccreation/dto_diagram.go`
- `pkg/api/doccreation/dto.go`
- `pkg/api/doccreation/dto_responses.go`
- `pkg/api/doccreation/dto_requests.go`

## 约束

- 必须保持包内符号名不变。
- 必须保持 `handler_proposals.go`、`proposal_diagrams.go` 和测试调用无需改动。
- 必须先验证再提交。

## 风险

- imports 移动后可能留下未使用依赖。
- request / response / mapper 如果只移动一部分，会继续造成 Locality 断裂。
- 本轮是协议布局重构，不应误扩到 DiagramSet 业务模型。

## 验收

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- 本切片提交并推送。
