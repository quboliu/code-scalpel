# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,240p' agentic/tasks/202605271242-v1.3-phaseb2-soot-extend/brief.md` | 阅读 Phase B2 spec | 成功 |
| 2 | `sed -n '1,260p' agentic/tasks/202605270615-w1-sootup-poc/02-mapping-to-adr.md` | 阅读 SootUp 到 ADR 映射 | 成功 |
| 3 | `sed -n '1,260p' agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java` | 阅读 Java worker 当前实现前半段 | 成功 |
| 4 | `sed -n '1,260p' docs/adr/0004-vocabulary-domain-range.yaml` | 阅读 ADR-0004 词表前半段 | 成功 |
| 5 | `sed -n '260,620p' agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java` | 阅读 Java worker 当前实现中段 | 成功 |
| 6 | `sed -n '260,620p' docs/adr/0004-vocabulary-domain-range.yaml` | 阅读 ADR-0004 词表后半段 | 成功 |
| 7 | `rg -n "ACCEPTS|RETURNS|FIELD_OF_TYPE|READS|WRITES|CFG_NEXT|OVERRIDES|EDGE_TYPE_" pkg/analyzer/golang` | 搜索 Go baseline 相关边 emit | 成功 |
| 8 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f -print \| sort` | 查看任务文档模板 | 成功 |
| 9 | `sed -n '620,1040p' agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java` | 阅读 Java worker 当前实现后半段 | 成功 |
| 10 | `sed -n '1,260p' pkg/analyzer/golang/typerels.go` | 阅读 Go ACCEPTS / RETURNS 参考 | 成功 |
| 11 | `sed -n '1,330p' pkg/analyzer/golang/dataflow.go` | 阅读 Go READS / WRITES 参考 | 成功 |
| 12 | `sed -n '220,310p' pkg/analyzer/golang/cfg.go` | 阅读 Go CFG emit 参考 | 成功 |
| 13 | `git status --short` | 检查 working tree | 成功；仅有既存未跟踪 `codex-output.log` |
| 14 | `sed -n '1,260p' pkg/graph/neo4j/vocab_validator.go` | 查看 validator 入口 | 成功 |
| 15 | `sed -n '1,220p' proto/ir/v1/analysis.proto` | 确认 proto EdgeType / NodeType | 成功 |
| 16 | `sed -n '1,220p' agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml` | 确认 POC Maven 依赖 | 成功 |
| 17 | `find agentic/tasks/202605271242-v1.3-phaseb2-soot-extend -maxdepth 1 -type f -print \| sort` | 检查任务目录现有文件 | 成功；仅有 `brief.md` |
| 18 | `apply_patch` | 创建 01/02/03 初版和 commands.md | 成功 |
| 19 | `jar tf ~/.m2/repository/org/soot-oss/sootup.core/2.0.0/sootup.core-2.0.0.jar ...` | 查 SootUp Jimple class / API | 成功 |
| 20 | `javap -classpath ... sootup.core.jimple.common.stmt.Stmt ...` | 确认 `getUses` / `getDef` / field ref / switch API | 成功 |
| 21 | `javap -classpath ... sootup.java.core.views.JavaView ...` | 确认 `JavaView.getClass` / method / field API | 成功 |
| 22 | `apply_patch` | 修改 `JavaWorkerMain.java`，补数据流、override、CFG、provenance | 成功 |
| 23 | `mvn -f agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml -DskipTests package` | 首轮构建验证 | 成功 |
| 24 | `test -d /tmp/spring-core-extracted ...` | 检查 brief 指定 spring-core 目录 fixture | 成功执行；目录不存在 |
| 25 | `test -f ~/.m2/repository/org/springframework/spring-core/6.2.0/spring-core-6.2.0.jar ...` | 查找同版本 spring-core JAR fixture | 成功 |
| 26 | `java -jar .../target/sootup-worker.jar --source ~/.m2/.../spring-core-6.2.0.jar --emit proto > /tmp/spring-soot.bin` | spring-core proto self-test 初跑 | 成功 |
| 27 | `go run /tmp/inspect-spring-soot-*.go` | proto 解码统计初跑 | 失败；当前 PATH 无 `go` |
| 28 | `which go; find /usr/local /usr/lib /opt /home/quboliu -maxdepth 4 -type f -name go` | 定位 Go 二进制 | 成功，`/usr/local/go/bin/go` |
| 29 | `/usr/local/go/bin/go run /tmp/inspect-spring-soot-*.go` | proto 解码 + ADR 校验初跑 | 成功；14 类边但发现 external interface / enum extends 违规 |
| 30 | `apply_patch` | 修 external interface node type 与 enum extends | 成功 |
| 31 | `mvn -f .../pom.xml -DskipTests package` | 修正后构建验证 | 成功 |
| 32 | `java -jar ... --source ~/.m2/.../spring-core-6.2.0.jar --emit proto > /tmp/spring-soot.bin` | 修正后 spring-core proto self-test | 成功 |
| 33 | `/usr/local/go/bin/go run /tmp/inspect-spring-soot-*.go` | 修正后 proto 解码 + ADR 校验 | 成功；validation_errors=0，节点未达 241K |
| 34 | `apply_patch` | 补 literal constant READS / CONSTANT 节点 | 成功 |
| 35 | `mvn -f .../pom.xml -DskipTests package` | 常量补充后构建验证 | 成功 |
| 36 | `java -jar ... --source ~/.m2/.../spring-core-6.2.0.jar --emit proto > /tmp/spring-soot.bin` | 常量补充后 spring-core proto self-test | 成功 |
| 37 | `/usr/local/go/bin/go run /tmp/inspect-spring-soot-*.go` | 常量补充后 proto 解码 | 失败一次；临时 Go 脚本转义错误 |
| 38 | `/usr/local/go/bin/go run /tmp/inspect-spring-soot-*.go` | 常量补充后 proto 解码 + ADR 校验 | 成功；节点仍未达 241K |
| 39 | `apply_patch` | 补外部 call target signature 的 PARAMETER / RESULT 节点 | 成功 |
| 40 | `mvn -f .../pom.xml -DskipTests package` | 外部签名补充后构建验证 | 成功 |
| 41 | `java -jar ... --source ~/.m2/.../spring-core-6.2.0.jar --emit proto > /tmp/spring-soot.bin` | 外部签名补充后 spring-core proto self-test | 成功 |
| 42 | `/usr/local/go/bin/go run /tmp/inspect-spring-soot-*.go` | 外部签名补充后 proto 解码 + ADR 校验 | 成功；节点仍未达 241K |
| 43 | `apply_patch` | 补 local access site VARIABLE 节点与 READS / WRITES | 成功 |
| 44 | `mvn -f .../pom.xml -DskipTests package` | 最终构建验证 | 成功 |
| 45 | `java -jar ... --source ~/.m2/.../spring-core-6.2.0.jar --emit proto > /tmp/spring-soot.bin` | 最终 spring-core proto self-test | 成功 |
| 46 | `/usr/local/go/bin/go run /tmp/inspect-spring-soot-*.go` | 最终 proto 解码、edge count、ADR endpoint / batch 校验 | 成功；373,332 nodes，591,022 edges，14 edge types，validation_errors=0 |
| 47 | `/usr/local/go/bin/go test -tags integration ./pkg/analyzer/javasoot/...` | Go shim integration test | 成功 |
| 48 | `rg -n "provenance\", \"sootup\|EDGE_TYPE_CFG\|emitDataFlow\|..." JavaWorkerMain.java` | 检查关键实现与旧 provenance | 成功 |
| 49 | `git diff -- JavaWorkerMain.java \| sed -n '1,260p'` | 审阅代码 diff | 成功 |
| 50 | `git status --short` | 检查 working tree | 成功；未提交，含本任务改动和既存 `codex-output.log` |
| 51 | `git diff --check` | whitespace 检查 | 成功 |
| 52 | `apply_patch` | 创建 04/05 并补 commands.md | 成功 |
