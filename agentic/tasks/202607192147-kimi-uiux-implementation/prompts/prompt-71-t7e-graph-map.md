# T7-E · P10 Map：K3 自主实施任务

你负责本批 Map 视图的完整页面级精修。请自主读完给定范围、实现、写测试、自检和报告；我不会在中途给实现建议。完成后停止，等待 Codex 独立终审。

## 任务目标与固定事实

本批只处理 P10 的 **Map** 视图条目 #3/#5/#9，目标 route 为 `/codesets/[id]/graph?view=map`：

1. Map 运行期全部用户可见文案必须接入六语 `messages/*` 的新增 `map.*` 命名空间：包括 `MapLibreView`、`GraphInfoPanel`、`FocusSubgraph`、`geojsonApi` 的错误 fallback，及其各子面中的按钮、placeholder、title、aria label、tooltip、统计、空/载/错状态、上下文菜单、寻路、图例和可见的格式字符串。注释、源码字段、固定 API route、测试数据和非 UI 技术错误名不属于文案。不得把翻译表留在组件中，也不得新增 `zh ? ... : ...`。
2. 空态不能再是不可操作的半透明文字层。地图未生成时，提供一个可键盘操作的「重建布局」动作，调用既有 `api.graph.rebuildLayout(projectId)`；成功后应重新请求 GeoJSON 并诚实显示进行中/成功/失败反馈。错误态必须有重试入口；保留取消请求与卸载清理，不能把旧请求结果写回已卸载地图。
3. 统一 Map 的浮层层级与中性灰阶：所有 Map UI 浮层（控制簇、图例、搜索、面包屑、tooltip、信息面板、右键菜单、寻路面板、状态层）必须使用单一、可读且可审计的层级 token/常量，不依赖偶然的散落 `z-*`。交互覆盖层不可遮住其本应可点的操作。组件 UI 的 `slate-*` neutral class 改为与全站一致的 `gray-*`（地图绘制 `style.ts` 里的色彩常量不属于 Tailwind UI class，不要无意义重写）。
4. 两点寻路不能只藏在右键发现路径。ready 时给出一个明确的工具栏入口，可打开/聚焦已有寻路面板；仍可由右键设置起/终点，原 `data-testid` 和 Explorer 跳转能力不能丢。要有可翻译的路径说明及键盘等价说明：键盘用户可用 MapSearch 选择目标，并用可聚焦的寻路控制完成工作流；不能虚称 Map canvas 支持逐要素键盘导航。
5. 完整尊重 `src/lib/use-reduced-motion.ts`：所有本组件触发的 `easeTo`/`fitBounds`/延时镜头动画，在减少动态偏好时即时（`duration: 0`）且无不必要 delayed focus；偏好在既有地图存活期间改变时也须同步生效。仅写注释不算完成。

## 已冻结源码事实（先验证，不能臆造）

- 当前 `MapLibreView.tsx` 直接调用 `fetchMapGeoJSON(projectId, controller.signal)`；`MapNotReadyError` 被用来表示 404 空态；`api.graph.rebuildLayout(projectId)` 是已存在的 `POST /projects/{id}/graph/layout/rebuild`。不得修改 API client、endpoint、GeoJSON 结构或 `fetchMapGeoJSON` 的 AbortSignal 契约。
- 目前 Map 的 UI 文案和 `slate-*` class 分散在 `MapLibreView.tsx`、`GraphInfoPanel.tsx`、`FocusSubgraph.tsx` 与 `lib/geojsonApi.ts`；`lib/style.ts` 为 MapLibre canvas 绘制 style，不是本批 Tailwind UI token 改造对象，除非确有运行期可见文字必须翻译。
- Map 的浮层至少有 TopControls、EdgeLegend、MapSearch、Breadcrumb、tooltip、GraphInfoPanel、ContextMenu、pathNav、Overlay。当前层级散落 `z-10/z-20/z-30/z-40`，不要删任何现有控制、hover、信息面板、右键关系筛选、ESC 清除、地图深链或 `window.__csmap` 验证句柄。
- 现有 MapSearch 选中要 `easeTo`，Explorer 传入 `?focus=` 后有一次延时 `easeTo`，`fitAllRef`、寻路 hops 和 `runPathNav` 也使用 MapLibre 飞行。reduced-motion 必须覆盖这些调用，并在动态偏好改变后为后续操作取当前值；不要强行重建地图来实现。
- Map 的 `GraphInfoPanel` 内还会读取 `api.graph.fileGraph`/`api.files.content`；这些业务调用和返回 shape 不可变。`FocusSubgraph` 的关系/计数数据与 MapGeoJSON 语义不可变。
- P10 #7 的 graph loading skeleton 已由 T3-B 完成；本批不得改 `graph/page.tsx`、route loading 或 cards/explorer。
- 不可启用/操作 `:3000`、服务、Docker、浏览器或任何部署。

## 允许读写范围（严格白名单）

只可读写：

1. `src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx`
2. `src/app/(dashboard)/codesets/[id]/graph/map/_map/GraphInfoPanel.tsx`
3. `src/app/(dashboard)/codesets/[id]/graph/map/_map/FocusSubgraph.tsx`
4. `src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/geojsonApi.ts`（仅为本批可翻译错误 fallback 的最小变更；不要改变 fetch/API 契约）
5. 新建的 `src/__tests__/codesets/graph-map-uiux.test.tsx`，以及现有 Map 相关测试仅在真实回归需要时的最小改动
6. `messages/en.json`、`messages/zh.json`、`messages/ja.json`、`messages/ko.json`、`messages/ru.json`、`messages/zh-TW.json`（仅新增同构 `map` key）
7. 新建报告：`agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7e-graph-map.md`
8. 本 prompt（只读）

可读取但不可修改：`src/lib/use-reduced-motion.ts`、`src/lib/api/domains/graph.ts`、`src/lib/api/index.ts`、相邻 map tests、P10 评审章节、当前 messages、`map/_map/lib/style.ts`、MapLibre 类型文档（本地 node_modules）。

禁止：任何其他文件、API client、路由/page/layout、全局 CSS、配置/依赖/锁文件、任务计划、commands.md；Git add/commit/push/rebase/merge/reset/checkout；subagent；服务/端口/浏览器/Docker/网络/部署。

## 实现判断与验收标准

- 英文 locale 下 Map 的运行期 UI 不再泄漏中文；六种 locale 的 `map` key-set 完全相同、新增值非空，且 `GraphInfoPanel`/`FocusSubgraph` 与主地图都使用同一 `map` namespace。动态后端错误详情允许原样展示，但本地 wrapper/fallback 文案必须翻译。
- 空态有可用、disabled/loading 状态诚实的重建布局按钮；成功后刷新地图数据，失败给出可恢复反馈。普通请求错误有重试且不需整页刷新。Overlay 在可操作状态下必须接受指针/键盘。
- ready 时寻路入口可发现、可从键盘聚焦；已有右键的起/终点与 `map-path-from`、`map-path-to`、`map-open-in-explorer` 行为保留。MapSearch 与寻路面板给出简短、翻译后的键盘替代说明；tooltip 不虚报键盘可触发。不要为达标伪造 canvas 键盘元素。
- 所有上述浮层采用同一层级表达；pointer-events 行为正确（视觉层不应吞掉控制）。本批组件 UI 不再有 `slate-*` Tailwind class。浅色应用基调保持，不能把 Map 或状态壳改暗。
- reduced-motion 在初始偏好为 reduce 时使所有本批触发的镜头动画立即完成；运行期偏好翻转后，**同一个** MapLibre 实例的后续 fit/search/focus/path 操作也立即/恢复动画，且不需重新初始化地图。计时器在 reduce 下不得保留为视觉延时。
- 新测试必须真实渲染 MapView（MapLibre 可最小 mock），至少覆盖：六语 key parity；空态重建→重取；error retry；可见寻路入口及右键入口保留；i18n 文案；浮层 token/不使用 slate UI class；initial + dynamic reduced-motion（同一实例不重建）；清理 Abort/destroy。不得只测试正则或 mock 自己的 helper 而完全不渲染页面。

## 自检与交付

只运行必要的本批验证（不要跑全量 gate/build）：

    npx vitest run src/__tests__/codesets/graph-map-uiux.test.tsx src/__tests__/codesets/map-style-symbol-core.test.ts
    npm run typecheck
    npx eslint "src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx" "src/app/(dashboard)/codesets/[id]/graph/map/_map/GraphInfoPanel.tsx" "src/app/(dashboard)/codesets/[id]/graph/map/_map/FocusSubgraph.tsx" "src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/geojsonApi.ts" src/__tests__/codesets/graph-map-uiux.test.tsx
    git diff --check
    git status --short

另以 Node 脚本校验六语 `map` key-set 相同及新增 key 非空，并静态列出这四个运行期组件中剩余的中文命中；只允许注释、技术标识与数据值，逐项解释。报告必须华文，逐项对照 #3/#5/#9，列出每个 i18n 子面、空错恢复状态、浮层 token、动效调用清单、测试数、写域、已知风险与禁止操作遵守情况。停止边界：报告写完、自检完成、不要开始 T7-F。
