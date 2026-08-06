# 交付总结

本任务已在 `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/` 完成独立 Maven CLI POC，不接入 Code Scalpel 主仓库运行时，不连接 PG queue、Neo4j 或 IR proto。POC 使用 SootUp v2.0.0 和 Jackson，`mvn package` 可生成 `target/sootup-poc.jar`，运行方式为 `java -jar target/sootup-poc.jar <classpath-jar>`，输出 JSON 到 stdout。

spring-core 6.2.0 JAR 端到端跑通，耗时 2,792 ms，峰值 RSS 约 1,275 MiB，产出 `CONTAINS`、`DEFINES`、`CALLS`、`IMPLEMENTS`、`EXTENDS`、`CFG` 六类边，合计 241,750 条边且 `body_errors=0`。Java 21 fixture 中 lambda、record、virtual threads 判定 supported；sealed class 判定 partial，原因是 SootUp POC 可载入 class 并 emit implements，但未暴露 `PermittedSubclasses` permits 语义。

闭环结论：验收基线通过。SootUp 可作为 Java worker 候选进入下一阶段，但正式接 ADR-0004 时需要把 POC 的 `CFG` 拆成 `CFG_NEXT` / `CFG_TRUE_BRANCH` / `CFG_FALSE_BRANCH`，并为 invokedynamic、record、sealed permits 制定转换策略。
