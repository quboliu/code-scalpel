# 03 方案设计 — native packageId 规范化

## 现状关键事实（真实代码已二次验证）

1. **包/文件/符号节点来源**：`GetCardsUaCodeGraph` → `getCardsUaKnowledgeBaseGraph` →
   `neo4jClient.GetProjectKnowledgeFacts` → `graphResponseFromKnowledgeFacts`。节点 `id` = Neo4j `n.id`，
   属性原样带出（`graphNodeFromNeo4j` 不裁剪 `Properties`）。
2. **真实 package 节点 id**：Go analyzer `pkg/analyzer/golang/ir_converter.go:52`
   `pkgNodeID = fmt.Sprintf("pkg:%s", pkg.PkgPath)`；内部包 `PkgPath` = 完整 import 路径
   （`github.com/quboliu/code-scalpel/backend/pkg/agent`）。外部包由 import 边创建
   （`ir_converter.go:337` `pkg:<imp.Path>`，如 `go/ast`、`sync/atomic`），**无 `Location`、无 file_count、无 CONTAINS file 子节点**。
3. **package 节点带 `file_count` 属性、`qualified_name` = import 路径**；但外部包无 `file_count`。
4. **file 节点带 `file` 属性 = `loc.GetFilePath()`**（`writer.go:150`）。Go 的 `pkg.Files = pkg.CompiledGoFiles`
   （`collector.go:238`）= **绝对路径** `/tmp/job-<id>/source/<rel>/x.go`。录制数据佐证：
   `pkg/lexicon/engine_test.go:399` = `/tmp/job-123/source/pkg/agent/engine.go:12:3`。
5. **`/source/` 剥离是全系统约定**：`map_geojson` 经 layout 读用 `packageFromFilePath`；
   `pkg/lexicon/boundary.go:174`、**本包 `pkg/api/graph/knowledge_graph_semantic_assets.go:445 normalizeSemanticPath`**
   都做 `/source/` 剥离。`normalizeSemanticPath` 还处理 Windows `\` 与 `./` 前缀。
6. **GeoJSON 的干净 packageId 真正来源**：layout 读 `layout.go:702` `pkg = packageFromFilePath(file)`，
   即从文件路径剥提取根取目录 —— 与 import-path 无关。
7. **前端聚合**：`cardsUaCodeAdapter.ts` 把 CodeGraph 投影成 properties-only GeoJSON 再喂唯一的
   `buildUaCardsModel`。`districtFeature` 当前用 `node.id` 当 packageId（**bug 点**），`buildingFeature` 已用 `meta.packageId`。
   `cardsModel.parseGeoJSON` 按 `props.packageId` 聚合 district→CardsPackage（同 packageId 合并），
   **不按 fileCount 过滤** → 0 文件的 External 包存活为一个 CardsPackage。
   `deriveLayers` 按 `layerIdForPackage(pkg.id)=parts[0]` 聚层。`graph.layers`（后端）另被
   `cardsExportPayloads.ts:163` 用于导出，故后端 layers 也要规范化。

## 候选方案对比

### 方案 A（主持给的首选）：import-path 最长公共前缀（LCP）剥模块根

剥 `pkg:` 前缀后对所有"有文件内部包"路径求 `/` 分段 LCP 当模块根，剥掉得相对路径。

- 缺陷一（**致命**）：**over-strip**。当内部包都落在同一子树（如全在 `<root>/pkg/*`）时，LCP =
  `<root>/pkg`，剥后得 `agent`/`api` → `parts[0]` 各成层，反而更碎。dogfood 恰好跨 pkg/internal/cmd
  才让 LCP 落在模块根，是巧合非正确。
- 缺陷二：单内部包时 LCP = 整条路径 → 剥成空。
- 与 GeoJSON 的"干净路径来源"不一致（GeoJSON 来自文件路径剥提取根，非 import-path LCP）。

### 方案 B（采用）：复用文件路径剥提取根（与 GeoJSON 同源）

每个内部包的相对路径 = 其文件 `file` 属性经 `normalizeSemanticPath` 剥 `/source/` 后取 `path.Dir`。

- 优点：**与 GeoJSON packageId 同一推导**（事实 5/6），by construction 对齐；语言无关（文件系统路径）；
  提取根 `/source/` 是**固定系统标记**，与包分布无关 → 无 over-strip、单包/根包都正确。
- 优点：**复用本包已存在的 `normalizeSemanticPath`**（无需碰 neo4j 包、无 fork）。
- 代价：依赖 file 节点有可用 `file`/`file_path`/`path` 属性 —— 事实 4 已证其稳定存在。

**结论：选 B。** 主持明确授权"若 map_geojson 已有可干净复用的逻辑/数据源则优先复用那套"。
B 即复用 map_geojson 同款"文件路径→相对包路径"约定，避免再造 LCP 轮子，并消除 A 的 over-strip 顽疾。

## 最终方案

### 后端 `code_graph_builder.go`

1. 新常量 `cardsUaExternalPackageLayer = "External"`、`cardsUaRootPackageLayer = "(root)"`。
2. 在层级恢复后、节点产出前，构建 `packageGroups map[packageNodeID]groupID`：
   - 遍历 file 节点，按 `packageForNode[fileID]` 归到所属 package；
     该 package 的相对路径 = `cardsUaPackagePathFromFile(file 属性)`（空 → `(root)`）；
     同包多文件取字典序最小保证确定性。
   - 凡 `packages` 中**有文件**的 → groupID = 相对路径；**无文件**的 → groupID = `External`。
3. `cardsUaPackagePathFromFile(filePath)` = `path.Dir(normalizeSemanticPath(filePath))`，
   `.`/`/` → `""`（调用方映射到 `(root)`）。复用 `normalizeSemanticPath`。
4. 节点产出循环把传入 `cardsUaCodeNodeFromGraphNode` 的 packageID 从
   `packageForNode[node.ID]`（原始 package 节点 id）改为 `packageGroups[packageForNode[node.ID]]`（规范化值）。
   - package 节点：`packageForNode[node.ID]==node.ID` → 取自身 group（内部=相对路径/外部=External）。
   - file/symbol 节点：取其所属 package 的 group。无包节点 → map 零值 `""`，不产 packageId（保持原行为）。
   - `codeMeta.packageId` 与 `tags`（含 packageID）自动用规范化值。**不动 `node.ID` / `sourceId`**。
5. `buildCardsUaCodeLayers`：层 `Name` 由"package 节点 Name"改为 `packageID`（=group）。
   原逻辑对 External（多包归一组）会被各外部包 Name 互相覆盖（last-wins）出错；用 group 当名既对又统一。

### 前端 `cardsUaCodeAdapter.ts`

`districtFeature` 的 `packageId` 从 `node.id` 改为 `meta.packageId?.trim() || '(root)'`，
与 `buildingFeature` 同一规范化值 → district 与 building 在同一 packageId 上聚合，External 多个外部包
district 合并为一个 `External` CardsPackage。

## 变更点 / 兼容性 / 回滚

- 变更点：后端 1 文件（新增 2 helper + 改 2 处调用 + 简化 layers 命名）；前端 1 行。
- 接口/数据结构：`codeMeta.packageId` 的**取值语义**变（原始 id → 规范化相对路径 / External），字段与类型不变。
- 兼容性：`node.ID`、边、`sourceId`、`fileId` 全不变 → 图结构不断。旧的"原始 id 当 packageId"是 bug，无须兼容。
- 回滚：单 commit revert 即可（后端/前端可分两 commit）。

## 实施切片

- 切片 1（后端）：规范化 helper + 透传 + layers + go 单测（内部剥根 / 外部 External / root / 真实 import 路径）。
- 切片 2（前端）：district 改用 meta.packageId + native adapter 用例（node.id≠packageId 时按 packageId 聚合）。

## 验证方案

见 `04-verification.md`：后端 build + 目标测试 + 新单测；前端 vitest + build。
