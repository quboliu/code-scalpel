# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取架构术语规则 | 成功 |
| 3 | `sed -n '1,260p' CONTEXT.md` | 读取项目领域词表 | 成功 |
| 4 | `find docs/adr -maxdepth 2 -type f -name '*.md' -printf '%p\n' 2>/dev/null \| sort \| sed -n '1,120p'` | 查看 ADR 列表，确认 graph 相关决策入口 | 成功 |
| 5 | `git status --short --branch && git log -5 --oneline --decorate` | 确认开始前工作区和上一批提交 | 成功，工作区干净，HEAD 为 `1451ff9f` |
| 6 | `tool_search` | 查找 Explore 子代理工具 | 成功，工具可用但未授权子代理使用 |
| 7 | `sed -n '1,220p' pkg/graph/query/callgraph.go` | 尝试读取调用图 query 文件 | 失败，真实文件名为 `call_graph.go` |
| 8 | `sed -n '1,260p' pkg/graph/query/neo4jstore/callgraph_adapter.go` | 尝试读取调用图 Neo4j adapter | 失败，真实文件名为 `call_graph_adapter.go` |
| 9 | `sed -n '1,260p' pkg/graph/query/memstore/callgraph_fake.go` | 尝试读取调用图 fake | 失败，真实文件名为 `call_graph_fake.go` |
| 10 | `sed -n '1,260p' pkg/graph/query/memstore/callgraph_fake_test.go` | 尝试读取调用图 fake 测试 | 失败，真实文件名为 `call_graph_fake_test.go` |
| 11 | `sed -n '1,220p' pkg/agent/tools/callgraph.go` | 尝试读取调用图 agent tool | 失败，真实文件名为 `calls.go` |
| 12 | `rg --files pkg/graph/query pkg/agent/tools pkg/api/graph \| rg 'call|Call|analysis|readmodel|service'` | 查找调用图相关真实文件名 | 成功 |
| 13 | `rg -n "CallGraphReader|GetCallers|GetCallees|GetCallPath|GetCallHotspots|AnalyzeImpact" pkg/api/graph pkg/graph/query pkg/agent/tools --glob '*.go'` | 审计调用图方法使用面 | 成功 |
| 14 | `sed -n '1,220p' pkg/graph/query/call_graph.go && sed -n '1,260p' pkg/graph/query/neo4jstore/call_graph_adapter.go && sed -n '1,300p' pkg/graph/query/memstore/call_graph_fake.go && sed -n '1,260p' pkg/graph/query/memstore/call_graph_fake_test.go` | 审计 CallGraphReader seam 现状 | 成功 |
| 15 | `sed -n '135,245p' pkg/api/graph/analysis_handler.go && sed -n '1,130p' pkg/graph/query/analysis.go && sed -n '1,100p' pkg/graph/query/neo4jstore/analysis_adapter.go && sed -n '1,95p' pkg/graph/query/memstore/analysis_fake.go` | 审计 legacy AnalysisReader 调用图方法 | 成功 |
| 16 | `sed -n '45,115p' pkg/api/graph/service.go && sed -n '175,195p' pkg/api/graph/service.go` | 审计 Graph service readmodel 注入 | 成功 |
| 17 | `sed -n '1,90p' pkg/api/graph/service_readmodel_test.go` | 审计 service readmodel 测试 | 成功 |
| 18 | `sed -n '180,230p' pkg/graph/readmodel/model.go && sed -n '25,55p' pkg/graph/readmodel/model.go` | 确认 production readmodel 已有 `CallGraphReader()` | 成功 |
| 19 | `rg -n "CallGraphReader\\(\\)|callGraphReader|CallGraph" pkg/api/graph pkg/graph/readmodel --glob '*.go'` | 审计 call graph reader 注入缺口 | 成功 |
| 20 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606241343` |
| 21 | `apply_patch` | 新增需求、现状、方案与命令记录文档 | 成功 |
| 22 | `apply_patch` | service 注入 `CallGraphReader`、handler 迁移四个调用图端点、删除 legacy analysis 调用图方法并补测试 | 成功 |
| 23 | `rg -n "type ImpactReport" pkg/graph/neo4j --glob '*.go' && sed -n '1,120p' pkg/graph/query/memstore/analysis_fake_test.go` | 检查 `ImpactReport` 结构与测试构造 | 成功 |
| 24 | `gofmt -w pkg/api/graph/service.go pkg/api/graph/service_readmodel_test.go pkg/api/graph/analysis_handler.go pkg/api/graph/analysis_readmodel_test.go pkg/graph/query/analysis.go pkg/graph/query/neo4jstore/analysis_adapter.go pkg/graph/query/memstore/analysis_fake.go pkg/graph/query/memstore/analysis_fake_test.go` | 格式化 Go 代码 | 成功 |
| 25 | `sed -n '105,130p' pkg/graph/neo4j/analysis.go` | 读取 `ImpactReport` 真实字段 | 成功 |
| 26 | `rg -n "GetCallers|GetCallees|GetCallPath|GetCallHotspots" pkg/graph/query/analysis.go pkg/graph/query/neo4jstore/analysis_adapter.go pkg/graph/query/memstore/analysis_fake.go pkg/graph/query/memstore/analysis_fake_test.go` | 检查 legacy AnalysisReader 目标文件是否仍有调用图方法 | 成功，退出码 1 表示无匹配 |
| 27 | `rg -n "resolveCallGraphProject|CallGraphReader\\(\\)|callGraphReader|Callers\\(|Callees\\(|CallPath\\(|CallHotspots\\(" pkg/api/graph pkg/graph/query --glob '*.go'` | 检查 call graph seam 接线 | 成功 |
| 28 | `git diff -- pkg/api/graph/analysis_handler.go pkg/api/graph/service.go pkg/graph/query/analysis.go pkg/graph/query/memstore/analysis_fake_test.go` | 抽查关键 diff | 成功 |
| 29 | `apply_patch` | 修正 `AnalysisFake` 测试中的 `ImpactReport` 字段构造 | 成功 |
| 30 | `gofmt -w pkg/graph/query/memstore/analysis_fake_test.go` | 格式化修正后的测试 | 成功 |
| 31 | `rg -n "GetCallers|GetCallees|GetCallPath|GetCallHotspots" pkg/graph/query/analysis.go pkg/graph/query/neo4jstore/analysis_adapter.go pkg/graph/query/memstore/analysis_fake.go pkg/graph/query/memstore/analysis_fake_test.go` | 再次检查 legacy AnalysisReader 调用图方法残留 | 成功，退出码 1 表示无匹配 |
| 32 | `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/agent/tools` | 运行目标包测试 | 成功 |
| 33 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行 API / Agent 回归测试 | 成功 |
| 34 | `go build ./cmd/server` | 编译 server | 成功 |
| 35 | `git diff --check` | 检查 diff whitespace | 成功 |
| 36 | `git status --short --branch` | 查看待提交文件 | 成功 |
| 37 | `git diff --stat` | 查看改动规模 | 成功 |
| 38 | `apply_patch` | 新增验证与交付文档，并补充命令记录 | 成功 |
| 39 | `git diff --check` | 补文档后再次检查 diff whitespace | 成功 |
| 40 | `git status --short --branch` | 补文档后确认工作区状态 | 成功 |
| 41 | `git diff --stat` | 补文档后查看代码改动规模 | 成功 |
| 42 | `git add agentic/tasks/202606241343-analysis-callgraph-reader-split ... pkg/graph/query/neo4jstore/analysis_adapter.go && git diff --cached --name-only` | stage 本切片文件并核对 staged 文件列表 | 成功 |
| 43 | `git diff --cached --stat` | 查看 staged 改动规模 | 成功 |
| 44 | `git diff --cached -- pkg/api/graph/analysis_handler.go pkg/api/graph/service.go pkg/graph/query/analysis.go` | 抽查关键 staged diff | 成功 |
| 45 | `git status --short --branch` | 查看 staged 状态 | 成功 |
