# 需求分析

## 背景

`pkg/api/doccreation/distill.go` 当前同时承载写作范式蒸馏的主编排、Paradigm turn、LLM 候选生成、源 Document 读取、以及把候选写入 `DocumentTemplate` / `DocumentTemplateVersion` 的持久化逻辑。前序切片已经把蒸馏 prompt、output 归一化、auto select 等 Implementation 拆出，但 `DistillParadigm` 内的落库事务仍直接嵌在主流程里。

领域词表已明确：蒸馏从 1..N 篇 Document 出发，只读源文章，产出候选写作范式版本，绝不自动改动源文章绑定。这个“候选生成”和“候选持久化为版本”是两个不同变化原因。

## 目标

- 新增 `pkg/api/doccreation/distill_persistence.go`。
- 将 `DistillParadigm` 中创建新写作范式模板、追加目标模板版本、构造 sample context、查找可变模板等持久化 Implementation 移入新文件。
- 保持 `DistillParadigm` 外部 Interface、返回值、错误语义、数据库写入语义和测试 surface 不变。
- 让 `distill.go` 更聚焦蒸馏 / Paradigm turn 编排与 LLM 候选生成。

## 非目标

- 不改变蒸馏 prompt、LLM 调用、候选 markdown 归一化或 `ParadigmTurn` 行为。
- 不改变 `DocumentTemplate` / `DocumentTemplateVersion` 模型或数据库结构。
- 不改变“蒸馏不自动改绑源 Document”的领域决策。
- 不改变 `findMutableTemplate` 对范式生命周期与发布路径的行为。
- 不新增测试用例；本轮依赖现有 `distill_test.go` 与更宽测试验证等价性。

## 用户故事

作为维护写作范式蒸馏的工程师，我希望候选生成与候选持久化分开，这样后续修改 LLM 产物质量、样本上下文、模板版本写入或权限校验时，可以进入对应 Module，而不是在一个厚主流程文件里同时理解所有细节。

## 输入输出

- 输入：`distill.go` 中 `DistillParadigm` 的落库事务、`distillTemplateVersion`、`findMutableTemplate`、`distillTemplateName`、`uuidStrings`。
- 输出：新增 `distill_persistence.go` 承载持久化 helper；`DistillParadigm` 通过内部 helper 调用持久化路径。

## 影响范围

- `pkg/api/doccreation/distill.go`
- `pkg/api/doccreation/distill_persistence.go`
- 本任务目录下的流程文档

## 约束

- 必须先完成需求、现状和设计文档，再改代码。
- 必须保持现有行为不变，尤其是：
  - 新模板 v1 会设置 `default_version_id`
  - 追加目标模板版本不改变原 `default_version_id`
  - 源 Document 绑定不变
  - 空 LLM 输出不落库
- 必须通过 `doccreation` 包测试、更宽 API / agent 测试、server 构建和 diff 检查。

## 风险

- 抽出 helper 时改变事务边界，导致模板与版本写入不再原子。
- 误改新模板 / 追加版本的 `default_version_id` 行为。
- 移动 `findMutableTemplate` 影响 `paradigm.go`、`paradigm_publish.go` 的调用。

## 验收标准

- `DistillParadigm` 中不再直接包含模板 / 版本创建事务。
- 持久化 helper 位于 `distill_persistence.go`。
- `distill_test.go` 中覆盖的创建新模板、追加版本、空输出不落库、源绑定不变全部通过。
- 更宽测试、server 构建和 diff 检查通过。
