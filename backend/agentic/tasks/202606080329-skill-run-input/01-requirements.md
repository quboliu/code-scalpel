# 01 需求分析

## 背景

上一刀已把 Freeform Skill 执行路径收敛到 `AgentLoop.RunFreeForm`。继续检查 `RunSkill` / `RunSkillGlobal` 后，仍能看到 Skill run 启动输入解析逻辑散在两个入口里：两处分别解析 `source_job_id`、`output_language`，freeform 分支又分别解析 `goal`。

这些字段不是某个入口的私有细节，而是 Skill run 的启动输入契约。继续复制在 `Engine` 方法内，会让后续新增输入字段或修正默认值时必须同步改多处。

## 目标

- 抽出一个小的 `SkillRunInput` Module，集中解析 `inputJSON`。
- 让 `RunSkill` / `RunSkillGlobal` 共享同一份解析结果。
- 保持现有行为不变：无效 JSON 静默忽略、无效 `source_job_id` 静默忽略、缺失字段保持零值。
- 补单测覆盖解析规则，避免后续字段行为漂移。

## 非目标

- 不改变 Skill API。
- 不改变 `agent_sessions` 数据结构。
- 不改变 `CreateCardSession` 签名。
- 不改变 Doc Creation 的 `docAgentInput` 结构。
- 不改 strategy 模式 template vars 的构建逻辑。

## 用户故事

- 作为后续 2.0 开发者，我希望 Skill run 输入字段有一个明确 Module 管理，避免读 `RunSkill` 和 `RunSkillGlobal` 两份重复逻辑。
- 作为维护者，我希望新增 Skill 输入字段时有单测保护，不会只改项目内 Skill 而漏掉全局 Skill。

## 输入输出

- 输入：Skill run 的 `inputJSON` 字符串。
- 输出：解析后的 `Goal`、`SourceJobID`、`OutputLanguage`。

## 影响范围

- `pkg/agent/engine.go`：`RunSkill` / `RunSkillGlobal` 的输入解析。
- `pkg/agent/engine_test.go`：新增 `SkillRunInput` 解析单测。

## 风险

- 如果解析逻辑改变，可能影响 session 的 `source_job_id` / `output_language` 落库。
- 如果 freeform `goal` 提取改变，可能影响 Doc Creation agent 收到的用户目标。

## 验收标准

- `RunSkill` / `RunSkillGlobal` 不再重复解析同一批 Skill run 输入字段。
- 新单测覆盖合法输入、非法 UUID、非法 JSON。
- `go test ./pkg/agent ./pkg/api/doccreation` 通过。
- 改动后重新部署后端容器并确认 API healthy。
