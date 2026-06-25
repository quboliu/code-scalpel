# 方案设计

## 候选方案

### 方案 A：保持现状

不拆 Document Template 测试。优点是零改动；缺点是 `service_test.go` 继续混杂 template 与基础 helper。

### 方案 B：移动 Document Template 测试

新增 `service_templates_test.go`，移动 `CreateTemplateFromDraft` sanitize 与 `CreatePlan` template recommendation 相关 2 个测试。

### 方案 C：把 `CreatePlan` recommendation 测试拆到 plan 测试文件

优点是更贴近 `plans.go`；缺点是当前测试语义重点是 Document Template recommendation，且目前还没有 `service_plans_test.go`。单独建 plans 测试文件只放一个测试，leverage 较低。

## 最终方案

采用方案 B。

理由：

- 两个测试都围绕 Document Template / Writing Paradigm 行为。
- 变更只涉及测试文件移动，风险低。
- 与既有 `service_preview_test.go`、`service_evidence_test.go` 等拆分风格一致。

## 实施切片

1. 新增 `pkg/api/doccreation/service_templates_test.go`。
2. 移动 2 个 Document Template 测试。
3. 添加最小 imports：`context`、`encoding/json`、`strings`、`testing`、`uuid`、`models`。
4. 清理 `service_test.go` 中迁移后不再使用的 imports。
5. 运行 gofmt、定位检查、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/service_templates_test.go`
- 修改文件：`pkg/api/doccreation/service_test.go`

## 接口 / 数据结构变更

无。

## 兼容性

测试函数名保持不变，Go test 发现与执行行为保持不变。

## 回滚方案

如验证失败，将 2 个测试函数放回 `service_test.go` 并删除 `service_templates_test.go`。

## 验证方案

- `rg -n "TestCreateTemplateFromDraftSanitizesWorkbenchProvenance|TestCreatePlanAddsTemplateRecommendation" pkg/api/doccreation/*test.go`
- `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_templates_test.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
