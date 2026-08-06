# 01 需求分析

## 文档信息

- Task ID: 202605271320-v1.3-phaseb3-cpg-enrich
- 需求标题: Phase B3 Joern CPG 到 IR 边类型增强
- 日期: 2026-05-27
- 负责人: Codex
- 关联需求/工单: `brief.md`

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 需要把 Joern v4 的 Rust / C / C++ / Python CPG 结果转换为 ADR-0004 词表下的统一 IR。Go Worker 已能输出较丰富的跨语言基线边类型，Joern 路线目前边覆盖偏弱。

### 1.2 触发原因

W1 benchmark 实测 Joern rust2cpg / c2cpg / pysrc2cpg 在 fixture 上只输出 6 类 IR 边：`CONTAINS` / `DEFINES` / `REFERENCES` / `CFG_NEXT` / `CFG_TRUE_BRANCH` / `CFG_FALSE_BRANCH`。Joern CPG 节点 properties 已含部分语义信息，但现有 `cpg-to-ir.sc` 主要依赖 CPG edge label，未充分利用节点属性。

### 1.3 当前痛点

- `CALL` 节点的 `methodFullName` 没有被主动解析为 `CALLS`。
- `IMPORT` 节点存在时，如果 frontend 没有发 `IMPORTS` edge，IR 不会产生 `IMPORTS`。
- `TYPE_DECL` 的继承信息只检查少量 property 名称，弱 frontend 可能使用其他字段。
- 参数和返回类型可能只存在于 `METHOD` / 参数 / 返回节点属性中，未通过 `EVAL_TYPE` edge 暴露时会丢失 `ACCEPTS` / `RETURNS`。

## 2. 目标与非目标

### 2.1 目标

- 只修改 `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`，从 Joern CPG 节点 properties 派生更多 IR 边。
- 在 tokio fixture 上把 edge type count 从旧版 6 类提升到至少 10 类。
- 新增或补强 `CALLS` / `IMPORTS` / `IMPLEMENTS` / `EXTENDS` / `ACCEPTS` / `RETURNS` 的推导路径。
- 保留现有 6 类边，不让 `CONTAINS` 等结构边数量大幅下降。
- 所有新边继续经过 `Mapping.edgeAllowed` 和既有 dedup 逻辑。

### 2.2 非目标

- 不修改 Go shim、Dockerfile、docker-compose、proto 或 ADR 词表。
- 不引入新的 EdgeType。
- 不修改 Joern frontend 或 fixture 生成流程。
- 不做 git commit。

## 3. 输入与输出

### 3.1 输入

- 用户输入: Phase B3 brief、指定脚本、mapping 文档、仓库工作流要求。
- 系统输入: Joern v4 生成的 CPG binary。
- 依赖输入: ADR-0004 domain / range 约束、现有 `cpg-to-ir-test.sh` 验证脚本。

### 3.2 输出

- 数据输出: richer IR protobuf binary，包含更多 ADR edge type。
- 日志/指标输出: `cpg-to-ir.sc` stderr 中的 `edge_types` 与 `edge_type.<NAME>` 统计。

## 4. 影响范围

### 4.1 涉及模块

- `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`
- `agentic/tasks/202605271320-v1.3-phaseb3-cpg-enrich/` 任务文档

### 4.2 涉及接口

- 无外部接口变更；IR protobuf schema 不变。

### 4.3 涉及配置

- 无配置变更。

### 4.4 涉及数据/存储

- 输出 IR 中边数量和边类型分布会增加。

### 4.5 涉及部署/运维

- 无部署变更。

## 5. 约束条件

- 技术约束: 新边必须符合 ADR-0004 domain / range；脚本需兼容 Joern v4 shell 可运行的 Scala 代码。
- 兼容性约束: 不破坏旧 edge-label based mapping；保留 self-loop 与 strict-one dedup。
- 验证约束: 必须用 tokio fixture 跑 `cpg-to-ir-test.sh` 并对比新旧 edge type count。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Joern 不同 frontend property 名称不一致 | 部分语言提升不足 | 中 | 使用多 property 名称 fallback，并保留原 edge label 路径 |
| `methodFullName` 指向外部方法，CPG 内无对应 `METHOD` 节点 | `CALLS` 数量低于预期 | 高 | 只在本 CPG 可解析到 callable 时发边，避免伪造节点 |
| 类型字符串与 `TYPE_DECL.fullName` 不完全一致 | `ACCEPTS` / `RETURNS` 推导不足 | 中 | 建立 fullName、name 与归一化 key 的类型索引 |
| 新增 fallback 产生重复边 | edge 数量膨胀 | 中 | 继续使用 exact dedup 与 strictSourceOut 约束 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | tokio fixture edge type count | 新版 `cpg-to-ir-test.sh /tmp/tokio-ir-b3.bin` 输出 `edge_types >= 10` |
| AC-2 | 旧边保留 | `CONTAINS` / `DEFINES` / `REFERENCES` / CFG 三类分支仍存在，`CONTAINS` 不大幅下降 |
| AC-3 | 词表合规 | 新增边全部通过 `Mapping.edgeAllowed`，Go proto.Unmarshal 验证通过 |
| AC-4 | 交付文档 | `01-05` 与 `commands.md` 落盘 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: 实际提升以上机验证为准。
- 是否存在阻塞: 暂无。
