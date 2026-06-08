# 01 需求分析

## 背景

当前架构改进正在沿着 Skill / Agent Harness 的执行路径做小步收敛。前两刀已经完成：

- Freeform Skill 统一进入 `AgentLoop.RunFreeForm`。
- Skill run 的 `goal` / `source_job_id` / `output_language` 输入解析集中为 `skillRunInput`。

继续阅读 `executeCardStrategy` 后，仍能看到 strategy skill 的 runtime vars 构建逻辑直接夹在执行循环里。它负责从 `projectID`、`sessionID`、`inputJSON`、`options`、`Skill` 默认配置拼出模板变量，然后执行循环再用这些变量展开每个 step 的 `ArgsTemplate`。

这批规则是 strategy skill 的输入契约，不是执行循环本身。

## 目标

- 把 strategy skill 的 runtime vars 构建逻辑抽成独立 Module。
- 保持现有变量语义不变：
  - `project_id` / `session_id` 固定注入。
  - `goal` / `output_language` / `source_job_id` / `parent_artifact_id` 从 `inputJSON` 读取非空字符串。
  - `diagram_set_id` / `diagram_set_version_id` 优先使用 `options`，否则使用 Skill 默认绑定。
  - `reference_document_ids` 即使缺失也注入空字符串。
  - `output_language` 缺失时默认为 `zh`。
- 补单测覆盖默认值和覆盖顺序。

## 非目标

- 不改 strategy step 执行顺序。
- 不改 `StrategyStep`、`Skill` 或数据库结构。
- 不改 `generate_with_template` 工具入参。
- 不改 profile card 的执行阶段逻辑。
- 不改前端。

## 用户故事

- 作为维护者，我希望 `executeCardStrategy` 更专注于执行 step，而不是夹杂变量拼装细节。
- 作为后续 2.0 开发者，我希望新增 strategy runtime 变量时，有一个明确测试面，不需要在长执行函数里改字段。

## 输入输出

- 输入：`projectID`、`sessionID`、`Skill`、`inputJSON`、`options`。
- 输出：用于 `expandTemplateVars` 的 `map[string]string`。

## 影响范围

- `pkg/agent/engine.go`：`executeCardStrategy` 调用新 Module。
- `pkg/agent` 测试：新增 runtime vars 构建单测。

## 风险

- 如果覆盖顺序改变，可能影响图集模板、参考文档或输出语言。
- 如果缺失 `reference_document_ids` 时不再注入空字符串，可能导致模板变量残留。

## 验收标准

- `executeCardStrategy` 不再内联 runtime vars 拼装。
- 单测覆盖 `options` 覆盖 Skill 默认值、默认 `output_language=zh`、`reference_document_ids=""`。
- `go test ./pkg/agent ./pkg/api/doccreation` 通过。
- 重建并重启 `server` 容器，API health 通过。
