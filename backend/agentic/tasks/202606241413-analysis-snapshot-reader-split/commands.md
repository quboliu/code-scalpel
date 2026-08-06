# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | 读取 `improve-codebase-architecture/SKILL.md` 与 `LANGUAGE.md` | 按架构重构 skill 建立工作语言和流程 | 成功 |
| 2 | `git status --short --branch` | 确认分支和工作区状态 | `main...origin/main`，初始工作区干净 |
| 3 | `git log -6 --oneline --decorate` | 确认最近提交和远端同步点 | HEAD 为 `6a273d75`，已在 `origin/main` |
| 4 | `rg -n "AnalysisReader\|NewAnalysisAdapter\|AnalysisAdapter\|AnalysisFake\|ListSnapshots\|GetSnapshotDiff\|resolveProject\\(" pkg/api/graph pkg/graph/query pkg/graph/readmodel --glob '*.go'` | 搜索旧 analysis reader 和 snapshot 剩余引用 | 成功，引用集中在 snapshot endpoint、service/readmodel wiring 和旧 fake/adapter |
| 5 | `rg -n "type SnapshotDiff\|type Snapshot" pkg/graph/neo4j --glob '*.go'` | 查看 snapshot DTO 位置 | 成功，位于 `pkg/graph/neo4j/snapshot.go` |
| 6 | 多个 `sed -n` 文件读取 | 审计旧接口、handler、service、readmodel 和测试 helper | 成功 |
| 7 | `date +%Y%m%d%H%M` | 生成任务 ID 时间前缀 | 输出 `202606241413` |
| 8 | `mkdir -p agentic/tasks/202606241413-analysis-snapshot-reader-split` | 创建任务目录 | 成功 |
| 9 | `apply_patch` | 创建 01/02/03 和 commands 文档 | 成功 |
| 10 | `apply_patch` | 新增 `SnapshotReader`、Neo4j adapter、memstore fake 和测试 | 成功 |
| 11 | `apply_patch` | 调整 service/readmodel/handler/API 测试并删除旧 analysis 兼容文件 | 成功 |
| 12 | `gofmt -w ...` | 格式化变更的 Go 文件 | 成功 |
| 13 | `rg -n "AnalysisReader\|AnalysisAdapter\|AnalysisFake\|NewAnalysisAdapter\|analysisReader\|resolveProject\\(" pkg/api/graph pkg/graph/query pkg/graph/readmodel --glob '*.go'` | 确认旧 analysis reader 引用退场 | 无匹配，`rg` 返回 1，符合预期 |
| 14 | `rg -n "SnapshotReader\\(\\)\|snapshotReader\|resolveSnapshotProject\|NewSnapshotAdapter\|SnapshotFake\|SnapshotDiff\\(" pkg/api/graph pkg/graph/query pkg/graph/readmodel --glob '*.go'` | 确认新 snapshot seam 注入链 | 成功，覆盖 service、readmodel、handler、fake 和 adapter |
| 15 | `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/agent/tools` | 运行本切片相关包测试 | 通过 |
| 16 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行更宽 API 与 agent 回归测试 | 通过 |
| 17 | `go build ./cmd/server` | 验证 server 构建 | 通过 |
| 18 | `git diff --check` | 检查 diff 空白问题 | 通过 |
| 19 | `git status --short` | 确认工作区变更范围 | 仅本切片代码和任务文档 |
| 20 | `git diff --check` | 文档补齐后再次检查 diff 空白问题 | 通过 |
| 21 | `git add ... && git add -u ...` | 暂存本切片新增、修改和删除文件 | 成功 |
| 22 | `git diff --cached --name-only` | 检查 staged 文件清单 | 仅本切片任务文档、snapshot seam、API/readmodel 改动和旧 analysis 兼容文件删除 |
| 23 | `git diff --cached --stat` | 检查 staged 变更规模 | 20 个文件，553 行新增，128 行删除 |
| 24 | `git diff --cached --check` | 检查 staged diff 空白问题 | 通过 |
| 25 | `git commit -m "refactor(graph): 拆出 analysis snapshot readmodel seam" -m "task: 202606241413-analysis-snapshot-reader-split"` | 提交本切片 | 成功 |
| 26 | `git push` | 推送到远端当前分支 | 成功 |
