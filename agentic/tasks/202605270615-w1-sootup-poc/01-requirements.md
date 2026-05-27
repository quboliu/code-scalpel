# 需求分析

## 背景

W1 Track A 需要用一个独立 Java CLI POC 验证 SootUp v2.0.0 是否适合作为 Code Scalpel Java worker 的候选静态分析前端。调研文档已把 Java 主选工具定为 SootUp，但 Java 21 具体特性仍需实测。

## 目标

- 在 `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/` 创建独立 Maven 工程。
- CLI 接受一个 JAR 路径，使用 SootUp v2.0.0 载入并输出 JSON 到 stdout。
- 对 spring-core 6.2.0 JAR 实测端到端载入、耗时、内存峰值和边数量。
- emit 并统计 `CONTAINS`、`DEFINES`、`CALLS`、`IMPLEMENTS`、`EXTENDS`、`CFG`。
- 创建 Java 21 minimal fixtures，验证 lambda、record、sealed class、virtual threads 的处理范围。
- 输出 `01-results.md` 和 `02-mapping-to-adr.md`，说明实测结果与 ADR-0004 mapping 草案。

## 非目标

- 不接 PG queue、Neo4j、IR proto 或 Code Scalpel 运行时。
- 不修改主仓库业务代码、配置、部署脚本或 proto。
- 不用 stub 数据替代真实 SootUp 分析结果。
- 不引入 jdt.ls、rust-analyzer 或其它 LSP。

## 输入输出

- 输入：`java -jar target/sootup-poc.jar <classpath-jar>`。
- 输出：JSON，包含 nodes、edges、stats、edges_by_type、java21_features。

## 影响范围

- 仅新增或修改 `agentic/tasks/202605270615-w1-sootup-poc/` 下的 POC 工程与任务文档。
- 对 Code Scalpel 主代码保持 read-only。

## 约束与风险

- 本机默认 Maven 使用 JDK 11；Java 21 fixture 编译和运行需显式使用 `/usr/lib/jvm/java-21-openjdk-arm64`。
- SootUp v2.0.0 API 与文档片段可能有差异，需用真实依赖编译验证。
- spring-core 依赖外部 JDK/runtime 类，callgraph 可能因缺少完整应用入口而只能作为静态边和 body invoke 验证。
- Java 21 特性若只在 bytecode attribute 层存在，SootUp 可能能载入 class 但不暴露语义，需要报告为 partial。

## 验收标准

- spring-core 6.2.0 JAR 在 10 分钟内跑通。
- `CONTAINS`、`DEFINES`、`CALLS`、`IMPLEMENTS`、`EXTENDS` 至少 5 类边均有产出；`CFG` 尽力产出并报告数量。
- 4 个 Java 21 fixture 均有实测结论。
- 交付目录包含独立 Maven 工程、实测结果、ADR mapping 和闭环文档。
