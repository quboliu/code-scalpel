# 05 交付：artifact 图渲染校验门 + 回填

## 变更
- Part A 根治:pkg/artifact/mermaid_validation.go(generateValidatedMermaid 校验门 + 加固 normalizeMermaidSource),handlers.go 接入。杜绝未渲染校验的坏图入库,失败兜底确定性/占位,永不发布坏图。
- Part B 回填:pkg/artifact/mermaid_backfill.go + cmd/cli/admin.go(backfill-artifact-diagrams,含 --dry-run),幂等修历史 ai_generated mermaid 坏图,不调 LLM。
- 单测:mermaid_validation_test.go / mermaid_backfill_test.go(fake provider + fake validator)。

## 验证
- go build / vet / test ./pkg/artifact/... 通过。

## 状态
- 组长 review 通过、代 commit(只读 .git 无法自 commit)。未 push。待部署 + 回填 + 复扫验收。
