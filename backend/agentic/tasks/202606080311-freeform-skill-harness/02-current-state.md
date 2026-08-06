# 02 现状分析

## 领域与架构约束

`CONTEXT.md` 将 Skill 定义为产品里的「agent 怎么跑」的可执行配方，包含 `steps`、`allowed_tools`、`execution_mode`、`prompt`。ADR 0016 进一步明确：Skill 是 playbook 层，自己不直接执行；它圈定一轮或一会话，注入 prompt 并把 tool registry 过滤到 `allowed_tools`，由统一 Agent Harness 里的 tool-use loop 执行。

因此本任务的核心不是改变 Skill 语义，而是让 Freeform Skill 的实际运行路径与这个语义一致。

## 当前实现位置

- `pkg/agent/engine.go`
  - `RunSkill`：创建项目内 Skill session，`freeform` 分支解析 `goal`，设置 `skill_mode`、`skill_slug`、`skill_prompt`，然后调用 `executeFreeFormFiltered`。
  - `RunSkillGlobal`：创建不绑定项目的 Skill session，逻辑与 `RunSkill` 类似，也调用 `executeFreeFormFiltered`。
  - `executeFreeForm`：统一入口，委托 `e.loop.RunFreeForm(...)`。
  - `executeFreeFormFiltered` / `executeFreeFormWithExecutor`：旧路径，用 `FilteredToolExecutor` 包住 executor，再跑一套独立 planner 循环。
- `pkg/agent/loop.go`
  - `RunFreeForm` 自动选择 streaming native tool-use、native tool-use 或 planner fallback。
  - streaming/native 路径读取 `options["skill_allowed_tools"]` 过滤 registry。
  - loop 内还处理 conversation memory、context window、live tool scope、`use_skill` 动态收窄等能力。
- `pkg/agent/engine.go` 的 QA / Draw 路径
  - QA 已通过 `skill_allowed_tools` 注入图谱工具子集，再走 `executeFreeForm`。
  - Draw 注释明确要求走 `executeFreeForm`，不能走 `executeFreeFormFiltered`，因为后者没有 memory。
- `pkg/api/doccreation/agent_runner.go`
  - Doc Creation 通过 `RunSkillGlobal` 启动 `doc_creation_agent` 或 `doc_range_editor`。

## 关键路径

当前 Freeform Skill：

```text
RunSkill / RunSkillGlobal
  -> CreateCardSession
  -> options 注入 skill_mode / skill_slug / skill_prompt
  -> executeFreeFormFiltered
  -> NewFilteredToolExecutor
  -> executeFreeFormWithExecutor
  -> planner / executor 旧循环
```

统一 Harness 目标路径：

```text
RunSkill / RunSkillGlobal
  -> CreateCardSession
  -> options 注入 skill_mode / skill_slug / skill_prompt / skill_allowed_tools
  -> executeFreeForm
  -> AgentLoop.RunFreeForm
  -> streaming/native/planner fallback
```

## 已知问题

- `freeform` Skill 名义上属于统一 Skill 系统，但执行时没有进入统一 loop 主路径。
- 旧 filtered 路径复制了 session running、panic recovery、planner round、tool execution、synthesis 等流程，接口复杂度接近实现复杂度，属于浅 Module。
- `skill_allowed_tools` 已经在 loop 中存在，Skill 入口却绕开它，形成两套工具过滤语义。
- 旧路径没有统一 loop 的 conversation memory、streaming native tool-use、context window 管理、live tool scope。

## 上下游影响

- 上游：Skill 表的 `execution_mode` / `allowed_tools` / `prompt` 不变。
- 下游：Doc Creation、全局 Skill run、项目内 Skill run 会进入统一 loop。
- 兼容：调用方仍通过同一个 `RunSkill` / `RunSkillGlobal` 接口创建 session；外部协议不变。
