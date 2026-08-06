# 01 需求分析 — native CodeGraph 结构图 layer 分组去垃圾层

## 背景

Cards 结构图（UA native CodeGraph 源）的 layer 分组吐出大量垃圾层：dogfood 实测 39 个、zod 136 个。

根因（主持 agent 已用真实 live 数据钉死，本任务在真实代码里二次验证）：
后端 `pkg/api/graph/code_graph_builder.go` 的 `BuildCardsUaCodeGraph` 把 Neo4j package 节点的**原始 id**
直接写进 `codeMeta.packageId`。真实 native packageId 形如：

- 内部包：`pkg:github.com/quboliu/code-scalpel/backend/pkg/agent`（`pkg:` 前缀 + 完整 import 路径）
- 外部 / stdlib：`pkg:go/ast`、`pkg:sync/atomic`

前端 `layerIdForPackage` 取 `split('/')[0]` 顶层段做分组，于是内部包得到 `pkg:github.com`（垃圾）、
stdlib 得到 `pkg:go` / `pkg:sync`，URL 编码的还有 `%40` 之类 → 每个包几乎各成一层。

对照：GeoJSON 路（`map_geojson.go`）的 packageId 是**干净相对路径**（`cmd/cli`、`pkg/agent`、`internal/...`），
所以 `parts[0]` 对它就是干净的 `Cmd` / `Pkg` / `Internal`。问题纯在 native 这条吐生 import id。

## 目标

让 native 的 packageId **规范化成干净相对路径**，与 GeoJSON 对齐：

- **内部包** → 仓库相对路径（如 `pkg/agent`、`internal/bootstrap`、`cmd/server`），使 `parts[0]` 得 `Pkg` / `Internal` / `Cmd`。
- **外部 / stdlib 包** → 全部归一个 **`External`** 层（单独一层，不是排除）。
- 内部 vs 外部判定信号：**外部包无文件（0 个 file-role 子节点）**，内部包有文件。

## 非目标

- 不改 `node.ID`（边 `outEdges` 靠它做端点，改了断图）。只改 `codeMeta.packageId` 这个分组/显示路径。
- 不动 GeoJSON / map_geojson 这条已干净的链路（不扩大爆炸半径）。
- 不引入项目专属硬编码包名表（必须通用算法）。

## 用户故事

作为浏览 Cards 结构图的人，我希望左侧 layer 列表是少量有意义的顶层分组（Pkg / Internal / Cmd / External），
而不是几十上百个 `pkg:github.com` / `pkg:go` 垃圾层，这样我才能快速定位代码区域。

## 输入输出

- 输入：Neo4j knowledge-facts 派生的 `GraphResponse`（package / file / symbol 节点 + 关系边）。
- 输出：`CardsUaCodeGraphResponse`，其中每个节点的 `codeMeta.packageId` 为规范化分组 id；
  `layers` 按规范化值聚合；前端 adapter 投影出的 district / building 用同一规范化值。

## 影响范围

- 后端：`pkg/api/graph/code_graph_builder.go`（规范化逻辑 + 节点/层/tags 透传）。
- 前端：`web/app/.../graph/cards/lib/cardsUaCodeAdapter.ts`（`districtFeature` 改用 `meta.packageId`）。
- 测试：后端 `code_graph_test.go`（旧断言基于原始 id，需更新 + 新增规范化用例）；前端 native adapter 测试新增用例。

## 约束

- 直击根因、不丢功能、绝不优雅降级、绝不七拼八凑、通用算法。
- 每个格式假设都要在真实代码/测试数据里验证（上轮因假设 packageId 是干净相对路径翻车）。
- 不跑 docker compose / 部署（主持做 live 验收）；不 push。

## 风险

- file_path 格式假设：若文件节点 `file` 属性不是 `/tmp/job-x/source/<rel>` 形态，相对路径推导会偏。
  → 已在真实代码验证：Go analyzer `pkg.Files = pkg.CompiledGoFiles`（绝对路径），`/source/` 剥离是
  全系统约定（layout / lexicon / semantic-assets 三处都用），且有录制测试数据佐证。
- External 层是否渲染：依赖前端 0 文件包是否存活为 CardsPackage。→ 已验证 `parseGeoJSON` 不按 fileCount 过滤，存活。
- district / building packageId 必须同值，否则 building 关联不到 package。→ 后端两类节点取同一规范化值 + 前端 district 改用 meta.packageId 保证。

## 验收

- 后端 `go build ./pkg/api/...` 通过；`go test ./pkg/api/graph -run 'CardsUaCode|GetCardsUaCode'` 全绿。
- 新增 go 单测覆盖：内部包剥提取根、外部包归 External、root 文件归 `(root)`、真实 `pkg:` + 完整 import 路径 + `/source/` 文件路径。
- 前端 `npm test -- ua-cards` 全绿、`npm run build` 通过；新增用例锁定 district 用 `meta.packageId`。
