# 04 验证记录

## 执行项

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`
- `rg` 检查 Proposal preview enrichment 规则迁移结果

## 实际结果

- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- `git diff --check`：通过。
- `rg` 检查结果：`proposal_build.go` 只调用 `enrichProposalPreview`；`ensureDiagramBlocksInMarkdown`、`ensureCitationFootnotesInMarkdown` 与 `DocumentProposalOpReplaceRange` 跳过规则集中在 `proposal_preview_enrichment.go`。

## 覆盖说明

- 新增 `TestEnrichProposalPreviewAddsDiagramBlocksAndCitationFootnotes`，直接覆盖非 `replace_range` preview 补图表块和引用脚注。
- 新增 `TestEnrichProposalPreviewSkipsReplaceRange`，直接覆盖 `replace_range` preview 原样返回。
- 既有 `TestEnsureCitationFootnotesInMarkdown` 继续覆盖引用脚注幂等性。
- 既有 GeneratePlan 相关测试继续覆盖 Proposal 生成和 markdown patch 行为。

## 未处理告警

- 本切片没有运行前端构建，因此没有新增或处理 Node engine、npm audit、Next lint warning。
- 本切片不改前端、部署配置或数据库 schema，未执行浏览器冒烟。
