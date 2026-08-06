# 03 方案设计

task: 202607101330-doccreation-selection-anchor-fix

## 方案（根本解，两道闸）

1. **契约对齐**：`CreatePlanRequest` 新增顶层 `SelectionAnchor json.RawMessage`；`CreatePlan` 经 `planJSONWithSelectionAnchor` 把它合并进 `plan_json.selection_anchor`（消费端唯一读取位置），保留 plan_json 原有键；坏 JSON 拒绝（400）。加法式向后兼容：老用法（自己嵌 plan_json）不受影响。
2. **fail-closed 守卫**：`prepareDocAgentRequestContextWithRepo` 在取到 plan 后，若 `operation_intent==replace_range` 且 `parsePlanSelectionAnchor==nil` → 返回 `ErrInvalidRequest` 包装错误（handler 映射 400 并带明确 Details），绝不盲跑生成。

## 候选方案对比

- 改前端为嵌套 plan_json 发送：不治根——老客户端/其它调用方仍会踩坑，且后端契约仍无该语义字段；弃。
- 仅加守卫不通锚点：功能仍缺失；弃。

## 变更点

- `pkg/api/doccreation/dto_plan.go`（+SelectionAnchor 字段）
- `pkg/api/doccreation/plans.go`（合并函数 + 调用）
- `pkg/api/doccreation/agent_request.go`（守卫）
- `pkg/api/doccreation/selection_anchor_test.go`（新增 4 测）

## 回滚
单 commit revert。

## 验证
单测 4 条；部署后重跑 ST B-MD-1/B-MD-2 转绿；顺带全量 ST 回归。
