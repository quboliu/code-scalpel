# 01-需求分析：W6 · P1.2 synthesized edges provenance 收口

> task-id：202605260840-v1.1-sprint-W6-P1.2-synthesized-edges
> 级别：**S（单文件 < 20 行改动）**
> 上游：[kickoff §3 W6 P1.2](../202605252330-v1.1-sprint-kickoff/03-design.md)

---

## 背景 + 目标

按 ADR-0001 §2.5 + ADR-0004 `provenance_required` 全局约束，所有合成边必须标 `provenance` 字段区分静态铁证（`static`）vs 启发式推断（`heuristic_*`）。

Go interface IMPLEMENTS 边是**编译器推导出来的**（duck-typed），不是源码显式声明，按 ADR-0001 应标 `provenance=heuristic_go_interface_implements`。

但 W1 P0.1 实施时 SHACL 校验默认所有边的 provenance 是 `static`，Go analyzer 的 `appendImplementsToIR` 没显式设置 → 落库后 provenance="static"（错误归类）。

W6 修这一点：给 `appendImplementsToIR` 产出的 IMPLEMENTS 边显式标 `provenance=heuristic_go_interface_implements`。

## 影响

- `pkg/analyzer/golang/implements.go appendImplementsToIR`：properties map 加 1 项
- 新增 `pkg/analyzer/golang/implements_provenance_test.go` (3 case)
- 现有 IMPLEMENTS 边在 Neo4j 中 provenance 字段会从 `static`（默认）变成 `heuristic_go_interface_implements`

## 验收

- ✅ go build + go test 全过（含 3 新单测）
- ✅ 真跑 gin demo 后 Neo4j 查 `MATCH ()-[r:IMPLEMENTS]->() RETURN distinct r.provenance` 返回 `heuristic_go_interface_implements`（待 W8 P1 gate 验收）
