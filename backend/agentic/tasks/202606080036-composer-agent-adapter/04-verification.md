# 04 验证说明

## 执行命令

1. `gofmt -w pkg/agent/references.go pkg/agent/references_test.go`
   - 结果：成功。
2. `go test ./pkg/composerctx ./pkg/agent`
   - 结果：成功。
3. `rg -n "resolveOneReference|lookupOwnedProjectName|lookupOwnedDiagramSet|lookupOwnedDocument|lookupWritingParadigmBody|lookupDiagramParadigmBody|lookupOwnedSpaceMarkdownFile|loadCommandSkillPrompt|refClipByBudget|sqlmock|newMockedRefDB" pkg/agent`
   - 结果：无匹配，命令返回 1，符合预期；旧 resolver 私有查询函数与 sqlmock 浅测试已移除。
4. `git diff --check`
   - 结果：成功，无空白格式错误。

## 验证覆盖

- Adapter 接线：`composeAskQuery` 通过 `pkg/composerctx` 解析 command prompt 与 codeset handle，再渲染回原 query 文本形态。
- Adapter 渲染：覆盖 inline block、handle reference、空正文、预算省略、截断标记与按 refs 顺序渲染。
- 展示投影：覆盖 `displayTextAndMetadataFromComposedQuery` 对 command 与 reference metadata 的提取。
- 回归：`pkg/composerctx` Module Interface 测试继续通过。

## 未执行项

- 未执行全仓 `go test ./...`。本切片只修改 `pkg/agent` Adapter 和测试，并通过 `pkg/composerctx` 与 `pkg/agent` 目标包验证。
