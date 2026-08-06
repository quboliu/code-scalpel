# 验证记录：use_skill 动态收窄工具白名单

## 验证环境

- worktree：`feat/useskill-scope`
- 验证范围：本 worktree 内 Go 构建、vet、agent 包单测
- 未执行 Docker / compose / live stack
- Go 工具链：`/usr/local/go/bin/go`，`/usr/local/go/bin/gofmt`
- Go build cache：`GOCACHE=/tmp/claude-1000/go-build`

## 实际验证

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 格式化 | `/usr/local/go/bin/gofmt -w pkg/agent/loop.go pkg/agent/tools/use_skill.go pkg/agent/use_skill_scope_test.go` | 通过 |
| agent 单测 | `GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go test ./pkg/agent/...` | 通过 |
| vet | `GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go vet ./...` | 通过 |
| build | `GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go build ./...` | 通过 |

## 单测列表

- `TestLiveToolScope_NoUseSkillKeepsInitialTools`
  - 验证不调用 `use_skill` 时 active registry 不变，且 dispatch allow 校验未启用，保持旧执行行为。
- `TestLiveToolScope_UseSkillIntersectsAllowedTools`
  - 验证 `use_skill` 后工具集收窄为旧集与 `allowed_tools` 的交集，并拒绝被移除工具。
- `TestLiveToolScope_UseSkillRetainsControlToolsFromOldSet`
  - 验证 `list_skills` / `use_skill` 在旧集合已有时，即使 skill 未显式列出也会保留。
- `TestLiveToolScope_UseSkillDoesNotExpandWithToolOutsideOldSet`
  - 验证 skill 声明的旧集外工具不会被加入，dispatch 也拒绝该工具。
- `TestLiveToolScope_UseSkillWildcardNoop`
  - 验证 `allowed_tools=["*"]` 不改变 active registry，且不会扩到旧集外工具。
- `TestAgentLoop_NativeUseSkillNarrowsSubsequentToolDefinitions`
  - 验证 native loop 中第一轮调用 `use_skill` 后，第二轮发给 LLM 的 `Tools` 已经移除不再允许的工具。

## 初始失败与处理

- 直接执行 `gofmt` 失败：当前 PATH 没有 Go 工具链。
  - 处理：改用 `/usr/local/go/bin/gofmt`。
- 直接执行 `/usr/local/go/bin/go test ./pkg/agent/...` 失败：默认 `~/.cache/go-build` 在沙箱只读。
  - 处理：设置 `GOCACHE=/tmp/claude-1000/go-build` 后重跑通过。

## 结论

验证闭环通过。没有执行 live / Docker 验证，符合本次硬约束。
