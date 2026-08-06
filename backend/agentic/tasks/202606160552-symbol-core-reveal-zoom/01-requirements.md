## 背景

图谱中的符号节点当前由单一 MapLibre `symbol` 图层承载：同一层同时画符号徽章和完整符号名。由于该层开启原生 collision placement，符号节点本体可能在某个缩放层级出现后，继续放大时被碰撞系统重新剔除。用户明确要求：符号节点本体一旦出现，继续放大不得消失。

Claude 审核确认：只拆分节点本体和标签还不够，必须同步引入 spacing-aware `revealZoom`，否则会把“随机消失”换成“密集区域糊成一团”。

## 目标

1. 符号节点本体单调显示：一旦满足显现门槛并渲染出来，继续放大不再因 collision 消失。
2. 符号完整名称仍可作为辅助标签，允许被 collision 隐藏。
3. 使用确定性的 `revealZoom` 替代 collision 来治理符号密度。
4. 点击、hover、右键、清空选择、路网高亮等交互全部锚定稳定节点本体。
5. 保留现有符号徽章样式、类型图标、渐进式显示语义、文件/包标签基本行为。

## 非目标

1. 不重做整体地图布局算法。
2. 不另起一套 focus 线；仍复用统一路网高亮。
3. 不把文件标签、包标签改成新的产品形态。
4. 不改数据库结构。

## 用户故事

作为代码地图用户，我在放大图谱时，已经出现的函数/方法/类型等符号节点不应突然消失，否则我会误以为该节点或关系不存在。

作为代码地图用户，我可以接受符号名称文字在拥挤时暂时隐藏，但符号节点本体必须稳定存在，点击和路网高亮必须可靠。

## 输入输出

输入：

- 后端符号布局结果、符号关系度数、文件区域几何。
- 前端 MapLibre zoom、图层样式和交互事件。

输出：

- GeoJSON symbol feature 新增显式 `revealZoom` 与 `visibilityRank`。
- 前端图层拆分为稳定节点本体层和可碰撞名称层。
- 交互查询改用稳定节点本体层。

## 影响范围

- `pkg/api/graph/map_symbol_layout.go`
- `pkg/api/graph/map_geojson.go`
- `pkg/api/graph/map_geojson_test.go`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx`
- 前端真实部署冒烟脚本/验证流程

## 约束

1. 必须先完成需求、现状、设计文档，再改代码。
2. 必须使用真实预览部署做症状级验证，不能只用 build 或单测代替。
3. 不允许把 `symbol-label` 用作业务交互命中层。
4. `symbol-core` 不得包含 `text-field`，避免本体重新绑定 collision 生命周期。

## 风险

1. `symbol-core` 不参与 collision 后，密集区域可能更满，需要 `revealZoom` 同步治理。
2. 交互锚点迁移遗漏会造成点击不生效或误触文件/包。
3. 前端 layer id 变更可能影响 focus/弱化逻辑。
4. MapLibre 样式表达式对 `max()` / `coalesce()` 支持需要按当前写法验证。

## 验收

1. 高风险符号首次出现后，继续放大到业务最大 zoom，`symbol-core` 始终可查询。
2. 符号名称可以隐藏，但符号徽章不因 collision 隐藏。
3. 交互命中不依赖 `symbol-label`。
4. 后端输出 `revealZoom` 与 `visibilityRank`，并有单元测试覆盖。
5. 真实 `3002/8082` 预览通过浏览器冒烟。
