# 05 交付总结

本任务已闭环。

变更内容：

- `RunSkill` / `RunSkillGlobal` 的 `freeform` 分支不再走旧的 filtered executor planner 路径，统一改为 `executeFreeForm` → `AgentLoop.RunFreeForm`。
- 新增 `prepareFreeformSkillOptions`，集中处理 Freeform Skill 的 `skill_mode`、`skill_slug`、`skill_prompt`、`skill_allowed_tools` 注入规则。
- 删除 `executeFreeFormFiltered`、`executeFreeFormWithExecutor`、`executeToolStepWithExecutor`、`executeParallelToolsWithExecutor` 以及已无调用点的 `FilteredToolExecutor`。
- 新增单测锁定 Freeform Skill options 合并规则，尤其是 `allowed_tools`、`["*"]` 与调用方已收窄白名单的行为。

验收结果：

- `go test ./pkg/agent ./pkg/api/doccreation` 通过。
- `git diff --check` 通过。
- 旧 filtered executor / old freeform path 名称在 Go 代码中已无匹配。
- 已重建并重启 `codescalpel-server` 容器，API 健康检查通过。

闭环结论：

这次收敛让 Skill 重新回到 ADR 0016 的语义：Skill 是 playbook 和工具白名单，不自己维护执行循环；执行由统一 Agent Harness 负责。后续给 Freeform Skill 增加记忆、流式、live tool scope 或上下文窗口能力时，只需要在 `AgentLoop` 一处演进，不再维护一条平行的旧 executor 管线。
