# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "func \\(h \\*Handler\\) (DistillParadigm|ParadigmTurn|ListParadigms|GetParadigm|ListParadigmDocuments|CreateParadigm|CreateParadigmVersion|SetParadigmDefaultVersion|PublishParadigm|UnpublishParadigm|ArchiveParadigm)" pkg/api/doccreation/handler.go` | 定位 Paradigm handler | 通过 |
| 2 | `sed -n '120,420p' pkg/api/doccreation/handler.go` | 查看 Paradigm handler 片段 | 通过 |
| 3 | `rg -n "DistillParadigm|ParadigmTurn|ListParadigms|GetParadigm|ListParadigmDocuments|CreateParadigm|CreateParadigmVersion|SetParadigmDefaultVersion|PublishParadigm|UnpublishParadigm|ArchiveParadigm" pkg/api/doccreation` | 查看 Paradigm 相关实现与测试引用 | 通过 |
| 4 | `git status --short --branch` | 确认工作区状态 | 通过，工作区干净 |
| 5 | `sed -n '1,260p' docs/adr/0011-document-template-as-writing-paradigm.md` | 读取写作范式 ADR | 通过 |
| 6 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 通过，输出 `202606242018` |
| 7 | `mkdir -p agentic/tasks/202606242018-doccreation-handler-paradigms-layout` | 创建任务文档目录 | 通过 |
| 8 | `apply_patch` | 创建 01/02/03 与 commands.md | 通过 |
| 9 | `apply_patch` | 新增 `handler_paradigms.go` 并从 `handler.go` 删除 Paradigm handler | 通过 |
| 10 | `gofmt -w pkg/api/doccreation/handler.go pkg/api/doccreation/handler_paradigms.go` | 格式化 Go 文件 | 通过 |
| 11 | `git status --short --branch` | 查看改动状态 | 通过 |
| 12 | `rg -n "func \\(h \\*Handler\\) (DistillParadigm|ParadigmTurn|ListParadigms|GetParadigm|ListParadigmDocuments|CreateParadigm|CreateParadigmVersion|SetParadigmDefaultVersion|PublishParadigm|UnpublishParadigm|ArchiveParadigm)" pkg/api/doccreation/handler.go pkg/api/doccreation/handler_paradigms.go` | 确认 Paradigm handler 已迁移到新文件 | 通过 |
| 13 | `wc -l pkg/api/doccreation/handler.go pkg/api/doccreation/handler_paradigms.go pkg/api/doccreation/handler_collaborators.go pkg/api/doccreation/service.go` | 查看 handler 文件行数 | 通过，`handler.go` 为 223 行 |
| 14 | `sed -n '1,260p' pkg/api/doccreation/handler_paradigms.go` | 审阅新文件内容 | 通过 |
| 15 | `sed -n '1,40p' pkg/api/doccreation/handler.go` | 审阅原 handler 文件头与路由注册 | 通过 |
| 16 | `go test -count=1 ./pkg/api/doccreation` | 运行 doccreation 包测试 | 通过 |
| 17 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行相关 API 与 agent 测试 | 通过 |
| 18 | `go build ./cmd/server` | 构建 server | 通过 |
| 19 | `git status --short --branch` | 查看构建后状态 | 通过 |
| 20 | `git ls-files --error-unmatch server` | 判断 `server` 是否为已跟踪文件 | 失败，`server` 非已跟踪文件；符合预期 |
| 21 | `test -f server` | 确认构建产物是否存在 | 通过，文件存在 |
| 22 | `rm server` | 删除未追踪构建产物 | 通过 |
| 23 | `git diff --check` | 检查空白错误 | 通过 |
| 24 | `git diff --stat` | 查看已跟踪文件 diff 概览 | 通过 |
| 25 | `git diff -- pkg/api/doccreation/handler.go pkg/api/doccreation/handler_paradigms.go` | 审阅 handler 代码 diff | 通过 |
| 26 | `git status --short --branch` | 查看当前改动状态 | 通过 |
| 27 | `apply_patch` | 创建 04/05 并补充 commands.md | 通过 |
| 28 | `git diff --check` | 最终空白检查 | 通过 |
| 29 | `git status --short --branch` | 最终 staging 前状态检查 | 通过 |
| 30 | `git diff --stat` | 查看已跟踪文件 diff 概览 | 通过 |
| 31 | `git add pkg/api/doccreation/handler.go pkg/api/doccreation/handler_paradigms.go agentic/tasks/202606242018-doccreation-handler-paradigms-layout` | 暂存本任务改动 | 通过 |
| 32 | `git diff --cached --stat` | 查看暂存区 diff 概览 | 通过 |
| 33 | `git status --short --branch` | 查看暂存后状态 | 通过 |
| 34 | `apply_patch` | 补充最终 staging 命令记录 | 通过 |
