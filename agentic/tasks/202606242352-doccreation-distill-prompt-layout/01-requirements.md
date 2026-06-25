# 需求分析：拆出蒸馏 prompt 布局

## 背景

长期重构目标要求持续降低 `pkg/api/doccreation` 的大文件压力，提高 Module 的 Depth、Locality 与可读性。上一轮已经从 `distill.go` 拆出 output 归一化与 auto-select 逻辑；当前 `distill.go` 仍同时承载 Distillation 主流程、LLM 调用、prompt 构建、模板版本写入与通用 helper。

## 目标

将写作范式蒸馏 / 精修的 prompt 构建相关 Implementation 从 `distill.go` 拆到独立文件，形成更清晰的内部 Module：

- system prompt 常量与固定 markdown schema 放在同一处。
- distill / refine user prompt builder 放在同一处。
- prompt 输出契约与源文档预算 helper 放在同一处。
- 不改变 `DistillParadigm` / `ParadigmTurn` 的外部 Interface。

## 非目标

- 不改写 prompt 文案。
- 不改写 Distillation 业务流程。
- 不引入新的 seam 或 Adapter。
- 不处理 `dto.go`、`dto_responses.go`、`paradigm.go`、`web_search.go` 等其他热点。

## 用户故事

作为维护 `doccreation` 的工程师，我希望阅读 `distill.go` 时优先看到 Distillation 主流程，而不是被大段 prompt 文案和 prompt 拼装细节打断，从而在后续修改候选范式生成、模板写入或 LLM 调用时获得更好的 Locality。

## 输入输出

- 输入：现有 `pkg/api/doccreation/distill.go` 中的 prompt 常量与 helper。
- 输出：新增 `pkg/api/doccreation/distill_prompts.go`，`distill.go` 行数下降，现有测试行为保持不变。

## 影响范围

- `pkg/api/doccreation/distill.go`
- `pkg/api/doccreation/distill_prompts.go`（新增）
- 本任务文档目录

## 约束

- 先完成需求、现状与设计文档，再改代码。
- 保持 package 内未导出 Interface，不扩大公共接口。
- 保持所有 prompt 文案、截断预算与输出契约行为不变。
- 使用现有测试覆盖，不为纯移动新增测试。

## 风险

- 移动 helper 时可能遗漏 import，导致编译失败。
- 若误改 prompt 文案，可能造成 `distill_test.go` 断言失败或 LLM 行为漂移。
- 若误改 `attachmentValue` / `distillSourceBudgets`，可能改变源文章内容预算。

## 验收

- `distill.go` 不再直接包含大段 distill/refine prompt 常量与 prompt builder。
- `distill_prompts.go` 集中承载 prompt 构建 Implementation。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
