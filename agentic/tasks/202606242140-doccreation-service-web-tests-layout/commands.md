# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 核对 DLP 测试切片推送后的工作区状态 | 成功，`main...origin/main` |
| 2 | `git log --oneline -6` | 查看最近提交 | 成功 |
| 3 | `wc -l pkg/api/doccreation/service_test.go pkg/api/doccreation/service_dlp_test.go pkg/api/doccreation/*web*test.go 2>/dev/null` | 查看服务测试行数和是否已有 web 测试文件 | 失败；当前无 `*web*test.go` 匹配，命令仍输出已有文件行数 |
| 4 | `rg -n "^func TestRunPlanWebSearch|^func TestDiscoverPlanProjects|^func TestValidatePublicHTTPURL" pkg/api/doccreation/service_test.go` | 定位 web 相关测试 | 成功 |
| 5 | `sed -n '530,718p' pkg/api/doccreation/service_test.go` | 查看 web 相关测试完整片段 | 成功 |
| 6 | `rg -n "errors\\.|strings\\.|context\\.|fakeWebSearchAdapter|fakeWebSnapshotFetcher|WebSearchPlanRequest|DiscoverProjectsRequest|validatePublicHTTPURL" pkg/api/doccreation/service_test.go` | 查看 web 测试依赖与 import 使用情况 | 成功 |
| 7 | `rg -n "fakeWebSearchAdapter|fakeWebSnapshotFetcher" pkg/api/doccreation/*test.go` | 确认 fake web adapter 使用位置 | 成功 |
| 8 | `date +%Y%m%d%H%M` | 生成本次 task-id 时间前缀 | 成功，`202606242140` |
| 9 | `mkdir -p agentic/tasks/202606242140-doccreation-service-web-tests-layout` | 创建本次任务目录 | 成功 |
| 10 | `apply_patch` | 创建需求、现状、方案与命令记录文档 | 成功 |
| 11 | `apply_patch` | 新增 `service_web_test.go`，从 `service_test.go` 移出四个 web 相关测试 | 成功 |
| 12 | `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_web_test.go` | 格式化 Go 测试文件 | 成功 |
| 13 | `rg -n "RunPlanWebSearch|DiscoverPlanProjects|validatePublicHTTPURL" pkg/api/doccreation/*test.go` | 检查 web 相关测试位置 | 成功；均在 `service_web_test.go` |
| 14 | `wc -l pkg/api/doccreation/service_test.go pkg/api/doccreation/service_dlp_test.go pkg/api/doccreation/service_web_test.go` | 查看拆分后测试文件行数 | 成功；`service_test.go` 2013 行，`service_web_test.go` 183 行 |
| 15 | `git diff -- pkg/api/doccreation/service_test.go pkg/api/doccreation/service_web_test.go` | 查看代码差异 | 成功；未跟踪新文件未包含在 diff 输出 |
| 16 | `go test -count=1 ./pkg/api/doccreation` | 运行 doccreation 包测试 | 成功 |
| 17 | `sed -n '1,220p' pkg/api/doccreation/service_web_test.go` | 检查新增 web 测试文件内容 | 成功 |
| 18 | `git status --short` | 查看工作区变更 | 成功 |
| 19 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行 API 与 agent 相关回归测试 | 成功 |
| 20 | `go build ./cmd/server` | 构建 server 入口 | 成功 |
| 21 | `rm -f server` | 删除构建产物 | 成功 |
| 22 | `git diff --check` | 检查 diff 空白问题 | 成功 |
| 23 | `git diff --stat` | 查看已跟踪文件变更统计 | 成功；未跟踪新文件未包含在统计中 |
| 24 | `git status --short` | 查看待提交文件 | 成功 |
| 25 | `git add agentic/tasks/202606242140-doccreation-service-web-tests-layout pkg/api/doccreation/service_test.go pkg/api/doccreation/service_web_test.go && git status --short && git diff --cached --stat && git diff --cached --check` | 暂存本次任务文档与代码改动，并检查暂存状态、统计和空白问题 | 成功 |
