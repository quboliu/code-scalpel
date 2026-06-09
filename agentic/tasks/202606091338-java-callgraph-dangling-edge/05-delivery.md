# 05 交付 — Java converter cgnode 悬空 CALLS 边修复（已闭环）

## 任务目标
根治 graphtest 契约库抓到的 Java converter `cgnode:<id>` 悬空 CALLS 边（违反 no_dangling_edge
不变量），使 Java CALLS 边连到真实方法节点。

## 变更说明
- `pkg/ir/java_converter.go`：重写 call-graph 段，复刻 Go converter 的 `cgNodeToTarget` 范式——
  每个 cgnode 映射到真实方法节点 ID `method:<Package>.<Function>`（命中既有则复用，否则补建合成
  METHOD 节点 + 包 CONTAINS 边），CALLS 边只对两端均解析成功者落边。彻底消除 cgnode:<id> 悬空边。
- `pkg/ir/java_converter_test.go`：fixture 加 CallGraph（main→helper），去掉 omit 注释；新增
  AssertValidIR + MustHaveEdge(CALLS) + CountEdges(CALLS)>0 断言。

## 闭环验收
- build / vet / 单测 / graphtest / ircontract 全绿。
- 全仓 grep 确认无生产代码再用 cgnode 拼边。
- 契约库价值实证闭环：不变量抓 bug → converter 根因 → 复刻 Go 范式修复 → 不变量转绿。

## 已完成项
- converter 修复 + 测试固化 + 5 文档落盘。

## 未完成项（非目标，诚实标注）
- collector.go:183 `From: 0` 硬编码致 Java 调用边语义偏弱——更深的调用解析问题，留独立 follow-up。

## 回滚
纯 converter 内部逻辑修正，proto/接口/写图层不变，revert 单 commit 即恢复。
