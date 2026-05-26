# 05-交付：v1.2 W6 — Java JDT e2e in docker

> task-id：202605260957-v1.2-W6-java-e2e-docker

## 状态

⏳ 实施中

## 变更总览

> 由 codex 实施完成后回填。预期主要变更：
>
> - 新增 `cmd/spike-jdt/main.go` + `scripts/spike-java-e2e.sh` e2e harness
> - 新增 `pkg/analyzer/javajdt/module.go` / `expressions.go` / `lambdas.go`
> - 修改 `pkg/analyzer/javajdt/symbols.go` / `analyzer.go`（`analyzerVersion=javajdt-w6`）
> - 新增/修改 fixture：`module-info.java` / `Sample2.java` / `Sample.java`
> - 新增 `baseline/sample.ir.json` e2e 真跑 snapshot
> - 更新 ADR-0003：+1 NT + +6 ET + 5 stale 审计 + v0.5.0 history 行

## Java 累计覆盖

> 由 codex 实施完成后回填。预期：12 NodeType + 21 EdgeType（不含 UNSPECIFIED）。

## 闭环结论

> 待回填。明确：
> - 完成项
> - kickoff §5 EdgeType 22+ 差 1 项（CFG_NEXT 不强加，遵循 ADR §2.4）的 follow-up 处理
> - 是否需要 W7 Tier 1 升级（documentHighlight）的判定

## 下一步

> 待回填。预期：W7 启动 Rust rust-analyzer 实施。
