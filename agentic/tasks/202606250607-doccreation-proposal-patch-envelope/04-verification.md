# 04 验证记录

## 执行项

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`
- `rg` 检查 Proposal patch envelope 规则迁移结果

## 实际结果

- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- `git diff --check`：通过。
- `rg` 检查结果：`patch_status`、`conflict_reason`、`generated_at`、`generated_by`、`agent_session_id`、`agent_skill_slug`、`document_template_*` 字段写入集中在 `proposal_patch_envelope.go`；`proposal_build.go` 只调用 `buildProposalPatchEnvelope`。

## 覆盖说明

- 新增 `TestBuildProposalPatchEnvelopeReadyIncludesMetadata`，直接覆盖 ready envelope 的 generated metadata、agent session、写作范式版本 metadata 与 patched preview。
- 新增 `TestBuildProposalPatchEnvelopeConflictKeepsOriginalPreview`，直接覆盖 `ErrProposalConflict` 转 Proposal conflicted、保留原 preview、写入 conflict reason。
- 既有 `TestGeneratePlanBuildsProposalWithPlanContext` 继续覆盖 source/template/diagram patch metadata 与 evidence refs。
- 既有 `TestGeneratePlanUsesDocAgentRunnerResult` 继续覆盖 agent metadata、session linkage 和 trace persistence。

## 未处理告警

- 本切片没有运行前端构建，因此没有新增或处理 Node engine、npm audit、Next lint warning。
- 本切片不改前端、部署配置或数据库 schema，未执行浏览器冒烟。
