# 现状分析：旧 Cards 实现所在位置

## 分支状态

当前工作区位于 `feat/graph-cards-view`，跟踪 `origin/feat/graph-cards-view`。该分支与 `origin/main` 的 merge-base 是 `4697b5fa5012b5d6d15b209d95633d00e35ee529`。

`origin/main` 尚未包含旧 Cards 实现。旧 Cards 相关提交存在于 feature 分支上，包括：

- `f7510184 feat(graph): 新增 cards graph 视图`
- `3107ef99 fix(graph): 修复 cards 触控板缩放手感`
- `206337ba feat(graph): 将 cards 视图迁移到 MapLibre renderer`
- `23d6c159 fix(graph): 保留 cards 的可读卡片概览`
- `f64442e9 fix(graph): 恢复 cards 文件关系边高亮`
- `9ba97551 feat(graph): 改造 Cards 关系线为 UA 风格`

## 当前入口

`web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` 当前把 `view=cards` 解析为 `CardsGraphPage`，并通过 dynamic import 加载：

- `./cards/CardsGraphPage`

默认地图仍然走：

- `./map/_map/MapLibreView`

## 旧 Cards 实现

旧实现文件集中在：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsMapLibreView.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsMapLibre.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsProjection.ts`

## 测试状态

`web/app/src/__tests__/codesets/cards-model.test.ts` 是 Cards 专用模型测试，应随旧实现删除。

`web/app/src/__tests__/codesets/geojson-api.test.ts` 测的是共享 `fetchMapGeoJSON` 错误信息，不属于 Cards 专用测试，保留。

## 共享改动

`geojsonApi.ts` 增加了 `MapGeoJSONRequestError` 和后端错误详情读取。这一改动服务于默认地图的诊断能力，不是 Cards 渲染代码，本次保留。
