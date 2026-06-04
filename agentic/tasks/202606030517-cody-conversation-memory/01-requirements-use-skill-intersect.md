# 需求分析：use_skill 动态收窄工具白名单

## 背景

`use_skill(slug)` 目前只把 skill 的 playbook 渲染进上下文，不改变当前会话后续可见或可执行的 live tool 集。ADR 0016 已把“循环中途整组扩权”标为独立安全风险面。本次 follow-up 要让 `skill.allowed_tools` 在 `use_skill` 调用后对后续步骤生效，但安全语义必须是只收窄、不扩权。

## 目标

- 在 native / streaming tool_use loop 中维护本轮初始可见工具集的会话内状态。
- `use_skill(slug)` 成功后，将后续生效工具集更新为“旧生效集 ∩ skill.allowed_tools”。
- `allowed_tools` 含 `*` 时不收窄。
- 后续发给 LLM 的工具定义和 dispatch 执行校验都使用同一个收窄状态。
- `list_skills` / `use_skill` 作为 progressive-disclosure 控制工具，在不突破旧集合的前提下被保留。
- 收窄发生时输出结构化 `slog` 审计日志，包含 session id、skill slug、收窄前后数量和集合差异。
- 不调用 `use_skill` 时，现有工具暴露行为保持不变。

## 非目标

- 不修改 skill 表结构、持久化、contextmanager、API 表面或 live stack。
- 不实现中途扩权。
- 不改变 `/` 命令或回合起始 `skill_allowed_tools` 的来源语义。

## 用户故事

作为安全敏感的 agent harness 维护者，我希望模型在中途采用某个 skill 后，只能继续使用当前回合已经允许且该 skill 也允许的工具，以避免通过 mid-loop skill 选择绕过回合起始白名单。

## 影响范围

- `pkg/agent/loop.go`：native / streaming tool_use loop 的 active registry、tool definitions、dispatch 校验和 session 内状态。
- `pkg/agent/tools/use_skill.go`：`use_skill` 成功加载 skill 后触发动态收窄，并更新说明文字。
- `pkg/agent` / `pkg/agent/tools` 单测：覆盖不调用、交集收窄、不扩权、`*` no-op。

## 约束与风险

- 只允许 `allowed_tools` 与旧生效集取交集，不能把旧集外工具加回来。
- `list_skills` / `use_skill` 的保留也必须服从“不扩权”边界；如果旧集本来没有某个控制工具，不能为了保留而注入。
- streaming 路径里 `use_skill` 不能与后续工具并发造成竞态。
- 验证仅执行 `go build ./...`、`go vet ./...`、`go test ./pkg/agent/...`，不碰 Docker / compose / live stack。

## 验收

- `use_skill` 后普通工具集只能减少或不变。
- `skill.allowed_tools` 中旧集外工具不会被加入。
- `allowed_tools=["*"]` 后工具列表不变。
- 不调用 `use_skill` 时，LLM 看到的工具列表不变。
- 被收窄掉的工具即使被模型返回为 tool_use，也会在 dispatch 阶段失败。
- 审计日志包含 session id、skill slug、before / after count 和 removed / ignored 工具集合。
