# 03 方案设计 —— profile 证据层剔除类型名伪包

## 现状（已读真实代码 + live 数据坐实，详见 02）

- profile 架构图边 = `LoadProjectEvidence`（`pkg/artifact/neo4j.go`）的 `PackageRelations`（来自 `GetPackageGraph`，基于真实 `:Package` 节点，**干净**）+ `CrossPackageCalls`（来自 `GetProjectInsights` → `entityPackageExpr` 字符串解析，**含伪包**）。
- Go 方法 `qualified_name="(Receiver).Method"` → `entityPackageExpr` 回退出 `(Receiver)` 伪包。
- live 量化：dogfood 5676 个 `(`-前缀方法，仅 7 个有 `:Package` 链接；经类型/文件关系恢复包覆盖率仅 ~40%（其余多为 protobuf/stdlib 外部依赖方法）；68% 调用对含 `(`-端点。

## 候选方案对比

| 方案 | 做法 | 取舍 |
| --- | --- | --- |
| A 证据层剔除（选）| profile 的 `normalizeGraphPackagePath` 对含 `(` 的值返回空 → 调用方跳过 | 最小、零跨语言风险、修正门面（图+正文）；不动 insights UI；不恢复外部方法包（本就不该入项目包图）|
| B 关系恢复包 | 改 `entityPackageExpr` 用类型 DEFINES/文件 DECLARES 解析包 | 仅覆盖 ~40%；7 处调用、跨语言、P 级；查询要加 OPTIONAL MATCH，blast radius 大 |
| C Go analyzer 根治 | 方法带包限定 + Go source-scoping，rebuild + reseed | 治本但体量=Go 版 Wave B，需 analyzer 改 + reseed；单列任务 |

选 **A**：用户诉求是门面（profile）正确，A 在正确层（profile 证据）干净解决，且包路径永不含括号 → 剔除判据可证伪、无误伤。C 记为后续根治任务。

## 实施

`pkg/artifact/neo4j.go`：

1. `normalizeGraphPackagePath`：trim 后若 `strings.ContainsAny(value, "()")` → 返回 `""`（不可解析受体片段，非真实包）。该函数是 profile 所有包键证据的单一入口（Packages / PackageRelations names / CrossPackageCalls / Coupling），一处修全链路。
2. CrossPackageCalls 构建循环：normalize 后 source/target 任一为空则 `continue`（PackageRelations 循环本就有此跳过；补齐 CrossPackageCalls）。

下游 `formatRelations` 与切片1 mermaid builder 本就跳过空端点 → 伪包自然消失于图与正文。

## 兼容性 / 回滚

- 纯增量过滤，仅影响 profile 证据。真实包（无括号）零变化。
- 回滚 = 去掉 `ContainsAny` 判据一处 + CrossPackageCalls 的 continue。
- 无 schema / API / 前端 / 共享查询变更，无需 reseed（profile 是生成时重新读图，重生成即生效）。

## 验证

- 单测 `neo4j_test.go`：受体片段→空、真实包保留、marker 截断不变。
- `go build ./...` + `go test ./pkg/artifact/`。
- live：rebuild worker + recreate generation-worker + 重生成 dogfood profile，断言产物**无含括号节点**、真实包边保留。
