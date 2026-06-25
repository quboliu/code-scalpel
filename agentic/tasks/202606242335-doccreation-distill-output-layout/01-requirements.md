# 需求分析

## 背景

`pkg/api/doccreation/distill.go` 当前 756 行，混合了 Distillation 主流程、ParadigmTurn、自动选材、LLM 调用、输出归一化、prompt 构建、模板写入 helper 和通用小工具。上一轮已把 Document 创建路径收敛后，当前最大的后端布局热点转向 Distillation。

LLM 输出归一化相关 helper（例如 markdown fence 清理、范式 JSON 尝试归一化、无效输出错误包装）是纯 helper，位于主流程中段，干扰 `DistillParadigm` / `ParadigmTurn` 的阅读 locality。

## 目标

- 将 Distillation LLM 输出归一化 helper 从 `distill.go` 拆入独立文件。
- 保持 `DistillParadigm`、`ParadigmTurn`、错误语义和 markdown / JSON 输出处理行为不变。
- 让 `distill.go` 更集中于 Distillation 主流程和 orchestration。

## 非目标

- 不修改 prompt 文案。
- 不修改范式 schema、`paradigm.Normalize` / `paradigm.Validate` 调用方式。
- 不调整自动选材算法。
- 不新增 repository / adapter seam。
- 不修改测试断言语义。

## 用户故事

作为维护者，我希望排查 LLM 输出为什么被接受或拒绝时，可以直接打开 `distill_output.go`，而不是在 700 多行主流程文件中定位。

作为后续重构执行者，我希望 `distill.go` 的 orchestration 更清楚，以便继续判断自动选材和 prompt 构建是否需要独立 Module。

## 输入输出

- 输入：
  - `normalizeLLMParadigm`
  - `tryNormalizeLLMParadigm`
  - `stripMarkdownFence`
  - `isMarkdownFenceStart`
  - `isFenceClose`
  - `emptyParadigmDoc`
  - `invalidParadigmOutputError`
- 输出：新增 `pkg/api/doccreation/distill_output.go`。

## 影响范围

- `pkg/api/doccreation/distill.go`
- `pkg/api/doccreation/distill_output.go`

## 约束

- 只移动 implementation，不改调用点。
- helper 名称、签名和错误包装格式保持不变。
- 必须执行 `doccreation` 包测试、API / agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新文件 import 不完整会导致编译失败。
- 若误改 `stripMarkdownFence`，会影响空输出拒绝和摘要清理路径。
- 若误改 `invalidParadigmOutputError`，测试可能仍绿但排错信息会漂移；本次必须保持格式不变。

## 验收标准

- 输出归一化 helper 位于 `distill_output.go`。
- `distill.go` 不再包含这些 helper implementation。
- Go 测试、构建和空白检查通过。
