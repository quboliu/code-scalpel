# 设计方案

## 候选方案

### 方案 A：不拆，只保留现状

优点是零风险。缺点是 `references.go` 的 Interface 名称与 Implementation 内容继续错位，composer adapter 和 plan mutation 细节混在一起，后续调整 `plan_json` 或 source 去重时 Locality 仍然差。

### 方案 B：新增 `references_plan_effects.go`，只移动 plan effect 应用逻辑

优点是切片小、风险低，明确提升 PlanEffects -> CreatePlanRequest 这条内部 Seam 的 Locality。缺点是 `references.go` 仍保留项目引用与写作范式引用读取逻辑，后续还可继续拆。

### 方案 C：一次性拆出 project reference、template reference、plan effect 三个文件

优点是能快速瘦身 `references.go`。缺点是单次改动范围变大，出错时更难定位，不符合部署验证后的低风险推进节奏。

## 最终方案

采用方案 B。

## 变更点

- 新增：`pkg/api/doccreation/references_plan_effects.go`
- 修改：`pkg/api/doccreation/references.go`

移动符号：

- `mergePlanEffectsIntoPlanReq`
- `mergeDiagramSetIDsIntoPlanJSON`
- `orderedStringSet`
- `newOrderedStringSet`
- `(*orderedStringSet).add`
- `(*orderedStringSet).slice`
- `plansafeRaw`

## Interface 与兼容性

全部符号仍为 package-private，同 package 内调用不变。`references_test.go` 不需要改断言。External Interface 无变化。

## 回滚方案

如验证失败，将移动的符号放回 `references.go`，删除 `references_plan_effects.go`，重新运行测试。

## 验证方案

- `gofmt -w pkg/api/doccreation/references.go pkg/api/doccreation/references_plan_effects.go`
- `rg -n "mergePlanEffectsIntoPlanReq|mergeDiagramSetIDsIntoPlanJSON|orderedStringSet|plansafeRaw" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server`
- `git diff --check`
