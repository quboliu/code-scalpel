# ADR 0027：Graph 视图变体共用同一路由

状态：accepted（2026-06-16，grill-with-docs 逐步确认）

## 背景

Code Scalpel 已在 `/codesets/[id]/graph` 上默认展示 MapLibre 色块地图，并曾保留 `engine=rf/g6` 作为隐藏逃生口。新增 UA 风格卡片大地图时存在路由取舍：新开路由会让用户误以为是另一套图谱，复用当前路由但缺少明确参数又会和旧 `engine` 调试入口、`_v2` 内部 `view=layer` 参数混淆。

## 决策

Graph 仍以 `/codesets/[id]/graph` 作为唯一用户入口，MapLibre 色块地图保持默认；新增 UA 风格卡片大地图作为同一个 graph 的 `cards` 视图变体，通过顶层 query 参数 `view=map|cards` 切换。`map` 与 `cards` 必须共享同一分析版本、语义世界坐标、实体索引、关系路径和解释事实源，只改变表现形态与交互皮肤，不成为两套互相分叉的图谱。

`cards` 不需要逐像素复用 MapLibre 的屏幕坐标。它允许拥有自己的 `View Projection`：可基于同一语义世界坐标做矩形卡片防重叠、尺寸与文字排版、局部留白、边线避让、选中态展开和缩放层级调整。但投影不得改变 Relationship Neighborhood、Package Island 归属、主导关系解释、实体身份或 RelationshipPath 事实；否则它就变成第二套关系布局，而不是同一图谱的表现形态。

`cards` 中的 symbol 展示采用 `In-Card Reveal`：symbol 作为 file card 的内部细节，随 zoom 或选中文件在同一大地图和同一文件卡片内部显现。它不是路由跳转，不是 drill-in，不生成子图，也不隐藏外部上下文；点击 symbol 后仍通过同一 Relationship Info Panel 展示详情和一跳关系。

`engine=rf/g6` 曾被视为隐藏调试/逃生口，不进入正式用户视图语义。2026-06-24 R2 已删除该逃生口和旧 `_legacy` / `_v2` 实现，正式 graph route 只认 `view=map|cards`。由于旧 `_v2` 曾使用 `view=layer` 表达 package/layer 分组，后续 cards 内部分组模式必须使用其他参数（例如 `group=package|layer`），避免顶层 `view` 同时表达“视图变体”和“内部分组”。

## 后果

- 前端导航和分享链接应使用 `/codesets/[id]/graph?view=map` 或 `/codesets/[id]/graph?view=cards`，缺省等同 `view=map`。
- cards 视图不能另建独立数据模型或独立关系布局；它应读取与 map 视图一致的图谱事实源和语义世界坐标，再应用自己的 UI 投影。
- cards 视图的投影参数应可复现、可版本化；同一输入不应因为前端临时布局而产生不可解释抖动。
- cards 视图首版默认常显 package island 与 file card，symbol 通过 In-Card Reveal 在高 zoom 或选中文件时显现，避免初始信息密度失控。
- file card 默认承担地图阅读：展示文件名、Scope/package、主导关系摘要和 1-3 个关键指标徽章；完整文件内容、完整 symbol 列表、详细路径和 LLM 解说进入 Relationship Info Panel，不直接塞进地图卡片。
- 旧 `engine=rf/g6` 已退役，不能再作为正式视图参数恢复；正式视图切换只认 `view=map|cards`。
- cards 内部若需要 package/layer/domain 等模式切换，应使用 `group`、`mode` 或更具体的参数，不得复用顶层 `view`。

## 相关

- ADR 0023：知识图谱地图化：世界坐标固化 + 道路路由 + MapLibre 演进
- ADR 0024：统一图谱路网与关系高亮事实源
- ADR 0026：关系驱动的文件坐标与包岛表达
- `CONTEXT.md`「图谱地图化可视化」词条：图谱视图变体、视图投影、卡片内显现、文件卡片、世界坐标、RelationshipPath、Package Island
