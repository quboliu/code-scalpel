# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `cat /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `cat /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module/Interface/Seam/Adapter 术语规则 | 成功 |
| 3 | `git status --short --branch` | 确认工作区状态 | 成功，工作区干净 |
| 4 | `git log -5 --oneline --decorate` | 查看最近提交 | 成功 |
| 5 | `sed -n '180,270p' CONTEXT.md` | 读取 Graph View Variant / 图谱地图化领域词条 | 成功 |
| 6 | `ls -1 docs/adr \| rg 'graph\|map\|read\|projection\|qa\|semantic\|code'` | 查找相关 ADR | 成功 |
| 7 | `rg -n "neo4jClient\|\\*neo4j\\.Client\|Read(Project\|File\|Domain\|Knowledge\|Graph\|Layout)\|Find.*Neo4j\|Latest.*Version" pkg/api/graph pkg/graph/readmodel pkg/graph/query -g "*.go"` | 扫描剩余 Graph/Neo4j 直连和 readmodel seam | 成功 |
| 8 | `rg -n "s\\.neo4jClient\\." pkg/api/graph -g "*.go"` | 定位 Graph service 剩余直接 Neo4j 调用 | 成功 |
| 9 | `sed -n '1,220p' pkg/api/graph/knowledge_graph.go` | 查看 KnowledgeGraph 读取路径 | 成功 |
| 10 | `sed -n '1,220p' pkg/api/graph/domain_graph.go` | 查看 DomainGraph 读取路径 | 成功 |
| 11 | `sed -n '1,180p' pkg/graph/query/raw.go && sed -n '1,200p' pkg/graph/query/cfg.go && sed -n '1,160p' pkg/graph/query/code_display.go && sed -n '1,160p' pkg/graph/query/map_geo.go` | 查看现有 query seam 风格 | 成功 |
| 12 | `rg -n "GetProjectKnowledgeFacts\|KnowledgeFacts\|DomainGraph\|KnowledgeGraph" pkg/graph pkg/api/graph -g "*.go"` | 搜索 KnowledgeGraph 相关实现和测试 | 成功 |
| 13 | `sed -n '1,140p' pkg/api/graph/knowledge_graph_test.go` | 查看 KnowledgeGraph handler/service 测试 | 成功 |
| 14 | `sed -n '140,430p' pkg/api/graph/knowledge_graph_test.go` | 查看 KnowledgeGraph builder/cache 测试 | 成功 |
| 15 | `sed -n '1,130p' pkg/api/graph/domain_graph_test.go` | 查看 DomainGraph 测试 | 成功 |
| 16 | `sed -n '1,140p' pkg/graph/neo4j/knowledge_facts.go` | 查看 Neo4j knowledge facts reader 语义 | 成功 |
| 17 | `sed -n '1,220p' pkg/graph/readmodel/model.go && sed -n '1,140p' pkg/graph/readmodel/model_test.go` | 查看 readmodel wiring 与测试 | 成功 |
| 18 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606241107` |
| 19 | `sed -n '1,120p' docs/adr/0027-graph-view-variants-same-route.md` | 读取 Graph 视图变体 ADR | 成功 |
| 20 | `sed -n '1,120p' docs/adr/0023-graph-map-visualization.md` | 读取图谱地图化 ADR | 成功 |
| 21 | `sed -n '1,140p' pkg/api/graph/service_readmodel_test.go` | 查看 service readmodel fake 形状 | 成功 |
| 22 | `mkdir -p agentic/tasks/202606241107-knowledge-facts-readmodel-seam` | 创建任务目录 | 成功 |
| 23 | `apply_patch` | 新增 01/02/03 与 commands.md | 成功 |
| 24 | `sed -n '1,120p' pkg/graph/query/neo4jstore/map_geo_adapter.go` | 查看 production adapter 风格 | 成功 |
| 25 | `sed -n '1,120p' pkg/graph/query/memstore/map_geo_fake.go` | 查看 fake reader 风格 | 成功 |
| 26 | `sed -n '90,180p' pkg/api/graph/service.go` | 查看 WithReadModel 注入点 | 成功 |
| 27 | `sed -n '1,120p' pkg/graph/query/memstore/code_display_fake.go && sed -n '1,120p' pkg/graph/query/memstore/cfg_fake.go` | 查看 memstore fake 约定 | 成功 |
| 28 | `rg -n "NewNeo4j\|WithReadModel" -g "*.go"` | 查找 production wiring 与测试注入点 | 成功 |
| 29 | `sed -n '1,100p' pkg/api/graph/service.go` | 查看 Service 字段和 ReadModel Interface | 成功 |
| 30 | `apply_patch` | 新增 KnowledgeReader、Adapter、Fake，并接入 readmodel/service/KnowledgeGraph/DomainGraph | 成功 |
| 31 | `sed -n '1,120p' pkg/api/graph/knowledge_graph_builder.go` | 查看 builder 对简单 facts 的要求 | 成功 |
| 32 | `apply_patch` | 新增 service 成功路径测试 | 成功 |
| 33 | `gofmt -w pkg/graph/query/knowledge.go pkg/graph/query/neo4jstore/knowledge_adapter.go pkg/graph/query/memstore/knowledge_fake.go pkg/graph/query/memstore/knowledge_fake_test.go pkg/graph/readmodel/model.go pkg/graph/readmodel/model_test.go pkg/api/graph/service.go pkg/api/graph/service_readmodel_test.go pkg/api/graph/knowledge_graph.go pkg/api/graph/domain_graph.go pkg/api/graph/knowledge_graph_test.go` | 格式化 Go 改动 | 成功 |
| 34 | `rg -n "s\\.neo4jClient\\.GetProjectKnowledgeFacts\|knowledgeReader\|ReadKnowledgeFacts\|KnowledgeReader" pkg/api/graph pkg/graph/query pkg/graph/readmodel -g "*.go"` | 确认 direct call 消失并复核新 seam 使用点 | 成功 |
| 35 | `git diff --stat -- . ':(exclude)agentic/tasks/202606241107-knowledge-facts-readmodel-seam'` | 查看代码 diff 统计 | 成功 |
| 36 | `git status --short --branch` | 查看工作区状态 | 成功 |
| 37 | `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api` | 运行目标包测试 | 成功 |
| 38 | `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel` | 运行扩展包测试 | 成功 |
| 39 | `go build -o /tmp/code-scalpel-server ./cmd/server` | 构建服务入口 | 成功 |
| 40 | `go build ./cmd/...` | 构建全部 cmd 包 | 成功 |
| 41 | `git diff --check` | 检查 diff 空白问题 | 成功 |
| 42 | `git diff -- pkg/api/graph/knowledge_graph.go pkg/api/graph/domain_graph.go pkg/api/graph/service.go pkg/graph/readmodel/model.go pkg/graph/query/knowledge.go pkg/graph/query/neo4jstore/knowledge_adapter.go pkg/graph/query/memstore/knowledge_fake.go` | 复核核心代码 diff | 成功 |
| 43 | `git diff --stat` | 查看已跟踪代码 diff 统计 | 成功 |
| 44 | `git status --short --branch` | 复核工作区状态 | 成功 |
| 45 | `apply_patch` | 新增验证/交付文档并补充命令记录 | 成功 |
| 46 | `git diff --check` | 最终提交前空白检查 | 成功 |
| 47 | `git status --short --branch` | 最终提交前工作区状态复核 | 成功，仅本切片文件待提交 |
| 48 | `git diff --stat -- . ':(exclude)agentic/tasks/202606241107-knowledge-facts-readmodel-seam'` | 最终查看代码 diff 统计 | 成功 |
| 49 | `apply_patch` | 补充最终检查、提交、推送命令记录 | 成功 |
| 50 | `git add pkg/api/graph/domain_graph.go pkg/api/graph/knowledge_graph.go pkg/api/graph/knowledge_graph_test.go pkg/api/graph/service.go pkg/api/graph/service_readmodel_test.go pkg/graph/query/knowledge.go pkg/graph/query/memstore/knowledge_fake.go pkg/graph/query/memstore/knowledge_fake_test.go pkg/graph/query/neo4jstore/knowledge_adapter.go pkg/graph/readmodel/model.go pkg/graph/readmodel/model_test.go agentic/tasks/202606241107-knowledge-facts-readmodel-seam` | 暂存本切片所有改动 | 成功 |
| 51 | `git commit -m "refactor(graph): 收口 Knowledge facts readmodel seam" -m "task: 202606241107-knowledge-facts-readmodel-seam"` | 提交本切片 | 成功 |
| 52 | `git push` | 推送当前分支 | 成功 |
