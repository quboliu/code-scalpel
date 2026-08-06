# 02 现状 — Java cgnode 悬空边根因（一手代码证据）

## 悬空边断言点
- `pkg/ircontract/invariants.go:51,94-98`：`no_dangling_edge` 不变量——边 source/target 必须指向
  已声明节点，否则 Violation。
- `tests/graphtest/invariants.go:24-30`：`AssertValidIR` 包装为 `t.Fatal`。

## bug 位置
- `pkg/ir/java_converter.go:125-136`：CALLS 边直接 `SourceId: fmt.Sprintf("cgnode:%d", edge.From)` /
  `TargetId: cgnode:%d`，**从不创建 cgnode:<id> 节点** → 悬空。

## 数据形态（决定可否重建为真实节点）
- `pkg/analyzer/common/types.go:45-57`：`CallGraphNode{ID int; Function string; Package string}`。
- `pkg/analyzer/java/collector.go:160-174`：Java 填 `Function = "<Class>.<Method>"`，
  `Package = class.Package`，每方法一节点。
- converter:82 方法节点 ID = `method:<pkgPath>.<Class>.<Method>`；而 `pkgPath == class.Package`
  （collector 按 pkgName 分组、`class.Package == pkgName`）。
- **结论：`method:<node.Package>.<node.Function>` 精确等于已声明方法节点 ID** → 可无损重建。

## 正确范式（Go converter 既有做法，照抄）
- `pkg/analyzer/golang/ir_converter.go:365-423`：先遍历 `CallGraph.Nodes` 建 `cgNodeToTarget`
  映射（命中既有 func/method 节点则复用，否则补建合成节点 + 包 CONTAINS 边），CALLS 边只对
  source/target 均解析成功者落边（414-415 跳过空）。

## 写图阶段补偿为何不救
- `pkg/graph/neo4j/writer.go:659-717`：stub 补偿仅在 source 存在时触发；Java cgnode 边 source 本身
  不存在 → orphan 边静默 DROP（708-716）。即线上 Java 当前 CALLS 边数 ≈ 0（全被丢）。

## 影响判断
属 **converter 阶段缺陷**（非写图补偿不足）。修 converter 即根治：既消除悬空、又让 Java 首次
获得连到真实方法节点的 CALLS 边。
