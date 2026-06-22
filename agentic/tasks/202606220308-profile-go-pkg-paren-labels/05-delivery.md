# 05 交付总结与闭环

> task：202606220308-profile-go-pkg-paren-labels（A 级）。状态：**已闭环**（代码+单测+live 症状级验证全过）。

## 一、变更说明

`pkg/artifact/neo4j.go`：
- `normalizeGraphPackagePath`：值含 `(` 或 `)` → 返回 `""`（剔除 Go 无包限定方法 `(Receiver).Method` 经上游 `entityPackageExpr` 回退出的 `(Receiver)` 受体片段伪包）。该函数是 profile 包键证据单一入口，一处修全链路（Packages/PackageRelations/CrossPackageCalls/Coupling）。
- CrossPackageCalls 构建循环：补 source/target 空端点跳过。
`pkg/artifact/neo4j_test.go`（新增）：受体片段剔除 / 真实包保留 / marker 不变。

## 二、根因与取舍（要点）

- **症状**：切片1 架构图把 `(RustAnalyzerAnalyzer)` 等类型/受体名当包节点。
- **根因**：Go analyzer 方法 `qualified_name="(Receiver).Method"` 无包限定 → 共享 `entityPackageExpr` 字符串解析回退出 `(Receiver)` 伪包 → 经 CrossPackageCalls 进 profile 证据。
- **选 bounded 方案**：profile 证据层剔除（包路径永不含括号，判据可证伪）。未动共享查询（7 处调用/跨语言/P 级），未碰 Go analyzer 根治（需 reseed）。关系恢复包仅覆盖 ~40%（余为外部依赖方法），故直接剔除而非恢复。

## 三、闭环验收

- 单元：`go build ./...` + `go test ./pkg/artifact/` 全绿。
- live：rebuild worker + recreate + 重生成 dogfood profile（run `984805d5` succeeded）；架构图 node 27→24、**含括号节点 0**、全真实包名；正文残留 4 处为热点函数真实方法（正确标注真实包），非伪包。

## 四、遗留（已记录，建议后续立项）

1. **Go 版 Wave B（根治）**：Go analyzer 方法带包限定 + Go source-scoping（消除 protobuf/stdlib 外部方法泛滥 + `(RustAnalyzerAnalyzer)` 受体名重复）。需 analyzer 改 + rebuild + reseed，体量同 Joern Wave B。
2. **insights UI 同源伪包**：共享 `entityPackageExpr` 仍会让跨包面板出现 `(Receiver)` 伪包；如要治理 UI 侧，需评估 7 处调用的关系化改造或同类剔除。

## 五、对主线

profile 门面（架构图）类型名伪包已清除，可回主线推进 profile-cards 切片 2/3/4。Wave B（Joern 四语言）已让 C/Rust/Py/Cpp 图谱干净；本修复让 Go 项目架构图不再出伪包。两条质量线已收口到"图能看了"。
