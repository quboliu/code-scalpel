# 03 方案设计

## 文档信息

- Task ID: 202605271320-v1.3-phaseb3-cpg-enrich
- 需求标题: Phase B3 Joern CPG 到 IR 边类型增强
- 日期: 2026-05-27
- 负责人: Codex

## 1. 设计目标

- 在不改变 IR schema 和 Joern CPG 生成流程的前提下，从节点 properties 派生更多 ADR-0004 边。
- 优先补齐弱 frontend 不发 edge label 的语义：`CALLS` / `IMPORTS` / `IMPLEMENTS` / `EXTENDS` / `ACCEPTS` / `RETURNS`。
- 保持新增逻辑可失败：找不到 source / target 时跳过，不制造虚假节点。
- 保持输出合规：所有边都经 `addEdge`、`edgeAllowed` 与 dedup。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 继续只依赖 Joern edge label，等待 frontend 变强 | 改动最小 | 无法解决 Rust / C / Python 只有 6 类边的问题 | 否 |
| B | 在 `cpg-to-ir.sc` 中扫描节点 properties，解析到现有 IR node 后发边 | 不改 CPG 生成，不改 schema，符合 brief 核心策略 | 需要维护多 frontend property fallback | 是 |
| C | 为缺失外部类型 / 方法创建 synthetic IR node | 可增加边数量 | 可能污染图谱，需新增 provenance / 合成策略，超出本期边界 | 否 |

## 3. 最终方案

### 3.1 方案说明

在现有 edge-label mapping 后，追加一组 property-derived 推导：

- 建立 callable 索引：用 `METHOD` / `FUNCTION` 节点的 `qualifiedName`、`name`、`method_full_name`、`fullName`、归一化名称建立查找表。
- 建立增强 type 索引：在现有 type index 基础上加入去指针、引用、数组、泛型参数后的 normalized key。
- `CALLS`: 遍历 CPG `CALL` 节点，读取 `methodFullName` / `name` / `code`，source 用 `enclosingCallableId`，target 用 callable 索引解析，成功时发 `CALLS`。
- `IMPORTS`: 遍历 `IMPORT` / `IMPORTS` 节点，source 从 enclosing file / package 解析，target 用 imported property 匹配 type 或 callable，成功时发 `IMPORTS`。
- `IMPLEMENTS` / `EXTENDS`: 扩展 `TYPE_DECL` inherited property 名称，继续按 source / target 节点类型选择 edge type。
- `ACCEPTS`: 优先从 `METHOD_PARAMETER_IN.typeFullName` / `dynamicTypeHintFullName` 等属性解析参数类型，source 是 parameter，target 是 type。
- `RETURNS`: 从 `METHOD_RETURN.typeFullName` 以及 `METHOD.methodReturnType` / `returnType` 等属性解析返回类型，source 是 result / method，target 是 type。

### 3.2 选择理由

- 方案符合 brief 指定的核心策略：不依赖 frontend emit edge labels，而是使用 CPG 节点 properties。
- 不扩大 schema 和下游消费者的兼容面。
- `edgeAllowed` 与 dedup 保持原有防线，降低误边风险。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `cpg-to-ir.sc` | 增加归一化索引、AST ancestor helper、property-derived edge 推导 |
| 接口 | 无 | IR protobuf schema 不变 |
| 配置 | 无 | 不改 Joern 安装与 fixture |
| 部署 | 无 | 不改运行环境 |
| 文档 | `01-05` / `commands.md` | 记录分析、设计、验证和闭环 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无 schema 变更，IR edge 数量和类型分布增加。
- 兼容性: 向后兼容。

### 5.2 数据结构变更

- 无持久化结构变更。

### 5.3 配置变更

- 无。

## 6. 兼容性影响

- 向后兼容: 保留原 edge label mapping。
- 前端兼容: 不涉及 UI。
- 数据兼容: protobuf schema 不变；新增边类型均为既有 enum。
- 部署兼容: 不改 Docker / compose / install 流程。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| property 名称覆盖不足 | edge type count 未达标 | 多名称 fallback，上机后按 stderr 统计补充 | `edge_type.*` 统计 |
| 名称归一化误匹配 | 产生错误语义边 | 只匹配现有 IR node；优先 fullName 精确匹配，再用保守 suffix/name fallback | 新增 edge 数量是否异常 |
| strictSourceOut 去掉部分 `ACCEPTS` | 参数多类型场景只保留一条 | 保持既有约束，不在本期改 cardinality 策略 | `ACCEPTS` 数量 |

## 8. 回滚方案

### 8.1 回滚条件

- tokio fixture 验证失败。
- `CONTAINS` 等旧边数量大幅下降。
- Joern shell 编译脚本失败。

### 8.2 回滚步骤

1. 恢复 `cpg-to-ir.sc` 到修改前版本。
2. 重新运行 `cpg-to-ir-test.sh /tmp/tokio-ir-b3.bin` 验证旧行为恢复。
3. 在 `05-delivery.md` 记录未闭环原因。

### 8.3 回滚影响

- 回到 6 类边左右的旧覆盖水平。

## 9. 验证方案

### 9.1 构建验证

- 通过 Joern shell 编译并执行 `cpg-to-ir.sc`。

### 9.2 测试验证

- 运行旧版 baseline 输出到 `/tmp/tokio-ir-b3-before.bin`。
- 修改后运行 `./cpg-to-ir-test.sh /tmp/tokio-ir-b3.bin`。
- 对比 stderr / Go verifier 输出的 edge type count。

### 9.3 冒烟验证

- 确认 Go proto.Unmarshal 成功。
- 确认 edge type count 至少为 10。

### 9.4 监控观察点

- `nodes`
- `edges`
- `edge_types`
- `edge_type.CONTAINS`
- 新增 `edge_type.CALLS` / `IMPORTS` / `IMPLEMENTS` / `EXTENDS` / `ACCEPTS` / `RETURNS`

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 只改 `cpg-to-ir.sc` 和本任务文档。
- 需补充事项: 实际 CPG property 覆盖需以上机验证统计为准。
