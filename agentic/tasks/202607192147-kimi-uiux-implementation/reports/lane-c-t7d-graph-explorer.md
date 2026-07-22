# T7-D · P10 Explorer：K3 自主实施报告（Lane C）

范围：P10 Explorer 视图条目 #1（工具条重组）、#2（运行期中文全量 i18n）、#8（冷启动空/错引导与 notice 语义）、#9（a11y + reduced-motion）。目标 route `/codesets/[id]/graph?view=graph`。

## 逐条对照

### #1 工具条重组为语义工具栏

- `ExplorerView.tsx` 浮动工具条改为 `role="toolbar" aria-orientation="horizontal" aria-label={t('toolbarAriaLabel')}`（`data-testid="explorer-toolbar"`）。
- 高频直接可见（均带翻译后 `aria-label` + `data-testid`）：overview(`explorer-overview-btn`)、fit(`explorer-fit-btn`)、undo(`explorer-undo-btn`)、redo(`explorer-redo-btn`)、completeEdges(`explorer-complete-edges-btn`)、filter(`explorer-filter-btn`)。
- 低频进入既有 Radix `dropdown-menu.tsx` 的 `⋯` 菜单（触发器 `explorer-more-btn`，aria-label `toolbarMore`）：layout、overlay、path、anomaly、snapshot、export、console、clear。菜单项保留原 data-testid 语义（`explorer-layout-btn` / `-overlay-` / `-path-` / `-anomaly-` / `-snapshot-` / `-console-` 原样；export/clear 新增 `explorer-export-btn` / `explorer-clear-btn`），功能零删除零弱化。
- 可见按钮从 15 个减到 7 个（含 ⋯），1024px 不再水平溢出；溢出菜单键盘操作由 Radix 提供。
- 自定义面板（layout/filter/overlay/snapshot/export）Escape 关闭并把焦点还给触发元素：filter 回到可见 filter 按钮，其余回到 ⋯ 触发器（`panelTriggerRef` + document keydown）；菜单自身 ESC/焦点语义交给 Radix。导出面板补了 `data-testid="explorer-export-panel"`。

### #2 运行期中文全量 i18n（六语 `graph.*`）

六语 `graph` key-set 从 37 → **157**（新增 120 个同构 key），Node 脚本校验：六语 key 完全一致且全部非空（输出 `KEY-PARITY-OK 且全部非空`）。i18n 子面一览：

- 工具栏/溢出：`toolbarAriaLabel`、`toolbarMore`、`toolbarLayout`。
- Layout 面板：`layoutPreset/Force/Dagre/Circular/Radial/Grid`（常量表仅存 key，不存文案）。
- Filter 面板 + PropFilterEditor：`filterTitle`、`filterModeDim/Hide`、`filterHint`、`propFilterTitle`、`propFilterValuePlaceholder`、`propFilterAdd`。
- Overlay 面板：`overlayComplexity/Hotspot/Deadcode/Cycles`、`overlayNone`；`overlays.ts` 的 `OVERLAY_LABELS`（中文表）替换为 `OVERLAY_KINDS` 稳定顺序常量，文案全部移到 messages。
- Snapshot 面板：`snapshotSave/Import/Empty/RestoreHint/ExportHint/Delete/NamePrompt/DefaultName`；`snapshots.ts` 内部兜底默认名改为 locale 中性的 `Snapshot <ISO>`（最小兼容变更；用户可见默认名由 ExplorerView 按 locale 生成）。
- Export 面板：`exportPng`、`exportCsv`。
- Notice 文案 25 个 key（见 #8）。
- Context menu（在 ExplorerView 组装）：`menuDrill/Hide/ExpandAll/ExpandOut/ExpandIn/PathFrom/PathTo/CommonNeighbors/ViewOnMap`。`ContextMenu.tsx` 本身无硬编码中文，未改动。
- Inspector：`inspectorCommunityLabel`。
- 空态/错误/键盘说明：`emptyCanvasTitle/Body/Action`、`overviewErrorTitle/Body`、`overviewRetry`、`canvasAriaLabel`、`canvasKeyboardHint`。
- ConsoleDrawer 18 个 key（badge、模板/历史下拉、运行、问图行、QA 结果卡、模板参数条、限流/失败 fallback、行数、结果上图、空结果、关闭 aria-label）。
- Cypher 模板：`cypherTemplates.ts` 的 `label`/`param.label` 改为 `labelKey`（`tpl*Label`、`tpl*Param*` 共 9 个 key），Cypher 文本与 `renderTemplate` 逻辑逐字未动（logic test 锁定仍过）。
- PathFinderDialog 15 个 key（标题、起终点、深度、查找、提示、失败、无路径、截断、最短/深度标记、合并 title、空槽、关闭 aria-label）。

静态扫描（Node 脚本剥注释后查 CJK）：8 个源文件运行期文案无中文硬编码，剩余中文仅在注释与 `snapshots.ts` 的 filename regex `一-龥`（许可项），输出 `CJK-SCAN-CLEAN`。无 `zh ? ... : ...`、无内联翻译表。Cypher 查询内容、URL 协议、API 调用、数据契约均未触碰。

### #8 冷启动空/错引导 + notice 语义

- `notice` 从 `string | null` 改为 `{ kind: 'success' | 'warning' | 'error'; text }`；视觉按 kind 区分（success=emerald / warning=amber / error=red），`role` 分别为 `status`/`status`/`alert`，附 `data-notice-kind` 便于回归；保留 4 秒自动消失。成功（保存/导入/补边命中/叠加命中/共同邻居/无异常）不再伪装 amber；截断/无结果为 warning；失败为 error（异常探测拆成 `noticeAnomaly`（有发现=warning）与 `noticeAnomalyClean`（无发现=success），不伪报）。
- 冷启动三分支：加载中（补 `role="status" aria-label`）→ 请求失败且画布空：错误卡（`explorer-overview-error`）含说明与重试按钮（`explorer-overview-retry` → `communitiesQuery.refetch()`）→ 社区为空/画布空：引导卡（`explorer-empty-state`）明确指出从左轨搜索/目录开始，按钮（`explorer-empty-action`）直接聚焦左轨搜索框（`searchInputRef` 透传）。

### #9 a11y + reduced-motion

- 全部工具按钮（可见 6 + ⋯ 触发器）均有翻译后 `aria-label`；Console/PathFinder 的关闭 X 按钮补 `aria-label`（`consoleClose`/`pathClose`）；快照面板 ↓/× 图标按钮补 `aria-label`。
- 画布 `<section>` 声明 `aria-label={t('canvasAriaLabel')}` + `aria-describedby` 指向常显的 `explorer-keyboard-hint`：诚实说明键盘等价路径是左轨实体列表（原生 button，Enter/Space 上图；搜索为原生 input；分页为原生 button），不假装 G6 canvas 可逐节点键盘导航。
- `ExplorerCanvas` 消费既有 `useReducedMotion()`：建 G6 Graph 时传 `animation: !reducedMotion`（v5 全局动画开关，布局/fitView 即时化），容器附 `data-reduced-motion` 属性；图只建一次，用 ref 取创建时刻值避免重建。ExplorerView/Console/PathFinder 的 `animate-spin` 均补 `motion-reduce:animate-none`；加载态 `role="status"` 语义不丢。
- store、graph API、G6 数据模型、`urlState.ts` 均未改（URL 深链 helper 由新旧两组测试锁定）。

## 测试

新增 `src/__tests__/codesets/graph-explorer-uiux.test.tsx`（17 个用例；mock `@antv/g6` 捕获构造参数、mock `@uiw/react-codemirror` 与 `@/lib/api`，真实 `NextIntlClientProvider` + 真实 messages 渲染 ExplorerView）：

- 工具栏：role/方向/aria-label、高频可见（1）；溢出菜单 8 项可达 + 布局面板（1）；面板 ESC 关闭 + 焦点归还（可见/溢出两条路径）（1）。
- 冷启动：空社区引导卡 + 聚焦搜索（1）；错误卡 + 重试触发 refetch（1）；加载态 role=status（1）。
- notice：warning/success/error 三类的 kind、role、文案、视觉类名（3）。
- i18n：en 渲染全文无 CJK（1）；zh 渲染走 messages（1）；六语 graph key parity + 非空（1）；Console/PathFinder 文案（1）。
- reduced-motion：reduce 时 G6 `animation:false` + data 属性（1）；默认 `animation:true`（1）。
- 键盘等价说明 + 左轨原生控件（1）；`writeExplorerURL` 协议不变（seed/depth/overlay、replaceState、保留其它参数）（1）。

自检输出（全部实际运行）：

- `npx vitest run src/__tests__/codesets/graph-explorer-logic.test.ts src/__tests__/codesets/graph-explorer-uiux.test.tsx` → **2 files / 25 tests 全过**（旧 logic 8 + 新 uiux 17）。
- `npm run typecheck` → 无错误。
- `npx eslint`（9 个白名单源文件 + 新测试）→ 无警告无错误。
- `git diff --check` → OK。
- Node 六语 parity 脚本 → `graph keys per locale: 157`，`KEY-PARITY-OK 且全部非空`。
- Node CJK 静态扫描 → `CJK-SCAN-CLEAN`。

## 写域

修改：`messages/{en,zh,ja,ko,ru,zh-TW}.json`（仅 `graph` 新增 key）、`explorer/ExplorerView.tsx`、`components/{ConsoleDrawer,ExplorerCanvas,PathFinderDialog}.tsx`、`lib/{cypherTemplates,overlays,snapshots}.ts`；新建 `src/__tests__/codesets/graph-explorer-uiux.test.tsx` 与本报告。`ContextMenu.tsx` 与 `graph-explorer-logic.test.ts` 无需改动（未动）。

## 已知风险

- Radix DropdownMenu 内容动画类在只读的 `dropdown-menu.tsx` 内，reduced-motion 下仍有短暂 fade/zoom（~100ms，非 G6/布局动画）；如需彻底消除须改该共享组件，超出本批写域。
- `window.prompt` 的快照命名交互未改造（仅文案 i18n）；notice 4 秒自动消失对 error 也生效（沿用既有行为，live 语义已补）。
- 快照默认名 `snapshotDefaultName` 中的时间用 `toLocaleTimeString()`（运行环境 locale），属预期；`snapshots.ts` 内部兜底名固定英文 ISO（仅当调用方传空名，正常路径不会触发）。
- 溢出项打开面板后焦点归还目标是 ⋯ 触发器（操作链的原触发元素）；若评审要求回到具体菜单项，需要额外的焦点管理，当前 Radix 语义即如此。

## 禁止操作遵守

未启用 :3000/服务/Docker/浏览器/网络/部署；未做任何 git 变更操作（add/commit 等均未执行，`git status` 仅显示白名单文件修改 + 新测试 + 本报告）；未使用 subagent；未触碰白名单外任何文件（store、urlState、api client、路由、配置、锁文件、commands.md 均未改）。

停止于此，等待 Codex 终审；不开始 T7-E。

---

## 终审修正（第二轮）：动态 reduced-motion 同步到既有 G6 实例

**缺口**：初版只在 `new Graph({ animation })` 时消费偏好；`useReducedMotion()` 虽响应运行时 `matchMedia` 变化，但变化只落在 ref 上，既有 G6 实例的动画配置与 `data-reduced-motion` 会在运行时脱节。

**修复**（仅限 `ExplorerCanvas.tsx` + 测试）：

- 新增同步 effect（`[reducedMotion]` 依赖）：偏好变化时不销毁重建，直接对既有实例调 `graph.setOptions({ animation: !reducedMotion })`（G6 v5 `Graph#setOptions(GraphOptions)` 为本地类型事实）；`syncedMotionRef` 与创建时取值对齐，挂载期不重复调用。
- 测试补强：G6 mock 增加 `setOptions` 调用捕获；`stubMatchMedia` 改为可动态翻转的订阅桩（注册/触发 change listener）；新增用例「运行时切换偏好：不重建 Graph，setOptions 把最新 animation 同步到既有实例」——渲染后 `act` 驱动 `setMatches(true/false)` 双向切换，断言同一实例收到 `setOptions({animation:false})` 与 `setOptions({animation:true})`、构造次数不变（`g6Mock.options.length` 恒定）、`data-reduced-motion` 同步翻转。

**实际验证结果**（本轮全部实跑）：

- `npx vitest run src/__tests__/codesets/graph-explorer-logic.test.ts src/__tests__/codesets/graph-explorer-uiux.test.tsx` → **2 files / 26 tests 全过**（旧 logic 8 + uiux 18：原 17 条保留 + 新增动态切换 1 条；两个初始偏好的首建参数用例原样保留并通过）。
- `npm run typecheck` → 无错误。
- 定向 ESLint（`ExplorerCanvas.tsx` + uiux 测试）→ 无警告无错误。
- `git diff --check` → OK；`git status --short` 仅显示 T7-D 白名单文件与本报告。

写域未扩大：本轮只改 `ExplorerCanvas.tsx`、`graph-explorer-uiux.test.tsx` 与本报告；无 git 写操作、无 subagent、无服务/端口/浏览器/网络。

停止于此，等待 Codex 再审；不开始 T7-E。

