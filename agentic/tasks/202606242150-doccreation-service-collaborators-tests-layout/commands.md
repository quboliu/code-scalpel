# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '520,610p' pkg/api/doccreation/service_test.go` | 查看 comment 权限测试片段 | 成功 |
| 2 | `sed -n '1410,1518p' pkg/api/doccreation/service_test.go` | 查看 collaborator 权限测试片段 | 成功 |
| 3 | `rg -n "Collaborator|CommentThreadsRespect|GetCommentThreads|AddCollaborator|RemoveCollaborator" pkg/api/doccreation/service_test.go pkg/api/doccreation/*test.go pkg/api/doccreation/*.go` | 查看 collaborator / comment 测试与 implementation 位置 | 成功 |
| 4 | `date +%Y%m%d%H%M` | 生成本次 task-id 时间前缀 | 成功，`202606242150` |
| 5 | `mkdir -p agentic/tasks/202606242150-doccreation-service-collaborators-tests-layout` | 创建本次任务目录 | 成功 |
| 6 | `apply_patch` | 创建需求、现状、方案与命令记录文档 | 成功 |
| 7 | `apply_patch` | 新增 `service_collaborators_test.go`，从 `service_test.go` 移出 3 个 collaborator/comment 权限测试 | 成功 |
| 8 | `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_collaborators_test.go` | 格式化 Go 测试文件 | 成功 |
| 9 | `rg -n "CommentThreadsRespect|CollaboratorReadAndEditRoles|CollaboratorManagementOwnerOnly" pkg/api/doccreation/*test.go` | 检查 collaborator/comment 权限测试位置 | 成功；均在 `service_collaborators_test.go` |
| 10 | `wc -l pkg/api/doccreation/service_test.go pkg/api/doccreation/service_collaborators_test.go pkg/api/doccreation/service_sources_test.go pkg/api/doccreation/service_dlp_test.go pkg/api/doccreation/service_web_test.go` | 查看拆分后测试文件行数 | 成功；`service_test.go` 1804 行，`service_collaborators_test.go` 132 行 |
| 11 | `git diff -- pkg/api/doccreation/service_test.go pkg/api/doccreation/service_collaborators_test.go` | 查看代码差异 | 成功；未跟踪新文件未包含在 diff 输出 |
| 12 | `go test -count=1 ./pkg/api/doccreation` | 运行 doccreation 包测试 | 成功 |
| 13 | `sed -n '1,170p' pkg/api/doccreation/service_collaborators_test.go` | 检查新增 collaborator 测试文件内容 | 成功 |
| 14 | `git status --short` | 查看工作区变更 | 成功 |
| 15 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行 API 与 agent 相关回归测试 | 成功 |
| 16 | `go build ./cmd/server` | 构建 server 入口 | 成功 |
| 17 | `rm -f server` | 删除构建产物 | 成功 |
| 18 | `git diff --check` | 检查 diff 空白问题 | 成功 |
| 19 | `git diff --stat` | 查看已跟踪文件变更统计 | 成功；未跟踪新文件未包含在统计中 |
| 20 | `git status --short` | 查看待提交文件 | 成功 |
| 21 | `git add agentic/tasks/202606242150-doccreation-service-collaborators-tests-layout pkg/api/doccreation/service_test.go pkg/api/doccreation/service_collaborators_test.go && git status --short && git diff --cached --stat && git diff --cached --check` | 暂存本次任务文档与代码改动，并检查暂存状态、统计和空白问题 | 成功 |
