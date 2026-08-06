# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取架构术语规则 | 成功 |
| 3 | `rg -n "语义分析产物|图谱|关系|IR|Graph" CONTEXT.md \| sed -n '1,120p'` | 读取 Graph 相关领域词条索引 | 成功 |
| 4 | `git status --short --branch && git log -5 --oneline --decorate` | 确认开始前工作区和上一批提交 | 成功，工作区干净，HEAD 为 `abb43472` |
| 5 | `sed -n '1,220p' docs/adr/0024-unified-graph-road-network.md` | 读取关系路径/路网相关 ADR | 成功 |
| 6 | `sed -n '1,260p' pkg/graph/query/entity_relation.go` | 审计 EntityRelationReader Interface | 成功 |
| 7 | `sed -n '1,320p' pkg/graph/query/neo4jstore/entity_relation_adapter.go` | 审计 EntityRelationReader production Adapter | 成功 |
| 8 | `sed -n '1,340p' pkg/graph/query/memstore/entity_relation_fake.go` | 审计 EntityRelationReader fake | 成功 |
| 9 | `sed -n '1,260p' pkg/graph/query/memstore/entity_relation_fake_test.go` | 审计 EntityRelationReader fake 测试 | 成功 |
| 10 | `rg -n "DetectWriteConflicts|WriteConflict|GetImplementations|GetInterfacesOf|GetFieldAccess|AnalyzeImpact|EntityRelationReader\\(\\)|entityRelationReader|Relations" pkg/api/graph pkg/graph/query pkg/agent/tools --glob '*.go'` | 审计实体关系与写冲突方法使用面 | 成功 |
| 11 | `sed -n '220,340p' pkg/api/graph/analysis_handler.go && sed -n '1,110p' pkg/graph/query/analysis.go && sed -n '1,120p' pkg/graph/query/neo4jstore/analysis_adapter.go && sed -n '1,130p' pkg/graph/query/memstore/analysis_fake.go` | 审计 legacy AnalysisReader 实体关系方法 | 成功 |
| 12 | `sed -n '1,180p' pkg/agent/tools/types.go && sed -n '1,180p' pkg/agent/tools/entity_relation_tools_test.go && sed -n '1,90p' pkg/agent/tools/register.go` | 审计 Agent tools 的 EntityRelationReader 使用 | 成功 |
| 13 | `sed -n '50,120p' pkg/api/graph/service.go && sed -n '180,195p' pkg/api/graph/service.go && sed -n '1,90p' pkg/api/graph/service_readmodel_test.go` | 审计 Graph service readmodel 注入缺口 | 成功 |
| 14 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606241351` |
| 15 | `apply_patch` | 新增需求、现状、方案与命令记录文档 | 成功 |
| 16 | `apply_patch` | service 注入 `EntityRelationReader`、handler 迁移四个实体关系端点、删除 legacy analysis 实体关系方法并补测试 | 成功 |
| 17 | `apply_patch` | 将 service 字段名收紧为 `entityRelationReader` | 成功 |
| 18 | `gofmt -w pkg/api/graph/service.go pkg/api/graph/service_readmodel_test.go pkg/api/graph/analysis_handler.go pkg/api/graph/analysis_readmodel_test.go pkg/graph/query/analysis.go pkg/graph/query/neo4jstore/analysis_adapter.go pkg/graph/query/memstore/analysis_fake.go pkg/graph/query/memstore/analysis_fake_test.go` | 格式化 Go 代码 | 成功 |
| 19 | `rg -n "AnalyzeImpact|GetImplementations|GetInterfacesOf|GetFieldAccess" pkg/graph/query/analysis.go pkg/graph/query/neo4jstore/analysis_adapter.go pkg/graph/query/memstore/analysis_fake.go pkg/graph/query/memstore/analysis_fake_test.go` | 检查 legacy AnalysisReader 目标文件是否仍有实体关系方法 | 成功，退出码 1 表示无匹配 |
| 20 | `rg -n "resolveEntityRelationProject|EntityRelationReader\\(\\)|entityRelationReader|Impact\\(|Implementations\\(|InterfacesOf\\(|FieldAccess\\(" pkg/api/graph pkg/graph/query --glob '*.go'` | 检查 entity relation seam 接线 | 成功 |
| 21 | `git diff -- pkg/api/graph/analysis_handler.go pkg/api/graph/service.go pkg/graph/query/analysis.go pkg/graph/query/memstore/analysis_fake_test.go` | 抽查关键 diff | 成功 |
| 22 | `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/agent/tools` | 运行目标包测试 | 成功 |
| 23 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行 API / Agent 回归测试 | 成功 |
| 24 | `go build ./cmd/server` | 编译 server | 成功 |
| 25 | `git diff --check` | 检查 diff whitespace | 成功 |
| 26 | `git status --short --branch` | 查看待提交文件 | 成功 |
| 27 | `git diff --stat` | 查看改动规模 | 成功 |
| 28 | `apply_patch` | 新增验证与交付文档，并补充命令记录 | 成功 |
| 29 | `git diff --check` | 补文档后再次检查 diff whitespace | 成功 |
| 30 | `git status --short --branch` | 补文档后确认工作区状态 | 成功 |
| 31 | `git diff --stat` | 补文档后查看代码改动规模 | 成功 |
| 32 | `git add agentic/tasks/202606241351-analysis-entity-relation-reader-split ... pkg/graph/query/neo4jstore/analysis_adapter.go && git diff --cached --name-only` | stage 本切片文件并核对 staged 文件列表 | 成功 |
| 33 | `git diff --cached --stat` | 查看 staged 改动规模 | 成功 |
| 34 | `git diff --cached -- pkg/api/graph/analysis_handler.go pkg/api/graph/service.go pkg/graph/query/analysis.go` | 抽查关键 staged diff | 成功 |
| 35 | `git status --short --branch` | 查看 staged 状态 | 成功 |
