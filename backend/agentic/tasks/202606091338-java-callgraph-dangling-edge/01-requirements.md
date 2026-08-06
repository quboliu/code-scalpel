# 01 需求 — Java converter cgnode 悬空 CALLS 边修复

级别：A（bug 修复，单 converter 改动 + 测试）

## 背景
graphtest 不变量库（契约库价值实证，见 industrial-test-system backlog「实证」行）抓到：Java
converter 产生 `cgnode:<id>` 形式的 CALLS 边，但从不为这些 id 创建对应节点——被
`pkg/ircontract` 的 `no_dangling_edge` 不变量判为悬空边。`pkg/ir/java_converter_test.go:67-69`
已留注释承认此 bug，并故意 omit CallGraph 以绕过 AssertValidIR。

## 用户故事
作为依赖跨语言图谱质量基线的用户，我希望 Java 分析产出的 CALLS 边连到真实方法节点（而非被写图
阶段 orphan-drop 静默丢弃），使 Java 调用关系在图谱中可见、与 Go 对等。

## 目标
- 消除 Java converter 的悬空 CALLS 边（满足 no_dangling_edge 不变量）。
- CALLS 边连到真实声明的 METHOD 节点（复刻 Go converter 既有正确范式）。
- 解除 java_converter_test 对 CallGraph 的 omit，固化「含 CallGraph 仍 AssertValidIR 通过」。

## 非目标
- 不修 collector 的 call 解析弱点（collector.go:183 `From: 0` 硬编码、CalleeMethod 简化匹配）——
  那是更深的调用解析问题，单独立项，本任务不擅自扩大。

## 影响范围
`pkg/ir/java_converter.go`（CALLS 边生成段）+ `pkg/ir/java_converter_test.go`。不碰写图层 /
collector / 其他语言 converter。

## 验收
- `go test ./pkg/ir/...` 通过，新测试含 CallGraph 且 AssertValidIR 不报 dangling。
- `go build ./... && go vet ./pkg/ir/...` 绿。
