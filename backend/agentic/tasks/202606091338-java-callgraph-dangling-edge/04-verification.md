# 04 验证 — Java CALLS 边修复

## 构建 / 静态
- `go build ./...` → OK
- `go vet ./pkg/ir/...` → OK

## 单测（症状级：契约不变量直接断言）
- `go test -v -run TestJavaConverter_ToIR ./pkg/ir/...`：
  - 用例现含 CallGraph（main→helper）；`graphtest.AssertValidIR` 通过——即
    `no_dangling_edge` 不变量不再报违规（修复前会 fatal）。
  - `MustHaveEdge("Main.main", CALLS, "Main.helper")` 通过——CALLS 边连到真实声明的方法节点
    （而非 cgnode:<id>），`CountEdges(CALLS) > 0`。
  - PASS。
- 防回归：`go test ./pkg/ir/... ./tests/graphtest/... ./pkg/ircontract/...` 全 `ok`。

## 全仓核验
`grep -rn 'cgnode:' --include=*.go pkg/ internal/`（排除 _test）→ 仅剩一行注释，**无任何生产代码
再用 cgnode:<id> 拼边**。bug 根除、仅限 Java converter。

## 结论
契约库（pkg/ircontract no_dangling_edge）抓到的 Java 悬空 CALLS 边已根治：CALLS 边现连真实方法
节点，Java 首次获得有效调用边（此前全被写图层 orphan-drop）。这是契约库价值的闭环实证——
不变量抓 bug → 定位 converter 根因 → 复刻 Go 范式修复 → 不变量转绿。

## 已知边界（不在本任务范围）
collector.go:183 `From: 0` 硬编码 + CalleeMethod 简化匹配，使 Java 调用边语义偏弱（多自首方法
出发）。属更深的调用解析问题，单独立项，本次不擅自扩大。
