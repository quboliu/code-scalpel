# ADR 0027：Graph 视图变体共用同一路由

状态：accepted（2026-06-16，grill-with-docs 逐步确认）

## 背景

Code Scalpel 已在 `/codesets/[id]/graph` 上默认展示 MapLibre 色块地图，并保留 `engine=rf/g6` 作为隐藏逃生口。新增 UA 风格卡片大地图时存在路由取舍：新开路由会让用户误以为是另一套图谱，复用当前路由但缺少明确参数又会和旧 `engine` 调试入口、`_v2` 内部 `view=layer` 参数混淆。

## 决策

Graph 仍以 `/codesets/[id]/graph` 作为唯一用户入口，MapLibre 色块地图保持默认；新增 UA 风格卡片大地图作为同一个 graph 的 `cards` 视图变体，通过顶层 query 参数 `view=map|cards` 切换。`map` 与 `cards` 必须共享同一分析版本、世界坐标、实体索引、关系路径和解释事实源，只改变表现形态与交互皮肤，不成为两套互相分叉的图谱。

`engine=rf/g6` 继续被视为隐藏调试/逃生口，不进入正式用户视图语义。由于现有 `_v2` 内部已使用 `view=layer` 表达 package/layer 分组，后续实现 `view=cards` 时必须把 cards 内部的分组模式改用其他参数（例如 `group=package|layer`），避免顶层 `view` 同时表达“视图变体”和“内部分组”。

## 后果

- 前端导航和分享链接应使用 `/codesets/[id]/graph?view=map` 或 `/codesets/[id]/graph?view=cards`，缺省等同 `view=map`。
- cards 视图不能另建独立数据模型；它应读取与 map 视图一致的地图/图谱产物，只调整渲染方式。
- 后续清理旧 `engine=rf/g6` 时不能把它们提升为正式视图参数；正式视图切换只认 `view=map|cards`。
- cards 内部若需要 package/layer/domain 等模式切换，应使用 `group`、`mode` 或更具体的参数，不得复用顶层 `view`。

## 相关

- ADR 0023：知识图谱地图化：世界坐标固化 + 道路路由 + MapLibre 演进
- ADR 0024：统一图谱路网与关系高亮事实源
- ADR 0026：关系驱动的文件坐标与包岛表达
- `CONTEXT.md`「图谱地图化可视化」词条：图谱视图变体、世界坐标、RelationshipPath、Package Island
