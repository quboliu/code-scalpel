# 04 验证说明

## 执行命令

1. `gofmt -w pkg/api/doccreation/references.go agentic/tasks/202606080051-composer-doc-adapter/commands.md`
   - 结果：失败。原因是误把 Markdown 文件传给 `gofmt`，报 `illegal character U+0023 '#'`；未影响代码。
2. `gofmt -w pkg/api/doccreation/references.go pkg/api/doccreation/references_test.go pkg/api/doccreation/service.go pkg/api/doccreation/dto.go`
   - 结果：成功。
3. `go test ./pkg/composerctx ./pkg/api/doccreation`
   - 结果：成功。
4. `rg -n "mergeReferencesIntoPlanReq|loadCommandSkillPrompt|deref\\(|TestMergeReferencesIntoPlanReq" pkg/api/doccreation/references.go pkg/api/doccreation/references_test.go pkg/api/doccreation/service.go pkg/api/doccreation/dto.go`
   - 结果：无匹配，命令返回 1，符合预期。
5. `git diff --check`
   - 结果：成功，无空白格式错误。

## 验证覆盖

- Doc Adapter 接线：`applyComposerContextToPlanReq` 调用 `pkg/composerctx`，并把 `PlanEffects` 合并回 `CreatePlanRequest`。
- 版本兼容：`writing_paradigm` 传入旧 template id 时落成实际 version id。
- command prompt：Doc 通过 `composerctx.Command` 获取 prompt，再复用 `buildGoalWithCommandPrompt`。
- 错误映射：受支持 ref 的 invalid id 与不可见/不存在资源映射到既有错误类型。
- Plan 校验链：`CreatePlan` 后续校验逻辑未移除。

## 未执行项

- 未执行全仓 `go test ./...`。本切片只修改 Doc Adapter 与测试，并通过 `pkg/composerctx` 与 `pkg/api/doccreation` 目标包验证。
