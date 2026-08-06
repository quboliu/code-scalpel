# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 核对当前分支和工作区状态 | 成功，`main` 与 `origin/main` 对齐 |
| 2 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606242246` |
| 3 | `sed -n '100,220p' pkg/api/doccreation/service_test.go` | 查看待迁移 Document Template 测试 | 成功 |
| 4 | `rg -n "CreateTemplateFromDraft|templateRecommendation|planJSONWithTemplateRecommendation|DocumentTemplate|template_recommendation" pkg/api/doccreation/templates.go pkg/api/doccreation/plans.go pkg/api/doccreation/service_test.go CONTEXT.md docs/adr -S` | 查找 Document Template implementation 与领域语境 | 成功 |
| 5 | `rg -n "context\\.|strings\\.|json\\.|models\\.|uuid\\." pkg/api/doccreation/service_test.go` | 判断迁移后 `service_test.go` import 清理范围 | 成功 |
| 6 | `apply_patch` | 创建本任务需求、现状、方案和命令记录 | 成功 |
| 7 | `sed -n '1,20p' pkg/api/doccreation/service_test.go` | 查看 `service_test.go` import block | 成功 |
| 8 | `apply_patch` | 新增 `service_templates_test.go`，从 `service_test.go` 移动 2 个测试并清理 imports | 成功 |
| 9 | `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_templates_test.go` | 格式化 Go 测试文件 | 成功 |
| 10 | `rg -n "TestCreateTemplateFromDraftSanitizesWorkbenchProvenance|TestCreatePlanAddsTemplateRecommendation" pkg/api/doccreation/*test.go` | 验证目标测试的新位置 | 成功，均位于 `service_templates_test.go` |
| 11 | `wc -l pkg/api/doccreation/service_test.go pkg/api/doccreation/service_templates_test.go pkg/api/doccreation/service_*_test.go \| sort -n` | 检查服务测试文件行数 | 成功，`service_test.go` 为 526 行，`service_templates_test.go` 为 120 行 |
| 12 | `git diff -- pkg/api/doccreation/service_test.go pkg/api/doccreation/service_templates_test.go` | 查看测试迁移 diff | 成功 |
| 13 | `sed -n '1,18p' pkg/api/doccreation/service_test.go` | 核对迁移后的 import block | 成功 |
| 14 | `go test -count=1 ./pkg/api/doccreation` | 运行 doccreation 单包测试 | 通过 |
| 15 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行 API / agent 回归测试 | 通过 |
| 16 | `go build ./cmd/server` | 构建 server | 通过 |
| 17 | `rm -f server` | 删除本地构建产物 | 成功 |
| 18 | `git diff --check` | 检查 diff 空白问题 | 通过 |
| 19 | `git status --short` | 查看待提交文件 | 成功 |
| 20 | `git diff --stat -- pkg/api/doccreation/service_test.go pkg/api/doccreation/service_templates_test.go agentic/tasks/202606242246-doccreation-service-template-tests-layout` | 查看本切片 diff 统计 | 成功，未跟踪新文件未包含在统计中 |
| 21 | `apply_patch` | 补充验证、交付文档和命令记录 | 成功 |
| 22 | `git diff --check` | 文档补齐后再次检查 diff 空白问题 | 通过 |
| 23 | `git add agentic/tasks/202606242246-doccreation-service-template-tests-layout pkg/api/doccreation/service_test.go pkg/api/doccreation/service_templates_test.go && git status --short && git diff --cached --stat && git diff --cached --check` | 暂存本次任务文档与测试文件，并检查暂存状态、统计和空白问题 | 成功 |
