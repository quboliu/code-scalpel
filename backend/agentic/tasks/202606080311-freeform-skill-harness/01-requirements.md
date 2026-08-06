# 01 需求分析

## 背景

当前架构改进正在沿着 ADR 0016 的「统一 Agent Harness」方向收敛：全站 agent 后端应尽量进入同一套 `AgentLoop.RunFreeForm`，由统一 loop 负责流式原生 tool-use、上下文窗口、会话记忆、工具白名单与 live tool scope。

现状里 `RunSkill` / `RunSkillGlobal` 的 `freeform` skill 仍走 `executeFreeFormFiltered`，这是一条旧的 planner/executor 过滤路径；而 Draw、QA、Cody 等新表面已走 `executeFreeForm` → `AgentLoop.RunFreeForm`。这会造成同为 freeform agent，实际能力并不一致。

## 目标

- 让前置启动的 `freeform` Skill 统一走 `AgentLoop.RunFreeForm`。
- 保留 `Skill.Prompt` 注入为 skill system prompt 的行为。
- 保留 `Skill.AllowedTools` 对工具集合的白名单约束，并复用 loop 既有的 `skill_allowed_tools` 入口。
- 收敛或删除不再需要的重复执行路径，降低后续维护成本。
- 补测试锁定 Freeform Skill 的 option 准备规则，避免未来重新分叉。

## 非目标

- 不改数据库结构。
- 不改 Skill API 入参/出参。
- 不改 `doc_creation_agent` / `doc_range_editor` 的 prompt 内容。
- 不改前端交互与页面样式。
- 不引入新的工具注册机制。

## 用户故事

- 作为项目维护者，我希望所有 freeform agent 共享同一执行内核，这样新增能力时不需要记住哪条路径有记忆、哪条路径没有。
- 作为文档创作用户，我希望通过 Doc Workbench 触发的文档生成继续可用，同时继承统一 loop 的上下文、工具过滤和后续能力。
- 作为后续 2.0 开发者，我希望 Skill 只负责 playbook 与白名单，执行细节集中在 Agent Harness 内。

## 输入输出

- 输入：`models.Skill`、`inputJSON`、调用方传入的 `options`。
- 输出：仍为 `agent_sessions` 中的一条 session，由现有 SSE/session 查询链路读取结果。
- 行为约束：`freeform` skill 从 `inputJSON.goal` 取用户目标；`skill_prompt` 来自 `skill.Prompt`；`skill_allowed_tools` 来自 `skill.AllowedTools`。

## 影响范围

- `pkg/agent/engine.go`：Skill freeform 启动路径。
- `pkg/agent` 测试：补充 option 准备规则与 session 创建行为覆盖。
- 间接受影响：`pkg/api/doccreation/agent_runner.go` 通过 `RunSkillGlobal` 使用 doc creation skill。

## 风险

- 如果 `allowed_tools` 语义处理错误，可能导致工具集过宽或过窄。
- 如果 option 合并规则处理错误，可能覆盖调用方已有的收窄配置。
- 如果旧 filtered 路径仍被其他调用方依赖，删除可能造成编译失败；需先通过搜索确认。

## 验收标准

- `RunSkill` / `RunSkillGlobal` 的 `freeform` 分支进入 `executeFreeForm`。
- Skill 的 prompt、slug、mode、allowed tools 均以统一 options 注入。
- 不再保留仅服务旧 Skill freeform 的重复执行路径。
- `go test ./pkg/agent ./pkg/api/doccreation` 通过。
- `git diff --check` 通过。
