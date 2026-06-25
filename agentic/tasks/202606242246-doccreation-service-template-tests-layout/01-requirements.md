# 需求分析

## 背景

`pkg/api/doccreation/service_test.go` 在 preview 与 evidence 测试拆分后，仍包含两个 Document Template 相关测试：从 Document 生成模板时清理 Workbench provenance，以及 CreatePlan 时写入 template recommendation。production implementation 分别位于 `templates.go` 与 `plans.go`，测试继续留在综合文件中会降低 Document Template 行为的 locality。

## 目标

- 将 Document Template 相关服务测试从 `service_test.go` 拆入 `service_templates_test.go`。
- 保持测试函数名、测试数据、断言和执行语义不变。
- 继续降低 `service_test.go` 的体积和职责混杂度。

## 非目标

- 不修改 `CreateTemplateFromDraft`、`ListTemplates`、`CreatePlan` 或 `templateRecommendation` production implementation。
- 不调整 Document Template / Document Template Version 数据结构。
- 不修改 DLP sanitizer、EvidenceRefs、PlanJSON contract 或数据库 schema。
- 不处理 `NormalizeTags`、`sameUUIDPointer` 或共享 DB fixture。

## 用户故事

作为维护者，我希望修改 Document Template 创建、sanitize 或 recommendation 行为时，可以直接打开 `service_templates_test.go` 找到对应服务级测试。

作为后续重构执行者，我希望 `service_test.go` 只剩基础 helper 与共享 fixture，便于判断它是否还能继续拆分或改名。

## 输入输出

- 输入：
  - `TestCreateTemplateFromDraftSanitizesWorkbenchProvenance`
  - `TestCreatePlanAddsTemplateRecommendation`
- 输出：新增 `pkg/api/doccreation/service_templates_test.go`。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_templates_test.go`

## 约束

- 只移动测试，不改 production Interface 或 implementation。
- 同 package 测试继续复用 `newDocCreationTestDB` 与 `seedDocCreationProposalFixture`。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新测试文件 import 不完整会导致编译失败。
- 迁移后 `service_test.go` 可能出现 unused import，需要按编译反馈清理。
- 若误动 DLP sanitizer 或 Plan recommendation implementation，会扩大本切片范围。

## 验收标准

- `service_templates_test.go` 包含上述 2 个测试。
- `service_test.go` 不再包含上述 2 个 Document Template 测试函数。
- 验证命令通过。
