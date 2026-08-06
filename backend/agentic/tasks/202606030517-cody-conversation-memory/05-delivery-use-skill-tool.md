# 交付 — CC 式 Skill 工具（progressive disclosure / use_skill + list_skills）

任务级别：A　状态：已闭环（代码侧）　依据：ADR 0016 §九 Q7

## 一、变更说明

新增两个 platform 类只读 tool，把「选用某 skill」变成循环里模型可自调的 tool
（progressive disclosure），作为前置选 skill 的正交增量。

- `pkg/agent/tools/use_skill.go`（新）
  - `SkillProvider` 接口（`ListSkillsFiltered` + `GetSkillBySlug`），由
    `*agent.SessionStore` 实现（编译期断言 `var _ SkillProvider = (*agent.SessionStore)(nil)`），
    并便于真实形状单测用 fake 注入。
  - `ListSkillsTool`（`list_skills`）：可发现机制。复用 `ListSkillsFiltered`，按
    `target_type` / `category` 过滤，owner 可见性走 `ActorUserIDFromContext`
    （actor 非 Nil → system+own；Nil → 仅 system，fail-closed 不泄漏私有）。
    返回精简清单 `[{slug,name,description,target_type,category,execution_mode}]`。
  - `UseSkillTool`（`use_skill`）：progressive disclosure 主 tool。`GetSkillBySlug` 取 skill，
    private 仅对 owner 披露（否则报 not found，fail-closed），渲染 playbook
    （`renderSkillPlaybook`：prompt + steps 描述 + 建议工具集）作为 tool_result 返回。
- `pkg/agent/tools/register_platform.go`：`PlatformDeps.Skills` 字段；非 nil 时注册两 tool。
- `pkg/api/router.go`：`PlatformDeps{Skills: sessionStore}` 接线（与 `/` 命令同一张 skills 表）。
- `pkg/agent/tools/use_skill_test.go`（新）：真实形状单测（fake provider）。

## 二、关键设计决策

- **可发现机制**：两步式 `list_skills`（看清单）+ `use_skill`（按 slug 拉 playbook），
  不把全量 skill 塞进 system prompt（避免上下文污染，符合 deferred 设计取向）。
- **注册表面**：注册进唯一统一 registry → **Cody/advisor（全量 registry）自动可见**。
  draw/QA 经 `skill_allowed_tools` 白名单过滤，v1 不强行注入（它们已有固定领域 skill 前置
  注入，循环中途自调价值低，保持白名单确定性下限）——增量非降级，原行为零变化。
- **与前置选 skill 正交**：两 tool 仅返回 playbook 文本，**不触碰** `skill_allowed_tools` /
  `skill_prompt` / arm-the-turn / RunSkill。前置选定路（drawchat unified、RunSkill 端点）照旧。
- **allowed_tools 动态调 = v1 不做**（边界）。理由：循环中途整组放权 = 绕过回合开始确定的
  安全白名单边界，与安全模型/调试纪律冲突；progressive disclosure 核心价值（按需获得方法论
  指令）已由「拉 prompt + steps」达成。playbook 末尾明确告知模型「本回合实际工具集不因本次
  拉取改变」。留作 follow-up。
- **双执行路**：两 tool 是标准 `agent.Tool`，三条执行路（`runStreamingNativeToolUse` /
  `runNativeToolUse` 带 defer / `runPlannerBased`）都经 `dispatchTool` 执行，tool_result
  回灌对话——progressive disclosure 在 native 流式路天然工作，未触碰任何流式接缝。

## 三、验证结果

- `go build ./...`：通过。
- `go vet ./pkg/agent/... ./pkg/api/...`：通过，无告警。
- `go test ./pkg/agent/...`：全绿（agent / contextmanager / tools / drawtools）。
- `go test ./pkg/agent/tools -run Skill`：新单测全过——
  - `TestListSkillsTool_OwnerScope`：actor 在场 → system+own 可见，他人 private 不泄漏。
  - `TestListSkillsTool_NoActorSystemOnly`：无 actor → 仅 system（fail-closed）。
  - `TestListSkillsTool_TargetTypeFilter`：target_type 叠加可见性过滤。
  - `TestUseSkillTool_RendersPlaybook`：playbook 含角色/方法论/steps 工具名/建议工具集。
  - `TestUseSkillTool_PrivateFailClosed`：他人 private（无 actor / 非 owner）拒绝；本人 private 放行。
  - `TestUseSkillTool_Validate` / `TestSkillTools_RegisterAndShape` / `TestSkillTools_SkippedWhenNoProvider`。
- `go test ./pkg/api/...`：仅 `pkg/api/doccreation` FAIL，且**经 git stash 验证为 clean base
  既有失败**（SQLite 测试夹具缺 `source_space_item_id` / `forked_from_diagram_set_id` 列的
  schema 漂移），与本切片无关，非回归。

## 四、闭环结论

- 零降级：未改任何现有 tool / 过滤 / prompt 逻辑；纯增量两 tool + 一 dep 字段。
- 不破坏前置 skill 路：arm-the-turn / RunSkill / drawchat unified 一行未动。
- 回滚：从 `RegisterPlatformTools` 去掉两行注册即恢复。

## 五、follow-up（非本切片）

- 是否给 draw/QA 等过滤表面追加 use_skill/list_skills（在其白名单加这两个 slug）。
- 是否做 allowed_tools 动态放宽（带审计的中途扩权），需独立安全设计。
- doccreation 测试夹具 schema 漂移修复（独立任务）。
