# 05 交付总结与闭环

> task：202606220410-go-method-pkg-qualified-name（P 级，analyzer + reseed）。状态：**已闭环**（in-project 伪包根治，live 坐实）。

## 一、变更

`pkg/analyzer/golang/ir_converter.go`：新增 `methodQualifiedName(pkgPath, recv, name)`，三处方法节点（struct 104 / named-type 283 / callgraph callee 384）的 `QualifiedName` 由 `(Recv).Method` 改为 `pkg/path.(Recv).Method`（与函数/结构体一致）。`methodqn_test.go` 单测。

## 二、为何这样修

方法 qn 缺包 → 下游共享 `entityPackageExpr` 字符串切包回退出 `(Recv)` 伪包，是 profile 架构图 + insights UI 跨包面板 **两处伪包的同一根因**。修正上游 qn 后，`entityPackageExpr` 既有 `.(` 分支自动正确切包——**一处治本修好两面，零覆盖损失**（优于 `202606220308` profile 层剔除式治标，后者退化为冗余防御）。

## 三、闭环验收

- 单元/集成：全 golang 包测试通过（12.2s，真实 fixture）+ 全仓 build。
- live：rebuild worker + re-analyze dogfood（job e96d408b success）→ 方法 qn 全部带包（主控 cypher 坐实）；`(`-前缀跨包对 68%→6.7%；profile 架构图 24 节点 0 括号、热点函数配真实包列。

## 四、范围说明与遗留（诚实）

本任务根治的是 **in-project 伪包**（用户所见的 `(AnalysisMetrics)`/`(JdtAnalyzer)` 等类型名标签，皆项目自有类型）。验证残留 6.7% `(`-前缀全为 **`no-file` 外部依赖 call-target**（go/types / protobuf / SSA 内部方法），属下述独立项：

1. **Go source-scoping（1c，未做，建议立项）**：排除 stdlib/外部 dep 的包节点 + 外部 callee 噪音。**非破坏性方案**：analyzer 给外部包/实体打 `external` 标记（不删——dep 包节点支撑 `entityLibraryExpr` 的 library-dependency 分析 drilldown，naive 删会破坏），profile/架构图按标记过滤。需 analyzer 改 + reseed + 下游过滤。
2. `202606220308` 的 profile 层 `(`-剔除保留为冗余防御（兜底外部 call-target，无害）。

## 五、对主线

profile 门面的 in-project 类型名伪包已根治；图谱里项目自有方法现可按真实包归并（利好后续 profile 切片 2/3/4 及 insights UI）。外部依赖 scoping 作为独立质量项择机推进。
