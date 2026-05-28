# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y-%m-%d %H:%M %Z'` | 确认本机执行日期 | 成功：`2026-05-27 22:34 EDT` |
| 2 | `git status --short` | 检查工作区基线 | 成功；发现未跟踪 `codex-output.log`，未处理 |
| 3 | `mvn -q dependency:get -Dartifact=org.soot-oss:sootup.java.sourcecode:2.0.0` | 按 brief 验证 SootUp sourcecode artifact | 失败；Maven Central 无该 artifact |
| 4 | Web search / SootUp 官方文档 | 查证 SootUp v2.0.0 sourcecode frontend Maven 坐标 | 成功；确认使用 `sootup.java.sourcecode.frontend` |
| 5 | `mvn -q dependency:get -Dartifact=org.soot-oss:sootup.java.sourcecode.frontend:2.0.0` | 拉取实际 sourcecode frontend 依赖 | 成功 |
| 6 | `jar tf ...sootup.java.sourcecode.frontend-2.0.0.jar` / `javap ... JavaSourcePathAnalysisInputLocation` | 确认 class 包名和 constructor | 成功；包名为 `sootup.java.frontend.inputlocation` |
| 7 | `apply_patch` | 写入 `01-requirements.md`、`02-current-state.md`、`03-design.md` | 成功 |
| 8 | `apply_patch` | 修改 Java worker、POM、Go shim、Go 单测和 partial-source fixture | 成功 |
| 9 | `gofmt -w pkg/analyzer/javasoot/analyzer.go pkg/analyzer/javasoot/analyzer_test.go` | 格式化 Go 文件 | 失败；当前 PATH 无 `gofmt` |
| 10 | `/usr/local/go/bin/gofmt -w pkg/analyzer/javasoot/analyzer.go pkg/analyzer/javasoot/analyzer_test.go` | 使用实际 Go 安装路径格式化 | 成功 |
| 11 | `mvn -q -DskipTests package` | Java worker 首次构建 | 成功 |
| 12 | `/usr/local/go/bin/go test ./pkg/analyzer/javasoot/...` | Go shim 单测 | 成功 |
| 13 | `java -jar target/sootup-worker.jar --source .../partial-source --emit json` | 初跑残缺源码 SourcePath 验证 | 失败；SootUp SourcePath 触发 WALA/JDT NPE |
| 14 | `apply_patch` | 给 worker 增加 SourcePath 崩溃/0 类时的 JDK AST 语法级 fallback | 成功 |
| 15 | `mvn -q -DskipTests package` | AST fallback 首次构建 | 失败；`ClassTree.getExtendsClause()` 返回 `Tree`，不是 `ExpressionTree` |
| 16 | `apply_patch` | 修正 `getExtendsClause()` 类型并清理实现细节 | 成功 |
| 17 | `mvn -q -DskipTests package` | Java worker 最终构建 | 成功 |
| 18 | `java -jar target/sootup-worker.jar --source .../partial-source --emit json > /tmp/code-scalpel-partial-source.json && jq '.stats | .total_edges, .edges_by_type' ...` | 残缺源码症状级验证 | 成功；8 条边，含 `CONTAINS` / `DEFINES` / `CALLS` |
| 19 | `java -jar target/sootup-worker.jar --source ~/.m2/.../spring-core-6.2.0.jar --emit json > /tmp/code-scalpel-spring-core.json && jq '.stats | (.edges_by_type | length), .total_nodes, .total_edges' ...` | spring-core JAR regress 验证 | 成功；14 类边 / 373332 节点 / 591022 边 |
| 20 | `SOOTUP_WORKER_JAR=... SOOTUP_WORKER_SOURCE=... /usr/local/go/bin/go test -count=1 -tags integration ./pkg/analyzer/javasoot/...` | Go shim integration 验证 | 成功；4.099s |
| 21 | `rm -f agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/wala.properties pkg/analyzer/javasoot/wala.properties` | 删除 SootUp SourcePath 验证生成的本机路径文件 | 成功 |
| 22 | `apply_patch` | 写入 `04-verification.md`、`05-delivery.md`、`commands.md` 并同步 01/03 | 成功 |
| 23 | `rg -n "sootup\\.java\\.sourcecode(?!\\.frontend)|..." ...` | 检查文档中旧 artifact 名称 | 失败；ripgrep 默认 regex 不支持 look-ahead |
| 24 | `rg -n "sootup\\.java\\.sourcecode|sourcecode frontend|JDK AST|8 条边|14 类" agentic/tasks/202605280225-v14-1-java-fallback -g'*.md'` | 复查文档中的 artifact、fallback 和验证结果描述 | 成功 |
| 25 | `rg -n "sootup\\.java\\.sourcecode(?!\\.frontend)" agentic/tasks/202605280225-v14-1-java-fallback/0*.md agentic/tasks/202605280225-v14-1-java-fallback/commands.md --pcre2` | 用 PCRE2 确认旧 artifact 名称只出现在偏差说明中 | 成功；仅命中失败验证记录和偏差说明 |
