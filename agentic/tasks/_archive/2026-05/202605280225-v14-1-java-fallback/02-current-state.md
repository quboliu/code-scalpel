# 02 现状分析

## 文档信息

- Task ID: 202605280225-v14-1-java-fallback
- 需求标题: v1.4 #1 Java 残缺源码 fallback
- 日期: 2026-05-27
- 负责人: Codex

## 1. 当前实现位置

| 模块 | 文件 | 当前职责 |
| --- | --- | --- |
| Java worker | `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java` | 根据输入构造 SootUp `AnalysisInputLocation`，遍历 `JavaView` emit IR |
| Java worker build | `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml` | 打包 `sootup-worker.jar` fat jar |
| Go SootUp shim | `pkg/analyzer/javasoot/analyzer.go` | fork Java worker，读取 proto stdout |
| JDT fallback | `pkg/analyzer/javajdt/` | 通过 jdt.ls DocumentSymbol / hierarchy / call hierarchy emit Java IR |
| Analyzer router | `pkg/analyzer/router.go` | 当 `JavaEngineSoot` 开启时优先返回 `java-sootup` |

## 2. 关键路径

1. `analyzer.Resolve()` 在 Java + `JavaEngineSoot` 情况下返回 `java-sootup`。
2. `SootupAnalyzer.Analyze()` 绝对化 rootDir，设置 timeout，执行 `java -jar sootup-worker.jar --source <root> --emit proto`。
3. Java worker 的 `inputLocation()` 目前顺序为 ArchiveBased、bare jar、bytecode root、OTFCompile、PathBased fallback。
4. worker 将 `JavaView` classes emit 为 proto；Go shim unmarshal 后补默认 `Language` 和 `AnalyzerVersion`。
5. 当前 shim 遇 worker 非 0 退出、timeout、proto unmarshal 失败会直接返回 error，不会调用 `java-jdt`。

## 3. 已知问题

- `OTFCompileAnalysisInputLocation` 对缺 classpath 源码严格，引用未知类时可能编译失败或产出 0 边。
- `java-jdt` 能分析残缺源码，但只有用户显式选 `JavaEngine` 或 router 回到 `java-jdt` 时才会运行。
- Go shim 没有区分“成功但无边”的伪成功，0 边会被上层当作成功结果。
- Java worker 目前没有 `sootup.java.sourcecode.frontend` Maven 依赖，不能直接 import SourcePath frontend。

## 4. 影响上下游

- 上游: 上传解压后的 Java 项目、裸源码目录、JAR / WAR / class 输出目录。
- 下游: Neo4j writer、前端图谱、Graph files only filter 依赖 node location 和 edge metrics。
- 旁路: `java-jdt` 本身不改，只作为 `java-sootup` 的兜底候选。

## 5. 现状结论

- 问题集中在 SootUp source input 优先级和 Go shim 容错链。
- 可以在不改变 router API 的前提下，把 fallback 封装到 `java-sootup` analyzer 内部。
- 需要保留 JAR / bytecode 优先级，避免当前 14 类边的稳定路径被 source 逻辑影响。
