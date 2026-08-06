# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606080051` |
| 2 | `sed -n '1,220p' pkg/api/doccreation/references.go` | 阅读 Doc 当前引用归并与 command prompt Implementation | 成功 |
| 3 | `sed -n '1,140p' pkg/api/doccreation/references_test.go` | 阅读 Doc 当前引用归并测试 | 成功 |
| 4 | `sed -n '128,160p' pkg/api/doccreation/dto.go && sed -n '979,1028p' pkg/api/doccreation/service.go` | 阅读 Doc DTO 与 CreatePlan 调用位置 | 成功 |
| 5 | `mkdir -p agentic/tasks/202606080051-composer-doc-adapter` | 创建本任务目录 | 成功 |
| 6 | `apply_patch` | 写入 01/02/03 与命令记录 | 成功 |
| 7 | `apply_patch` | 将 Doc Adapter 接入 `pkg/composerctx`，用 PlanEffects 合并 Plan 字段并迁移 command prompt 读取 | 成功 |
| 8 | `rg -n "deref\\(|mergeReferencesIntoPlanReq|loadCommandSkillPrompt|applyComposerContextToPlanReq" pkg/api/doccreation -g'*.go'` | 检查旧归并函数和本地 command 查询引用 | 成功，发现旧测试和注释仍需更新 |
| 9 | `rg -n "ErrProjectNotFound|ErrDiagramSetNotFound|ErrTemplateNotFound|ErrInvalidRequest" pkg/api/doccreation -g'*.go'` | 确认 Doc 既有错误类型 | 成功 |
| 10 | `apply_patch` | 删除旧 Doc 引用测试，新增 SQLite/GORM Adapter 行为测试，并更新 DTO 注释 | 成功 |
| 11 | `gofmt -w pkg/api/doccreation/references.go pkg/api/doccreation/references_test.go pkg/api/doccreation/service.go pkg/api/doccreation/dto.go` | 格式化 Doc Adapter 代码和测试 | 成功 |
| 12 | `go test ./pkg/composerctx ./pkg/api/doccreation` | 验证共享 Module 与 Doc Adapter | 成功 |
| 13 | `rg -n "mergeReferencesIntoPlanReq|loadCommandSkillPrompt|deref\\(|TestMergeReferencesIntoPlanReq" pkg/api/doccreation/references.go pkg/api/doccreation/references_test.go pkg/api/doccreation/service.go pkg/api/doccreation/dto.go` | 确认旧 raw merge、本地 command 查询和旧测试名已清除 | 无匹配，命令返回 1，符合预期 |
| 14 | `git diff --check` | 检查空白格式问题 | 成功 |
| 15 | `git status --short --branch` | 查看当前待提交文件 | 当前在 `main`，Doc Adapter 与本任务文档待提交 |
| 16 | `git diff --stat` | 查看变更概要 | 成功 |
| 17 | `sed -n '1,240p' pkg/api/doccreation/references.go` | 复读 Doc Adapter Implementation | 成功 |
| 18 | `sed -n '975,1010p' pkg/api/doccreation/service.go` | 复读 `CreatePlan` 接入点 | 成功 |
| 19 | `sed -n '1,280p' pkg/api/doccreation/references_test.go` | 复读 Doc Adapter 测试前半段 | 成功 |
| 20 | `sed -n '280,520p' pkg/api/doccreation/references_test.go` | 复读 Doc Adapter 测试尾部 | 成功 |
| 21 | `apply_patch` | 修正 Doc writing_paradigm 注释，移除旧 template id 语义表述 | 成功 |
| 22 | `gofmt -w pkg/api/doccreation/references.go agentic/tasks/202606080051-composer-doc-adapter/commands.md` | 误尝试格式化 Go 文件和 Markdown 命令记录 | 失败，Markdown 不是 Go 文件，报 `illegal character U+0023 '#'` |
| 23 | `go test ./pkg/composerctx ./pkg/api/doccreation` | 注释修正后验证共享 Module 与 Doc Adapter | 成功 |
| 24 | `git diff --check` | 注释修正后检查空白格式 | 成功 |
| 25 | `gofmt -w pkg/api/doccreation/references.go pkg/api/doccreation/references_test.go pkg/api/doccreation/service.go pkg/api/doccreation/dto.go` | 正确格式化 Doc Go 文件 | 成功 |
| 26 | `apply_patch` | 新增验证文档并更新交付总结与命令记录 | 成功 |
| 27 | `go test ./pkg/composerctx ./pkg/api/doccreation` | 最终验证共享 Module 与 Doc Adapter | 成功 |
| 28 | `rg -n "mergeReferencesIntoPlanReq|loadCommandSkillPrompt|deref\\(|TestMergeReferencesIntoPlanReq" pkg/api/doccreation/references.go pkg/api/doccreation/references_test.go pkg/api/doccreation/service.go pkg/api/doccreation/dto.go` | 最终确认旧 raw merge、本地 command 查询和旧测试名已清除 | 无匹配，命令返回 1，符合预期 |
| 29 | `git diff --check` | 最终空白格式检查 | 成功 |
| 30 | `git status --short --branch` | 提交前查看工作区状态 | 当前在 `main`，本任务文档与 Doc Adapter 待提交 |
| 31 | `git diff --stat` | 查看提交前变更概要 | 成功 |
| 32 | `git add agentic/tasks/202606080051-composer-doc-adapter pkg/api/doccreation/dto.go pkg/api/doccreation/references.go pkg/api/doccreation/references_test.go pkg/api/doccreation/service.go` | 暂存本任务文档与 Doc Adapter 变更 | 成功 |
| 33 | `git status --short --branch` | 暂存后查看工作区状态 | 成功，暂存范围为本任务文档与 Doc Adapter |
| 34 | `git diff --cached --stat` | 查看暂存变更概要 | 成功 |
| 35 | `git diff --cached --name-only` | 查看暂存文件清单 | 成功，只有本任务文档和 Doc Adapter 文件 |
| 36 | `git diff --cached --check` | 检查暂存内容空白格式 | 成功 |
