# 设计 — CC 式 Skill 工具（progressive disclosure / use_skill + list_skills）

任务级别：A（多文件改动，新增 tool + registry 接线）
依据：ADR 0016 §九 Q7「Skill 工具（progressive disclosure）= 采纳但后期」。

## 一、需求摘要

CC 有一个 `Skill` 工具，模型可在**循环中途自主**判断该用某 skill、按需把其 playbook
（prompt + steps）拉进上下文（progressive disclosure），而非只在回合开始前置选死。

本仓库现状：skill 只能**前置选定**（`/` arm-the-turn → drawchat unified / `RunSkill` 端点），
经 `skill_allowed_tools` / `skill_prompt` 注入；模型循环中途无法自调 skill。

本切片把「选用某 skill」变成循环里可调的 tool，作为「能力即 tool」的自然延伸。

## 二、现状关键事实（02 现状的本切片增量）

- `internal/models/skill.go`：Skill 模型（slug/name/description/prompt/allowed_tools/steps/
  target_type/visibility/owner_id），活跃判据 `status=active`。
- `pkg/agent/session.go`：`SessionStore.ListSkillsFiltered(SkillFilter{TargetType,Engine,UserID})`
  按 target_type / engine / 可见性（system OR owner_id=UserID）过滤；`GetSkillBySlug(slug)`
  按 slug + active 取单个。
- `pkg/agent/strategy.go`：`SkillToStrategy`（解析 steps）、`ParseAllowedTools`。
- `pkg/agent/registry.go`：`ToolRegistry`，三路 tool 定义导出（`ToToolDefinitions` /
  `ToToolDefinitionsWithDefer`）。
- `pkg/agent/loop.go`：三条执行路——`runStreamingNativeToolUse`(459)、`runNativeToolUse`(705,
  带 defer/tool_search)、`runPlannerBased`(1261)。三路均通过 `dispatchTool`(1154) 执行 tool，
  tool_result 文本回灌对话。**普通 Tool 接口实现自动在三路工作，无需触碰流式接缝**。
- `pkg/agent/tools/register*.go`：`RegisterGraphTools` / `RegisterGenerationTools` /
  `RegisterPlatformTools`；`drawtools.RegisterDrawTools`。
- `pkg/api/router.go`(840-): **唯一一个统一 registry**，所有表面共享；`sessionStore` 在此可达。
  Cody/advisor 用全量 registry；draw/QA 经 `skill_allowed_tools` 过滤（drawAllowedTools /
  QAGraphToolNames）。
- `pkg/agent/actor_context.go`：`ActorUserIDFromContext(ctx)` 取受信任的 actor user id
  （loop 在 RunFreeForm 顶部从 options["user_id"] 注入，非 LLM args）。owner 可见性走这条。

## 三、设计

### 3.1 两个新 tool（platform 类，read-only）

1. **`list_skills`**（可发现机制，read-only）
   - 入参：`target_type`(可选, codeset/document/draw)、`category`(可选)。
   - Execute：调 `ListSkillsFiltered(SkillFilter{TargetType, UserID=actorFromCtx})` →
     返回精简列表 `[{slug,name,description,target_type,category,execution_mode}]`。
   - 可见性：actor 非 Nil 时 scope=system+owner；Nil 时仅 system（fail-closed，不泄漏私有）。
   - 作用：模型先看「有哪些 skill 可 use_skill」，避免把全量 skill 塞进 system prompt。

2. **`use_skill`**（progressive disclosure 主 tool，read-only）
   - 入参：`slug`(必填)。
   - Execute：`GetSkillBySlug(slug)` → 若 actor 非 Nil 且 skill 为 private 且 owner≠actor →
     拒绝（fail-closed，不泄漏他人私有 skill 的 playbook）；system/public 或本人 private 放行 →
     渲染该 skill 的 **playbook**（prompt + 关键 steps 描述 + allowed_tools 提示）作为
     tool_result 文本返回。
   - progressive disclosure：playbook 指令进对话，模型据此自我导引后续步骤。

### 3.2 可发现性取舍

不在 system prompt 里前置塞全量 skill 清单（会污染上下文、与 deferred 设计相悖）。
改为 `list_skills`（先看清单）+ `use_skill`（按 slug 拉 playbook）两步式，最简洁可用。
`use_skill` 的 description 明确指引「先用 list_skills 查看可用 skill」。

### 3.3 注册与表面

- 在 `RegisterPlatformTools`（`register_platform.go`）注册 `use_skill` + `list_skills`，
  依赖新增 `SkillProvider`（由 `*agent.SessionStore` 实现）。
- router.go 在调用 `RegisterPlatformTools` 处把 `sessionStore` 传进 `PlatformDeps`。
- **Cody/advisor 用全量 registry → 自动可见**（满足"凡有领域 skill 的表面"主诉求；Cody 是
  跨表面全局助手，领域 skill 最丰富）。
- draw/QA 经白名单过滤，**v1 不强行注入**——它们已有固定领域 skill 前置注入，
  循环中途自调 skill 的价值低；保持白名单确定性下限不被稀释。这是 v1 边界（增量，非降级；
  draw/QA 原行为零变化）。后续若要可在白名单追加这两个 slug。

### 3.4 与前置选 skill 的正交性

- `use_skill`/`list_skills` 是**循环中途模型自调的普通 tool**，仅返回 playbook 文本，
  **不触碰** `skill_allowed_tools` / `skill_prompt` / arm-the-turn / RunSkill 任何逻辑。
- 前置选定路（drawchat unified、RunSkill 端点）照旧；模型自调路是叠加的新能力。
- 两路可并存：即便某回合已 arm 了 skill A，模型仍可 `use_skill(B)` 拉 B 的 playbook 作参考
  （B 的指令进对话，但 B 的 allowed_tools 不改变 live tool 集——见 3.5）。

### 3.5 allowed_tools 动态调与否（v1 边界）

**v1 只做「拉 playbook 指令进上下文」，不动态放宽/收紧 live tool 集**。理由：
- 循环中途放宽 allowed_tools = 中途扩权，绕过回合开始时确定的安全白名单边界，
  与 CLAUDE.md 调试纪律/安全模型冲突，且 safetyClassifier 已对单 tool 把关，
  但「整组放权」需更重的审计；v1 不引入这条风险面。
- progressive disclosure 的核心价值（让模型按需获得方法论指令）已由「拉 prompt + steps」
  达成；tool 集动态调是正交的增强，留作 follow-up。
- 这是**增量非降级**：现有 `skill_allowed_tools` 前置过滤逻辑零改动。

### 3.6 双执行路验证

`use_skill`/`list_skills` 是标准 `agent.Tool`，三条执行路都经 `dispatchTool` 执行，
tool_result 回灌对话，progressive disclosure 在 native 流式路天然工作（无需触碰流式接缝）。
单测覆盖 Execute 真实形状 + 注册 + actor 可见性 fail-closed。

## 四、变更点

| 文件 | 变更 |
| --- | --- |
| `pkg/agent/tools/use_skill.go`(新) | `SkillProvider` 接口 + `UseSkillTool` + `ListSkillsTool` + playbook 渲染 |
| `pkg/agent/tools/register_platform.go` | `PlatformDeps.Skills` 字段 + 注册两 tool |
| `pkg/api/router.go` | `PlatformDeps{Skills: sessionStore}` 接线 |
| `pkg/agent/tools/use_skill_test.go`(新) | 真实形状单测（fake provider） |

## 五、兼容性 / 回滚

- 纯增量：新增两 tool + 一字段；不改任何现有 tool / 过滤 / prompt 逻辑。
- 回滚：从 `RegisterPlatformTools` 去掉两行注册即恢复。

## 六、验证方案

- `go build ./...` + `go vet ./...`
- `go test ./pkg/agent/... ./pkg/api/...`（跑全 pkg/agent 确认无回归）
- 真实形状单测：fake SkillProvider 返回 system+owner+private 三类 skill，断言 list_skills
  可见性过滤、use_skill 拉 playbook 内容、private 越权 fail-closed。
