# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 核对当前分支和工作区状态 | 成功，`main` 与 `origin/main` 对齐 |
| 2 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606242242` |
| 3 | `rg -n "^func Test" pkg/api/doccreation/service_test.go` | 查看综合服务测试剩余函数 | 成功 |
| 4 | `rg -n "sourceProjectIDsFromPatch|diagramSetIDsFromPlanJSON|sourceEvidenceRefs|generationEvidenceRefs|ensureCitationFootnotesInMarkdown|citation|evidence" pkg/api/doccreation -g'*.go'` | 查找 evidence/provenance implementation 与测试位置 | 成功 |
| 5 | `sed -n '180,340p' pkg/api/doccreation/service_test.go && sed -n '1,260p' pkg/api/doccreation/evidence.go` | 查看 evidence 测试片段与 implementation | 成功 |
| 6 | `apply_patch` | 创建本任务需求、现状、方案和命令记录 | 成功 |
| 7 | `sed -n '100,225p' pkg/api/doccreation/service_test.go` | 读取待迁移 evidence 测试块 | 成功 |
| 8 | `sed -n '310,345p' pkg/api/doccreation/service_test.go` | 读取 proposal namespace chain 测试块 | 成功 |
| 9 | `rg -n "reflect\\.|json\\.|strings\\.|models\\.|uuid\\." pkg/api/doccreation/service_test.go` | 判断迁移后 `service_test.go` import 是否仍被使用 | 成功 |
| 10 | `apply_patch` | 新增 `service_evidence_test.go` 并从 `service_test.go` 移动 6 个测试 | 成功 |
| 11 | `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_evidence_test.go` | 格式化 Go 测试文件 | 成功 |
| 12 | `rg -n "TestSourceProjectIDsFromPatch|TestDiagramSetIDsFromPlanJSON|TestSourceEvidenceRefs|TestGenerationEvidenceRefsIncludesTemplates|TestEnsureCitationFootnotesInMarkdown|TestProposalNamespaceChainIncludesDrawWhenDiagramRefsExist" pkg/api/doccreation/*test.go` | 验证目标测试的新位置 | 成功，均位于 `service_evidence_test.go` |
| 13 | `wc -l pkg/api/doccreation/service_test.go pkg/api/doccreation/service_evidence_test.go pkg/api/doccreation/service_*_test.go \| sort -n` | 检查服务测试文件行数 | 成功，`service_test.go` 为 636 行，`service_evidence_test.go` 为 120 行 |
| 14 | `git diff -- pkg/api/doccreation/service_test.go pkg/api/doccreation/service_evidence_test.go` | 查看测试迁移 diff | 成功 |
| 15 | `go test -count=1 ./pkg/api/doccreation` | 运行 doccreation 单包测试 | 通过 |
| 16 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行 API / agent 回归测试 | 通过 |
| 17 | `go build ./cmd/server` | 构建 server | 通过 |
| 18 | `rm -f server` | 删除本地构建产物 | 成功 |
| 19 | `git diff --check` | 检查 diff 空白问题 | 通过 |
| 20 | `git status --short` | 查看待提交文件 | 成功 |
| 21 | `git diff --stat -- pkg/api/doccreation/service_test.go pkg/api/doccreation/service_evidence_test.go agentic/tasks/202606242242-doccreation-service-evidence-tests-layout` | 查看本切片 diff 统计 | 成功，未跟踪新文件未包含在统计中 |
| 22 | `apply_patch` | 补充验证、交付文档和命令记录 | 成功 |
| 23 | `git diff --check` | 文档补齐后再次检查 diff 空白问题 | 通过 |
| 24 | `git add agentic/tasks/202606242242-doccreation-service-evidence-tests-layout pkg/api/doccreation/service_test.go pkg/api/doccreation/service_evidence_test.go && git status --short && git diff --cached --stat && git diff --cached --check` | 暂存本次任务文档与测试文件，并检查暂存状态、统计和空白问题 | 成功 |
