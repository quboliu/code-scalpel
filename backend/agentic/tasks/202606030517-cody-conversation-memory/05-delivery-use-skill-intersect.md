# 交付总结：use_skill 动态收窄工具白名单

## 变更说明

- `pkg/agent/loop.go`
  - 新增 `liveToolScope`，在 native / streaming `RunFreeForm` 路径中记录当前 session 内的动态工具白名单。
  - `liveToolScope` 以本回合起始 active registry 为 base，只保存当前生效工具名和版本号，不落库、不跨 session。
  - `ApplyUseSkillToolScope(ctx, slug, allowedTools)` 对当前 scope 做交集收窄；`allowed_tools` 含 `*` 时 no-op。
  - 收窄发生时输出结构化 `slog.Info`：`session_id`、`skill_slug`、`before_count`、`after_count`、`before_tools`、`after_tools`、`removed_tools`、`ignored_tools`。
  - streaming loop 每轮从 scope 重建 LLM `Tools`，并同步执行 `use_skill` 避免与后续工具竞态。
  - native loop 用 scope version 判断是否重建 `Tools` / `deferredNames`，保留 deferred tool_search 已发现工具的原有行为。
  - `dispatchTool` 在发生过 `use_skill` 后按同一 scope 做 allow 校验，拒绝被收窄掉或旧集外工具。

- `pkg/agent/tools/use_skill.go`
  - `UseSkillTool.Execute` 成功加载并通过可见性校验后调用 `agent.ApplyUseSkillToolScope`。
  - `UseSkillTool.IsConcurrencySafe()` 改为 false，避免 native 并发批次中 scope 更新与后续工具执行竞态。
  - playbook 说明从“实际工具集不改变”更新为“后续工具按 allowed_tools 与当前可见工具取交集，`[\"*\"]` 不收窄且不扩权”。

- `pkg/agent/use_skill_scope_test.go`
  - 新增 scope 与 native loop 级单测，覆盖不调用、交集收窄、不扩权、`*` no-op、后续 LLM 工具列表收窄、dispatch 拒绝。

## 安全边界

- 收窄基准是回合起始 active registry，而不是全局 registry。
- 新集合按旧集合顺序生成，只从旧集合中保留允许项；skill 声明但旧集合没有的工具只进入审计日志 `ignored_tools`，不会进入 active set。
- `list_skills` / `use_skill` 作为控制工具只在旧集合已有时被保留；不会为了“保留控制工具”把旧集合外工具注入回来。
- `allowed_tools=["*"]` 不改变工具集，也不会扩出旧集合。
- dispatch 校验发生在 hook、safety、provider routing 和实际 dispatcher 之前。

## 验证结果

- `GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go test ./pkg/agent/...`：通过
- `GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go vet ./...`：通过
- `GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go build ./...`：通过

## 闭环结论

代码改动与验证已闭环：`use_skill` 后只会让后续工具白名单变少或不变，不会把回合起始白名单之外的工具加进来；审计日志和单测已覆盖关键边界。

Git 提交未闭环：执行 `git add ...` 时需要写入父仓库 `.git/worktrees/code-scalpel-useskill/index.lock`，但该路径在当前沙箱权限下为只读，无法 stage / commit。因此本次没有生成 commit hash，也没有 push。
