# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取架构术语规则 | 成功 |
| 3 | `git status --short --branch` | 确认开始前工作区状态 | 成功，`main` 与 `origin/main` 对齐 |
| 4 | `git log -5 --oneline --decorate` | 确认上一批提交和当前 HEAD | 成功，HEAD 为 `b70b6fed` |
| 5 | `sed -n '1,180p' pkg/graph/query/analysis.go && sed -n '1,150p' pkg/graph/query/neo4jstore/analysis_adapter.go && sed -n '1,230p' pkg/graph/query/memstore/analysis_fake.go` | 审计 legacy AnalysisReader、adapter 与 fake | 成功 |
| 6 | `rg -n "AnalysisReader\\(|query\\.AnalysisReader|AnalysisReader|NewAnalysisAdapter|AnalysisFake|..." --glob '*.go'` | 审计 AnalysisReader 方法真实使用面 | 成功，HTTP analysis handler 仍使用全部方法 |
| 7 | `sed -n '1,130p' pkg/api/graph/analysis_handler.go && sed -n '440,480p' pkg/api/graph/analysis_handler.go` | 审计导航 endpoints 与 resolver | 成功 |
| 8 | `sed -n '1,120p' pkg/api/graph/service.go && sed -n '160,195p' pkg/api/graph/service.go` | 审计 Graph service readmodel 注入 | 成功 |
| 9 | `sed -n '1,140p' pkg/api/graph/analysis_readmodel_test.go && sed -n '1,90p' pkg/api/graph/service_readmodel_test.go` | 审计相关测试 | 成功 |
| 10 | `rg -n "ListPackagesFunc|ListPackageContentsFunc|GetEntityDetailFunc|GetFileDeclarationsFunc|analysisReader|navigationReader|NavigationReader\\(\\)" pkg/api/graph pkg/graph/query/memstore --glob '*.go'` | 确认 fake 与 handler 待迁范围 | 成功 |
| 11 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606241326` |
| 12 | `gofmt -w pkg/api/graph/service.go pkg/api/graph/service_readmodel_test.go pkg/api/graph/analysis_handler.go pkg/api/graph/analysis_readmodel_test.go pkg/graph/query/analysis.go pkg/graph/query/neo4jstore/analysis_adapter.go pkg/graph/query/memstore/analysis_fake.go pkg/graph/query/memstore/analysis_fake_test.go` | 格式化本切片 Go 文件 | 成功 |
| 13 | `rg -n "ListPackages\\(|ListPackageContents\\(|GetEntityDetail\\(|GetFileDeclarations\\(" pkg/graph/query/analysis.go pkg/graph/query/neo4jstore/analysis_adapter.go pkg/graph/query/memstore/analysis_fake.go pkg/graph/query/memstore/analysis_fake_test.go` | 确认 legacy AnalysisReader 相关文件已删除导航方法 | 成功，退出码 1，无匹配 |
| 14 | `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel` | 验证 graph API、query adapter/fake 与 readmodel | 成功 |
| 15 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 验证 API/Agent 相关回归 | 成功 |
| 16 | `go build ./cmd/server` | 验证 server 组合根可编译 | 成功 |
| 17 | `git diff --check` | 检查补丁空白与格式问题 | 成功 |
| 18 | `rg -n "resolveNavigationProject|NavigationReader\\(\\)|navigationReader|AnalysisReader\\(\\)" pkg/api/graph --glob '*.go'` | 验证 Graph service 与 handler 的 readmodel wiring | 成功 |
| 19 | `git status --short --branch` | 查看提交前工作区状态 | 成功，只有本任务相关文件变更 |
| 20 | `find agentic/tasks/202606241326-analysis-navigation-reader-split -maxdepth 1 -type f -printf '%f\n' \| sort` | 确认任务闭环文档完整 | 成功，包含 `01` 到 `05` 与 `commands.md` |
| 21 | `git add agentic/tasks/202606241326-analysis-navigation-reader-split ... pkg/graph/query/neo4jstore/analysis_adapter.go` | 暂存本任务相关文件 | 成功 |
| 22 | `git diff --cached --stat` | 检查 staged 变更范围 | 成功，14 个文件均属于本任务 |
| 23 | `git diff --cached --check` | 检查 staged 补丁空白问题 | 成功 |
