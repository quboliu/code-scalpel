# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `cat /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `cat /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module/Interface/Seam/Adapter 术语规则 | 成功 |
| 3 | `git status --short --branch` | 确认工作区状态 | 成功，工作区干净 |
| 4 | `git log -5 --oneline --decorate` | 查看最近提交 | 成功 |
| 5 | `sed -n '1,260p' CONTEXT.md` | 读取领域上下文 | 成功 |
| 6 | `find docs/adr -maxdepth 2 -type f -name '*.md' -print \| sort` | 查看 ADR 列表 | 成功 |
| 7 | `rg -n "Graph\|readmodel\|read model\|Neo4j\|知识图谱\|图谱\|QA\|schema\|subgraph\|Map" docs/adr CONTEXT.md -g '*.md'` | 搜索 Graph/QA/readmodel 相关 ADR 和词条 | 成功，输出较长并被截断，但确认 ADR 0016/0023/0027 等相关 |
| 8 | `rg -n "s\\.neo4jClient\\.\|neo4jClient" pkg/api/graph -g "*.go"` | 扫描 Graph API 剩余 Neo4j 直连 | 成功，定位 QA subgraph、schema、analysis handler |
| 9 | `sed -n '1,260p' pkg/api/graph/unified_qa.go` | 查看 unified QA edge enrichment 注入位置 | 成功 |
| 10 | `sed -n '1,220p' pkg/api/graph/unified_qa_panels.go` | 查看 QA panel accumulator 的 subgraph fetcher seam | 成功 |
| 11 | `rg -n "GetSubgraphByEntityIDs\|Subgraph\|GraphData\|RawReader\|ByEntity\|EntityIDs" pkg/graph pkg/api/graph -g "*.go"` | 搜索 subgraph、GraphData、reader 相关代码 | 成功 |
| 12 | `ls pkg/graph/query && find pkg/graph/query -maxdepth 2 -type f -name '*subgraph*' -o -name '*raw*' -o -name '*browse*' \| sort` | 查看 query seam 布局 | 成功 |
| 13 | `sed -n '330,470p' pkg/api/graph/unified_qa_panels.go` | 查看 subgraph enrichment 触发与 graph edge 映射 | 成功 |
| 14 | `sed -n '1,360p' pkg/api/graph/unified_qa_panels_test.go` | 查看现有 QA panel 测试 | 成功 |
| 15 | `sed -n '1960,2210p' pkg/graph/neo4j/client.go` | 查看 Neo4j subgraph 方法语义 | 成功 |
| 16 | `sed -n '1,160p' pkg/graph/query/graph_browse.go && sed -n '1,140p' pkg/graph/query/neo4jstore/graph_browse_adapter.go && sed -n '1,140p' pkg/graph/query/memstore/graph_browse_fake.go` | 查看 GraphBrowseReader/Adapter/Fake | 成功 |
| 17 | `sed -n '1660,1965p' pkg/api/graph/service.go` | 查看 legacy RAG graph enrichment 与 schema 路径 | 成功 |
| 18 | `rg -n "GetGraphSchema\|GetSubgraphByNames\|SubgraphByNames\|Extract\|QuestionContext\|schema" pkg/api/graph pkg/graph/query pkg/graph/neo4j -g "*.go"` | 搜索 schema 与 name-based subgraph 调用 | 成功 |
| 19 | `sed -n '1,140p' pkg/api/graph/service.go` | 查看 Service 与 ReadModel Interface 字段 | 成功 |
| 20 | `sed -n '1,130p' pkg/graph/readmodel/model.go && sed -n '1,130p' pkg/graph/readmodel/model_test.go` | 查看 readmodel wiring 与测试 | 成功 |
| 21 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606241143` |
| 22 | `rg -n "enrichResponseWithGraph\|AskQuestionStreamUnified\|askQuestionRAG\|askQuestionCypherOnly\|subgraph" pkg/api/graph -g "*_test.go"` | 搜索 QA 相关测试覆盖 | 成功 |
| 23 | `sed -n '120,230p' pkg/graph/readmodel/model.go` | 查看 GraphBrowseReader getter | 成功 |
| 24 | `sed -n '1,220p' pkg/api/graph/graph_browse_readmodel_test.go` | 查看现有 GraphBrowse service 测试 | 成功 |
| 25 | `mkdir -p agentic/tasks/202606241143-qa-subgraph-readmodel-seam` | 创建任务目录 | 成功 |
| 26 | `apply_patch` | 新增 01/02/03 与 commands.md | 成功 |
| 27 | `apply_patch` | 扩展 GraphBrowseReader、生产 Adapter、memstore fake、unified QA 与 legacy RAG enrichment 调用路径 | 成功 |
| 28 | `apply_patch` | 新增 GraphBrowseFake subgraph 测试与 Graph service QA subgraph readmodel 测试 | 成功 |
| 29 | `gofmt -w pkg/graph/query/graph_browse.go pkg/graph/query/neo4jstore/graph_browse_adapter.go pkg/graph/query/memstore/graph_browse_fake.go pkg/graph/query/memstore/graph_browse_fake_test.go pkg/api/graph/unified_qa.go pkg/api/graph/unified_qa_panels.go pkg/api/graph/service.go pkg/api/graph/qa_subgraph_readmodel_test.go` | 格式化 Go 文件 | 成功 |
| 30 | `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api` | 运行目标测试 | 成功 |
| 31 | `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel` | 运行扩展包级测试 | 成功 |
| 32 | `go build -o /tmp/code-scalpel-server ./cmd/server` | 构建 server 入口 | 成功 |
| 33 | `git diff --check` | 检查 diff whitespace | 成功 |
| 34 | `go build ./cmd/...` | 构建全部 cmd 入口 | 成功 |
| 35 | `rg -n "s\\.neo4jClient\\.GetSubgraphBy(EntityIDs\|Names)\|SubgraphByEntityIDs\|SubgraphByNames\|GraphBrowseReader\\(" pkg/api/graph pkg/graph/query pkg/graph/readmodel -g "*.go"` | 静态检查 QA subgraph seam 调用迁移 | 成功，未发现 service 直连目标方法 |
| 36 | `rg -n "s\\.neo4jClient\\." pkg/api/graph -g "*.go"` | 查看 Graph API 剩余直接 Neo4j 调用 | 成功，剩余 `GetGraphSchema` |
| 37 | `git diff --stat -- . ':(exclude)agentic/tasks/202606241143-qa-subgraph-readmodel-seam'` | 查看代码改动规模 | 成功 |
| 38 | `git diff -- pkg/graph/query/graph_browse.go pkg/graph/query/neo4jstore/graph_browse_adapter.go pkg/graph/query/memstore/graph_browse_fake.go pkg/graph/query/memstore/graph_browse_fake_test.go pkg/api/graph/unified_qa.go pkg/api/graph/unified_qa_panels.go pkg/api/graph/service.go pkg/api/graph/qa_subgraph_readmodel_test.go` | 复核本切片 diff | 成功 |
| 39 | `git status --short --branch` | 查看待提交文件 | 成功 |
| 40 | `apply_patch` | 新增 04/05 并补充 commands.md | 成功 |
| 41 | `git diff --check` | 提交前 whitespace 检查 | 成功 |
| 42 | `git status --short --branch` | 提交前确认分支与改动范围 | 成功，位于 `main`，仅本切片文件待提交 |
| 43 | `git diff --stat` | 查看提交前 tracked diff 规模 | 成功 |
| 44 | `git add pkg/graph/query/graph_browse.go pkg/graph/query/neo4jstore/graph_browse_adapter.go pkg/graph/query/memstore/graph_browse_fake.go pkg/graph/query/memstore/graph_browse_fake_test.go pkg/api/graph/unified_qa.go pkg/api/graph/unified_qa_panels.go pkg/api/graph/service.go pkg/api/graph/qa_subgraph_readmodel_test.go agentic/tasks/202606241143-qa-subgraph-readmodel-seam` | 暂存本切片改动 | 成功 |
| 45 | `git commit -m "refactor(graph): 收口 QA subgraph readmodel seam" -m "task: 202606241143-qa-subgraph-readmodel-seam"` | 提交本切片 | 成功 |
| 46 | `git push` | 推送到远端当前分支 | 成功 |
