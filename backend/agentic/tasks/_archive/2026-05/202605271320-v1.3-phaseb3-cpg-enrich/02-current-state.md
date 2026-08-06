# 02 现状分析

## 文档信息

- Task ID: 202605271320-v1.3-phaseb3-cpg-enrich
- 需求标题: Phase B3 Joern CPG 到 IR 边类型增强
- 日期: 2026-05-27
- 负责人: Codex

## 1. 当前实现位置

- 主要脚本: `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`
- 验证脚本: `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir-test.sh`
- 语义映射说明: `agentic/tasks/202605270615-w1-joern-benchmark/02-cpg-to-adr-mapping.md`
- 词表约束: `docs/adr/0004-vocabulary-domain-range.yaml`

## 2. 关键路径

1. `cpg-to-ir-test.sh` 确保 Joern 安装与 tokio fixture / CPG binary 存在。
2. Joern shell 通过 `--script cpg-to-ir.sc` 载入 CPG。
3. `cpg-to-ir.sc` 遍历 `graphNodes` 与 `graphEdges`。
4. 节点通过 `Mapping.nodeType` 映射为 IR node。
5. 边主要通过 CPG edge label 映射为 IR edge。
6. `addEdge` 用 `Mapping.edgeAllowed` 做 domain / range 校验。
7. dedup 阶段去重 exact edge，并对 `ACCEPTS` / `FIELD_OF_TYPE` / CFG true / false 做 source 出度约束。
8. 脚本编码为 IR protobuf binary，并输出 edge type 统计。

## 3. 现有边转换行为

- `AST` / `CONTAINS` / `SOURCE_FILE` 转为 `DECLARES` / `CONTAINS` / `DEFINES` 或 promoted `CONTAINS`。
- CPG `CALL` edge 转为 `CALLS`，但弱 frontend 不一定 emit `CALL` edge。
- CPG `IMPORTS` edge 转为 `IMPORTS`，但 Rust / Python 常见的是 `IMPORT` 节点而非 edge。
- `REF` 转为 `REFERENCES`。
- `REACHING_DEF` 粗略转为 `READS`。
- `EVAL_TYPE` 根据 source node type 转为 `FIELD_OF_TYPE` / `ACCEPTS` / `RETURNS` / `REFERENCES`。
- `CFG` / `CONDITION` / `TRUE_BODY` / `FALSE_BODY` 转 CFG 边。
- `TYPE_DECL.inheritsFromTypeFullName` 现有一段 property-derived 逻辑，但 property 名称覆盖较窄。

## 4. 已知问题

- 弱 Joern frontend 不 emit 语义 edge label 时，现脚本无法从节点属性补齐。
- `CALL` 节点已被映射为 `BASIC_BLOCK`，但其 `methodFullName` 未主动用于定位 callee。
- `IMPORT` 节点未映射为 IR node，不能直接作为 `IMPORTS` source；需要从 AST 找 enclosing file / package。
- 类型解析只用 `typeByFullName` 的 `qualifiedName` 和 `name`，对签名、数组、指针、引用、泛型包裹等格式不够稳健。
- `Mapping.edgeAllowed` 当前 `IMPLEMENTS` source 允许 Interface，会比 ADR-0004 宽；本任务不改词表，只在推导时尽量选择符合 ADR 的 source / target。

## 5. 影响上下游

- 上游: Joern v4 rust2cpg / c2cpg / pysrc2cpg 的 CPG property 输出。
- 下游: IR protobuf 消费方将看到更多边类型，schema 不变。
- 风险边界: 所有新增边若无法解析到已有 IR node，则不产边，避免输出悬空引用。

## 6. 结论

现有脚本已有通用反射读取、AST parent、enclosing callable、类型索引、edgeAllowed 与 dedup 基础设施。Phase B3 可以在现有结构中追加 property-derived 推导函数，控制改动范围在单脚本内。
