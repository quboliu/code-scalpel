# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构重构 skill 规则 | 成功 |
| 2 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module / Interface / Seam 等术语约束 | 成功 |
| 3 | `git status --short --branch` | 核对当前分支和工作区状态 | 成功，`main` 与 `origin/main` 对齐 |
| 4 | `sed -n '1,360p' pkg/api/doccreation/documents.go` | 查看 `documents.go` 剩余职责 | 成功 |
| 5 | `rg -n "createDocumentInTx|EnsureCreationDraftsCollection|ensureCreationDraftsCollection|CreationDraftsCollectionSlug" . -S` | 查看 creation collection 与 create helper 调用面 | 成功 |
| 6 | `rg -n "Document|Revision|草稿|CreationDrafts|createDocument|CreateDocument|文档创作" CONTEXT.md docs/adr/0008-doc-workbench-obsidian-cursor.md docs/adr/0012-document-ai-summary.md docs/adr/0013-unified-asset-ownership-visibility-fork.md -S` | 查找 Document / Bucket / Draft 领域语境 | 成功 |
| 7 | `wc -l pkg/api/doccreation/*.go \| sort -n \| tail -20` | 查看 doccreation 当前行数热点 | 成功 |
| 8 | `git log --oneline --decorate -6` | 查看最近重构提交 | 成功 |
| 9 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606242324` |
| 10 | `rg -n "CreationDraftsCollectionSlug|EnsureCreationDraftsCollection|ensureCreationDraftsCollection" pkg/api/doccreation internal/models pkg/api/doccollection agentic/tasks/_archive/2026-05/202605301006-workbench-doc-stage1-mvp-hardening -S` | 复核历史兼容常量和 protected collection 规则 | 成功 |
| 11 | `sed -n '140,190p' CONTEXT.md && sed -n '318,326p' CONTEXT.md && sed -n '1,80p' internal/models/system_collections.go` | 读取 Bucket 与 Draft 历史别名语境 | 成功 |
| 12 | `sed -n '1,100p' pkg/api/doccollection/service.go && sed -n '220,255p' pkg/api/doccollection/service.go` | 查看 doccollection protected collection 规则 | 成功 |
| 13 | `apply_patch` | 创建本任务需求、现状、方案和命令记录 | 成功 |
| 14 | `apply_patch` | 新增 `documents_bucket_collection.go` 并从 `documents.go` 移出 Bucket collection implementation | 成功 |
| 15 | `gofmt -w pkg/api/doccreation/documents.go pkg/api/doccreation/documents_bucket_collection.go` | 格式化 Go 文件 | 成功 |
| 16 | `rg -n "CreationDraftsCollectionSlug|EnsureCreationDraftsCollection|ensureCreationDraftsCollection" pkg/api/doccreation/*.go pkg/api/doccollection/service.go internal/models/system_collections.go` | 检查常量、helper 与调用点位置 | 成功 |
| 17 | `wc -l pkg/api/doccreation/documents.go pkg/api/doccreation/documents_bucket_collection.go pkg/api/doccreation/documents_revision_actions.go pkg/api/doccreation/documents_revisions.go pkg/api/doccreation/documents_finders.go pkg/api/doccreation/documents_space_export.go` | 查看拆分后的行数 | 成功，`documents.go` 248 行，新文件 53 行 |
| 18 | `git diff -- pkg/api/doccreation/documents.go pkg/api/doccreation/documents_bucket_collection.go` | 查看代码差异 | 成功 |
| 19 | `go test -count=1 ./pkg/api/doccreation` | 运行 doccreation 包测试 | 成功 |
| 20 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行 API / agent 回归测试 | 成功 |
| 21 | `go build ./cmd/server` | 构建 server | 成功 |
| 22 | `rm -f server && git diff --check` | 清理构建产物并检查空白问题 | 成功 |
| 23 | `git diff --stat` | 查看已跟踪文件差异统计 | 成功 |
| 24 | `git status --short` | 查看待提交文件 | 成功 |
| 25 | `apply_patch` | 补齐验证、交付文档与命令记录 | 成功 |
| 26 | `git add pkg/api/doccreation/documents.go pkg/api/doccreation/documents_bucket_collection.go agentic/tasks/202606242324-doccreation-bucket-collection-layout` | stage 本切片文件 | 成功 |
| 27 | `git diff --cached --stat` | 查看 staged 差异统计 | 成功 |
| 28 | `git diff --cached --name-status` | 查看 staged 文件清单 | 成功 |
| 29 | `git diff --cached --check` | 检查 staged 空白问题 | 成功 |
| 30 | `git status --short --branch` | 查看 staged 工作区状态 | 成功 |
