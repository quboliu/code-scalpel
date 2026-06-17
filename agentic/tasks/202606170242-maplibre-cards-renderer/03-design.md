# 03 方案设计

## 文档信息

- Task ID: 202606170242-maplibre-cards-renderer
- 需求标题: 将 Cards Graph 迁移到 MapLibre renderer
- 日期: 2026-06-17
- 负责人: Codex

## 1. 设计目标

- 让 `?view=cards` 的主画布使用 MapLibre camera/layers。
- 保持 Cards Graph 的 Graph View Variant 语义，不改变 URL、事实源和 package/file identity。
- 保留 package-first View Projection 的可测试性。
- 让后续 symbol reveal、road highlight 和 Relationship Info Panel 可以直接接入 MapLibre hit-test 和 layer filter。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 继续优化 DOM viewport，引入虚拟化和惯性 | 改动小，HTML card 保真 | 继续自研地图 camera，后续 LOD/hit-test/road 仍分叉 | 否 |
| B | `cards` 直接复用默认 `MapLibreView` 样式 | 最快获得丝滑 camera | 失去 Cards UI 风格，`view=cards` 与 `view=map` 区分不足 | 否 |
| C | 新增 MapLibre Cards renderer，复用 cardsModel/projection 生成专用 source/layer | 底座统一，Cards 语义保留，后续扩展清晰 | 首切片需要用 MapLibre 表达近似 HTML card | 是 |
| D | 使用 DOM overlay 跟随 MapLibre marker/card | 可保留 HTML card | 大量 marker/overlay 仍是 DOM，缩放时仍不够轻 | 否 |

## 3. 最终方案

### 3.1 方案说明

新增 MapLibre Cards renderer：

- `CardsGraphPage` 继续 fetch GeoJSON、构建 `CardsGraphModel` 与 `CardsProjection`。
- 新 renderer 将 projection 转成 Cards 专用 GeoJSON：
  - package feature: shadow polygon + white card polygon + colored strip polygon + label/count point。
  - file relation edge feature: 由 symbol relation 聚合成 file-to-file `LineString`，携带 `sourceFileId`、`targetFileId`、`relationCount`、`dominantRelationType` 与 `selected`。
  - file feature: rectangle polygon + strip polygon + label point + metric text point。
  - selected file highlight feature/filter。
- `CardsMapLibreView` 初始化独立 MapLibre map，使用 `baseCardsStyle()` 和 `buildCardsLayers()`。
- MapLibre camera 根据 projection bounds `cameraForBounds` 初始 fit；toolbar zoom in/out/fit 调用 MapLibre API。
- 搜索通过 `map.setFilter` 或 source 重算属性控制 opacity/visibility。
- 点击 file 使用 `queryRenderedFeatures` / layer click 选中，并以 layer filter 高亮。
- 默认相机在 fit zoom 基础上适度提高 zoom，使首屏更接近可读 package card overview，而不是强行把所有 package 压进一屏。
- LOD 分层：
  - package card overview 从默认层级开始显示。
  - file body 从 `FILE_BODY_MIN_ZOOM` 开始显示。
  - selected file relation edge 从 `FILE_EDGE_SELECTED_MIN_ZOOM` 开始显示，用于点击文件后的一跳高亮。
  - base file relation edge 只从更深的 `FILE_EDGE_MIN_ZOOM` 开始弱显示，避免普通文件层级变成玻璃丝背景。
  - file label 从 `FILE_LABEL_MIN_ZOOM` 开始显示。
  - file metrics 从 `FILE_METRICS_MIN_ZOOM` 开始显示。
  - package kicker 这类通用辅助文本不在默认概览层级显示，避免重复 `PACKAGE` 噪声。
- Edge highlight：
  - 未选中时，普通 file relation edge 不在当前文件层级显示，只在更深层级低透明度显示。
  - 选中文件后，与该文件相关的一跳 edge 通过 `selected=true` 进入 highlight layer，线宽和透明度提高。
  - edge 只使用 `model.relations` 已解析出的 file endpoints；缺少 file endpoint 或 source/target 在同一文件内的 relation 不生成跨 file edge。
- 保留原 `CardsGraphView` 作为过渡参考，但 `CardsGraphPage` 默认返回 `CardsMapLibreView`。

### 3.2 选择理由

- Locality：camera、wheel、touch、drag 和 hit-test 集中在 MapLibre Module，不再散落在 Cards DOM 代码。
- Leverage：后续 symbol reveal、road highlight、text collision、LOD 都能复用 MapLibre。
- ADR 对齐：符合 MapLibre 底盘和 Graph View Variant 的方向。
- 风险可控：model/projection 不重写，只替换 renderer seam。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 文档与 renderer seam 建立 | AFK | — | 4,5 | 任务文档完整，接口边界明确 |
| S-2 | Cards projection → MapLibre feature adapter | AFK | S-1 | 2,5 | 单测断言 package/file feature 数和关键属性 |
| S-3 | Cards MapLibre renderer 首屏 | AFK | S-2 | 1,2 | 真实页面有 canvas、package/file layers、无 console error |
| S-4 | 搜索、选中、toolbar camera | AFK | S-3 | 1,3 | Puppeteer 验证 zoom、fit、click selected、filter |
| S-5 | 构建、部署 3002、交付 | AFK | S-4 | 1-5 | tests/tsc/build/frontend-verify 通过 |
| S-6 | UA 风格 package overview LOD | AFK | S-3 | 2,6 | 默认 rendered file 为 `0`，package card/shadow 可见；放大后 file body 出现 |
| S-7 | Cards file relation edge | AFK | S-6 | 2,7 | 单测断言 edge 聚合；真实页面普通文件层级不显示背景边，点击 file 后一跳 edge 高亮 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（Module/Interface） | Cards renderer seam | `CardsGraphPage` 组装 model/projection，renderer 改为 MapLibre |
| 代码（Adapter） | Cards MapLibre feature adapter | projection → FeatureCollection |
| 代码（UI） | Cards toolbar overlay | zoom 百分比读取 MapLibre zoom，按钮调用 MapLibre camera |
| 代码（Layer/LOD） | package-first card overview | package shadow/white fill/color strip/title/count 常驻；file body/label/metrics 分 zoom 显示 |
| 代码（Layer/Relation） | file-level 聚合边 | symbol relation → file-to-file LineString，selected file 一跳高亮 |
| 测试 | Cards map adapter 测试 | 锁住 feature 数、属性、bounds |
| 文档 | 新任务文档 | 记录迁移原因、方案和验证 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 后端接口不变。
- 前端 `CardsGraphPage` 内部 renderer 变更，对 URL 使用者透明。

### 6.2 数据结构变更

- 新增前端内存 FeatureCollection 类型，不落库。
- Cards projection 输出不变。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: `?view=cards` URL 不变。
- 前端兼容: `?view=map` 不改。
- 数据兼容: GeoJSON 后端契约不改。
- 部署兼容: 不改 compose。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| File Card 视觉和 DOM 版不同 | 用户短期感知变化 | 使用地图式卡片表达保留文件名、package、指标 | 截图和人工验收 |
| Package overview 仍过密 | 默认层级无法保留 UA 参考图能力 | 默认隐藏 file body，减少通用 `PACKAGE` 文本，保留可读包名与统计 | rendered feature 计数、截图 |
| Edge 默认过密 | Cards 变成玻璃丝背景 | 普通文件层级不显示 base edge；选中一跳才强显示；base edge 只在更深层级低透明显示 | rendered edge 数、截图 |
| MapLibre label 太密 | 标签碰撞导致部分文件名隐藏 | 用 priority、minzoom 和选中态 overlay 控制 | Puppeteer 抽样可见性 |
| 搜索过滤性能问题 | 输入时卡顿 | 小数据先 setFilter；后续再 source diff | 输入响应和 console |
| Layer id 与 map 视图冲突 | 影响默认地图 | Cards 使用独立 source/layer id，文件隔离 | `view=map` 冒烟 |

## 9. 回滚方案

### 9.1 回滚条件

- `?view=cards` 空白、canvas 不渲染或真实页面 console error。
- 触控板缩放仍明显不可用。
- `?view=map` 被误伤。

### 9.2 回滚步骤

1. 将 `CardsGraphPage` 返回值切回旧 `CardsGraphView`。
2. 保留 adapter 代码但不接入。
3. 重跑 frontend-verify 确认旧 DOM cards 可用。

### 9.3 回滚影响

- 会回到 DOM viewport 手感，不影响默认 map。

## 10. 验证方案

### 10.1 构建验证

- `npx tsc --noEmit --pretty false`
- `npm run build`

### 10.2 测试验证

- `npm run test -- cards-model`
- 新增 adapter 单测后运行对应测试。

### 10.3 冒烟验证

- 3002 真实页面 `?view=cards`：
  - 存在 `.maplibregl-canvas`
  - 不存在旧主 DOM card 批量渲染或数量显著下降
  - 默认 `100%` 层级 `cards-file-fill` rendered count 为 `0`
  - 默认 package card、package shadow 和 package count 可见
  - zoom 到 file LOD 后 `cards-file-fill` rendered count 大于 `20`
  - zoom 到普通 file LOD 后 `cards-file-edge` rendered count 仍为 `0`
  - 点击 file 后 `cards-file-edge-selected` rendered count 大于 `0`
  - zoom 变化可观测
  - 点击 file 可选中
  - console error 为 0
- `?view=map` 仍为默认地图。

### 10.4 监控观察点

- 浏览器 console error。
- DOM 节点数量。
- MapLibre zoom 值变化。
- feature/layer 数。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 首切片迁移 package/file renderer 到 MapLibre，symbol reveal 和 road highlight 留后续。
- 需补充事项: 若首切片视觉不足，需要后续增加选中态 HTML detail overlay，而不是退回 DOM 主画布。
