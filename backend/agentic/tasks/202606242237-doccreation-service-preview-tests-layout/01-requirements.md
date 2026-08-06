# 需求分析

## 背景

`pkg/api/doccreation/service_test.go` 已连续拆出多个服务测试簇，但 preview 相关测试仍留在综合测试文件中。production implementation 已有 `proposal_render.go` 承载 Proposal preview、模板渲染、来源范围和图表草案渲染；测试布局尚未跟上，导致维护 Proposal preview 行为时需要在综合文件中跳转。

## 目标

- 将 Proposal preview 相关服务测试从 `service_test.go` 拆入 `service_preview_test.go`。
- 保持测试函数名、测试数据、断言和执行语义不变。
- 继续降低 `service_test.go` 的体积和职责混杂度，提高 preview Module 的 locality。

## 非目标

- 不修改 `renderProposalPreview`、`renderProposalSectionMarkdown` 或模板渲染 production implementation。
- 不调整 Proposal、Plan、Document、Revision 的 Service Interface 或数据结构。
- 不修改 markdown patch、handler、DTO、数据库结构或 ADR 0008 定下的整体采纳契约。
- 不新增 preview seam 或 adapter。

## 用户故事

作为维护者，我希望修改 Proposal preview、Document Template 渲染或来源范围文案时，可以直接打开 `service_preview_test.go` 找到对应测试。

作为后续重构执行者，我希望 `service_test.go` 中只保留暂未归类的通用 helper 测试，避免 preview、source/evidence、template recommendation 等不同关注点混在一起。

## 输入输出

- 输入：
  - `TestOperationTypeForIntent`
  - `TestRenderProposalPreviewPreservesAppendBase`
  - `TestRenderProposalPreviewReplaceDocumentIncludesTraceNotice`
  - `TestRenderProposalPreviewIncludesSourceScope`
  - `TestRenderProposalPreviewUsesDocumentTemplate`
- 输出：新增 `pkg/api/doccreation/service_preview_test.go`。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_preview_test.go`

## 约束

- 只移动测试，不改 production Interface 或 implementation。
- 同 package 测试继续复用 `mustMarshalStrings`、`diagramReference` 与 `templateVersionRecord`。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新测试文件 import 不完整会导致编译失败。
- 迁移后 `service_test.go` 可能出现 unused import，需要按编译反馈清理。
- 如果误动 preview implementation，会扩大本切片范围。

## 验收标准

- `service_preview_test.go` 包含上述 5 个测试。
- `service_test.go` 不再包含上述 5 个 preview / intent 测试函数。
- 验证命令通过。
