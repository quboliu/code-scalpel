# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成本次 task-id 时间前缀 | 成功，`202606242208` |
| 2 | `sed -n '1120,1195p' pkg/api/doccreation/service_test.go` | 查看 diagram asset 测试片段 | 成功 |
| 3 | `rg -n "fakeDiagramAssetPublisher|SaveProposalDiagramAsset|ToDiagramSetTags|DiagramAsset|diagram asset|DiagramSet" pkg/api/doccreation CONTEXT.md docs/adr -S` | 查看 diagram asset 测试、implementation 与领域语义位置 | 成功 |
| 4 | `sed -n '1,90p' pkg/api/doccreation/service_test.go` | 查看 fake adapter 位置 | 成功 |
| 5 | `rg -n "fakeDiagramAssetPublisher" pkg/api/doccreation` | 确认 fake adapter 只服务本测试簇 | 成功 |
| 6 | `sed -n '70,120p' pkg/api/doccreation/service_test.go` | 查看 fake adapter 方法实现 | 成功 |
| 7 | `mkdir -p agentic/tasks/202606242208-doccreation-service-diagram-assets-tests-layout` | 创建本次任务目录 | 成功 |
| 8 | `apply_patch` | 创建需求、现状、方案与命令记录文档 | 成功 |
| 9 | `apply_patch` | 新增 `service_diagram_assets_test.go`，从 `service_test.go` 移出 `fakeDiagramAssetPublisher` 与 3 个 diagram asset 测试 | 成功 |
| 10 | `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_diagram_assets_test.go` | 格式化 Go 测试文件 | 成功 |
| 11 | `rg -n "fakeDiagramAssetPublisher|SaveProposalDiagramAsset|ToDiagramSetTagsPreserves" pkg/api/doccreation/*test.go` | 检查 diagram asset 测试与 fake adapter 位置 | 成功；均在 `service_diagram_assets_test.go` |
| 12 | `wc -l pkg/api/doccreation/service_test.go pkg/api/doccreation/service_diagram_assets_test.go pkg/api/doccreation/service_*_test.go` | 查看拆分后测试文件行数 | 成功；`service_test.go` 1498 行，`service_diagram_assets_test.go` 121 行 |
| 13 | `go test -count=1 ./pkg/api/doccreation` | 运行 doccreation 包测试 | 成功 |
| 14 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行 API 与 agent 相关回归测试 | 成功 |
| 15 | `go build ./cmd/server` | 构建 server 入口 | 成功 |
| 16 | `rm -f server` | 删除构建产物 | 成功 |
| 17 | `git diff --check` | 检查 diff 空白问题 | 成功 |
| 18 | `git status --short` | 查看待提交文件 | 成功 |
| 19 | `git diff -- pkg/api/doccreation/service_test.go pkg/api/doccreation/service_diagram_assets_test.go` | 查看测试文件差异 | 成功；`service_test.go` 只删除本测试簇与 fake adapter |
| 20 | `apply_patch` | 补齐验证记录、交付总结并更新命令记录 | 成功 |
| 21 | `git add agentic/tasks/202606242208-doccreation-service-diagram-assets-tests-layout pkg/api/doccreation/service_test.go pkg/api/doccreation/service_diagram_assets_test.go && git status --short && git diff --cached --stat && git diff --cached --check` | 暂存本次任务文档与代码改动，并检查暂存状态、统计和空白问题 | 成功 |
