# v1.4 #2: Joern SemanticCpg overlay 二次扩边

> Joern v4 弱 frontend（rust2cpg / c2cpg / pysrc2cpg）当前实测 9-12 类边。
> Java SootUp 14 类，差距 2-5 类。Joern 有内置 SemanticCpg overlay passes
> 可以在 cpg.bin 加载后跑一次，增加节点和边语义信息。

---

## 0. Why

跨语言 baseline 17 类，实测：
- Rust tokio: 10 类
- C redis: 12 类
- C++ leveldb: 12 类
- Python fastapi: 9 类

差缺：CALLS（部分场景）/ IMPLEMENTS / EXTENDS / READS / WRITES（pysrc2cpg）/ DECLARES。

很多在 Joern 的 `SemanticCpg` overlay 跑完后自动派生：
- `CallLinker` pass：把 CALL 节点的 methodFullName 解析到具体 METHOD 节点（更稳的 CALLS）
- `TypeRefPass`：填 EVAL_TYPE 边（→ ACCEPTS/RETURNS/FIELD_OF_TYPE）
- `DataflowOverlay`：填 REACHING_DEF 边（→ READS/WRITES）
- `ImportsPass`：填 IMPORTS 边

cpg-to-ir.sc 目前直接 `importCpg(...)` 后遍历 raw CPG。改成先跑这些 overlay，再扫。

---

## 1. 目标

实测 4 个 Joern 输出语言每个 ≥ **14 类边**，对标 Java SootUp。

特别要补上：
- **READS/WRITES**（Python/C++/C 当前 0）
- **CALLS**（增加准确性，目前部分 callees 是 placeholder）
- **IMPORTS**（部分语言缺）

---

## 2. 实施

修 `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`：

```scala
@main def main(cpgPath: String, outPath: String, language: String): Unit = {
  val startNanos = System.nanoTime()
  val projectName = ...
  val loadedCpg = importCpg(cpgPath, projectName, false).getOrElse(cpg)

  // NEW：跑 SemanticCpg overlay passes 在提取前
  io.joern.x2cpg.passes.frontend.CallLinker.runOnPart(loadedCpg, ...)
  // 或更高层级：
  io.joern.dataflowengineoss.passes.reachingdef.ReachingDefPass.run(loadedCpg)
  // 或最简：跑 default semanticcpg overlay
  io.joern.console.cpgcreation.SemanticOverlay.applyOverlays(loadedCpg)

  // 然后原有遍历逻辑不变
  ...
}
```

具体 API 路径要看 Joern v4.0.548 实际 namespace —— codex 自己 grep
`agentic/tasks/202605270615-w1-joern-benchmark/joern-install/` 找。

如果 SemanticOverlay 跑完 CPG 有新边类型出现，原 cpg-to-ir.sc 的 edge
handler 会自动派生新 IR 边（比如 REACHING_DEF 自动转 READS/WRITES）。

如果 overlay 改的是节点 properties（不是 edge labels），原 property
fallback 逻辑（line 121-135）会自动捕获。

---

## 3. 验证

用 4 个本地 fixture（tokio / cpp-mini / requests-mini 等）：

```bash
cd agentic/tasks/202605270615-w1-joern-benchmark
./cpg-to-ir-test.sh /tmp/tokio-overlay.bin
# 对比新旧 edge_types 计数
```

**硬目标**：tokio ≥ **14 类边**（vs B3 后 10 类）；cpp-mini ≥ 14。

不能 regress 现有边数（如 tokio 53K 节点 / 61K 边不能掉太多）。

---

## 4. 关键约束

- **不动 worker-joern Dockerfile / Go shim**：cpg-to-ir.sc 是脚本，热改即可（重 build worker-joern 镜像）
- **不动 Java / TS 路径**
- **commit 中文**
- **不要 git commit**

---

## 5. 参考资料

| 资料 | 路径 |
|---|---|
| 现 cpg-to-ir.sc | `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` |
| 现 mapping | `agentic/tasks/202605270615-w1-joern-benchmark/02-cpg-to-adr-mapping.md` |
| Phase B3 实施 | `agentic/tasks/202605271320-v1.3-phaseb3-cpg-enrich/05-delivery.md` |
| Joern install | `agentic/tasks/202605270615-w1-joern-benchmark/joern-install/` |
| Joern v4 source | https://github.com/joernio/joern |

---

## 6. 完成后

写 01-05 + commands.md；不 git commit。
