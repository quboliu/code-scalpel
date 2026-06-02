# 03 方案设计

## 后端

### DTO 富化（dto.go）

- `Asset` / `AssetResponse` 新增字段：`Description / Summary / Thumbnail / Source / SourceKind / Tags[] / Visibility / Icon / Color / Category / Namespace / Language`。JSON 全部 `omitempty`，向后兼容。
- `ListAssetsFilter` 新增 `Engine / Tag / Sort`；新增 `AssetSort` 枚举（`updated_at`(默认) / `created_at` / `name`）。

### 过滤 + 排序（service.go）

- 各 `listPublicXxx(filter)` 改签名吃整个 filter：
  - diagram：`Preload("Tags")` + 可选 `engine=?` + tag facet（子查询 `id IN (SELECT diagram_id FROM diagram_tags WHERE tag=?)`）。
  - doc：tag facet 用 `tags LIKE '%"tag"%'`（jsonb 文本模糊，SQLite/PG 同构）。
  - codeset：tag facet 映射到 `language=?`。
  - skill：tag facet 映射到 `category=?`。
  - paradigm：可选 `engine=?`。
- `sortAssets(assets, mode)` 统一内存排序，平局用 created_at + id 稳定打破。
- `diagramThumbnailURL(row)` 复刻 diagramset 契约产出相对 URL。
- doc 摘要取 markdown 首个非空行（`firstLine`，截断 200）；doc tags 用 `parseJSONStringArray` 解析 jsonb 文本。

### handler.go

- 解析 `engine / tag / sort` query；`parseAssetSort` 兜底默认 `updated_at`。

## 前端

### 关键取舍：Market 专用类型卡 vs 抽取源页卡

任务原意是「从源页 page.tsx 抽 DocCard/SkillCard/CodesetCard 成独立组件并让源页 import」。
实测源页卡与页面 state（Link 包裹、gradient index、可见性 hooks）强耦合，直接抽取需改动源页且回归风险高。
**最终方案**：diagram 直接复用既有 `DiagramCard`；doc/skill/codeset/paradigm 用新增的 Market 专用只读卡（`components/market/MarketTypeCards.tsx`）消费富化后的 `MarketAsset`，视觉对齐各源页。
代价：source page 的卡未被改为复用 Market 卡（双向复用未做），但避免了源页回归——这是本任务范围内更稳的折中，已在 05 标注为后续可选项。

### 组件

- `components/market/MarketTypeCards.tsx`：`MarketDocCard / MarketSkillCard / MarketCodesetCard / MarketParadigmCard` + `toDiagramSetRow`（MarketAsset → DiagramCard 的 DiagramSetRow 适配）。
- `components/market/MarketQuickLook.tsx`：Radix Dialog。按 kind 渲染预览（diagram=thumbnail/GraphRenderer 兜底；doc=markdown 摘要+tags；skill/codeset/paradigm=描述+元数据网格）+ Fork/借用按钮 + 「打开完整页」深链（codeset→/codesets/:id、diagram→/diagram-sets/:id、doc→/doc-collections/:id、skill/paradigm→列表页）。

### page.tsx 重写

- `AssetCard` 按 kind 分发；diagram 用 DiagramCard。
- 点卡 → `setQuickLook(asset)` 打开弹窗（不再 router.push）。
- 筛选条：type segmented + 搜索 + engine 下拉（仅 all/diagram/paradigm 显示）+ tag/category/语言文本框（label 随类型）+ 排序下拉。
- 页码分页（Pagination：上一页/页码 of 总页数/下一页），filter 变化回到第 1 页。
- 保留 BorrowParadigmDialog 接线。

### api.ts + i18n

- `MarketAsset` 补富字段；`MarketAssetSort` 类型；`listAssets` 透传 engine/tag/sort。
- i18n 仅在 market.* 增 key（中英）：retry / engineFilterLabel / engineAll / sortLabel / sort.* / facet.* / pagination / prevPage / nextPage / pageOf / quicklook.*。

## 兼容性 / 回滚

- 后端字段全 omitempty，旧前端忽略新字段无碍；回滚只需还原 4 个文件。
- 前端纯增量组件 + page 重写，回滚还原 page.tsx + 删 components/market + i18n diff。

## 验证方案

- 后端 `go build` + `go vet` + 包内单测（受 stale base 影响的预存在断言除外）。
- 前端 worktree 无 node_modules，tsc 不可跑 → 人工审查导入路径与 prop 契约；live 验收交组长。
