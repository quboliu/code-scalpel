# 05 交付（S3 切片）：deck.gl 地图渲染器 + 全局 LOD + 兜底加载（D2/D7/D8）

> 状态：S3 代码闭环。`npm run build` 绿 + 18 条组件层单测全过。live 症状级验证（帧率/首屏/无空白）由 Fable 合并部署后按 D10 跑。
> 基线：S2 已合 main（a1f99b78），本切片在隔离 worktree 实施。旧 graph 页面零改动，仅新增路由 `/codesets/[id]/graph/map`。

## 一、范围（设计 D2/D7/D8）

- A. deck.gl OrthographicView 地图视图，新路由独立挂载（不动旧画布）。
- B. 全局 LOD（D7）：连续相机，相机 scale 对全视口统一判定，15% 滞回，150ms 淡入淡出，低清层常画，滚轮锚点缩放，双击 fly-to fit。
- C. 瓦片加载（D8）：manifest 永驻，视口可见 cell 批量取（≤256），LRU 缓存，浏览器 HTTP 缓存吃 ETag，低清兜底永不空白，按平移速度预取一圈。
- D. 基础交互：单击节点选中高亮（其余降 30% 透明），空白取消，FPS overlay（?fps=1 / Shift+F）。
- E. 标签：按当前 LOD 档 min_lod 过滤显示。

## 二、依赖新增

- `@deck.gl/core` / `@deck.gl/layers` / `@deck.gl/react` ＝ 9.3.4（scoped 精简，规避 deck.gl 伞包的 esri/arcgis/mapbox geo 依赖）。
- `protobufjs` 7.6.4（运行时）+ `protobufjs-cli` 1.3.3（devDep，静态代码生成）。
- proto 解码选型：**protobufjs static-module**（`pbjs -t static-module`），生成 `web/app/src/lib/map/proto/tile.js`(+`.d.ts`)。理由：① 无运行时 `.proto` 反射解析，构建期静态生成、体积小、tree-shakeable；② 经久验证的 wire 解码；列式 repeated double/int32 解出后一次性转 Float64Array/Int32Array 灌 deck.gl，渲染层零再分配；③ 与本仓「protoc 无 buf」管线哲学一致，且 d.ts 同步产出。

## 三、组件结构

路由 `web/app/src/app/(dashboard)/codesets/[id]/graph/map/`：

- `page.tsx`：路由入口，`dynamic(ssr:false)` 加载 MapGraphView（WebGL 禁 SSR）。
- `_map/MapGraphView.tsx`：编排器（DeckGL + OrthographicView，相机/LOD/瓦片/交互/淡入/FPS）。
- `_map/hooks/useFpsMeter.ts`：复用 V2GraphView 的 rAF 滑窗 FPS。
- `_map/lib/`：纯逻辑 + 渲染辅助
  - `types.ts`（typed-array 领域类型）、`decode.ts`（proto→typed array）、`lod.ts`（LOD 策略，纯）、`cells.ts`（可见 cell + 预取环 + 批切，纯）、`tileCache.ts`（LRU + inflight 去重）、`aggregate.ts`（多瓦片合并，纯）、`colors.ts`（亮调配色 + 琥珀高亮）、`layers.ts`（deck.gl 层构建）、`mapApi.ts`（manifest/tiles 取数）。
- 单测：`web/app/src/__tests__/graph-map/{lod,cells,tileCache,decode}.test.ts`。

## 四、关键实现位置（文件:行）

- 全局 LOD + 15% 滞回：`_map/lib/lod.ts:31`（`pickLod`，HYSTERESIS=0.15）；换档触发：`MapGraphView.tsx` `onViewStateChange`。
- 文件街区屏幕像素宽换档判据：`_map/lib/lod.ts:18`（`blockScreenPx`）+ `estimateFileWorldWidth`（首屏估算）+ `MapGraphView.tsx` `calibrateRefWidth`（z2 实测中位数校准）。
- 换档 150ms 淡入淡出：`MapGraphView.tsx` fade useEffect（FADE_MS=150，rAF 线性插值 fadeOpacity）。
- 双击 fly-to fit（600ms 纯相机动画）：`MapGraphView.tsx` `onClick`（LinearInterpolator + ease，FLYTO_MS=600）；滚轮锚点缩放 = OrthographicController 默认（doubleClickZoom 关）。
- 视口可见 cell + 预取环：`_map/lib/cells.ts`（`visibleCells`/`prefetchRing`/`batchCells≤256`/`serializeCells`）。
- LRU 缓存 + inflight 去重：`_map/lib/tileCache.ts`。
- 瓦片取数（节流 + 低清兜底 + 速度预取）：`MapGraphView.tsx` `refreshTiles`。
- 强 ETag/HTTP 缓存：`_map/lib/mapApi.ts`（裸 fetch，浏览器自动 If-None-Match 304）。
- 低清永驻层常画（永不空白）：`_map/lib/layers.ts` `buildCommunityLayers`（社区色块 + 干道，任何档画）。
- 选中高亮 + 其余降 30% 透明：`_map/lib/layers.ts` `buildFileLayers`（dim=0.7，updateTriggers 走 selectedId，非重建层）。

## 五、验证结果

- `npx vitest run src/__tests__/graph-map`：4 文件 18 测试全过（LOD 滞回上下行/带内不抖、cell 覆盖+clamp+预取方向+批切+序列化、LRU 淘汰+inflight 去重、proto roundtrip→typed array + aggregate 文件块/道路/标签）。
- `npm run build`：`✓ Compiled successfully`，新路由 `/codesets/[id]/graph/map` 1.47 kB（deck.gl 走 dynamic chunk）；静态页 34/34 生成。
- 旧 graph 页面（`_v2`/`_legacy`）零改动，仅新增文件 + package.json/lock 依赖。

## 六、自评风险

- **refFileWidth 估算偏差**：首屏用 `sqrt(世界面积/文件数)` 估文件街区世界宽，含 gutter/社区间距会偏大，换档触发 zoom 可能整体偏移；z2 瓦片到达后用实测中位数自校准缓解，但首次升档前判据靠估算。S5 可用 manifest 直传真实街区参考宽彻底消除。
- **flipY 坐标约定未 live 验证**：按 S2「y 向下」约定设 `OrthographicView({flipY:true})`，真实数据下方向是否正确需 live 截图确认。
- **空瓦片处理**：请求里有但响应未回的 cell 视为空瓦片并清 inflight 避免反复请求；若后端对空 cell 行为不同需复核。
- **fly-to/select 用 aggregateFileBlocks(visibleTiles) 重算索引**：onClick 时重新聚合取 index→id，依赖 deck pick 的 index 与聚合顺序一致（同一 visibleTiles 快照），正常一致但若聚合与层 data 顺序不同步会错选——当前两者同源同序，安全。

## 七、留给 S4/S5

- S4：三段路点亮（街道→匝道→干道高亮）、标签碰撞淡入精修、干道 pill 显主导类型 + 可展开边清单、节点详情面板。
- S5：对等验证 + 替换 React Flow 画布 + D10 闸门全跑（帧率 ≥55fps、首屏 <1s、redis 级压测、缩放无空白/点击高亮其余不消失/同档密度一致的 frontend-verify 脚本化）；refFileWidth 用 manifest 真实街区宽校准；flipY 方向 live 确认。
