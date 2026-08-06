# 需求分析：拆出 Plan 核心 DTO 文件

## 背景

`pkg/api/doccreation` 的 DTO 拆分已完成 trace、DLP、web、diagram、paradigm、document、space export、collaboration 等协议分组。当前剩余通用 DTO 文件仍承载 Plan / Proposal / Preset 的 request、response 和 mapper，导致文档创作主闭环协议的 Locality 不足。

## 目标

- 新增 `dto_plan.go`，集中 Plan / Proposal / Preset 的 request、response 和 mapper。
- 保持现有 JSON contract、binding tag、函数名、handler/service 调用点和测试行为不变。
- 删除迁移后已经没有定义的 `dto_requests.go`，避免保留空壳文件。
- 继续降低通用 DTO 文件的职责，保留 `dto.go` 作为当前共享 helper 与 `templateVersionRecord` 的临时承载点。

## 非目标

- 不调整 Plan / Proposal 状态机。
- 不调整 Composer Context Resolution、`@` 引用或 `/` 命令语义。
- 不修改数据库 schema、路由、鉴权或业务流程。
- 不迁移 `templateVersionRecord`，该记录同时服务写作范式、generation、evidence、proposal render 等路径，后续单独切片处理。

## 用户故事

- 作为维护者，我希望 Plan、Proposal、Preset 的协议形状集中在一个文件里，修改文档创作主闭环时不需要跨通用 DTO 文件跳转。
- 作为维护者，我希望 request、response、mapper 放在同一 Module 内，提升 Interface 与 Implementation 的阅读 Locality。
- 作为测试维护者，我希望现有 Plan、Proposal、Preset 测试继续覆盖相同符号和行为。

## 输入输出

- 输入：`dto_requests.go`、`dto_responses.go`、`dto.go` 中的 Plan / Proposal / Preset DTO 与 mapper。
- 输出：新增 `dto_plan.go`，删除空壳 `dto_requests.go`，收窄 `dto_responses.go` 和 `dto.go`。

## 影响范围

- `pkg/api/doccreation/dto_plan.go`
- `pkg/api/doccreation/dto.go`
- `pkg/api/doccreation/dto_requests.go`
- `pkg/api/doccreation/dto_responses.go`

## 约束

- 必须保持包内符号名、JSON tag 和 binding tag 不变。
- 必须保持 handler、service、测试调用点不变。
- 不得把 `templateVersionRecord` 混入本轮迁移。
- 必须先验证再提交推送。

## 风险

- `CreatePlanRequest` 包含 `Reference` 和 `CommandInvocation` 字段，移动时必须保持同包可见和注释不丢失。
- `GeneratePlanResponse` / `ApplyProposalResponse` 引用 Document DTO，移动后仍依赖同包已拆出的 `dto_document.go`。
- 若误删 `ErrorResponse` 或通用 helper，会影响跨 handler 的错误返回与其它 DTO mapper。

## 验收

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- 本切片提交并推送。
