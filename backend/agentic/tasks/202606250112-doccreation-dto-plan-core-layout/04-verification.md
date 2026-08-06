# 验证记录：Plan 核心 DTO 文件拆分

## 验证范围

本轮验证覆盖 `pkg/api/doccreation` 中 Plan / Proposal / Preset DTO 迁移，以及相关 API / agent 包编译测试。由于本切片只移动同包内类型和 mapper，没有改数据库 schema、路由、鉴权流程、Composer 解析规则或外部 JSON contract，因此不需要数据库迁移或前端冒烟。

## 实际执行

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 格式化 | `gofmt -w pkg/api/doccreation/dto.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/dto_plan.go` | 通过 |
| 符号分布 | `rg -n "CreatePlanRequest|UpdatePlanRequest|CreatePresetRequest|UsePresetRequest|DocumentChangeProposalResponse|DocCreationPresetResponse|ListPresetsResponse|UsePresetResponse|ListProposalsResponse|DocCreationPlanResponse|GeneratePlanResponse|ApplyProposalResponse|toProposalResponse|toPlanResponse|toPresetResponse" pkg/api/doccreation` | 通过，定义集中在 `dto_plan.go`，调用点保持不变 |
| 单包测试 | `go test -count=1 ./pkg/api/doccreation` | 通过 |
| 相关包测试 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| 构建 | `go build ./cmd/server` | 通过 |
| Diff 检查 | `rm -f server && git diff --check` | 通过 |

## 结论

Plan / Proposal / Preset 协议 Module 已从通用 DTO 文件中拆出，原有 handler、service 和测试继续跨同一包内 Interface 使用原符号。验证未发现行为回归。
