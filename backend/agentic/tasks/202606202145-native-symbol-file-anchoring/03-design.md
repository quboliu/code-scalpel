# 03 方案设计

任务分级：**P**（公共读模型 API `GET /graph/code` 行为变更）。

## 候选方案对比（anchoring）

| 方案 | 覆盖 | 评价 |
| --- | --- | --- |
| A. 仅加 `File-DECLARES->symbol` 边解析 | 漏 ts(0)、丢部分 cpp/go | ✗ 回归 ts，丢符号 |
| B. `fileByPathIndex` 路径键追加 `name` 回退（first-non-empty per File）| Go 用 `file`(全路径，永不触达 basename `name`)；joern 用 `name`(全路径) | ✓ 全语言全覆盖、零回归 |
| C. B + DECLARES 兜底 | 同 B | 多余（B 已全覆盖），徒增复杂度 |

**选 B**：证据显示 `file`-then-`name` 的 first-non-empty 路径匹配对所有语言全覆盖且零回归，
比 DECLARES 更稳（DECLARES 对 ts 为 0）。`id` 不加（joern File.id 是 `cpg:NNN` 合成 id 非路径，
加了只是死键）。

## 最终方案（三处根因修复，语言无关，对标地图 ground-truth）

### 修复 #1：File 路径解析语言无关 —— `code_display_projection.go`

`fileByPathIndex` 的 `codeStringProp` 键表由 `("file","file_path","path")` 改为
`("file","file_path","path","name")`。first-non-empty 语义保证：
- Go/TS File：`file` 非空 → 取全路径，**永不触达** basename `name`（零回归、无 basename 污染）。
- joern File：`file`/`file_path`/`path` 空 → 回退 `name`（全路径）。

`:418 raw.fileByPath[s.file]` 随之对 joern 系解析成功（symbol.file 全路径 == File.name 全路径）。
symbol 侧读 `file` 属性不变（符号 `name` 是符号名非路径，绝不给符号侧加 name 回退）。

### 修复 #2：file→目录分组语言无关（镜像 map_geojson）—— `code_graph_builder.go` 分组段

引入 `groupForNode map[nodeID]cleanGroup`，每节点 group 解析顺序：
1. **真实包归属优先**：`packageGroups[packageForNode[id]]` 非空则用之（Go/TS 与现状**完全一致**）。
2. **语言无关回退**：无真实包时按节点自身文件的归一化目录派生（镜像 `path.Dir(FileID)`）：
   - package 节点 → `External`；
   - file 节点 → `cardsUaPackagePathFromFile(file 路径)`，空则 `(root)`；
   - symbol 节点 → 其 `fileForNode` 对应 File 的目录组。

读 File 路径处追加 `name` 回退：
- `buildCardsUaPackageGroups:325` 与 `cardsUaCodeNodeFromGraphNode:393` 的 `firstStringProperty`
  追加 `"name"`（File 节点路径在 name；symbol 节点有 `file` 故永不触达 name，安全）。

替换 builder 内 `packageGroups[packageForNode[...]]` 三处用法为 `groupForNode[...]`；
颜色 `pkgColors(distinctPackageGroups(groupForNode))`。`packageGroups`（rawPkgID→clean）保留**仅**供
依赖边 `buildCardsUaCodeDependencyEdges` 重键（joern 系无 IMPORTS 包边，不受影响）。

### 修复 #2a：采样不再按缺失包崩塌 —— `code_display_projection.go` 采样段

采样分组键由 `symbolPackage[id]` 改为 `codeSamplingGroupKey`：
1. `symbolPackage[id]` 非空 → 用之（Go/TS 不变）；
2. 否则若 `symbolFile[id]` 非空（已 anchor）→ `path.Dir(sym.file)`（按目录分桶，镜像地图）；
3. 否则 ""（java 等未 anchor 符号留 "" 桶，被 128 截断——诚实、无膨胀）。

仅截断态（py 16171 / c 29441 / java 229864 > 10000）生效；rust/cpp 未截断返全量不受影响。

### Java 特例：诚实判定为 analyzer 层工作

java **0 File 节点** + `.class` file 属性不可靠 → 读模型无 File 建筑可 anchor，
修复 #1/#2 对 java 为 no-op（symbolFile 解析为空 → 留 "" 桶 → 仍返约 128、全被前端丢）。
**绝不**在读模型伪造 File 节点（且 `.class` 数据本身错乱）。诚实结论：
**java 需 analyzer 层（SootUp java worker）补发 File/compilation-unit 节点（按 .class/.java，路径可靠）
+ CONTAINS 边**，方能让 native 结构视图支持 java。本任务不在此范围。

## 实施切片（垂直切片）

- 切片 1：修复 #1（fileByPathIndex name 回退）+ 单测（joern 形状 File 节点 anchor 成功）。
- 切片 2：修复 #2a（采样目录分桶）+ 单测（无包符号按目录分桶不崩塌）。
- 切片 3：修复 #2（builder groupForNode 目录分组 + name 路径回退）+ builder 单测（无包→按目录出层）。
- 切片 4：Go/TS 形状保形单测（既有 + 新增断言不回归）。

## 变更点清单

| 文件 | 变更 |
| --- | --- |
| `pkg/graph/neo4j/code_display_projection.go` | `import "path"`；`fileByPathIndex` 加 `name`；新增 `codeSamplingGroupKey` 并接入采样 |
| `pkg/graph/neo4j/code_display_projection_test.go` | 新增 joern 形状 anchoring + 目录分桶采样单测 |
| `pkg/api/graph/code_graph_builder.go` | 新增 `cardsUaGroupFromFileNode`、`groupForNode`；替换分组用法；两处 `firstStringProperty` 加 `name` |
| `pkg/api/graph/code_graph_builder_test.go`（新建）| 无包→按目录出层 + Go 形状保形单测 |

## 接口/数据结构变更

无 DTO 字段增减。仅**填充**既有 `codeMeta.fileId`/`codeMeta.packageId`/`layers`（此前对非 Go 为空）。
向后兼容（前端早已消费这些字段，此前为空才丢符号）。

## 兼容性 / 回滚

- 兼容：Go/TS 路径走"真实包优先"，逐字段 first-non-empty 保证零行为变化。
- 回滚：纯代码改动，`git revert` 整提交即恢复旧读模型行为；无 DB schema / 迁移。

## 高风险（P 级）附加

- **风险评估**：(1) 非 Go 响应体积增大（py 128→数千）：受 `MaxSymbolsPerPackage=128` 按目录分桶上限约束，
  非无界。(2) anchoring 误匹配：first-non-empty + 全路径精确等值匹配，跨语言互不串台（已 cypher 实测覆盖率）。
- **回滚方案**：`git revert <commit>`；无状态、无迁移、即时生效。
- **灰度/分批**：读模型无开关；建议 host 先在 staging 跑全 8 项目 live 对账，确认 Go/TS 不变 + 非 Go 转好再上主栈。
- **监控观察点**：`GET /graph/code` 各项目 `nodes` 数、symbol-with-fileId 比例、`layers` 数、
  响应大小 / p95 延迟（关注 py/c 体积上升）、诊断 `diagnostics.totals`（available vs returned）。

## 验证方案

worktree 内：`go build ./...` + `go test ./pkg/graph/neo4j/... ./pkg/api/graph/...`，贴真实输出。
host 侧（本 worktree 不能部署）：见 05 的 live 对账清单。
