# 01 需求 —— 修 profile 架构图的 Go「类型名伪包」标签

## 背景

切片1（图谱确定性转 Mermaid）落地后，dogfood（Go 项目）的架构图出现 `(RustAnalyzerAnalyzer)`、`(JdtAnalyzer)`、`(AnalysisMetrics)` 等**带括号的类型/受体名**当作"包"节点。这不是 Wave B（Joern/C·Rust·Py·Cpp），是 **Go 侧独立问题**。

## 目标

让 profile 的**架构图与画像正文**只引用**真实包**，剔除类型名伪包。门面级正确性优先（profile 是项目门面）。

## 根因（已查实，证据见 02）

- Go analyzer 把方法的 `qualified_name` 写成 `(Receiver).Method`（如 `(AnalysisMetrics).Reset`），**不带包限定**、无 `package` 属性、多数无 `:Package` 直接链接。
- 上游 `entityPackageExpr`（`pkg/graph/neo4j/client.go:1509`）按 `.` 字符串切分取"包"，对 `(Receiver).Method` 回退出 `(Receiver)` 当包。
- 该伪包经 `GetProjectInsights` 的 CrossPackageCalls 进入 profile 证据 → 架构图节点 + 画像正文。

## 范围与非目标

- **范围**：仅 profile 证据层（`pkg/artifact`）剔除伪包，bounded blast radius。
- **非目标（另立项）**：
  - 不改共享的 `entityPackageExpr` / insights UI 查询（7 处调用、跨语言，P 级，单独评估）。
  - **不根治 Go analyzer**（方法带包限定 + Go source-scoping = Go 版 Wave B，需 analyzer 改动 + reseed，体量大，单列任务）。
- 包恢复经关系（类型 DEFINES / 文件 DECLARES）仅覆盖 ~40%（其余多为 protobuf/stdlib 等外部依赖方法），故本任务不做关系恢复，直接剔除不可解析伪包。

## 验收

- dogfood profile 重生成后架构图**无任何 `(`-前缀/含括号节点**；画像正文不再出现类型名伪包。
- 真实包边（如 graph/neo4j、proto/ir/v1）保留。
- 纯函数有单测；`go build ./...` + `go test ./pkg/artifact/` 通过；live 症状级核对。
