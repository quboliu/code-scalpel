| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/zoom-out/SKILL.md` | 读取 zoom-out 技能说明 | 成功 |
| 2 | `rg -n "NodeType|EdgeType|provenance|graph|Neo4j|neo4j|tree-sitter|SSA|LSP|analyzer" ...` | 定位统一 IR、图谱、分析器相关文件 | 成功，输出较多 |
| 3 | `rg --files \| rg '(proto|analyz|graph|neo4j|vocabulary|ontology|schema|lsp|ssa|tree)'` | 定位关键源文件与 ADR | 成功 |
| 4 | `date +%Y%m%d%H%M` | 生成任务编号 | 成功，任务编号为 `202605262202-code-graph-vocabulary-explanation` |
| 5 | `sed -n '1,260p' proto/ir/v1/analysis.proto` | 查看统一 IR 的节点与边定义 | 成功 |
| 6 | `sed -n '1,220p' pkg/analyzer/analyzer.go` | 查看分析器统一接口 | 成功 |
| 7 | `sed -n '1,260p' pkg/analyzer/treesitter/parser.go` | 查看 tree-sitter analyzer 公共节点/边创建方法 | 成功 |
| 8 | `sed -n '1,260p' pkg/graph/neo4j/vocab_validator.go` | 查看图写入前的词表校验 | 成功 |
| 9 | `sed -n '1,260p' pkg/analyzer/golang/ir_converter.go` | 查看 Go 分析结果到统一 IR 的映射 | 成功 |
| 10 | `sed -n '1,260p' pkg/analyzer/javajdt/symbols.go` | 查看 Java LSP DocumentSymbol 到统一 IR 的映射 | 成功 |
| 11 | `sed -n '1,260p' pkg/analyzer/rustanalyzer/symbols.go` | 查看 Rust LSP DocumentSymbol 到统一 IR 的映射 | 成功 |
| 12 | `sed -n '1,260p' pkg/graph/neo4j/writer.go` | 查看统一 IR 写入 Neo4j 的关键路径 | 成功 |
| 13 | `sed -n '260,620p' pkg/analyzer/golang/ir_converter.go` | 查看 Go 调用图、类型别名、导入等边的转换 | 成功 |
| 14 | `sed -n '1,260p' pkg/analyzer/javajdt/edges.go` | 尝试查看 Java edges 文件 | 失败，文件不存在 |
| 15 | `sed -n '1,260p' pkg/analyzer/rustanalyzer/edges.go` | 查看 Rust 启发式边生成逻辑 | 成功 |
| 16 | `sed -n '1,260p' pkg/graph/neo4j/edge_naming.go && sed -n '1,220p' pkg/graph/neo4j/vocab_constraint.go` | 查看关系命名与 domain/range 约束 | 成功 |
| 17 | `sed -n '1,240p' docs/adr/0001-vocabulary.md` | 查看词表 ADR 的设计背景 | 成功 |
| 18 | `sed -n '1,220p' docs/adr/0003-vocabulary-coverage-matrix.md` | 查看跨语言能力矩阵 | 成功 |
| 19 | `sed -n '190,280p' docs/interviews/general.md` | 查看分析深度和新语言接入说明 | 成功 |
| 20 | `sed -n '272,330p' docs/interviews/general.md` | 查看知识图谱存储说明 | 成功 |
| 21 | `mkdir -p agentic/tasks/202605262202-code-graph-vocabulary-explanation` | 创建交付目录 | 成功 |
| 22 | `apply_patch` | 写入交付记录和命令记录 | 成功 |
