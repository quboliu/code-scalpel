# 02 现状分析

## 当前实现

`pkg/agent/engine.go` 里有两条 Skill run 启动入口：

- `RunSkill`：项目内 Skill session。
- `RunSkillGlobal`：不绑定项目的全局 Skill session，Doc Creation 使用这条路径。

两者当前都做了相同的输入解析：

- `parseInputJSON(inputJSON)`。
- 从 `source_job_id` 解析 UUID，失败则忽略。
- 从 `output_language` 读取字符串。
- freeform 分支再次 `parseInputJSON(inputJSON)`，读取 `goal`。

## 架构摩擦

这批字段共同构成 Skill run 的启动输入契约，但实现分散在两个入口和 freeform 分支内。按 deletion test，如果删除这些重复代码，复杂度不会消失，而是应该集中到一个更深的 Module 里；调用方只需要知道「解析 Skill run input」这一个接口。

## 相关上下游

- `SessionStore.CreateCardSession` 接收 `sourceJobID` / `outputLanguage` 并写入 `agent_sessions`。
- `RunSkill` / `RunSkillGlobal` 的 freeform 分支使用 `goal` 作为 `executeFreeForm` 的 query。
- `executeCardStrategy` 仍会从 `inputJSON` 构建 template vars。本任务不改这段逻辑，避免扩大影响。
- `pkg/api/doccreation/agent_runner.go` 通过 `RunSkillGlobal` 传入包含 `goal` / `output_language` 等字段的 `inputJSON`。

## 已知问题

- 入口重复解析同一份 JSON。
- 同一个字段的行为没有独立单测，只能从 `RunSkillGlobalCreatesSessionWithoutProject` 间接覆盖。
- 如果后续加入新的 Skill run 字段，容易只改一条入口。
