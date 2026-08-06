# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成本次 task-id 时间前缀 | 成功，`202606242203` |
| 2 | `git status --short --branch` | 核对当前分支与工作区状态 | 成功；`main...origin/main`，工作区干净 |
| 3 | `sed -n '980,1090p' pkg/api/doccreation/service_test.go` | 查看 Export to Space 测试片段 | 成功 |
| 4 | `rg -n "PublishDraftToSpace|Export to Space|PublishGeneratedMarkdown|SpacePublisher|publish" pkg/api/doccreation internal docs/adr CONTEXT.md -S` | 查看 Export to Space 领域语义与 implementation 位置 | 成功；输出较长，被终端截断，但关键位置已显示 |
| 5 | `sed -n '170,190p' CONTEXT.md && sed -n '315,326p' CONTEXT.md && sed -n '1,70p' docs/adr/0010-studio-user-creation-home.md` | 核对 Publish 与 Export to Space 语义区分 | 成功 |
| 6 | `rg -n "context\\." pkg/api/doccreation/service_test.go` | 检查移动后 `context` import 使用情况 | 成功 |
| 7 | `rg -n "errors\\." pkg/api/doccreation/service_test.go` | 检查移动后 `errors` import 使用情况 | 成功 |
| 8 | `rg -n "fakeSpacePublisher" pkg/api/doccreation` | 确认 fake adapter 只服务本测试簇 | 成功 |
| 9 | `mkdir -p agentic/tasks/202606242203-doccreation-service-space-export-tests-layout` | 创建本次任务目录 | 成功 |
| 10 | `apply_patch` | 创建需求、现状、方案与命令记录文档 | 成功 |
| 11 | `apply_patch` | 新增 `service_space_export_test.go`，从 `service_test.go` 移出 `fakeSpacePublisher` 与 2 个 Export to Space 测试 | 成功 |
| 12 | `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_space_export_test.go` | 格式化 Go 测试文件 | 成功 |
| 13 | `rg -n "fakeSpacePublisher|PublishDraftToSpaceUsesRevisionProvenance|PublishDraftToSpaceRequiresPublisher" pkg/api/doccreation/*test.go` | 检查 Export to Space 测试与 fake adapter 位置 | 成功；均在 `service_space_export_test.go` |
| 14 | `wc -l pkg/api/doccreation/service_test.go pkg/api/doccreation/service_space_export_test.go pkg/api/doccreation/service_*_test.go` | 查看拆分后测试文件行数 | 成功；`service_test.go` 1608 行，`service_space_export_test.go` 120 行 |
| 15 | `go test -count=1 ./pkg/api/doccreation` | 运行 doccreation 包测试 | 成功 |
| 16 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行 API 与 agent 相关回归测试 | 成功 |
| 17 | `go build ./cmd/server` | 构建 server 入口 | 成功 |
| 18 | `rm -f server` | 删除构建产物 | 成功 |
| 19 | `git diff --check` | 检查 diff 空白问题 | 成功 |
| 20 | `git status --short` | 查看待提交文件 | 成功 |
| 21 | `git diff -- pkg/api/doccreation/service_test.go pkg/api/doccreation/service_space_export_test.go` | 查看测试文件差异 | 成功；`service_test.go` 只删除本测试簇与 fake adapter |
| 22 | `apply_patch` | 补齐验证记录、交付总结并更新命令记录 | 成功 |
| 23 | `git add agentic/tasks/202606242203-doccreation-service-space-export-tests-layout pkg/api/doccreation/service_test.go pkg/api/doccreation/service_space_export_test.go && git status --short && git diff --cached --stat && git diff --cached --check` | 暂存本次任务文档与代码改动，并检查暂存状态、统计和空白问题 | 成功 |
