# commands

> 密码：所有 cypher 均从 `codescalpel-neo4j` 容器自身 `NEO4J_AUTH` env 内取（`PW=$(printf "%s" "$NEO4J_AUTH"|cut -d/ -f2-)`），不 echo / 不落盘。

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git worktree list` / `git status` / `git log` | 确认在隔离 worktree（agent-acd5f263c13cd0a20，clean，8bebcac9） | OK |
| 2 | `diff` worktree vs main 的 cpg-to-ir.sc / analyzer.go | 确认改前文件与基线一致 | 一致 |
| 3 | `docker ps` grep neo4j/joern/worker | 找到 codescalpel-neo4j(:7687) 与 4 个 worker-joern 容器 | OK |
| 4 | `docker inspect codescalpel-neo4j`（mask 密码） | 定位 NEO4J_AUTH 来源 | OK |
| 5 | cypher `db.labels()` / `db.relationshipTypes()` | 摸 neo4j schema（节点类型为 label） | OK |
| 6 | cypher Entity keys / project_id 分布 / 扩展名分布 | 映射 project→语言（rust55e0/cpp6455/c9897/py406d） | OK |
| 7 | cypher 各语言 type-node label×syntax_kind | 坐实 A1（syntax_kind 全 NULL，C 13091 Class 等） | OK |
| 8 | cypher C Class 全 keys / code（get_dbits…）/ Method twin 计数 | 坐实 C 函数幻影（10753/13096 与 Method 同名） | OK |
| 9 | cypher Rust Interface/Struct/Class/Enum 的 code（BroadcastStream 全文…） | 坐实 Rust doc 注释 `trait@` 误判 + StreamMap doc-only | OK |
| 10 | cypher C++ label 分布 + Class code（CountComparator/AppendWithSpace） | 坐实 C++ 真类 vs 方法签名幻影 | OK |
| 11 | cypher Rust TYPE_DECL has_enum/trait/struct_kw + Method/twin 计数 | 坐实 Rust 0 函数幻影、enum=1 | OK |
| 12 | cypher Package(NAMESPACE_BLOCK) name/file 分布（C/py/cpp） | 坐实 A2（全 `<global>` 但带 file；C++ 含真命名空间 leveldb） | OK |
| 13 | `docker exec worker-{rust,c,python} <frontend> --help \| grep exclude` | probe frontend flag（**不猜 API**）：三者均支持 `--exclude`/`--exclude-regex` | OK |
| 14 | 编辑 `pkg/analyzer/joern/analyzer.go` | A3：加 DefaultExcludeRegex/ExcludeRegex/frontendCommand/withDefaults | OK |
| 15 | 编辑 `pkg/analyzer/joern/analyzer_test.go` | A3：加 TestFrontendCommandSourceScoping / TestDefaultExcludeRegexSemantics | OK |
| 16 | `go build ./...` / `go vet` / `gofmt -l` / `go test ./pkg/analyzer/joern/...` | A3 验证 | 全绿，gofmt/vet clean |
| 17 | 编辑 `cpg-to-ir.sc`（Mapping.nodeType+helpers / irNodes A2 / packageIdentity） | A1+A2 实施 | OK |
| 18 | `grep return/while`、确认无残留 3-arg nodeType 调用 | Scala 语法对账（return-in-def 与现有 712/726 行一致） | OK |
| 19 | cypher 导出 rust/c/cpp TYPE_DECL（code 编码 @@NL@@/@@SEP@@）到 /tmp | A1 算法级验证数据 | rust672/c14958/cpp1896 |
| 20 | `python3 /tmp/joern_facts_validate/validate.py` | Scala helper 逐字 port，跑真实数据 before→after + spot check | 见 04（全部符合预期） |
| 21 | python3 probe enum/trait/typedef 漂移、A2 dirPackage | 坐实无回归 + typedef→TypeAlias 必要性 + A2 派生/保留 | OK |
| 22 | 加 `typedef`→TypeAlias 到 cTypeKind（Scala+python）并复跑 | 保留真 typedef 别名（C156/cpp8） | OK |
| 23 | typeDeclKind 对 c/cpp 改传 `code.toLowerCase`（与验证逐字一致，不吃 kind） | 使 shipped 逻辑＝已验证逻辑 | OK |
| 24 | 写 01-05 + commands（新加坡中文） | 任务文档 | OK |

## 失败/返工记录
- 序 12 附近：首次 A2 导出脚本 `$OUT` 在循环内未赋值 → `> /c_packages.txt` Permission denied；改为循环前 `OUT=...` 后重跑成功。
- 序 14 首次 Edit analyzer.go 报 "File has not been read"：因先前 Read 的是 main repo 路径，worktree 路径需重新 Read 后再 Edit。
