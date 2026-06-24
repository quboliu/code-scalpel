# 05-交付总结：W6 · P1.2 synthesized edges provenance 收口

> task-id：202605260840-v1.1-sprint-W6-P1.2-synthesized-edges
> 状态：✅ **闭环**（S 级简化流程）

---

## 完成项

| 项 | 状态 |
|---|---|
| 01-requirements.md | ✅ |
| 05-delivery.md (本文档) | ✅ |
| `pkg/analyzer/golang/implements.go` 加 provenance prop | ✅ 4 行净增（含注释）|
| `pkg/analyzer/golang/implements_provenance_test.go` 3 case | ✅ 全过 |
| `go build/test/vet ./pkg/analyzer/golang/...` | ✅ |

## 实施

```diff
 var count int64
 for _, edge := range edges {
     if !nodeIDs[edge.TypeID] || !nodeIDs[edge.InterfaceID] {
         continue
     }
-    props := map[string]string{}
+    // v1.1 P1.2 synthesized edges 收口：Go interface implementation 是编译器
+    // 推导（duck-typed），按 ADR-0001 §2.5 标 heuristic_go_interface_implements
+    props := map[string]string{
+        "provenance": "heuristic_go_interface_implements",
+    }
     if edge.ViaPointer {
         props["via_pointer"] = "true"
     }
```

## 单测验证

```
=== RUN   TestAppendImplementsToIR_ProvenanceTagged
=== RUN   TestAppendImplementsToIR_EmptyEdges
=== RUN   TestAppendImplementsToIR_SkipMissingNodes
--- PASS: All 3 (0.012s)
```

## 验证 (待 P1 gate W8)

跑 gin demo 真分析 → Neo4j 查：

```cypher
MATCH ()-[r:IMPLEMENTS]->()
RETURN distinct r.provenance, count(r)
```

预期：唯一返回 `heuristic_go_interface_implements`，count 与 W2 P0.1 W2 扫描 IMPLEMENTS 45 条对得上。

## 后续

- 其它 synthesized 来源（如未来 `extractEmbeds` / call graph 中的 indirect call 推断）按本 task 同样套路标 provenance
- ADR-0001 §2.5 已列 `heuristic_*` 命名空间约定

## 闭环

W6 P1.2 闭环。**v1.1 sprint W1-W6 全部主线 commit 完成**：
- W1: foundation
- W2: incremental + benchmark + agent A/B 工具
- W3: MVP gate prep (e2e + dashboard + baseline)
- W4: skipped to W5 (W4 验收待用户协作)
- W5: MCP playbook
- W6: synthesized edges provenance ← 本 task
