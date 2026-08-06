# Track B 暂停状态（关机前快照）

## 已完成

- ✅ Joern v4.0.548 + JDK 21 安装（`joern-install/`）
- ✅ install.sh / bench.sh 脚本写好
- ✅ 3 个 fixture 都跑了一遍 analyze + export，metrics 落盘（`metrics/` `stats/`）

## 关键中间数据

### spring-core 6.2.0 (Java) — ❌ 失败

```
node_files=0  edge_files=0  csv_bytes=0
```

`joern-export --format=neo4jcsv` 没产 CSV。Codex 注释提到 "joern-export 要求输出目录不存在，脚本预创建了 fixture 输出目录"。**修复方法**：bench.sh 里删掉 fixture 输出目录预创建，或者 export 前 rm -rf 该目录。

### tokio 1.41.0 (Rust) — ✅ 成功！

```
node_files=19  edge_files=8
node_rows=171,758  edge_rows=107,267  csv_bytes=13.5 MiB
```

**重大发现：Joern v4 的 Rust frontend 能跑 tokio**（v1 v2 调研里以为 Joern 不支持 Rust，是错的）。

边类型分布：
```
AST           68,102
ARGUMENT      26,543
RECEIVER       5,974
REF            5,037
REACHING_DEF     711   ← Joern 暴露 dataflow!
CONDITION        413   ← CFG
TRUE_BODY        413   ← CFG TRUE
FALSE_BODY        74   ← CFG FALSE
```

### cpp-mini (C++) — ✅ 成功

```
node_rows=306  edge_rows=264  csv_bytes=42 KiB
```

边类型：AST 150, ARGUMENT 58, REF 31, BINDS 12, REACHING_DEF 7, IMPORTS 6

## CPG → ADR-0004 mapping 初步

| Joern CPG EdgeKind | 对应 ADR-0004 | 难度 |
|---|---|---|
| `AST` (父子) | CONTAINS（部分） | 中：AST 父子和 CONTAINS 语义不完全一致 |
| `ARGUMENT` | ACCEPTS（参数→类型）or property | 中：ARGUMENT 是 callsite 而非 declaration |
| `RECEIVER` | CALLS 隐含的 self | 易：可合并进 CALLS |
| `REF` | REFERENCES（新边，建议加 ADR-0004 v1.2） | 易 |
| `REACHING_DEF` | READS / WRITES | 中：需识别 def/use 区分 |
| `CONDITION` | （新边）或 properties | 中 |
| `TRUE_BODY` / `FALSE_BODY` | CFG_TRUE_BRANCH / CFG_FALSE_BRANCH | 易：直接 rename |
| `BINDS` | DEFINES（部分） | 中 |
| `IMPORTS` | IMPORTS | 易 |

**初步判断**：CPG schema 与 ADR-0004 **方向相同**（节点 + 边模型），但 EdgeKind 命名差异较大，**mapping 工作量中等**（10 类边 × 各自写映射函数 + per-language 调整）。

## 仍缺的工作（下次继续）

1. **修 bench.sh export 目录预创建 bug**，重跑 spring-core 拿到 CSV 数据
2. 写 **01-results.md**（含完整三 fixture 数字）
3. 写 **02-cpg-to-adr-mapping.md**（用本文上面的 mapping 表细化）
4. 写 **03-decision.md** —— W1 关键决策点：
   - 选项 1：走 **B-core**（自建 Java/Rust/C++ worker），Joern 弃
   - 选项 2：走 **C 部分**（Java 自建 SootUp + C/C++/Python 走 Joern），多语言混合
   - 选项 3：走 **C 全量**（一切走 Joern），SootUp 也弃 —— 不推荐，因为 SootUp 实测 240x 速度优势

## 初步推荐（基于已有数据）

走 **选项 2 (混合路线)**：
- Java 走 SootUp（Track A 实测 2.79s vs Joern 5+ min 量级差）
- Rust 走 Joern（**Track B 实测 tokio 107K 边！**这超出预期；自建 Rust worker 也合理但需 v1.3 W3-W4 SootUp-级努力）
- C/C++ 走 Joern（跑通 cpp-mini，覆盖 C/C++ 比自建 libtooling 快）
- Python / TypeScript 走 Joern（覆盖在 Joern 内）
- Go 沿用现有 go/ssa pipeline

这能用 **2 个 worker**（Java SootUp + Joern 多语言）替换 **6 个 worker**，工程成本骤降。需要写 CPG → ADR mapping 层（Go server 端 ETL）。

## 恢复步骤

```bash
cd agentic/tasks/202605270615-w1-joern-benchmark/

# 1. 修 bench.sh，让 spring-core export 能跑通
# 2. 重跑 bench.sh（已装好的 Joern + JDK 不用重装）
# 3. 写 01-results.md / 02-cpg-to-adr-mapping.md / 03-decision.md
```

## 暂停时间

- 关机时间：2026-05-27 ~06:01 UTC（用户告知"马上关机"）
- 已用 codex tokens：未统计（在 codex-output.log 末尾可看）
- bkrj66knc task 已 TaskStop
