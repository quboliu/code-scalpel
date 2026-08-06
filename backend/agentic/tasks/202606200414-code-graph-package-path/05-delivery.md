# 05 交付总结与闭环

## 任务目标

修 native CodeGraph 结构图 layer 分组吐垃圾层（dogfood 39 / zod 136）：把 native 的 packageId
从 Neo4j package 节点**原始 import id** 规范化成**干净仓库相对路径**，与 GeoJSON 对齐；外部/stdlib 包
归一个 `External` 层。

## 结论：已闭环（代码侧 + 单测层）

- 后端规范化算法落地，前端 district 改用规范化值，后端/前端单测全绿、构建通过、gofmt/vet 干净。
- live 层降层效果（39/136 → 少量）交主持在真实部署验收（本任务不部署）。

## 变更说明

### 后端 `pkg/api/graph/code_graph_builder.go`

1. 新增 `buildCardsUaPackageGroups(packages, files, packageForNode) map[packageNodeID]groupID`：
   - 内部包（含 ≥1 file 子节点）→ 取其文件相对路径（`cardsUaPackagePathFromFile`），根文件 → `(root)`，同包多文件取字典序最小保确定性。
   - 外部包（无文件）→ 统一 `External`。
2. 新增 `cardsUaPackagePathFromFile(filePath)` = `path.Dir(normalizeSemanticPath(filePath))`，
   `.`/`/` → `""`（调用方映射 `(root)`）。**复用本包已有 `normalizeSemanticPath`**（剥 `/source/` 提取根 + Windows `\` + `./`）。
3. 节点产出把 `packageForNode[node.ID]`（原始包节点 id）换成 `packageGroups[packageForNode[node.ID]]`（规范化值）；
   `codeMeta.packageId` 与 `tags`（含 packageID）随之用规范化值。**`node.ID` / `sourceId` / 边 / `fileId` 全不动**。
4. `buildCardsUaCodeLayers` 层名由"package 节点 Name"改为 groupID（修 External 多包归一组时各 Name 互相覆盖的 last-wins bug）。

### 前端 `cardsUaCodeAdapter.ts`

`districtFeature` 的 `packageId` 由 `node.id`（原始包节点 id）改为 `meta.packageId?.trim() || '(root)'`，
与 `buildingFeature` 同值 → district 与 building 在同一规范化 packageId 上聚合；多个外部 district 合并为一个 `External` 包。

### 测试

- 后端：更新 `TestBuildCardsUaCodeGraphDerivesPackageFileSymbolRoles` 旧断言（原始 id → 规范化值）；
  新增 `TestBuildCardsUaCodeGraphNormalizesPackageIds`（真实 import 路径 + `/source/` 文件路径 + 外部包 + 根文件 + node.ID 不变 + 不泄漏 `pkg:`）。
- 前端：新增 district-按-packageId-聚合、External-合并 两用例。

## 关键决策：为何复用文件路径而非 import-path LCP

主持给的首选是"剥 import-path 最长公共前缀（LCP）当模块根"。调查 map_geojson 后改用**文件路径剥提取根**：

1. **同源对齐**：GeoJSON 的干净 packageId 真正来源是 `packageFromFilePath(file)`（layout.go:702），即文件路径剥 `/source/` 取目录，与 import-path 无关。复用同款约定即 by construction 与 GeoJSON 对齐。
2. **避开 LCP 致命缺陷**：LCP 在"内部包都落同一子树"（如全在 `<root>/pkg/*`）时 over-strip → 反而更碎；单内部包时剥成空。提取根 `/source/` 是**固定系统标记**，与包分布无关，单包/同子树/根包都正确。
3. **无 fork、无碰邻包**：复用本包已有的 `normalizeSemanticPath`（无须改 neo4j 包、无须再造 LCP 轮子）。

主持已明确授权"若 map_geojson 有可干净复用的逻辑/数据源则优先复用"，本决策即据此。

## 真实格式验证（杜绝"假设格式翻车"）

- package 节点 id = `pkg:<完整 import 路径>`（golang `ir_converter.go:52`）；外部包由 imports 创建、无文件（`:337`）。
- file 节点带 `file` 属性 = `loc.GetFilePath()`（`writer.go:150`）；Go 的 `pkg.Files = CompiledGoFiles`（绝对路径）。
- 真实路径形态 `/tmp/job-<id>/source/<rel>`：录制数据 `pkg/lexicon/engine_test.go:399` 佐证。
- `/source/` 剥离是全系统约定（layout / lexicon / 本包 semantic-assets 三处）。
- TS（zod）走 Node worker 但产出同一 IR 契约（Id/Type/QualifiedName/Location.FilePath），故算法只吃契约字段，语言无关。

## 边界处理与顾虑

- **单内部包 / 同子树 / 根包**：文件路径法天然正确（不依赖跨包公共前缀）。根文件 → `(root)`。
- **多模块（monorepo 多 go.mod）**：各模块文件仍在各自 `/source/<rel>` 下，相对路径仍以各自顶层目录起头，分组合理（未在 live 实测多模块，理论稳健）。
- **file 属性缺失**：极端下某内部包所有文件都无 `file`/`file_path`/`path` 属性 → 该包落 `(root)`（降级但不崩、不泄漏脏 id）。真实数据该属性稳定存在（已验证）。
- **External 是否渲染成层**：依赖前端 0 文件包存活 —— 已读 `parseGeoJSON` 确认不按 fileCount 过滤，存活为单 `External` 包/层。

## 落盘文件

- 后端：`pkg/api/graph/code_graph_builder.go`、`pkg/api/graph/code_graph_test.go`
- 前端：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaCodeAdapter.ts`、
  `web/app/src/__tests__/codesets/ua-cards-code-native-adapter.test.ts`

## 闭环验收

- [x] 需求/现状/设计/验证/交付五文档落盘（02 现状并入 03，按任务指示写 01/03/04/05/commands）
- [x] 后端 build + 目标测试 + 全包回归 + gofmt + vet 全绿
- [x] 前端 ua-cards 单测 261 全绿 + build 通过
- [x] node.ID 未改（图不断）；不引入硬编码包名表；直击根因
- [ ] live 降层效果（主持在真实部署验收）
