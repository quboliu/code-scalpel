# 04 验证记录

## 执行项

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`
- `rg` 检查 Proposal preview source 规则迁移结果

## 实际结果

- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- `git diff --check`：通过。
- `rg` 检查结果：`doc_creation_rule_based` / `doc_creation_agent` / `stripDocAgentConversationalPreamble` 的 preview source 选择规则集中到 `proposal_preview_source.go`；`proposal_build.go` 只消费 `proposalPreviewSource` 结果并写 patch metadata。

## 覆盖说明

- 新增 `TestProposalPreviewSourceFallsBackWithoutAgentSession`，直接覆盖无有效 agent session 时仍走规则 fallback。
- 新增 `TestProposalPreviewSourceKeepsReplaceRangeAgentPreviewUnstripped`，直接覆盖 `replace_range` 不剥离 agent preview 的约束。
- 既有 `TestGeneratePlanUsesDocAgentRunnerResult` 继续覆盖 agent preview、session metadata、`generated_by` 和 trace persistence。
- 既有 `TestGeneratePlanStripsDocAgentConversationalPreamble` 继续覆盖非 `replace_range` 的前言剥离行为。

## 未处理告警

- 本切片没有运行前端构建，因此没有新增或处理 Node engine、npm audit、Next lint warning。
- 本切片不改前端、部署配置或数据库 schema，未执行浏览器冒烟；上一轮已完成核心服务重部署和 Puppeteer 验证。
