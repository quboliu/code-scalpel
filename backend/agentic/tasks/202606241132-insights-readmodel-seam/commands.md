# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `cat /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `cat /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module/Interface/Seam/Adapter 术语规则 | 成功 |
| 3 | `git status --short --branch` | 确认工作区状态 | 成功，工作区干净 |
| 4 | `git log -8 --oneline --decorate` | 查看最近提交 | 成功 |
| 5 | `rg -n "s\\.neo4jClient\\." pkg/api/graph -g "*.go"` | 扫描剩余 Graph API 直接 Neo4j 调用 | 成功，定位 insight 两处直连 |
| 6 | `sed -n '1,220p' pkg/graph/query/insight.go && sed -n '1,260p' pkg/graph/query/neo4jstore/insight_adapter.go && sed -n '1,260p' pkg/graph/query/memstore/insight_fake.go` | 查看现有 InsightReader/Adapter/Fake | 成功 |
| 7 | `sed -n '520,575p' pkg/api/graph/service.go && sed -n '980,1050p' pkg/api/graph/service.go` | 查看 insight drilldown 和 snapshot fallback 直连点 | 成功 |
| 8 | `rg -n "GetInsightDrilldown\|GetProjectInsights\|InsightSelector\|Drilldown\|GraphInsights\|InsightReader" pkg/graph/neo4j pkg/api/graph pkg/graph/query -g "*.go"` | 搜索 insight DTO、调用和测试 | 成功 |
| 9 | `sed -n '400,460p' pkg/api/graph/handler.go && sed -n '70,112p' pkg/api/graph/handler.go` | 查看 insight handler 错误路径 | 成功 |
| 10 | `sed -n '423,522p' pkg/api/graph/service.go` | 查看 GetProjectInsights、prewarm、cache invalidation 相关路径 | 成功 |
| 11 | `sed -n '682,850p' pkg/graph/neo4j/client.go` | 查看 Neo4j insight DTO 和 reader 语义 | 成功 |
| 12 | `sed -n '1030,1070p' pkg/api/graph/service.go && sed -n '1240,1325p' pkg/api/graph/service.go` | 查看 insight DTO 映射 helper | 成功 |
| 13 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606241132` |
| 14 | `mkdir -p agentic/tasks/202606241132-insights-readmodel-seam` | 创建任务目录 | 成功 |
| 15 | `apply_patch` | 新增 01/02/03 与 commands.md | 成功 |
| 16 | `apply_patch` | 扩展 InsightReader、生产 Adapter、memstore fake、Graph service 注入与调用路径 | 成功 |
| 17 | `rg -n "InsightReader|type .*ReadModel|WithReadModel" pkg -g "*.go"` | 检查 ReadModel Interface 和 fake 影响范围 | 成功 |
| 18 | `apply_patch` | 新增 memstore fake 测试与 Graph service insights seam 测试 | 成功 |
| 19 | `gofmt -w pkg/graph/query/insight.go pkg/graph/query/neo4jstore/insight_adapter.go pkg/graph/query/memstore/insight_fake.go pkg/graph/query/memstore/insight_fake_test.go pkg/api/graph/service.go pkg/api/graph/service_readmodel_test.go pkg/api/graph/insights_readmodel_test.go` | 格式化 Go 文件 | 成功 |
| 20 | `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api` | 运行目标测试 | 失败，`InsightFake` 字段 `ProjectInsights` 与方法 `ProjectInsights(...)` 同名 |
| 21 | `apply_patch` | 将 fake seeded 数据字段改名为 `ProjectInsightSnapshots`，修复字段/方法同名 | 成功 |
| 22 | `gofmt -w pkg/graph/query/insight.go pkg/graph/query/neo4jstore/insight_adapter.go pkg/graph/query/memstore/insight_fake.go pkg/graph/query/memstore/insight_fake_test.go pkg/api/graph/service.go pkg/api/graph/service_readmodel_test.go pkg/api/graph/insights_readmodel_test.go` | 修复后重新格式化 | 成功 |
| 23 | `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api` | 重新运行目标测试 | 成功 |
| 24 | `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel` | 运行扩展包级测试 | 成功 |
| 25 | `go build -o /tmp/code-scalpel-server ./cmd/server` | 构建 server 入口 | 成功 |
| 26 | `git diff --check` | 检查 diff whitespace | 成功 |
| 27 | `go build ./cmd/...` | 构建全部 cmd 入口 | 成功 |
| 28 | `rg -n "s\\.neo4jClient\\.Get(ProjectInsights|InsightDrilldown)|insightReader|ProjectInsights\\(|InsightDrilldown\\(|InsightReader\\(" pkg/api/graph pkg/graph/query pkg/graph/readmodel -g "*.go"` | 静态检查 insights seam 调用迁移 | 成功，未发现 service 直连目标方法 |
| 29 | `rg -n "s\\.neo4jClient\\." pkg/api/graph -g "*.go"` | 查看 Graph API 剩余直接 Neo4j 调用 | 成功，剩余 schema / QA / subgraph 既有路径 |
| 30 | `git diff --stat -- . ':(exclude)agentic/tasks/202606241132-insights-readmodel-seam'` | 查看代码改动规模 | 成功 |
| 31 | `git status --short --branch` | 查看待提交文件 | 成功 |
| 32 | `apply_patch` | 新增 04/05 并补充 commands.md | 成功 |
| 33 | `git diff --check` | 提交前 whitespace 检查 | 成功 |
| 34 | `git status --short --branch` | 提交前确认分支与改动范围 | 成功，位于 `main`，仅本切片文件待提交 |
| 35 | `git diff --stat` | 查看提交前 tracked diff 规模 | 成功 |
| 36 | `git add pkg/graph/query/insight.go pkg/graph/query/neo4jstore/insight_adapter.go pkg/graph/query/memstore/insight_fake.go pkg/graph/query/memstore/insight_fake_test.go pkg/api/graph/service.go pkg/api/graph/service_readmodel_test.go pkg/api/graph/insights_readmodel_test.go agentic/tasks/202606241132-insights-readmodel-seam` | 暂存本切片改动 | 成功 |
| 37 | `git commit -m "refactor(graph): 收口 Insights readmodel seam" -m "task: 202606241132-insights-readmodel-seam"` | 提交本切片 | 成功 |
| 38 | `git push` | 推送到远端当前分支 | 成功 |
