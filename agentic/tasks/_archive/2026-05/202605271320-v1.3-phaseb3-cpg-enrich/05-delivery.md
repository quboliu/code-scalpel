# 05 交付总结

## 文档信息

- Task ID: 202605271320-v1.3-phaseb3-cpg-enrich
- 需求标题: Phase B3 Joern CPG 到 IR 边类型增强
- 日期: 2026-05-27
- 负责人: Codex

## 1. 变更说明

本次只修改 `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` 与本任务交付文档。脚本新增对 Joern v4 `propertiesMap` 的读取支持，并在原 edge-label mapping 之外增加 property-derived fallback：从 `CALL.METHOD_FULL_NAME` 推导 `CALLS`，从参数和返回节点类型属性推导 `ACCEPTS` / `RETURNS`，从 `MEMBER.TYPE_FULL_NAME` 推导 `FIELD_OF_TYPE`，并扩展 `TYPE_DECL` 继承属性和 `IMPORT` 属性的解析路径。所有新增边仍通过 `addEdge`、`Mapping.edgeAllowed` 和既有 dedup 逻辑。

## 2. 关键发现

- Joern v4 Rust CPG 的关键属性不暴露为 `methodFullName()` / `typeFullName()` no-arg getter，而是在 `propertiesMap` 中以 `METHOD_FULL_NAME` / `TYPE_FULL_NAME` 等 key 存放。
- 修复 `Reflect.first` 后，现有节点属性、调用目标和类型名才能被读取；这是 Phase B3 能提升边类型的必要前提。
- tokio fixture 没有 `IMPORT` 节点，也没有可命中的继承层级，因此本次实测新增类型集中在 `CALLS` / `ACCEPTS` / `RETURNS` / `FIELD_OF_TYPE`。

## 3. 验证结果

已运行强制 tokio fixture:

```bash
cd agentic/tasks/202605270615-w1-joern-benchmark
./cpg-to-ir-test.sh /tmp/tokio-ir-b3.bin
```

结果从旧版 `nodes=53409 edges=58246 edge_types=6` 提升到新版 `nodes=53409 edges=61364 edge_types=10`。新增统计为 `CALLS=2374`、`ACCEPTS=124`、`RETURNS=148`、`FIELD_OF_TYPE=473`。`CONTAINS=47334` 保持不变，Go `proto.Unmarshal` verifier 通过。

## 4. 未完成项

- 未跑 C / C++ / Python fixture；当前 work 目录只有 tokio CPG。脚本逻辑已按 Phase B3 覆盖 rust / c / cpp / python 的共同 property fallback，但跨语言实际数量还需在对应 cached CPG 可用后补测。

## 5. 闭环结论

Phase B3 的强制验收已闭环：tokio fixture 边类型从 6 类提升到 10 类，达到 `>= 10` 目标。按用户要求未执行 git commit。
