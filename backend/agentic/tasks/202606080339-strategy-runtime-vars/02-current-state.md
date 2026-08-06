# 02 现状分析

## 当前实现位置

`pkg/agent/engine.go` 的 `executeCardStrategy` 当前包含三类职责：

1. 管理 session 状态、panic recovery、metrics、profile card phase。
2. 构建 strategy step 运行时模板变量。
3. 逐 step 展开参数、执行工具、收集 history、最后 synthesis 或 artifact 完成。

runtime vars 相关逻辑集中在执行循环前，但仍直接写在 `executeCardStrategy` 内。

## 当前变量规则

基础变量：

- `project_id` = 当前 project id 字符串。
- `session_id` = 当前 session id 字符串。

从 `inputJSON` 读取：

- `goal`
- `output_language`
- `source_job_id`
- `parent_artifact_id`

从 `options` 或 Skill 默认值读取：

- `diagram_set_id`：`options` 优先，否则 `deck.DiagramSetID`。
- `diagram_set_version_id`：`options` 优先，否则 `deck.DiagramSetVersionID`。
- `reference_document_ids`：`options` 存在则用传入值，否则设置为空字符串。

默认值：

- `output_language` 缺失时设置为 `zh`。

## 架构摩擦

这段变量构建逻辑属于 strategy skill 的输入契约。按 deletion test，如果把这段逻辑从 `executeCardStrategy` 删除，复杂度不会消失，而是会散回每个 step 或调用方；所以它值得作为一个更深的 Module 存在。

当前问题：

- 执行循环和变量契约混在一起，阅读 `executeCardStrategy` 时需要同时理解两件事。
- runtime vars 规则没有独立测试，只能通过更大的 strategy 执行间接覆盖。
- 后续新增模板变量时，需要进入长函数里改逻辑，局部性差。

## 上下游影响

- 上游：`RunSkill` / `RunAnalyze` 等仍传入相同 `inputJSON` / `options`。
- 下游：`expandTemplateVars` 仍消费同一份 `map[string]string`。
- 本任务不触碰 `executeCardStrategy` 的 step 执行语义。
