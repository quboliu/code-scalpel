# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606080044` |
| 2 | `sed -n '1,340p' pkg/api/drawchat/references.go` | 阅读 Draw 当前引用解析与 command prompt Implementation | 成功 |
| 3 | `sed -n '1,260p' pkg/api/drawchat/references_test.go` | 阅读 Draw 当前 resolver 测试 | 成功 |
| 4 | `sed -n '1,130p' pkg/api/drawchat/dto.go && sed -n '60,115p' pkg/api/drawchat/service_unified.go` | 阅读 Draw DTO 和 unified path 调用位置 | 成功 |
| 5 | `mkdir -p agentic/tasks/202606080044-composer-draw-adapter` | 创建本任务目录 | 成功 |
| 6 | `apply_patch` | 写入 01/02/03 与命令记录 | 成功 |
| 7 | `apply_patch` | 将 Draw `resolveReferences` 接入 `pkg/composerctx`，保留 Adapter 渲染和 inspector event | 成功 |
| 8 | `rg -n "func newMockedDB|newMockedDB\\(" pkg/api/drawchat -g'*_test.go'` | 查看 Draw sqlmock helper 使用范围 | 成功 |
| 9 | `sed -n '1,80p' pkg/api/drawchat/engine_skill_test.go` | 阅读 Draw engine skill 测试 helper，确认本切片不影响 | 成功 |
| 10 | `rg -n "Service struct|type Service" pkg/api/drawchat -g'*.go'` | 定位 Draw Service 定义 | 成功 |
| 11 | `apply_patch` | 重写 Draw references 测试为 SQLite/GORM Adapter 行为测试 | 成功 |
| 12 | `gofmt -w pkg/api/drawchat/references.go pkg/api/drawchat/references_test.go` | 格式化 Draw Adapter 代码和测试 | 成功 |
| 13 | `go test ./pkg/composerctx ./pkg/api/drawchat` | 验证共享 Module 与 Draw Adapter | 成功 |
| 14 | `rg -n "resolveOneReference|lookupOwnedProjectName|lookupOwnedDiagramSet|lookupOwnedDocument|lookupWritingParadigmBody|lookupDiagramParadigmBody|defaultDocTemplateBody|defaultDiagramTemplateBody|clipByBudget|TestClipByBudget|sqlmock" pkg/api/drawchat/references.go pkg/api/drawchat/references_test.go` | 确认旧 Draw `@` resolver 私有函数和浅测试已移除 | 无匹配，命令返回 1，符合预期 |
| 15 | `git diff --check` | 检查空白格式问题 | 成功 |
| 16 | `git status --short --branch` | 查看当前待提交文件 | 当前在 `main`，Draw Adapter 与本任务文档待提交 |
| 17 | `git diff --stat` | 查看变更概要 | 成功 |
| 18 | `sed -n '1,260p' pkg/api/drawchat/references.go` | 复读 Draw Adapter Implementation 前半段 | 成功 |
| 19 | `sed -n '260,520p' pkg/api/drawchat/references.go` | 复读 Draw references 文件尾部 | 成功 |
| 20 | `sed -n '1,320p' pkg/api/drawchat/references_test.go` | 复读 Draw Adapter 测试 | 成功 |
| 21 | `apply_patch` | 新增验证文档并更新交付总结与命令记录 | 成功 |
| 22 | `go test ./pkg/composerctx ./pkg/api/drawchat` | 最终验证共享 Module 与 Draw Adapter | 成功 |
| 23 | `git diff --check` | 最终空白格式检查 | 成功 |
| 24 | `git status --short --branch` | 提交前查看工作区状态 | 当前在 `main`，本任务文档与 Draw Adapter 待提交 |
| 25 | `git diff --stat` | 查看提交前变更概要 | 成功 |
| 26 | `git add agentic/tasks/202606080044-composer-draw-adapter pkg/api/drawchat/references.go pkg/api/drawchat/references_test.go` | 暂存本任务文档与 Draw Adapter 变更 | 成功 |
| 27 | `git status --short --branch` | 暂存后查看工作区状态 | 成功，暂存范围为本任务文档与 Draw Adapter |
| 28 | `git diff --cached --stat` | 查看暂存变更概要 | 成功 |
| 29 | `git diff --cached --name-only` | 查看暂存文件清单 | 成功，只有本任务文档和 Draw references 文件 |
| 30 | `git diff --cached --check` | 检查暂存内容空白格式 | 成功 |
