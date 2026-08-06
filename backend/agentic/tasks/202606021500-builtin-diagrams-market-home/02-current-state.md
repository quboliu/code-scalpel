# 02 现状分析

task: 202606021500-builtin-diagrams-market-home

## 一手证据（live 栈，2026-06-02）

```text
SELECT source_kind, owner_id, COUNT(*) FROM diagram_sets WHERE status='active' GROUP BY ...;
  builtin | NULL | 141        ← 全部 141 张为 builtin，owner_id 为 NULL

GET /api/v1/diagrams?scope=mine    → total=0     （owner-scoped + 非 builtin → 排除全部）
GET /api/v1/diagrams?scope=public  → total=141   （builtin OR published → 数据完好）
GET /api/v1/market/assets?type=diagram → total=0 （Market 排除 builtin）
```

结论：图未丢失，是「新 UI 无任何页面展示 builtin」。

## 关键路径

1. 前端 `web/app/src/app/(dashboard)/diagram-sets/page.tsx:71` 硬编码 `scope: 'mine'`，空态仅「没有匹配的图集」。
2. 后端 `pkg/api/diagramset/service.go:188-201` List 分三档：
   - `public` → `publicScopeWhere` = `(source_kind='builtin' OR published_version_no IS NOT NULL)`
   - `mine` → `owner_id=? AND source_kind<>'builtin'`
   - default → public OR 自己的
3. 后端 `pkg/api/market/service.go:126-129` `listPublicDiagrams`：
   ```go
   Where("source_kind = ?", models.DiagramSourceUser).
   Where("published_version_no IS NOT NULL")
   ```
   → **排除 builtin**，与 ADR 0013 R2「builtin = public 平台账户持有、浏览在 Market」冲突。

## 调用链

`/market` page → `api.market.listAssets({type:'diagram'})` → `market.Service.ListAssets` → `listPublicDiagrams` → `diagramToAsset`（owner_id NULL → ownerID=""，前端不显示 owner，渲染正常）。

## 已知约束

- `diagramToAsset` 已处理 NULL owner（`service.go:202-205`）。
- Market 前端 `MarketAssetCard` 不渲染 owner 字段，NULL 无碍。
- `Fork`（`service.go:438`）源行谓词用 `publicScopeWhere`（含 builtin），step2 对 builtin 直接读 `src.Source` → builtin 可 fork。

## 上下游影响

- 仅 Market diagram 列表谓词；不动 schema、不动鉴权、不动其它资产类型。
