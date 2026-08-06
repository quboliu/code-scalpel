# 01 需求 —— 根治 Go 方法 qualified_name 缺包（伪包根因）

## 背景

`202606220308` 已在 profile 证据层剔除 Go `(Receiver)` 伪包（治标）。本任务**治本**：消除伪包的产生源。

## 根因（已查实，源码坐实）

Go analyzer `pkg/analyzer/golang/ir_converter.go` 给方法的 `QualifiedName` 写成 `(Receiver).Method`，**不带包路径**（节点 ID 带包，唯独 qn 不带），而函数/结构体 qn 都带包（`pkg/path.Name`）。下游共享 `entityPackageExpr`（`pkg/graph/neo4j/client.go`）按字符串切包时，对 `(Receiver).Method` 回退出 `(Receiver)` 当包——这就是 profile 架构图 + insights UI 跨包面板里 `(AnalysisMetrics)` 等伪包的同一根因。

三处 qn 站点：struct 方法（104）、named-type 方法（283）、callgraph callee 方法（384）。

## 目标

方法 qn 统一为 `pkg/path.(Receiver).Method`（与函数一致），让 `entityPackageExpr` 既有的 `.(` 分支正确切出包。**一处治本同时修好 profile 与 insights UI 两处伪包**（同根），零覆盖损失。

## 非目标

- **不做 Go source-scoping**（消除 stdlib/dep 包节点）：经追查，dep 包节点同时支撑 library-dependency 分析 drilldown（`entityLibraryExpr`），naive 删除会破坏既有功能 → 另立项，用非破坏性 internal/external 标记，不在本任务。
- 不改共享 `entityPackageExpr`（本任务靠修正上游 qn 让它自动正确）。

## 验收

- 单测 `methodQualifiedName`：带包 / 包空退回旧形态。全 golang 包测试 + 全仓 build 通过。
- live（reseed Go 项目后）：方法 qn = `pkg.(Receiver).Method`；entityPackageExpr 切出真实包；dogfood profile 架构图 + insights 跨包面板**无 `(Receiver)` 伪包**。
