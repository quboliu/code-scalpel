# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取架构术语规则 | 成功 |
| 3 | `sed -n '1,140p' pkg/agent/tools/list_packages.go` 等目标文件查看 | 审计四个导航工具当前直连 Neo4j client 的实现 | 成功 |
| 4 | `rg -n "func \\(c \\*Client\\) (ListPackages|ListPackageContents|GetEntityDetail|GetFileDeclarations)|type (PackageInfo|EntitySummary|EntityDetail)" pkg/graph/neo4j --glob '*.go'` | 定位 Neo4j 导航查询与 DTO | 成功 |
| 5 | `rg -n "Graph View|图谱|语义分析产物|统一 Agent Harness|ReadModel|readmodel|Neo4j|query" CONTEXT.md docs/adr/*.md docs/adr/*.yaml` | 查阅领域上下文与 ADR 约束 | 成功 |
| 6 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606241239` |
| 7 | `rg -n "type EntitySummary|type PackageSummary|type EntityDetail" pkg/graph/query --glob '*.go'` | 确认 query 包无同名导航 DTO | 成功，无匹配 |
| 8 | `gofmt -w ...` | 格式化本切片修改的 Go 文件 | 成功 |
| 9 | `rg -n "neo4j|neo4jclient|Client \\*neo4j|Client:" pkg/agent/tools/list_packages.go pkg/agent/tools/list_package_contents.go pkg/agent/tools/get_entity_detail.go pkg/agent/tools/get_file_declarations.go` | 静态确认四个目标工具不再直连 Neo4j client | 成功，退出码 1，无匹配 |
| 10 | `go test -count=1 ./pkg/agent/tools ./pkg/graph/query/... ./pkg/graph/readmodel` | 运行切片相关测试 | 成功 |
| 11 | `go test -count=1 ./pkg/agent/... ./pkg/api/...` | 运行较宽 Agent/API 测试 | 成功 |
| 12 | `go build ./cmd/server` | 构建 server | 成功 |
| 13 | `git diff --check` | 检查补丁空白与格式 | 成功 |
| 14 | `git diff --stat` / `git status --short --branch` | 检查变更范围与工作区状态 | 成功 |
| 15 | `git add agentic/tasks/202606241239-agent-navigation-query-seam ... pkg/graph/readmodel/model_test.go && git status --short --branch` | 暂存本切片文件并确认 staged 范围 | 成功 |
