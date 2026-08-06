# 02 现状分析

## 后端 `pkg/api/market/`

- `dto.go`：`ListAssetsFilter` 仅 Type/Query/Page/PageSize；`Asset` 仅 Kind/ID/Title/Engine/OwnerID/时间；`AssetResponse` 同构。
- `service.go`：5 个 `listPublicXxx(query string)` 各自带 public 谓词 + 标题 LIKE + `Order("updated_at DESC")`；`ListAssets` 内存合并后统一按 updated_at 降序、再 created_at、再 id 排序，最后切页。5 个 `xxxToAsset` 转换器只填基础字段。
- `handler.go`：`GET /market/assets` 解析 type/q/page/page_size。
- 缩略图相对 URL 契约：`diagramset` 包对外是 `/diagrams/<id>/thumbnail?v=<ts>`，仅在 `ThumbnailStatus==ready && Thumbnail!=""` 时给出（`diagramset/service.go ThumbnailRef`）。

## 源 model 字段（internal/models/）

- `DiagramSet`：Name/Engine/Source/Description/Summary/Thumbnail/ThumbnailStatus/SourceKind/`Tags []DiagramTag`（namespace user/auto）。
- `Document`：Title/Icon/`Tags`(jsonb 字符串数组)/Markdown/CreatedBy。
- `Project`(codeset)：Name/Description/Visibility/Language/OwnerID。
- `Skill`：Name/Description/Visibility/Icon/Color/Category/Namespace。
- `DiagramTemplate`(paradigm)：Name/Engine/Description/Visibility。

## 前端

- `api.ts`：`MarketAsset` 与后端旧 DTO 同构；`market.listAssets` 只传 type/q/page/page_size。
- `market/page.tsx`：单一 `MarketAssetCard` 通用卡 + `openAsset` 跳转（skill/paradigm 丢上下文）+ 「加载更多」累加分页。已接入 `BorrowParadigmDialog`（paradigm 借用）与 fork（diagram/doc/paradigm）。
- 可复用：`DiagramCard`（独立组件，props=DiagramSetRow，缩略图三级降级）、`GraphRenderer`（mermaid/graphviz/d2/plantuml）、`ui/dialog`(Radix)、`ui/select`(原生 select)。
- doc/skill/codeset 源页卡是 page.tsx 内联、与 Link/gradient/页面 state 强耦合，直接抽取回归风险高。

## 已知问题

- worktree base `7fb14f5` 早于 main 的 `bcd27c8`（builtin 图集上架 Market），故包内单测 `TestMarketOnlyPublicAssets` 在该 base 上 total 期望与谓词不一致（预先存在的失败，非本任务引入）。
