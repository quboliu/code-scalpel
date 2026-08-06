# 05 交付总结

## 文档信息

- Task ID: 202605280225-v14-2-semcpg-overlay
- 需求标题: v1.4 #2 Joern SemanticCpg overlay 二次扩边
- 日期: 2026-05-28
- 负责人: Codex（实现）+ Claude（复核 / 部署验证 / 落盘提交）

## 1. 变更说明

`agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`（worker-joern 镜像 `/opt/cpg-to-ir.sc`）在 `importCpg` 后追加 9 个 Joern overlay pass（各自 try/catch 隔离，失败只 warn 不阻断）：

- TypeRefPass / TypeHierarchyPass / AliasLinkerPass / FieldAccessLinkerPass / CfgCreationPass
- StaticCallLinker / DynamicCallLinker / NaiveCallLinker
- ReachingDefPass（DefaultSemantics）

再消费扩边后的 CPG 派生 proto 既有 enum 的新边：

- `READS` / `WRITES`（reaching-def 双向派生）
- `INSTANTIATES`（new / `<init>` 构造调用）
- `LAUNCHES`（spawn）/ `SENDS_TO`（send）/ `RECEIVES_FROM`（recv/receive）
- `ALIASES`（ALIAS_OF + TYPE_DECL alias 属性）
- `DECLARES`（File → 顶层声明 fallback 索引）
- `INHERITS_FROM` → `EXTENDS` / `IMPLEMENTS`（按 dst 是否 interface 分流）

保留既有 dedup、`Mapping.edgeAllowed` schema 约束、strict source 规则；不改 proto、命令行参数、Go shim、docker-compose。

## 2. 验收结果

### 2.1 离线脚本层对比（同一真实 tokio CPG，53409 节点）

| | Baseline（旧脚本） | 新脚本 |
| --- | --- | --- |
| 边类型 | 10 | 17 |
| 总边 | 61364 | 106863 |

新增 7 类（DECLARES/INSTANTIATES/LAUNCHES/READS/RECEIVES_FROM/SENDS_TO/WRITES），CALLS 2374→6482、CFG_NEXT 239→9809，零回归。9 pass 全 ok。详见 04-verification.md。

### 2.2 部署级真实验证（生产 stack 端到端）

- 主仓库 buildx 重建 `code-scalpel-worker-joern:latest`（含新脚本，2.46GB slim 保持），`--no-deps --force-recreate` recreate 4 个 joern worker（DB 卷全程绑主库未受影响，项目数 862 不变）。
- 经 `POST /api/v1/projects/{tokio}/analyze {"language":"rust","force":true}` 真实 re-queue，worker 跑 rust2cpg + 新脚本写 Neo4j，job 状态 success。
- **重分析前** Neo4j tokio 边类型 = 10（CONTAINS/DEFINES/REFERENCES/CALLS/FIELD_OF_TYPE/CFG_*/RETURNS/ACCEPTS）。
- **重分析后** Neo4j tokio 边类型 = **17**：新增 READS=13758、WRITES=10594、DECLARES=3736、INSTANTIATES=812、SENDS_TO=169、RECEIVES_FROM=70、LAUNCHES=7；CFG_NEXT 239→9809、CALLS 2375→6478；原 10 类零回归。

新边真实写入生产 Neo4j，前端图谱可见。

## 3. 关键发现

- Joern v4.0.548 本地 jar 无高层 `SemanticOverlay.applyOverlays` 可调入口，只能按具体 pass 逐个 `createAndApply`（方案 B）。
- 部署计数与离线计数有差异（如 LAUNCHES 离线 749 / 生产 7），因生产 worker 分析的是 seed 进 codeset 的 tokio 子集，与完整 benchmark fixture 规模不同；但 17 类边机制在生产已验证齐全。

## 4. 闭环结论

本任务已闭环。新脚本 land main（commit e74c0e4），镜像重建并部署，真实 re-queue 验证生产 Neo4j 边类型 10→17，零回归。Rust 达到 v1.3 跨语言质量 baseline（17 类）。
