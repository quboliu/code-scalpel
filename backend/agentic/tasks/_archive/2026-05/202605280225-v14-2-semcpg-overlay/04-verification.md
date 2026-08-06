# 04 验证记录

## 文档信息

- Task ID: 202605280225-v14-2-semcpg-overlay
- 需求标题: v1.4 #2 Joern SemanticCpg overlay 二次扩边
- 日期: 2026-05-28
- 负责人: Codex（实现）+ Claude（复核验证）

## 1. 验证方法

用 benchmark harness 在**同一个真实 tokio CPG**上对比旧脚本（main HEAD）与新脚本（本任务），隔离脚本变更本身的扩边效果：

- 样例: `internal/bootstrap/assets/tokio-1.41.0.zip` 解包后真实 Rust 源码
- frontend: 本地 Joern v4.0.548 `rust2cpg` 生成 CPG（53409 节点，rust2cpg 对 tokio 有 17350 个 TryExpr 等未支持 warning，属已知不完整，两脚本同 CPG 对比公平）
- 转换: `joern --script cpg-to-ir.sc --param cpgPath=<cached> --param language=rust`
- 校验: Go `proto.Unmarshal` 统计节点/边/边类型

## 2. 对比结果（同一 CPG，53409 节点）

| | Baseline（main HEAD 旧脚本） | 新脚本 |
| --- | --- | --- |
| 边类型数 | 10 | **17** |
| 总边数 | 61364 | 106863 |

### 2.1 新增 7 类边

`DECLARES=3736`、`INSTANTIATES=1321`、`LAUNCHES=749`、`READS=14469`、`RECEIVES_FROM=71`、`SENDS_TO=170`、`WRITES=11305`

### 2.2 已有边增强（call linker + CfgCreationPass 生效）

- `CALLS`: 2374 → 6482（静态/动态/naive call linker 解析了更多调用目标）
- `CFG_NEXT`: 239 → 9809（CfgCreationPass 补齐控制流）

### 2.3 零回归

所有 baseline 边类型在新输出中均存在且计数 ≥ 原值：ACCEPTS=124、CFG_FALSE=74、CFG_TRUE=413、CONTAINS=47334、DEFINES=5148、FIELD_OF_TYPE=473、REFERENCES=5037、RETURNS=148 完全一致；CALLS / CFG_NEXT 增加。

### 2.4 overlay pass 全部执行成功（stderr）

```
semantic_overlay.type-ref=ok           semantic_overlay.static-call-linker=ok
semantic_overlay.type-hierarchy=ok     semantic_overlay.dynamic-call-linker=ok
semantic_overlay.alias-linker=ok       semantic_overlay.naive-call-linker=ok
semantic_overlay.field-access-linker=ok  semantic_overlay.reaching-def=ok
semantic_overlay.cfg-creation=ok
```

9 个 pass 全 ok 无崩溃，最慢 reaching-def 333ms，overlay 总开销 < 1s。

## 3. 语义合理性

tokio 是异步运行时，新脚本派生的 `LAUNCHES=749`（task spawn）/ `SENDS_TO=170`（channel send）/ `RECEIVES_FROM=71`（channel recv）正对应 tokio 的核心语义场景，说明 call-pattern 派生在真实代码上有效，而非凭空造边。Rust 由 10 类边升到 17 类，达到 v1.3 跨语言质量 baseline 目标（17 类）。

## 4. 待补充验证（部署后）

本节为脚本层离线对比。部署后需重建 worker-joern 镜像（含新脚本）+ recreate 4 个 joern worker（主仓库执行），re-queue 真实样例（tokio/redis/leveldb/fastapi）确认新边写入 Neo4j 且前端图谱可见 —— 见 05-delivery.md 部署验证段。
