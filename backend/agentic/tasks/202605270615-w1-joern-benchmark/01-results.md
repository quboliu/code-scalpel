# Joern multi-lang benchmark — 实测结果

## 环境

- Joern v4.0.548（脚本中 pin）
- JDK 21.0.11+10
- 主机 ARM64 Linux

安装耗时：~30s（download + extract）；冷启动 `joern --help` ~9s（JVM + Scala REPL）。

## fixture 测试结果

### spring-core 6.2.0 (Java) — ⚠️ 分析成功，joern-export 失败但 joern script 绕开

| 指标 | 数值 |
|---|---|
| 分析耗时（javasrc2cpg） | 10.25s |
| 峰值 RSS | 1.77 GB |
| CPG 文件大小 | 4.39 MB |
| **总节点** | **338,818** |
| **总边** | **2,252,059** |

Top 边类型（前 10）：

| EdgeKind | count |
|---|---|
| REACHING_DEF | 508,539 |
| AST | 307,526 |
| EVAL_TYPE | 216,323 |
| CONTAINS | 207,282 |
| CFG | 193,022 |
| POST_DOMINATE | 184,031 |
| DOMINATE | 183,434 |
| ARGUMENT | 136,177 |
| CDG | 91,951 |
| CALL | 73,066 |

**joern-export 失败原因**：Joern v4 `DdgGenerator.addEdgesToCapturedIdentifiersAndParameters` 处理 lambda / method ref 时 NPE（`NoSuchElementException: next on empty iterator`）。所有 `--repr=`（all / cpg / ast / cfg）都触发 reachingdef pass 因此都失败。

**绕开方法**：直接用 Joern shell `--script` 跑 Scala 脚本读 CPG，bypass joern-export pipeline。本次结果就是这样拿的。

### tokio 1.41.0 (Rust) — ✅ joern-export 成功

| 指标 | 数值 |
|---|---|
| 总节点 | 171,758 |
| 总边 | 107,267 |

边类型分布：

| EdgeKind | count |
|---|---|
| AST | 68,102 |
| ARGUMENT | 26,543 |
| RECEIVER | 5,974 |
| REF | 5,037 |
| REACHING_DEF | 711 |
| CONDITION | 413 |
| TRUE_BODY | 413 |
| FALSE_BODY | 74 |

**关键发现**：Joern v4 的 Rust frontend（rust2cpg）能成功处理 tokio 1.41.0 全量。但生成的边类型不如 Java 完整（无 CFG 主线 / 无 EVAL_TYPE / 无 CDG）。

### cpp-mini (C) — ✅ joern-export 成功

| 指标 | 数值 |
|---|---|
| 总节点 | 306 |
| 总边 | 264 |

边类型：AST 150 / ARGUMENT 58 / REF 31 / BINDS 12 / REACHING_DEF 7 / IMPORTS 6

## 与 SootUp Track A 对比（Java）

| 维度 | Joern (spring-core) | SootUp (spring-core) |
|---|---|---|
| 分析耗时 | 10.25s | 2.79s（**~4x 更快**） |
| CPG/IR 输出节点数 | 338,818 | 117,297 |
| 输出边数 | 2,252,059 | 241,750 |
| joern-export 稳定性 | ❌ 在 lambda/method ref 上 NPE | n/a（自产 JSON） |
| 内存峰值 | 1.77 GB | 1.27 GB |
| 边类型粒度 | 15 类（含 AST/CFG/dataflow/dominate）| 6 类（POC，可扩到 10+） |

Joern 的 dataflow + dominate 边是 SootUp POC 没暴露的；但 Joern 的 export pipeline 在 production Java 上 **不稳定**。

## 结论

见 `03-decision.md`。
