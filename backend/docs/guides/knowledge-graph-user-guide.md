# Codeset Visual 使用说明

> 适用于 Code Scalpel → Codesets → 任一 codeset → **Visual**。旧 `/codesets/<id>/graph` 子路由已退役，不保留兼容入口。

## 1. 入口

| 视图 | URL | 说明 |
| --- | --- | --- |
| Graph | `/codesets/<codeset-id>?tab=visual&visual=graph` | graph facts 与结构摘要 |
| Map | `/codesets/<codeset-id>?tab=visual&visual=map` | 同一 graph 的地图投影 |
| Cards | `/codesets/<codeset-id>?tab=visual&visual=cards` | 同一 graph 的卡片投影 |

`graph` / `map` / `cards` 是 **Visual view 的子视图**，不是三套图谱，也不是三个产品路由。

## 2. 语义约束

- 三个 Visual 子视图共享同一 codeset、同一分析版本、同一实体索引、同一关系事实源。
- Map 可以改变地图投影、缩放层级和标签密度，但不能改实体身份或关系事实。
- Cards 可以改变卡片排版、阅读顺序和局部留白，但不能重算另一套关系图。
- Code 视图里的 “View in Visual” 必须跳到 `/codesets/<id>?tab=visual&visual=graph`。

## 3. 退役路径

以下旧入口不得再进入产品导航或分享链接：

- `/codesets/<id>/graph`
- `/codesets/<id>/graph?view=map`
- `/codesets/<id>/graph?view=cards`
- `/codesets/<id>/graph/map`
- `/codesets/<id>/graph/catalog`
- `?engine=rf` / `?engine=g6`

需要看实体目录、地图或卡片时，都从 Codeset Detail Shell 的 Visual 视图进入。
