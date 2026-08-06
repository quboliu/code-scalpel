# W1 Track B — Joern multi-lang benchmark

## 你的任务

装 Joern v4 → 跑三个 fixture（spring-core / tokio / 一个 C++ mini）→ 用 `joern-export --format=neo4jcsv` 拿 CPG → **估算 CPG 到 ADR-0004 词表的 mapping 工作量**。

W1 结束这是关键决策点输入：**走 B-core 自建多 worker，还是走 C Joern 一刀切**。

## 强约束

1. **不修改 Code Scalpel 主仓库**。Joern 装在 host 或临时 docker container，benchmark 脚本放 `agentic/tasks/202605270615-w1-joern-benchmark/`
2. **不许凭印象点评**。每个数字必须实测
3. read-only on Code Scalpel 主代码

## 交付清单

放在 `agentic/tasks/202605270615-w1-joern-benchmark/`：

1. **`install.sh`** — 装 Joern 的脚本（含版本 pin）
2. **`bench.sh`** — benchmark 脚本：依次跑 3 个 fixture，记录耗时 / 内存 / CPU
3. **`01-results.md`** — 实测结果：
   - Joern 安装 / 启动时间
   - 每个 fixture 的 Joern 分析耗时 + CPG 大小
   - `joern-export --format=neo4jcsv` 产出的 CSV 节点数 / 边数 / 文件大小
   - 所有 CPG NodeType / EdgeType 出现频次的统计
4. **`02-cpg-to-adr-mapping.md`** — 关键文档：
   - 列出 Joern CPG 出现的所有 NodeType 和对应 ADR-0004 NodeType（或 N/A）
   - 列出所有 EdgeType 和对应 ADR-0004 EdgeType（或 N/A）
   - 估算 mapping 实施工作量：是简单 rename 还是需要 schema 转换还是干脆不能 mapping
5. **`03-decision.md`** — 一页结论：
   - 走 C 路线（Joern 一刀切）合适的语言（C/C++/Java/JS/Py/Kotlin 哪些 OK）
   - 走 B-core 路线（自建多 worker）剩下的语言（Rust/Go/TS）
   - 总体推荐 + 理由

## 测试 fixture

| Fixture | 路径 |
|---|---|
| spring-core 6.2.0 (Java) | `internal/bootstrap/assets/spring-core-6.2.0.zip` |
| tokio 1.41.0 (Rust) | `internal/bootstrap/assets/tokio-1.41.0.zip`（但 Joern 不一定支持 Rust，验证一下） |
| **任选 1 个 C++ 项目**（推荐：fmt / spdlog / 小的 cpp 项目） | 自己拉 |

## Joern 安装

参考：https://docs.joern.io/installation

```bash
mkdir -p joern-install && cd joern-install
wget https://github.com/joernio/joern/releases/latest/download/joern-cli.zip
unzip joern-cli.zip
./joern-cli/joern --help
```

需要 JDK 21。

## 关键命令

```bash
# 分析项目
./joern --src=/path/to/spring-core --language=javasrc

# 导出 CPG
./joern-export --repr=all --format=neo4jcsv --out=./cpg-out
```

输出会产生 nodes-*.csv / edges-*.csv 文件。统计 schema：

```bash
# 列出所有 NodeType
for f in cpg-out/nodes-*.csv; do
  head -1 $f | head
  basename $f
done

# 列出所有 EdgeType
for f in cpg-out/edges-*.csv; do
  basename $f
done
```

## ADR-0004 词表参考

`docs/adr/0004-vocabulary-domain-range.yaml` 当前 21+ 类边：
CONTAINS / DEFINES / DECLARES / IMPORTS / IMPLEMENTS / EXTENDS / EMBEDS /
ALIASES / UNDERLYING / CONSTRAINS / TYPE_PARAM_OF / FIELD_OF_TYPE /
PROMOTES / CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH / CALLS /
ACCEPTS / RETURNS / READS / WRITES / TYPE_ASSERTS / LAUNCHES / DEFERS /
CAPTURES / SENDS_TO / RECEIVES_FROM / SELECTS

CPG schema 见：https://cpg.joern.io/

## 决策标准（你的 03-decision.md 用）

- 如果 ≥ **15 类边** 能从 Joern CPG **简单 mapping** 出来 → 走 C 路线（Joern 一刀切）
- 如果只能 mapping 8-12 类边 → 走 B-core（Joern 作 fallback 兜底）
- 如果 mapping 难度大（schema 差异严重）→ 走 B-core，Joern 弃

## 验收基线

- ✅ Joern 装上、3 个 fixture 跑通
- ✅ CPG NodeType / EdgeType 全列出
- ✅ mapping 表给出每条边的工作量估算
- ✅ 03-decision.md 给出明确推荐

## 上下文

- 项目根：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel`
- 调研文档：`agentic/tasks/202605270849-static-analyzer-survey/06-research-v3.md`
- 兄弟任务：`agentic/tasks/202605270615-w1-sootup-poc/`（Track A 跑 SootUp 同期）

完成后 return 一句话总结：Joern 能给我们 ADR-0004 词表里多少类边？走 C 还是 B-core？
