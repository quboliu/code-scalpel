# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `cat /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构重构 skill 指令 | 成功 |
| 2 | `cat /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module/Interface/seam/adapter 术语 | 成功 |
| 3 | `git status --short --branch` | 确认工作区与远端同步状态 | `main...origin/main` |
| 4 | `git log -6 --oneline --decorate` | 确认最近提交 | HEAD 为 `9eb837be` |
| 5 | `sed -n '1,220p' CONTEXT.md` | 读取领域词表 | 成功 |
| 6 | `rg -n "readmodel\|Graph\|CodeGraph\|Cards\|Neo4j\|ADR\|snapshot\|seam\|Interface" docs/adr docs/engineering CONTEXT.md --glob '*.md'` | 搜索相关领域和 ADR 线索 | 成功 |
| 7 | `rg -n "\\*neo4j\\.Client\|neo4jclient\|pkg/graph/neo4j\|CodeDisplayReader\|SnapshotReader\|Reader\\(\\) query" pkg/api/graph pkg/graph/query pkg/graph/readmodel pkg/agent pkg/rag --glob '*.go'` | 审计 graph readmodel 剩余 Neo4j client/DTO 泄漏点 | 成功，发现 `Code: client` 直接注入 |
| 8 | `rg -n "CodeDisplay\|CodeGraph\|Cards native\|Graph View Variant\|View Projection\|SnapshotReader\|Snapshot" pkg/api/graph pkg/graph/query pkg/graph/readmodel docs/adr CONTEXT.md --glob '*.go' --glob '*.md'` | 聚焦 CodeDisplay/Graph View Variant 相关引用 | 成功 |
| 9 | `rg -n "type CodeDisplayReader\|func .*BuildCodeGraph\|BuildCodeGraph\|CodeGraph" pkg/api/graph pkg/graph/query pkg/graph/neo4j pkg/graph/readmodel --glob '*.go'` | 定位 CodeDisplay seam、builder 和测试 | 成功 |
| 10 | 多个 `sed -n` 文件读取 | 审计 CodeDisplayReader、fake、readmodel wiring、projection 方法和 ADR 0027 | 成功 |
| 11 | `date +%Y%m%d%H%M` | 生成任务 ID 时间前缀 | 输出 `202606241425` |
| 12 | `mkdir -p agentic/tasks/202606241425-code-display-neo4j-adapter` | 创建任务目录 | 成功 |
| 13 | `apply_patch` | 创建 01/02/03 和 commands 文档 | 成功 |
| 14 | `apply_patch` | 新增 `CodeDisplayAdapter` 并替换 `readmodel.NewNeo4j` 的 direct client 注入 | 成功 |
| 15 | `gofmt -w pkg/graph/query/neo4jstore/code_display_adapter.go pkg/graph/readmodel/model.go` | 格式化 Go 文件 | 成功 |
| 16 | `rg -n "Code:\\s*client\|\\*neo4j\\.Client itself satisfies query\\.CodeDisplayReader" pkg/graph/readmodel pkg/graph/query --glob '*.go'` | 确认 direct client 注入和旧注释消失 | 无匹配，`rg` 返回 1，符合预期 |
| 17 | `rg -n "NewCodeDisplayAdapter\|CodeDisplayAdapter\|Code:\\s*neo4jstore\\.NewCodeDisplayAdapter" pkg/graph/readmodel pkg/graph/query/neo4jstore --glob '*.go'` | 确认新 adapter 和生产 wiring | 成功 |
| 18 | `go test -count=1 ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/api/graph` | 运行相关包测试 | 通过 |
| 19 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行更宽 API 与 agent 回归测试 | 通过 |
| 20 | `go build ./cmd/server` | 验证 server 构建 | 通过 |
| 21 | `git diff --check` | 检查 diff 空白问题 | 通过 |
| 22 | `git status --short` | 确认工作区变更范围 | 仅本切片任务文档、`model.go` 和新增 adapter |
| 23 | `git diff --stat` | 查看已跟踪文件 diff 统计 | 仅显示已跟踪 `model.go`；未跟踪新文件需 staged 后看最终统计 |
| 24 | `git diff --check` | 提交前再次检查 diff 空白问题 | 通过 |
| 25 | `git add agentic/tasks/202606241425-code-display-neo4j-adapter pkg/graph/query/neo4jstore/code_display_adapter.go pkg/graph/readmodel/model.go` | 暂存本切片文件 | 成功 |
| 26 | `git diff --cached --name-only` | 检查 staged 文件清单 | 仅本切片 8 个文件 |
| 27 | `git diff --cached --stat` | 检查 staged 变更规模 | 8 个文件，277 行新增，8 行删除 |
| 28 | `git diff --cached --check` | 检查 staged diff 空白问题 | 通过 |
| 29 | `git commit -m "refactor(graph): 收口 CodeDisplay readmodel adapter" -m "task: 202606241425-code-display-neo4j-adapter"` | 提交本切片 | 成功 |
| 30 | `git push` | 推送到远端当前分支 | 成功 |
