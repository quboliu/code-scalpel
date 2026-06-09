# 01 需求 — IR 良构契约收敛（候选1，improve-codebase-architecture grilling 产出）

级别：P（动 IR 写入路径词表）

## 背景
合入 feat/complete-test-system 后，"IR 结构不变量检测"散在两个模块且已分叉：
- pkg/graph/neo4j/validate_ir.go::validateIR（写入门）：node-type + dup(warn-only)。
- tests/graphtest/invariants.go::CheckIR（测试契约）：节点+边+dup(硬违规)+dangling+vocab+out-degree。
分叉点：dup-id（warn vs fatal）、dangling（normalize vs 拒绝）。两边复用同一 vocab 原子，但**组合各抄一份**。

## 目标
抽出单一「IR 良构契约」深模块（纯检测），写入门与测试契约共用同一检测，策略（fatal/warn/normalize）留在消费者。deletion test 通过：删重复，复杂度集中。

## 约束（grilling 钉死）
- 写路径对 orphan 边是 **normalize（emit stub / drop）非拒绝**，Go SSA 合成边必需——检测器只检测不拒边，写路径保留 normalize。
- 等价重构：写路径行为不变（unit + live re-ingest 验证）。
