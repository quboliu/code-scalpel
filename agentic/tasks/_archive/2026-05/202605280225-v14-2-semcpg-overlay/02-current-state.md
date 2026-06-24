# 02 现状分析

## 文档信息

- Task ID: 202605280225-v14-2-semcpg-overlay
- 日期: 2026-05-28
- 负责人: Codex

## 1. 当前实现位置

核心脚本位于 `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`。当前文件 832 行，入口为:

```scala
@main def main(cpgPath: String, outPath: String, language: String): Unit = {
  val loadedCpg = importCpg(cpgPath, projectName, false).getOrElse(cpg)

  val graph = loadedCpg.graph
  val graphNodes = ...
  val graphEdges = ...
}
```

也就是说现状是在 `importCpg` 后立刻读取 raw graph nodes/edges，没有先运行 Joern 的二次语义 pass。

## 2. 已有 IR 转换能力

当前脚本已有以下能力:

- `AST`/`SOURCE_FILE` 派生 `CONTAINS`、`DECLARES`、`DEFINES`。
- `CALL` edge 与 `CALL.methodFullName` property 派生 `CALLS`。
- `REF` 派生 `REFERENCES`。
- `REACHING_DEF` 当前只尝试派生 `READS`，尚未同时派生 `WRITES`。
- `EVAL_TYPE`、参数/返回/成员 properties 派生 `ACCEPTS`、`RETURNS`、`FIELD_OF_TYPE`。
- `IMPORT` 节点 properties、`TYPE_DECL` 继承 properties 已有 fallback，但依赖 frontend 提供可解析目标。

Phase B3 tokio 实测结果为 `nodes=53409 edges=61364 edge_types=10`，新增类型来自 property fallback: `CALLS`、`ACCEPTS`、`RETURNS`、`FIELD_OF_TYPE`。

## 3. Joern 本地 API 观察

当前 worktree 未检出 `joern-install/`，但 `metrics/install.env` 指向 sibling worktree:

```text
/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202605270615-w1-joern-benchmark/joern-install/joern-cli
```

该安装为 Joern v4.0.548。jar class 与 `javap` 观察到可用 API:

- `io.joern.x2cpg.passes.base.TypeRefPass(cpg).createAndApply()`
- `io.joern.x2cpg.passes.callgraph.StaticCallLinker(cpg).createAndApply()`
- `io.joern.x2cpg.passes.callgraph.DynamicCallLinker(cpg).createAndApply()`
- `io.joern.x2cpg.passes.callgraph.NaiveCallLinker(cpg).createAndApply()`
- `io.joern.dataflowengineoss.passes.reachingdef.ReachingDefPass(cpg, 4000, DefaultSemantics()).createAndApply()`

`io.shiftleft.semanticcpg.Overlays` 只提供 overlay 名称的 append/remove/read，不是执行语义 overlay 的高层入口。

## 4. Cached CPG 状态

当前 worktree 下没有 `agentic/tasks/202605270615-w1-joern-benchmark/work/tokio/cpg.bin`。sibling worktree 有 W1 输出:

- `work/cpg/tokio-1.41.0.bin.zip`
- `work/cpg/cpp-mini.bin.zip`
- `work/cpg/spring-core-6.2.0.bin.zip`

brief 指定的准确路径和当前 worktree 状态不一致。后续验证需优先让 `cpg-to-ir-test.sh` 在当前 worktree 重建或复用 cached CPG；若受资源/路径限制无法覆盖四语言，需如实记录。

## 5. 已知问题与影响上下游

- 没有 overlay 时，`REACHING_DEF` 即使存在，也只产生读侧语义，`WRITES` 类型缺失。
- `DECLARES` 依赖 file 作为 AST/source edge 的 source；Joern 弱 frontend 可能只有节点 `filename` property，导致文件声明关系没有稳定落边。
- call link、type ref、reaching-def 等 pass 若未运行，后续 IR handler 即使支持对应 edge label，也没有足够输入。
- 任务目标要求 14 类边，单靠 B3 property fallback 的 10 类不够。
