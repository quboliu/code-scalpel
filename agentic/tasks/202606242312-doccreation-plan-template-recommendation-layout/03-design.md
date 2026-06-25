# 方案设计

## 候选方案

### 方案 A：保持现状

继续把 template recommendation helper 放在 `plans.go`。优点是零改动；缺点是 `plans.go` 继续混杂 Plan lifecycle 与写作范式推荐逻辑。

### 方案 B：移动 template recommendation helper

新增 `plans_template_recommendation.go`，移动 recommendation helper，不改逻辑。

### 方案 C：引入推荐器 seam

将推荐逻辑抽象成独立 Interface / Adapter。优点是可替换；缺点是当前只有一个内置推荐算法，按“一个 adapter = hypothetical seam”原则，不应在本切片新增 seam。

## 最终方案

采用方案 B。

理由：

- recommendation helper 边界清晰。
- 不改变 Service Interface，风险低。
- 与已有 `service_templates_test.go` 对齐。
- 避免引入不真实 seam。

## 实施切片

1. 新增 `pkg/api/doccreation/plans_template_recommendation.go`。
2. 从 `plans.go` 移动 5 个 template recommendation helper。
3. 调整 imports：新文件包含 `encoding/json`、`strings`、`uuid`；`plans.go` 移除不再使用的 `encoding/json`。
4. 运行 gofmt、定位检查、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/plans_template_recommendation.go`
- 修改文件：`pkg/api/doccreation/plans.go`

## 接口 / 数据结构变更

无。

## 兼容性

helper 名称、payload 字段和行为保持不变。`CreatePlan`、`UpdatePlan` 和测试无需改动。

## 回滚方案

如验证失败，将 helper 放回 `plans.go` 并删除 `plans_template_recommendation.go`。

## 验证方案

- `rg -n "func (\\(s \\*Service\\) )?(planJSONWithTemplateRecommendation|templateRecommendation)|func (bestTemplateRecommendation|templateRecommendationScore|templateRecommendationPayload)" pkg/api/doccreation/*.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
