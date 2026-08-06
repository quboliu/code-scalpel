# 方案设计：use_skill 动态收窄工具白名单

## 候选方案

### 方案 A：在 `UseSkillTool` 直接修改全局 registry

优点是实现直观。缺点是会污染其他 session，且 registry 是进程共享对象，不符合 per-session 安全边界。否决。

### 方案 B：在 context 中挂 per-run live scope

在 native / streaming loop 计算完本轮初始 active registry 后，建立一个只存在于当前 `RunFreeForm` context 的 scope。`use_skill` 通过 `agent.ApplyUseSkillToolScope(ctx, slug, allowedTools)` 找到 scope 并执行交集收窄。loop 后续每轮从 scope 重建 active registry / tool definitions；dispatch 也从同一个 scope 校验。

优点是变更集中、不落库、不跨 session、不改 API。采用。

## 最终方案

### session 内状态

在 `pkg/agent/loop.go` 内新增未导出的 `liveToolScope`：

- `sessionID uuid.UUID`
- `base *ToolRegistry`：本轮起始 active registry，不是全局 registry。
- `names []string` / `nameSet map[string]struct{}`：当前生效工具名，按 registry 原顺序保存。
- `version int`：工具集变化时递增，native deferred 路径用它判断是否需要重建 tool definitions。
- `enforce bool`：只有发生过 `use_skill` 后才启用 dispatch allow 校验，保证没有 `use_skill` 的普通路径不改变执行行为。
- `sync.RWMutex`：streaming / concurrent tool 执行可能并发访问。

### 收窄规则

`use_skill` 成功通过可见性校验后：

1. 解析 `allowed := agent.ParseAllowedTools(skill)`。
2. 调 `agent.ApplyUseSkillToolScope(ctx, skill.Slug, allowed)`。
3. 如果 `allowed` 含 `*`，只标记后续校验开启，不改变 `names`。
4. 否则按旧 `names` 顺序生成新集合：
   - 普通工具：必须同时存在于旧 `names` 和 `allowed`。
   - `list_skills` / `use_skill`：若旧集合已有，则即使 skill 未显式列出也保留；若旧集合没有，则不注入，避免扩权。
5. 新集合一定是旧集合子集。
6. 如果集合变小，输出 `slog.Info` 审计日志：
   - `session_id`
   - `skill_slug`
   - `before_count`
   - `after_count`
   - `before_tools`
   - `after_tools`
   - `removed_tools`
   - `ignored_tools`（skill 允许但旧集合没有的工具）

### LLM 工具暴露

- streaming loop：每轮从 scope 取当前 registry 并重建 `tools`。
- native loop：保留 deferred tools 的现有“发现后追加”行为；只有 scope `version` 变化时才重建 `tools` / `deferredNames`，避免无关轮次丢失已发现的 deferred tool definitions。

### dispatch 校验

`dispatchTool` 开头读取 context 中的 scope：

- 未发生过 `use_skill`：不校验，保持旧行为。
- 发生过 `use_skill`：若 `toolName` 不在当前 scope，直接返回 `tool "<name>" not allowed after use_skill scope narrowing`，不进入 hook、safety、provider routing 或实际 dispatcher。

### 并发边界

- `UseSkillTool.IsConcurrencySafe()` 改为 false，使 native partition 把 `use_skill` 单独串行执行。
- streaming loop 中，已完成的 `use_skill` tool_use 同步执行，不启动 goroutine，确保它之后完成的工具能看到更新后的 scope。

## 兼容性

- 不调用 `use_skill` 时，LLM 暴露工具集按现有逻辑计算，dispatch 不启用新增 allow 校验。
- `allowed_tools=["*"]` 不改变工具列表，不产生收窄审计日志。
- scope 不持久化，session 重启或新请求不会继承中途收窄状态。

## 回滚

回滚 `pkg/agent/loop.go` 的 live scope 和 dispatch 校验，以及 `pkg/agent/tools/use_skill.go` 的 scope 调用 / 并发安全标记即可恢复旧行为。

## 验证方案

- `go test ./pkg/agent/...`
- `go vet ./...`
- `go build ./...`

单测覆盖：

- 不调用 `use_skill` 时工具集不变。
- `use_skill` 后工具集等于旧集与 `allowed_tools` 的交集，并保留旧集中已有控制工具。
- `allowed_tools` 中旧集外工具不会加入。
- `allowed_tools=["*"]` no-op。
- dispatch 在 `use_skill` 后拒绝已被收窄掉的工具。
