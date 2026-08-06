# 05-交付：v1.2 W5 — Java EdgeType batch 2

> task-id：202605260525-v1.2-W5-java-edgetype-batch2

## 状态

✅ 已闭环 — W5 Java EdgeType batch 2 已按 `03-design.md` 实施并通过 build/test/vet。

## 变更总览

本次在 `pkg/analyzer/javajdt/` 中新增 `signatures.go`、`callhierarchy.go`、`heuristics.go` 及对应单测，扩展 `symbols.go` 以支持 LSP kind=26 的 TYPE_PARAM 节点和 TYPE_PARAM_OF 边，并在 `analyzer.go` 接入 ACCEPTS / RETURNS / FIELD_OF_TYPE / PANICS_WITH / CALLS / CONSTRAINS / TYPE_ASSERTS / CONVERTS_TO 产出，`analyzerVersion` 升级为 `javajdt-w5`。同时升级 analyzer mock LSP、Java spike fixture 与 ADR-0003 Java 覆盖矩阵。

Java JDT 当前累计覆盖：11 个 NodeType（不含 UNSPECIFIED）与 15 个 EdgeType（不含 UNSPECIFIED）。W5 新增边的 provenance 已按分级产出：Tier 1 为 `static`，generic bound 为 `heuristic_java_generic_bound`，cast 双边为 `heuristic_java_cast_regex`。

## 闭环结论

已完成 W5 目标；未实施 READS / WRITES / CAPTURES（按设计留给 W6），未改 Analyzer interface / Registry / Router / config，未触碰 rustanalyzer 与 worker 执行链路。Git commit 已尝试但被 sandbox 拦截：真实 git index 位于父仓库 `.git/worktrees/code-scalpel.w5-gpt55h/index.lock`，当前权限返回 `Read-only file system`，因此本次变更保留在工作区未提交。
