# 04 验证说明

## 执行命令

1. `gofmt -w pkg/api/drawchat/references.go pkg/api/drawchat/references_test.go`
   - 结果：成功。
2. `go test ./pkg/composerctx ./pkg/api/drawchat`
   - 结果：成功。
3. `rg -n "resolveOneReference|lookupOwnedProjectName|lookupOwnedDiagramSet|lookupOwnedDocument|lookupWritingParadigmBody|lookupDiagramParadigmBody|defaultDocTemplateBody|defaultDiagramTemplateBody|clipByBudget|TestClipByBudget|sqlmock" pkg/api/drawchat/references.go pkg/api/drawchat/references_test.go`
   - 结果：无匹配，命令返回 1，符合预期；Draw 旧 `@` resolver 私有函数和浅测试已移除。
4. `git diff --check`
   - 结果：成功，无空白格式错误。

## 验证覆盖

- Draw Adapter 接线：`resolveReferences` 通过 `pkg/composerctx` 解析 codeset handle 与 builtin diagram set。
- inspector event：成功解析的引用继续发 `agent.tool_use`，`name=resolve_reference`。
- 丢弃行为：不可见引用不返回文本、不发 inspector event。
- Adapter 渲染：覆盖 handle、inline、空正文、预算省略、截断标记和 refs 顺序。
- `/` command：`loadCommandSkillPrompt` 暂留并继续测试。

## 未执行项

- 未执行全仓 `go test ./...`。本切片只修改 Draw Adapter 与测试，并通过 `pkg/composerctx` 与 `pkg/api/drawchat` 目标包验证。
