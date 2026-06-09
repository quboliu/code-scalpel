# 03 设计 — Java CALLS 边复刻 Go cgNodeToTarget 范式

## 方案（照抄 Go converter 既有正确范式，最小改动）
替换 `java_converter.go:125-136` 的 call-graph 段：

1. 建 `declared map[string]bool`：遍历已生成 `ir.Nodes` 收集所有节点 ID。
2. 建 `pkgNodeByPath map[string]string`：`pkg.PkgPath -> "pkg:"+PkgPath`（供合成节点的 CONTAINS 边）。
3. 遍历 `CallGraph.Nodes` 建 `cgNodeToTarget[node.ID] = "method:"+Package+"."+Function`：
   - 跳过 `Function == ""`；
   - 若该 ID 未声明（理论极少：cgnode 来源与方法节点同为 classes，正常 1:1）→ 补建合成 METHOD
     节点 + 若包节点存在则补 CONTAINS 边（镜像 Go 367-409 的 fallback），保证无悬空。
4. 遍历 `CallGraph.Edges`：source/target 从 `cgNodeToTarget` 取；任一为空则 `continue`（镜像 Go 414-415）。

## 候选对比
- A 复刻 Go cgNodeToTarget（选）：与既有正确实现一致、无损、消除悬空、CALLS 连真实节点。
- B 写图层给 cgnode 补 stub 节点：把语义残缺塞到写图层，污染图、违背"根因在 converter"，否决。
- C 直接 drop 所有 Java CALLS 边：丢功能（违背不丢功能纪律），否决。

## 变更点
- `pkg/ir/java_converter.go`：重写 call-graph 段（约 125-136）。nodeByType/edgeByType 计数同步。
- `pkg/ir/java_converter_test.go`：`minimalJavaAnalysisResult` 加 CallGraph（main→helper），
  去掉 omit 注释；断言 CALLS 边存在且连真实 method 节点、AssertValidIR 通过。

## 兼容性 / 回滚
纯 converter 内部逻辑修正，proto/接口不变，写图层不变。回滚 = revert 单 commit。

## 验证方案
`go build ./...`、`go vet ./pkg/ir/...`、`go test ./pkg/ir/...`（新含 CallGraph 的用例 AssertValidIR
通过 + MustHaveEdge CALLS）。
