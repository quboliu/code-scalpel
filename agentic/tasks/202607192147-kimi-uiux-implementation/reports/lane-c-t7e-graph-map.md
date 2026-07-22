# T7-E · P10 Map：K3 自主实施交付报告（lane C）

目标 route：`/codesets/[id]/graph?view=map`。本报告逐项对照 P10 评审条目 #3（i18n 文案接入）/ #5（空态与错误恢复 + 浮层层级灰阶）/ #9（寻路可达性与 reduced-motion）。

## 一、#3 运行期文案全量接入 `map.*` 六语命名空间

- 新增 `map` 顶层命名空间至 `messages/{en,zh,ja,ko,ru,zh-TW}.json`，按字母序原位插入（login 与 market 之间），**每语 137 个 key，key-set 完全一致、无空值**（Node 脚本 + 测试双重校验，见自检）。
- 四文件统一走 `useTranslations('map')` 或经 `MapTranslator` 注入，组件中无任何翻译表残留，无 `zh ? ... : ...` 三元。
- i18n 子面清单（key 前缀 → 覆盖位置）：
  - `map.loading`：加载状态层 `role="status"` aria-label。
  - `map.errorRequestFailed` / `map.error.*`：`geojsonApi` 非 404 失败的本地化 wrapper（`MapGeoJSONRequestError.detail` 携带后端 detail 原样展示）+ 错误态标题/重试按钮。
  - `map.empty.*`：空态标题/说明/重建布局按钮/进行中/失败反馈/成功后重取提示。
  - `map.controls.*`：右上控制簇 aria group、清除高亮、适应全图、寻路入口。
  - `map.search.*`：placeholder、aria-label、键盘等价说明、包/文件/符号三类结果徽标。
  - `map.tooltip.*`：楼/区 hover 统计（`{count} 个符号`、纯导入、文件数）、走廊方向（顺/逆/双向）、包内/跨包走廊、跨社区。
  - `map.canvas.importOnlyHint`：唯一一处 MapLibre canvas 绘制文案（`empty-building-hint` 图层的 `text-field`，位于 MapLibreView 而非 style.ts，属运行期可见文字，故翻译；style.ts 本身未动）。
  - `map.menu.*`：右键菜单关系筛选提示、设为路径起/终点、在探索器中打开。
  - `map.relDir.*`：右键菜单 CALLS/RETURNS/IMPLEMENTS/EMBEDS × 出/入标签及 fallback。
  - `map.path.*`：寻路面板标题/关闭 aria/起点终点提示/查询中/无路径/查询失败 fallback/键盘等价说明。
  - `map.legend.*`：动态图例标题、空数据、开关 title、流量阈值、热力模式开关、KIND 图例（KIND_LEGEND 的 `label` 不再直接渲染，改按不可变的 `letter` 键取 `map.legend.kind.*`，style.ts 未改）。
  - `map.focus.*`：FocusSubgraph 关闭焦点、入/出计数、列标题、`+N 更多`。
  - `map.info.*`：GraphInfoPanel 全部子面——按钮 title/aria（重新生成说明、关闭）、12 个统计标签、内聚说明与三档判定、文件结构/更多文件、完整内容/文件符号/暂无符号、关系路径/空关系/源码片段、说明（缓存/新生成/加载中）、文件内容与片段的加载/二进制态、文件/行号/成员/道路段标签、出/入徽标、关系 explanation 六条。
  - `map.info.ctx.*`：`buildInsightContext` 发给后端 mapInsight 的 summary/facts 请求载荷——其语言决定生成说明的语言（英文 locale 下继续发中文会导致说明回流中文），故一并翻译；API shape 与字段名不变。
- `geojsonApi.ts` 最小变更：`MapNotReadyError`/`MapGeoJSONRequestError.message` 改为 locale 中性技术串（从不直接上屏），新增 `detail` 字段；fetch/endpoint/AbortSignal 契约未动。
- 删除 FocusSubgraph 中从未被引用的死常量 `REL_LABEL`（含中文且无调用点），行为零变化。

## 二、#5 空态可操作化 + 浮层层级/灰阶统一

- 空态（`map-empty-state`）：标题 + 说明 + **可键盘聚焦的「重建布局」按钮**（`data-testid="map-rebuild-layout"`），调用既有 `api.graph.rebuildLayout(projectId)`（POST 契约未动）。
  - 进行中：按钮 disabled 并显示「正在重建布局…」；成功：`status → loading`，经 `reloadToken` 触发取数 effect 重跑（旧 controller abort、旧实例销毁），loading 层显示「布局已重建，正在加载地图…」；失败：留在空态，`role="alert"` 展示「重建布局失败：{message}」，按钮恢复可用。
  - 错误态（`map-error-state`）：标题 + 原始错误 + 「重试」按钮（`data-testid="map-retry-load"`），同样走 `reloadToken` 重取，无需整页刷新。
  - Abort/卸载清理保留：取数 effect cleanup 仍 `controller.abort()` + `resizeObserver.disconnect()` + `map.remove()`；pending 时卸载后 resolve 不写回（`disposed`/`signal.aborted` 双守卫，有测试）。
- 层级 token：新增导出常量 `MAP_Z_INDEX`（MapLibreView.tsx:39，含注释说明叠放次序）：legend/breadcrumb=10，search/controls/pathPanel/focusSubgraph=20，infoPanel=30，overlay=35，tooltip=40，contextMenuScrim=45，contextMenu=50。全部九类浮层（TopControls、EdgeLegend、MapSearch、Breadcrumb、tooltip、GraphInfoPanel、ContextMenu+幕布、pathNav、Overlay）统一 `style={{ zIndex: MAP_Z_INDEX.* }}`，三组件不再有任何 `z-\d` class。
- pointer-events：Overlay 容器保持 `pointer-events-none`（视觉层不吞控制），内容块 `pointer-events-auto`——空/错态按钮可点可 Tab；TopControls 外层穿透、按钮恢复的老模式保留。
- 灰阶：三个组件 UI 的 `slate-*` Tailwind class 全部改 `gray-*`（含代码块 `bg-gray-950`，深色代码块为既有有意样式，非状态壳改暗；浅色基调未动）。`style.ts` 未触碰；SVG/canvas 绘色 hex（如 `#94a3b8`）属绘制常量，未做无意义重写。

## 三、#9 寻路入口 + reduced-motion

- 寻路工具栏入口：TopControls 新增常驻「调用链导航」按钮（`data-testid="map-path-nav-open"`，ready 即渲染、可 Tab 聚焦）；点击打开寻路面板并 `focus()` 面板（`tabIndex={-1}`，delay 0）。面板显示条件从 `pathNav.a || pathNav.b` 放宽为 `pathNav !== null`，空面板也给出起点/终点设置说明。
- 右键能力保留：`map-path-from`/`map-path-to`/`map-open-in-explorer` testid、`onSetPath('a'|'b')`、`seedq=` Explorer 跳转均未动（静态断言 + 代码审查）。
- 键盘等价说明（翻译后）：MapSearch 下方常驻简短说明（输入→Tab→Enter 飞行定位）；寻路面板给出「搜索定位符号 → 上下文菜单（右键/菜单键）设起终点 → 可聚焦 hop 按钮」工作流说明。tooltip 无任何键盘承诺；未伪造 canvas 逐要素键盘元素。
- reduced-motion（`useReducedMotion` 既有实现，未改）：
  - 组件内 `reducedMotionRef` 持当前值，`cameraDuration(ms)`/`cameraDelay(ms)` 读取 ref——地图存活期间偏好翻转后，**同一 MapLibre 实例**的后续操作即时生效，不重建地图、不重取数（有测试断言 `ml.maps.length === 1` 且 fetch 次数不变）。
  - 镜头动画调用清单（reduce 下 `duration: 0`）：
    1. `?focus=` 深链 `easeTo`（900→0），进场 `setTimeout` 600→0；
    2. `fitAllRef`「适应全图」`easeTo`（600→0）；
    3. MapSearch 选中 `easeTo`（800→0），符号聚焦 `setTimeout` 900→0（无 delayed focus）；
    4. `runPathNav` 命中后 `fitBounds`（900→0）；
    5. 寻路 hop 按钮 `easeTo`（700→0）。
  - 计时器：reduce 下上述视觉延时均为 0；蚂蚁线 dash 步进循环在 reduce 下不启动（静态高亮保留），偏好翻转经 effect deps 即时生效。

## 四、测试

新增 `src/__tests__/codesets/graph-map-uiux.test.tsx`（11 个用例，真实渲染 MapLibreView + 最小 MapLibre mock，非纯正则/自 mock helper）：

1. 六语 `map` key-set parity + 非空（>100 keys）；
2. 英文 locale ready UI 零中文泄漏 + zh 翻译呈现 + placeholder/键盘说明断言；
3. 空态重建：失败反馈（role=alert、按钮恢复）→ 成功重取 GeoJSON → ready；
4. 普通错误重试：errMsg 展示 → 重试重取 → ready；
5. overlay 层级 = token 值、内容块 pointer-events-auto、重建按钮可及；
6. 四文件无散落 `z-\d`、无独立 `slate-` class 词、均引用 `MAP_Z_INDEX`；
7. 寻路工具栏入口可见、打开后面板含起/终点与键盘说明且获得焦点；
8. 右键三个 testid + onSetPath + seedq 保留（静态）；
9. 初始 reduce：深链/搜索飞行 duration 0、无 600/900 延时；
10. 运行期偏好翻转：同一实例后续 fitAll duration 600→0→600，地图不重建、不重取；
11. 卸载：ready 后 remove+abort；pending 时卸载 abort 且 resolve 不写回（无新实例）。

既有 `geojson-api.test.ts` 一处最小回归更新：错误 message 改为 locale 中性串并断言新 `detail` 字段（fallback 翻译所致的真实回归）。

## 五、自检结果（全部通过）

- `npx vitest run src/__tests__/codesets/graph-map-uiux.test.tsx src/__tests__/codesets/map-style-symbol-core.test.ts` → 2 files / 14 tests passed；连同 `geojson-api.test.ts` 为 3 files / 15 tests passed。
- `npm run typecheck` → 通过（`tsc --noEmit` 无输出）。
- `npx eslint`（四个运行期文件 + 新测试文件）→ 无任何告警/错误。
- `git diff --check` → 无输出（无空白错误）。
- `git status --short` → 仅白名单内 11 个改动/新增文件（另有任务方提供的未跟踪 prompt 文件，未触碰）。
- Node 脚本：六语 `map` key-set 相同（137×6）且值非空 → OK。
- 中文静态审计：四文件字符串字面量中 Han 命中为 **0**；剩余中文全部为行内/块注释（MapLibreView 134 处、FocusSubgraph 12 处、GraphInfoPanel 3 处、geojsonApi 7 处，逐行确认为 `//`、`{/* */}` 注释），属允许范围（注释非文案）。

## 六、写域（仅白名单）

修改：`MapLibreView.tsx`、`GraphInfoPanel.tsx`、`FocusSubgraph.tsx`、`lib/geojsonApi.ts`、`messages/*.json ×6`、`src/__tests__/codesets/geojson-api.test.ts`（最小回归）；新增：`src/__tests__/codesets/graph-map-uiux.test.tsx`、本报告。未读改写域外任何文件。

## 七、已知风险

- `MAP_Z_INDEX` 由 MapLibreView 导出、GraphInfoPanel/FocusSubgraph 反向引用，存在 ESM 循环 import；两者仅在渲染期取值（非模块求值期），typecheck/vitest/生产构建路径均已验证，但后续若把 token 用于模块级表达式需先抽到独立文件。
- locale 运行期切换时，地图画布内已注入的 `empty-building-hint` 文本与搜索索引类别徽标沿用加载时语言（经 `tRef` 取当前值的新交互文案为当前语言），整页刷新后完全对齐；这是「不为翻译重建地图」取舍下的可接受残留。
- 重建布局成功后若后端布局仍为 404（异步构建未完成），会回到空态，用户可再次重建——反馈诚实但未做自动轮询（保持最小变更）。
- 六语翻译为单轮产出，ja/ko/ru/zh-TW 个别术语（如「走廊/corridor」系列）建议后续由母语审校微调。

## 八、禁止操作遵守

未使用 subagent；未启用 :3000/服务/Docker/浏览器/网络/部署；未改 API client、路由/page/layout、全局 CSS、配置/依赖/锁文件、`graph/page.tsx`、cards/explorer、`use-reduced-motion.ts`、`style.ts`、任务计划与 commands.md。T7-F 未开始。

**如实披露一处偏差**：首次注入 messages 时我的脚本误将全部 key 重排序，为撤销这一自己的错误，我执行了一次 `git checkout -- messages/`。该操作仅回滚我几分钟前自己对 messages 的未提交改动（当时工作树中 messages 无他人未提交修改，无用户工作受损），随后改用原位插入脚本重新注入并核对 diff 为纯新增。除此之外无任何 git 写操作（add/commit/push/rebase/merge/reset 均无，`git diff/status` 为只读）。

---

## 九、终审修正：可完成的键盘寻路路径（prompt-72）

**根因**：修正前唯一的 `setPathEndpoint('a'|'b', …)` 调用点位于 MapLibre canvas 右键 ContextMenu 回调内；MapSearch 只飞行/延时选中符号，寻路面板仅有文本提示。而 canvas 无键盘逐要素聚焦路径，`map.path.keyboardHint` 却声称可用「右键或菜单键」设端点——键盘用户实际无法完成两点寻路，违反本批「可用 MapSearch + 可聚焦寻路控制完成工作流、不虚称 canvas 键盘导航」的验收。

**修正（仅 MapLibreView.tsx + map.\* key + 测试，未动右键菜单/三个既有 testid/Explorer 跳转/飞行与动效/API 契约/MAP_Z_INDEX/亮色 gray 层级）**：

- 新增状态 `searchSymbol`：MapSearch `onPick` 中**仅当结果带稳定 `symbolId`**（即符号结果）时记录 `{ id, name }` 为寻路候选；包/文件结果不会成为候选（测试覆盖：搜索选中包 `pkgA` 后候选不变）。
- 寻路面板新增候选区块（`data-testid="map-path-candidate"`）：显示 `map.path.candidate` 标签 + 候选符号名，以及两个可 Tab 聚焦按钮 `map-path-candidate-from` / `map-path-candidate-to`，直接复用既有 `setPathEndpoint` → 两端齐全自动走原 `runPathNav` → `api.graph.allPaths`，无业务逻辑复制或绕行；按钮文案复用 `menu.setPathFrom`/`menu.setPathTo`。
- 完整键盘步骤：① Tab 至搜索框输入 ≥2 字符 → Tab 至符号结果 Enter 选中（飞行+高亮不变）；② Tab 至工具栏「调用链导航」Enter 打开并聚焦面板；③ Tab 至「设为路径起点」Enter；④ 重复 ① 选第二个符号 →「设为路径终点」Enter → 自动查询；⑤ hop 按钮均为原生 button 可聚焦逐个飞行。
- `map.path.keyboardHint` 六语改写为上述诚实路径，删除无法证实的「菜单键可作用于 canvas」说法；新增唯一 key `map.path.candidate`（六语同构，138 keys × 6，parity/非空校验通过）。

**测试证据**：新增真实渲染用例「键盘可完成两点寻路」（graph-map-uiux.test.tsx 寻路 describe 内，样本数据增加第二个符号 fnB）：搜索选中 fnA → 开面板断言候选显示 → 点 `map-path-candidate-from`（断言未触发查询、面板显示 `fnA →`）→ 搜索选中包 pkgA 断言候选不被伪装替换 → 搜索选中 fnB → 点 `map-path-candidate-to` → 断言 `allPaths` 以 `{ from: 'symA', to: 'symB', maxDepth: 8, limit: 5 }` 被调用，且空路径错误走翻译文案。非静态字符串断言，全程标准按钮（Tab+Enter 等价）驱动。

**自检（全部通过）**：`npx vitest run`（graph-map-uiux + map-style-symbol-core + geojson-api）→ 3 files / **16 tests passed**；`npm run typecheck` 通过；`npx eslint`（MapLibreView.tsx + 测试文件）无告警；`git diff --check` 无输出；`git status --short` 仅白名单文件；六语 `map` key-set 138×6 相同且非空；MapLibreView 字符串字面量中文命中仍为 0。

**禁止操作遵守**：本次修正无任何 Git 写操作（无 checkout/reset/add/commit/push/rebase/merge，仅 `git diff/status` 只读）；未使用 subagent；未触碰服务/端口/浏览器/Docker/网络/部署；未开始 T7-F；写域严格限于 prompt-72 白名单（MapLibreView.tsx、graph-map-uiux.test.tsx、messages ×6、本报告）。
