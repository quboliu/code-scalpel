# 现状分析：use_skill 与工具白名单

## 当前实现位置

- `pkg/agent/tools/use_skill.go`
  - `UseSkillTool.Execute` 通过 `SkillProvider.GetSkillBySlug` 读取 skill。
  - 对 private skill 做 owner fail-closed 校验。
  - 返回 slug/name/target_type/execution_mode/playbook。
  - `renderSkillPlaybook` 会展示 `allowed_tools`，但末尾明确说明实际工具集不会改变。

- `pkg/agent/loop.go`
  - `runStreamingNativeToolUse` 和 `runNativeToolUse` 在进入 loop 前根据 `options["skill_allowed_tools"]` 过滤 `l.registry` 得到 active registry。
  - active registry 用于构造 LLM tool definitions 和 system prompt 的 `ToolNames` / `ToolCount`。
  - `runNativeToolUse` 的 deferred tools 路径会在初始 tool definitions 上追加 `tool_search`，并在模型调用后把发现的 tool definition 加进当前 `tools` 切片。
  - `dispatchTool` 目前按全局 `l.registry` / `l.dispatcher` 执行，没有使用 active registry 做 per-session allow 校验。

## 关键路径

1. 回合启动时：
   - `public_advisor_mode`：active registry 为空。
   - `skill_allowed_tools` 非空：`l.registry.Filter(strings.Split(...))`。
   - 默认：active registry 为完整 registry。
2. LLM 每轮收到 `tools`。
3. LLM 返回 `tool_use`。
4. loop 调用 `executeNativeToolStepWithNum`。
5. `dispatchTool` 通过 registry dispatcher 或 executor 执行工具。

## 已知问题

- `use_skill` 成功后不会影响后续工具暴露或执行。
- active registry 只在 LLM 暴露侧使用，dispatch 侧没有同一个 allow set。
- streaming 路径会在工具参数流完整时立即启动 goroutine；如果 `use_skill` 与后续工具同一轮出现，可能需要避免并发竞态。
- `UseSkillTool.IsConcurrencySafe()` 当前返回 true，但本次改动后它会修改 loop 内动态 scope，应改为非并发安全。

## 上下游影响

- 上游：`RunFreeForm` 注入 actor user id 后进入 native / streaming loop；本次状态可挂在该 context 上，供 `use_skill` tool 执行时访问。
- 下游：`ToolDispatcher`、hook、safety classifier、provider routing 都仍由 `dispatchTool` 统一经过；allow 校验应放在这些副作用前。
- 持久化：无需落库，动态收窄只对当前 `RunFreeForm` 运行有效。
