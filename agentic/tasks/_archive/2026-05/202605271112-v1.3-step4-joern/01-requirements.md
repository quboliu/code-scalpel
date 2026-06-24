# 需求分析

## 背景

v1.3 polyglot worker 路线需要 Joern worker 支持 Rust、C/C++、Python 等语言。Joern v4 的 `joern-export` 在 Java lambda / method reference 场景会触发 dataflow pass 异常，因此本步骤需要绕开 `joern-export`，直接在 Joern shell 内读取 CPG 并输出 Code Scalpel 标准 IR proto。

## 目标

- 新增 Joern Scala 脚本 `cpg-to-ir.sc`，输入 Joern CPG 与语言参数，输出 `codescalpel.ir.v1.AnalysisResult` 二进制 proto。
- 新增验证脚本 `cpg-to-ir-test.sh`，用 tokio fixture 跑通 rust2cpg 到 IR proto 的最小闭环。
- 按 ADR-0004 / `analysis.proto` 映射节点与边，至少覆盖 tokio fixture 的 5 类边、30K 以上节点。
- 落盘验证与交付文档。

## 非目标

- 不修改 Go worker、Docker image、队列、S3 或 Neo4j 写入流程；这些属于 Step 5。
- 不修改 `proto/ir/v1/analysis.proto` 或 ADR-0004 词表。
- 不依赖 `joern-export`。
- 不做外部 Scala 编译或引入新的构建系统。

## 输入输出

- 输入：`cpgPath`、`outPath`、`language` 三个 Joern script 参数。
- 输出：`outPath` 指向的 `AnalysisResult` proto bytes。

## 影响范围

- 新增文件位于 `agentic/tasks/202605270615-w1-joern-benchmark/`。
- 本步骤只新增任务文档与验证脚本，不改生产代码路径。

## 约束与风险

- 必须使用 Joern 内置 Scala API，在 Joern shell 内运行。
- proto bytes 必须可由 `protoc --decode=codescalpel.ir.v1.AnalysisResult` 解析。
- 强边自环和重复 to-one 必须过滤；CFG 自环保留。
- Joern CPG schema 不同语言差异较大，本步骤以 tokio fixture 验证作为硬验收，其他语言映射保守实现。

## 验收标准

- tokio fixture 可从 source 生成 CPG，再通过 `cpg-to-ir.sc` 输出 IR proto。
- 输出能被 `protoc --decode` 或 Go proto 反序列化解析。
- tokio 输出节点数 > 30K，边数 > 50K，边类型不少于 5 类。
- 节点和边类型字段 spot-check 非 `UNSPECIFIED`。

