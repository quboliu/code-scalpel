# 01 需求分析

## 文档信息

- Task ID: 202606170242-maplibre-cards-renderer
- 需求标题: 将 Cards Graph 迁移到 MapLibre renderer
- 日期: 2026-06-17
- 负责人: Codex
- 关联需求/工单: 用户反馈 Mac 触控板手势缩放仍然不如 `view=map` 丝滑

## 1. 需求背景

### 1.1 业务背景

`/codesets/[id]/graph?view=cards` 是 UA 风格的 Graph View Variant，用同一图谱事实源展示 Package Island 与 File Card。它应保持大地图理念：不跳转、不 drill-in，所有 package、file 与后续 symbol 都铺在同一张图谱地图上。

### 1.2 触发原因

当前 Cards 视图虽然已经修复 Mac 触控板小 `deltaY` 被两位小数舍入吞掉的问题，但它仍是 DOM scroll viewport + CSS transform。与 `view=map` 的 MapLibre canvas/WebGL camera 相比，缩放和平移手感仍明显不足。

后续用户补充了视觉约束：引入类似 Understand Anything 的 Cards 视图时，核心不是把当前色块图换成另一套密集小矩形，而是保留“可读的大卡片概览”能力。默认层级下如果 483 个文件块全部渲染，会像文件卡片无序堆叠在一起，丢失参考图中大卡片、留白、层次和可扫描性的展示效果。

### 1.3 当前痛点

- Cards viewport 自己维护 `zoom/scrollLeft/scrollTop`、sizer 尺寸和 CSS transform，相当于继续自研地图 camera。
- 页面含数百张 DOM card 和 package 容器，缩放时浏览器需要维护大量 DOM/compositing 状态。
- `view=map` 已经用 MapLibre 获得成熟的 wheel/touch 归一化、渲染循环、LOD、标签碰撞和 hit-test；Cards 重做这些能力会形成重复且浅的 Module。
- ADR 0023 已确认 MapLibre 是图谱地图底盘，ADR 0027 已确认 `cards` 是同一 graph 的 View Projection，不应成为第二套地图引擎。
- 初版 MapLibre Cards 若在默认概览层级直接绘制所有 file fill，会把文件级内容提前铺满画布，造成“文件块互相叠加且全图很乱”的视觉结果。
- 迁移后用户追问“为什么把边丢了”：`cardsModel` 中 `relations` 仍存在，但 MapLibre Cards adapter 没有生成关系边 feature/layer，导致 Cards 主画布缺少图谱关系语义。

## 2. 目标与非目标

### 2.1 目标

- 将 Cards 视图的主画布迁移到 MapLibre renderer，复用 MapLibre camera、缩放、平移与 feature hit-test。
- 保留 `view=cards` 路由、Cards toolbar、搜索、package/file 语义和当前 package-first View Projection。
- 将 Package Island 与 File Card 投影成 MapLibre source/layer，而非 DOM 绝对定位卡片。
- 保留 `cardsModel` / `cardsProjection` 作为事实源到 View Projection 的 adapter，不引入第二套关系解释。
- 默认层级保持 package card overview：先显示 package 级白底卡片、彩色边线/色条、包名与文件数量，不直接显示全部 file card。
- 放大后再渐进显示 file card、file label 与 metrics，避免默认概览层级堆叠。
- 恢复 Cards 视图中的关系边表达：将 symbol relation 聚合为 file-to-file 关系边，默认不铺满背景；选中文件后高亮该文件的一跳关系边。
- 避免默认概览层级出现满屏玻璃丝：关系边不得在 package overview 中强行铺满，必须受 LOD 与选中态控制。
- 提供真实 3002 前端冒烟证据，验证 `?view=cards` 使用 canvas、可缩放、可点击、无 console error。

### 2.2 非目标

- 本切片不实现完整 symbol In-Card Reveal。
- 本切片不重做 Road Network / Road Highlight 后端产物。
- 本切片不改变 `view=map` 默认视图和现有 MapLibre 地图样式。
- 本切片不删除 DOM Cards 旧实现，除非迁移后确认无 fallback 价值。

## 3. 用户故事

1. 作为图谱用户，我希望 Cards 视图在 Mac 触控板上像地图一样平滑缩放和平移，以便长时间浏览大图时不被卡顿打断。
2. 作为图谱用户，我希望 Cards 视图仍然展示 package、file、symbol/relation 统计和主导关系摘要，以便不失去 Cards 的阅读价值。
3. 作为图谱用户，我希望点击 File Card 后能看到稳定选中态，以便确认当前选择对象。
4. 作为工程维护者，我希望 Cards 和 Map 共享 MapLibre camera 能力，以便后续 Road Highlight、Relationship Info Panel 和 LOD 能在同一底座上演进。
5. 作为工程维护者，我希望 `cardsModel` 与 `cardsProjection` 可继续被单测覆盖，以便迁移 renderer 时不破坏语义投影。
6. 作为图谱用户，我希望默认进入 Cards 视图时先看到包级大卡片概览，而不是所有文件卡片挤在一起，以便仍保留 Understand Anything 参考图的可读展示效果。
7. 作为图谱用户，我希望点击或放大到文件层级时能看到文件之间的一跳关系边，以便 Cards 视图仍然是图谱而不是纯卡片看板。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 访问 `/codesets/[id]/graph?view=cards`，滚轮/触控板缩放，拖拽平移，搜索和点击 file。
- 系统输入: MapLibre GeoJSON、CardsGraphModel、CardsProjection。
- 依赖输入: MapLibre GL JS、现有 graph map GeoJSON API。

### 4.2 输出

- 页面输出: MapLibre canvas 渲染的 Cards Graph，包含 package island、file card 表达、toolbar 和 zoom 百分比。
- 数据输出: 前端内存中的 Cards MapLibre FeatureCollection。
- 日志/指标输出: 前端验证脚本输出 canvas/card/package/zoom/console error 证据。

## 5. 影响范围

### 5.1 涉及 Module

- Graph dispatcher 的 `view=cards` 路径。
- CardsGraphPage / Cards renderer。
- Cards model/projection。
- 新增 MapLibre Cards layer adapter。
- 前端测试与任务文档。

### 5.2 涉及接口

- 不新增后端接口。
- 继续读取 `/api/v1/projects/{id}/graph/map/geojson`。

### 5.3 涉及配置

- 不新增部署配置。
- 继续使用 MapLibre glyph/font 环境变量。

### 5.4 涉及数据/存储

- 不变更数据库。
- 不变更 GeoJSON 后端契约。

### 5.5 涉及部署/运维

- 需要在 feature worktree 的 3002 前端验证。
- 不触碰 3000 主栈部署。

## 6. 约束条件

- 技术约束: MapLibre layers 不能渲染任意 HTML card，File Card 需要以 fill/line/symbol/icon/text/badge 等地图表达近似实现。
- 兼容性约束: `view=map` 默认行为不得改变；`?view=cards` URL 保持。
- 语义约束: Cards 只能做 View Projection，不得改变 Relationship Neighborhood、Package Island 归属和实体身份。
- LOD 约束: 默认概览层级不可渲染全部 file body；file body、file label、metrics 必须分层渐进出现。
- 关系约束: 关系边必须复用 `cardsModel.relations`，不重新解释后端事实；默认概览和普通文件层级不显示海量关系线，选中文件后高亮一跳关系，基础聚合边只允许在更深层级弱显示。
- 验证约束: 必须用真实浏览器验证 canvas、缩放、点击和 console error。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| MapLibre symbol/text 无法完全复刻 HTML card | Cards 视觉短期变简单 | 高 | 首切片先做地图式卡片表达，复杂内容后续用选中/hover overlay |
| 默认层级文件块过早出现 | 概览变乱，失去 UA 风格卡片能力 | 高 | package 与 file 分离 LOD，默认只显示 package card overview |
| 关系边缺失 | Cards 从图谱退化成纯卡片看板 | 高 | 从 `model.relations` 生成 file-level 聚合边，并在选中文件时高亮一跳 |
| 关系边过密 | 重新变成满屏玻璃丝 | 中 | 默认概览隐藏，文件层级弱显示，选中一跳强显示 |
| 新 renderer 影响 `view=map` | 默认地图回退 | 低 | Cards 独立目录和独立 source/layer id，不改 map style |
| 搜索过滤映射到 MapLibre filter 出错 | 搜索不可用或误隐藏 | 中 | 用测试锁住 query → filter，真实页面验证 |
| DOM 测试选择器变化 | 既有验证脚本失效 | 中 | 添加新的 `data-testid`，验证 canvas 与 map feature 数 |
| 迁移范围过大 | 任务难以闭环 | 中 | 首切片只迁 package/file renderer，symbol/road 留后续 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Cards 使用 MapLibre renderer | `?view=cards` 页面存在 MapLibre canvas，旧 DOM card 数不再是主渲染路径 | 1,4 |
| AC-2 | 缩放和平移可用 | 真实浏览器 wheel/触控板式小 delta 可改变 MapLibre zoom，拖拽平移由 MapLibre 接管 | 1 |
| AC-3 | Package/File 可见 | 页面能渲染 dogfood 的 package island 与 file card 表达，数量与 model/projection 一致或可解释抽样一致 | 2 |
| AC-4 | File 选中可用 | 点击 file 表达后出现稳定选中态，且无 console error | 3 |
| AC-5 | Map 视图不回退 | `/graph?view=map` 仍为原 MapLibre 地图，非 Cards renderer | 4 |
| AC-6 | 测试通过 | `cards-model` 相关单测、TypeScript 和构建通过 | 5 |
| AC-7 | 默认卡片概览不混乱 | 默认 `100%` 层级渲染 package card overview，`cards-file-fill` rendered count 为 `0`，放大后 file body 再出现 | 6 |
| AC-8 | 关系边恢复 | source 中包含 file relation edge feature；默认和普通文件层级不显示背景边；点击文件后该文件一跳 edge 高亮 | 7 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 首切片只要求 MapLibre 底座可验收，不要求完整 HTML 卡片逐像素复刻。
- 是否存在阻塞: 无。
