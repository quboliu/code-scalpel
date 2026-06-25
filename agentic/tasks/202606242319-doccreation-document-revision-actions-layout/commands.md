# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构重构 skill 规则 | 成功 |
| 2 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module / Interface / Seam 等术语约束 | 成功 |
| 3 | `git status --short --branch` | 核对当前分支和工作区状态 | 成功，`main` 与 `origin/main` 对齐 |
| 4 | `find pkg/api/doccreation -maxdepth 1 -type f -name '*.go' -printf '%f\n' \| sort` | 查看 doccreation 当前 Go 文件布局 | 成功 |
| 5 | `rg -n "^func \|^func \\(s \\*Service\\)" pkg/api/doccreation/documents.go pkg/api/doccreation/documents_*.go` | 查看 Document 相关函数分布 | 成功 |
| 6 | `sed -n '1,520p' pkg/api/doccreation/documents.go` | 查看 `documents.go` 当前 implementation | 成功 |
| 7 | `rg -n "Document|文档|DocCreation|documents|space|revision|export|DeleteDocument|CreateDocument|ListDocuments|UpdateDocument|Publish" CONTEXT.md docs/adr pkg/api/doccreation/service_*_test.go pkg/api/doccreation/handler_documents.go -S` | 查找领域语境和相关调用 / 测试 | 成功，输出较长被截断但包含相关上下文 |
| 8 | `wc -l pkg/api/doccreation/documents.go pkg/api/doccreation/documents_*.go pkg/api/doccreation/service_*_test.go \| sort -n \| tail -20` | 查看文件行数热点 | 成功 |
| 9 | `rg -n "RestoreDraftToRevision|ForkDraftFromRevision|RestoreDraft|ForkDraft|revision" pkg/api/doccreation/*test.go pkg/api/doccreation/handler_documents.go` | 查找 recover / fork 调用和测试覆盖 | 成功 |
| 10 | `sed -n '1,260p' pkg/api/doccreation/handler_documents.go` | 查看 handler 调用链 | 成功 |
| 11 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606242319` |
| 12 | `sed -n '1,120p' CONTEXT.md && sed -n '1,130p' docs/adr/0008-doc-workbench-obsidian-cursor.md && sed -n '1,130p' docs/adr/0013-unified-asset-ownership-visibility-fork.md` | 读取 Document / Revision / asset fork 相关领域语境 | 成功 |
| 13 | `apply_patch` | 创建本任务需求、现状、方案和命令记录 | 成功 |
| 14 | `apply_patch` | 新增 `documents_revision_actions.go` 并从 `documents.go` 移出 recover / fork implementation | 成功 |
| 15 | `gofmt -w pkg/api/doccreation/documents.go pkg/api/doccreation/documents_revision_actions.go` | 格式化 Go 文件 | 成功 |
| 16 | `rg -n "RestoreDraftToRevision|ForkDraftFromRevision" pkg/api/doccreation/documents*.go pkg/api/doccreation/handler_documents.go` | 检查 method 定义与 handler 调用位置 | 成功 |
| 17 | `wc -l pkg/api/doccreation/documents.go pkg/api/doccreation/documents_revision_actions.go pkg/api/doccreation/documents_revisions.go pkg/api/doccreation/documents_finders.go pkg/api/doccreation/documents_space_export.go` | 查看拆分后的行数 | 成功，`documents.go` 292 行，新文件 138 行 |
| 18 | `git diff -- pkg/api/doccreation/documents.go pkg/api/doccreation/documents_revision_actions.go` | 查看代码差异 | 成功 |
| 19 | `go test -count=1 ./pkg/api/doccreation` | 运行 doccreation 包测试 | 成功 |
| 20 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行 API / agent 回归测试 | 成功 |
| 21 | `go build ./cmd/server` | 构建 server | 成功 |
| 22 | `rm -f server && git diff --check` | 清理构建产物并检查空白问题 | 成功 |
| 23 | `git diff --stat` | 查看已跟踪文件差异统计 | 成功 |
| 24 | `git status --short` | 查看待提交文件 | 成功 |
| 25 | `apply_patch` | 补齐验证、交付文档与命令记录 | 成功 |
| 26 | `git add pkg/api/doccreation/documents.go pkg/api/doccreation/documents_revision_actions.go agentic/tasks/202606242319-doccreation-document-revision-actions-layout` | stage 本切片文件 | 成功 |
| 27 | `git diff --cached --stat` | 查看 staged 差异统计 | 成功 |
| 28 | `git diff --cached --name-status` | 查看 staged 文件清单 | 成功 |
| 29 | `git diff --cached --check` | 检查 staged 空白问题 | 成功 |
| 30 | `git status --short --branch` | 查看 staged 工作区状态 | 成功 |
