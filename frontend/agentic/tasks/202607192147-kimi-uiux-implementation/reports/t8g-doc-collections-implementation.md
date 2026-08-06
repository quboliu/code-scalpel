# T8-G / P15：文档集合列表体验精修 — 实施报告

实施范围：`/doc-collections` 列表页及其私有组件、本页自定义 CSS 类迁移、六语文案、专属测试。全程未执行任何终端/Git/npm/测试/构建/浏览器/网络/Docker 命令，未使用子代理；以下为纯静态实施的逐项映射。

## 逐项映射

### 1. 选择模式（page.tsx）
- 进入圈选后渲染 `role="status" aria-live="polite"` 的本地化横幅，文案为新 key `docCollections.selectionModeHint`（点击选择/再次取消/ESC 退出），样式沿用 codesets/diagram-sets 的蓝色提示条。
- 手写浮条已删除，替换为共享 `SelectionActionBar`：`label=docCollections.selectionBarLabel`、`clearLabel=cards.common.clearSelection`（既有六语 key）、`formatCount=docCollections.selectedCount`、主操作为 `docCollections.extractParadigm` 按钮。外层挂点与 codesets 一致：`fixed inset-x-0 bottom-0` + `pb-[max(1.25rem,env(safe-area-inset-bottom))]`（safe-area），列表区在操作条可见时保留 `pb-28` 内容 padding。
- 新增与 codesets 同一契约的 ESC 监听：清空选择并退出圈选模式。
- `extractParadigm` 的 `buildDraftHref` 深链/handoff 逻辑与 `asset_kind: 'document'` 资产格式完全未动。

### 2. 自定义类迁移（page.tsx + globals.css）
- `paper-list` → `flex flex-col`；`pwc-empty` → `p-12 rounded-lg border border-dashed` + `[border-color:var(--hairline-strong)] [font-family:var(--serif)] [color:var(--ink-soft)]`；`chip-clear`、`load-more` 同理迁移为消费 `.pwc` CSS 变量的任意属性 utilities（含 hover 态）；`doc-collection-index-grid(-empty)` → `lg:/xl:/2xl:grid-cols-[minmax(calc(...))_minmax(0,1fr)]` 任意值，保留原 `(100vw|1280px|1536px - 18.5rem)/4 + 3rem - 1.5px` 三档宽度公式。
- 已用全仓搜索确认这五组类仅有 `page.tsx` 一个调用方（其余命中均为本批文档），故 globals.css 中对应定义已删除并留有 T8-G 注释；`doc-collection-list-scroll`、`paper-card`、`paper-thumb-*`、`tag-chip` 等不在迁移清单内的定义原样保留。

### 3. 预览 URL 闭环（page.tsx）
- 写入侧由 `useDocLibrary.selectDoc` 既有实现承担（`router.replace(..., {scroll:false})`、query 未变时跳过）——未改动 hook。
- 页面新增 `clearPreviewParam`：关闭预览（桌面收起或移动抽屉关闭）时移除 `doc` 参数并保留其它 query；参数为空时 replace 到纯 pathname。
- 新增失效清理 effect：非加载态下 `?doc=` 不在当前 feed（分享后文档被删/被筛掉）时自动清参；加载期间不清，避免误删。
- 全程 `replace + scroll:false`，不产生 history 噪音；`?doc=` 直达时选中恢复（既有 hook 行为），移动端同时恢复抽屉（见 5）。

### 4. 行交互（doc-library-row.tsx）
- 移除 article 上的 `onMouseEnter/onFocus` 自动预览；改为 article `onClick` 显式预览（点击行任意非交互区）+ 缩略区为 `role="button" tabIndex={0}`、Enter/Space 触发预览。
- 标题 `<h3>` 增加 `role="button" tabIndex={0}`，Enter/Space/点击均 `stopPropagation` 后打开详情（`router.push` 路径不变）。
- 预览 aria 名称 `docCollections.previewDocument {title}`，打开 aria 名称 `docCollections.openDocument {title}`，两者可区分。
- 行内 tag chip 补 `aria-pressed={selectedTags.has(tag)}`；圈选 checkbox 的 stopPropagation 行为保留。

### 5. DocPreviewRail（doc-preview-rail.tsx）
- 桌面（xl+）右轨原样保留：44px 收起条 / 360px 展开（页面 grid 列宽未动），展开/收起按钮与既有双语 label 不变。
- 新增 `mobileOpen/onMobileClose` props：`<xl` 时渲染无障碍底部抽屉（`role="dialog" aria-modal="true"`、本地化 `aria-label=docCollections.previewDialogLabel`、`h-[85vh]`、圆角顶边 + 遮罩）。ESC、遮罩点击、关闭按钮（`docCollections.closePreview`）均可关闭；打开时焦点移入抽屉，关闭后焦点返还触发元素（ref 捕获 + 恢复）。
- 抽屉内容为桌面右轨共享的 `PreviewBody`（标题/ParadigmSoulStrip/摘要/图片区完全复用，未改视觉）；预览查询 `enabled` 扩展为 `open || mobileOpen`，`staleTime: 5min` 不变。
- 断点说明：prompt 写「移动 <lg」，但桌面右轨自 xl 才出现，若抽屉止于 lg 会在 lg–xl 区间产生无预览死区；实现采用 `xl:hidden` 使两者互补（移动端 <lg 体验与要求一致），特此报备。
- 未新增任何依赖，抽屉为手 implement 的轻量实现（项目无 Drawer/Sheet 组件）。

### 6. 筛选 chips 移除 aria-label（doc-filter-chips.tsx）
- 四类 chip（来源/标签/可见性/搜索）均补 `aria-label = docCollections.removeFilter {label}`，即「移除筛选：X」，X 为 chip 的可视描述文本。

### 7. load more 融合与 live 公告（page.tsx）
- 按钮迁入列表尾部 `mt-7 flex justify-center` 容器，样式为迁移后的 token utilities；点击仍调用原 `library.loadMore`（PAGE_SIZE 累加，筛选/排序变化重置 visible 的 hook 行为未动）。
- 按钮后常设 `role="status" aria-live="polite" sr-only` 公告区：`docCollections.loadMoreAnnouncement {visible,total}`，点击后公告新显示数量。

### 8. 默认 collection staleTime（page.tsx）
- `doc-collections-resolve-default` 查询加 `staleTime: 10 * 60 * 1000`；默认 collection → `doc-flat` documents → `doc-flat-tags` 三查询依赖链未动，未使用 sessionStorage。

### 9. 测试（src/__tests__/doc-collections/doc-collections-list-uiux.test.tsx，新建）
14 个用例，两组 describe：
- 页面组：staleTime=600000 断言（经 `useQuery` 间谍捕获 options）+ 三查询依赖；缩略区/行点击写回 `?doc=`（保留无关参数、replace+scroll:false）；hover/focus 不写回的回归；`?doc=` 恢复（抽屉+右轨同显）；关闭抽屉清参；失效 id 自动清参且不开抽屉；标题 Enter/Space/点击打开详情且不触发写回；圈选横幅/SelectionActionBar/提取资产格式/清除/ESC；tag chip `aria-pressed` 与移除 chip 本地化 aria-label；loadMore 后行数 15→20 且 live 公告 visible 变化；渲染结果不再含 `paper-list/pwc-empty/chip-clear/load-more/doc-collection-index-grid` 选择器。
- 抽屉组（直接渲染 DocPreviewRail + 状态容器）：dialog/aria-modal/85vh/焦点入抽屉；ESC 关闭且焦点返还触发元素；关闭按钮与遮罩关闭。

### 10. 文案（messages/*.json）
- 新增顶层 `docCollections` 段（11 个 key：closePreview、extractParadigm、loadMore、loadMoreAnnouncement、openDocument、previewDialogLabel、previewDocument、removeFilter、selectedCount、selectionBarLabel、selectionModeHint），en/zh/zh-TW/ja/ko/ru 六语完全对齐，已用 JSON 解析逐一校验 key 集合一致。
- 既有 key 未动；action bar 复用 `cards.common.clearSelection`，圈选开关沿用 `paradigms.actions.distill/cancel`（保持现状）。
- 已知既有缺口（非本批引入）：`paradigms.actions.distill/cancel`、`paradigms.soulStrip.extract` 在 ja/ko/ru/zh-TW 缺失（codesets 页同样受影响），故主操作按钮改用本页新 key `docCollections.extractParadigm` 规避。

## 未运行的命令
按边界要求，未执行 `npm test`、`npm run build`、`npx tsc`、lint 或任何浏览器验证。新测试文件静态对照 codesets/diagram-sets 既有测试的 mock 惯例编写（next/navigation、@/lib/i18n、@/lib/api、sonner、draft-navigation 同构），但**未实际跑过**，首次执行时可能需要微调（最可能是 `useQuery` 间谍的类型断言与个别 getByRole 计数）。

## 风险
1. **既有测试冲突（白名单外，未改）**：`src/__tests__/doc-collections/page-url-state.test.tsx` 固化的是 T8-G 前契约——hover/focus 写回 `?doc=`、非法 id 「不清洗 URL」。本批按 prompt 移除了 hover/focus 预览并新增失效清参，该文件的 5 个用例（hover/focus/skip-replace/illegal-fallback 等）预期会失败。该文件不在可编辑清单内，需测试负责人按新契约改写或删除（本批新测试已覆盖对应新行为）。
2. **Tailwind 任意值可读性**：`INDEX_GRID_COLUMNS` 三档 `calc()` 任意值很长，已加注释与原公式一一对应；若未来 Tailwind 升级任意值解析规则需回归检查。
3. **抽屉断点取值**：采用 `xl:hidden` 而非字面的 `<lg`（见 §5 报备），lg–xl 区间因此也能使用抽屉预览，属有意增强。
4. **双份预览 DOM**：xl 以下桌面 aside 为 `display:none`（不在 a11y 树），抽屉反之；两者同月渲染共享同一 react-query 缓存，无双请求，但 jsdom 测试选择器需注意多份标题文本（测试已用 role/精确名称规避）。
5. **失效清参 effect** 依赖 `library.feed` 引用稳定（hook 内 useMemo），已确认；若未来 hook 改为每次渲染新数组会多出 replace 调用，但幂等无害。

## 白名单遵循
仅改动：page.tsx、doc-library-row.tsx、doc-preview-rail.tsx、doc-filter-chips.tsx、globals.css（仅删除本页五组已迁移定义+注释）、messages/*.json（仅新增 docCollections 段）、新建测试文件、本报告。doc-filter-rail.tsx、doc-toolbar.tsx 经评估无需改动（原功能已满足要求）。未触碰 API、use-doc-library、路由、认证、详情页、共享组件（SelectionActionBar 为只读复用）及其它页面。唯一白名单外遗留问题即上述既有测试冲突，已如实上报。

## 纠正 99：既有 URL 状态测试迁移至新契约（2026-07-23 追加）

**Codex 实跑证据**（`npm test -- src/__tests__/doc-collections/doc-collections-list-uiux.test.tsx src/__tests__/doc-collections/page-url-state.test.tsx`）：新专属测试 14/14 通过；旧文件 6 项中 3 项失败，均为 T8-G 主动改变的旧契约——① 非法 `?doc=missing「不清 URL」`（实际已 `replace('/doc-collections', {scroll:false})`）；② hover 写回 `?doc=`（实际 0 次 replace）；③ focus 写回 `?doc=`（实际 0 次 replace）。

**本次迁移**（仅改 `src/__tests__/doc-collections/page-url-state.test.tsx`，产品代码零改动，mock 架构保留）六项新契约：
1. 合法 `?doc=doc-2` 恢复预览选中且不改写 URL（原通过项，保留语义）；
2. 非法 `?doc=missing` 视觉仍回落首条 `doc-1`，并断言 `replace('/doc-collections', {scroll:false})` 清参；
3. hover 明确断言不调用 `router.replace`；
4. focus 明确断言不调用 `router.replace`；
5. 已选中条目改为**显式行点击**（点击行正文）验证 query 未变时跳过 replace，且不触发 push；
6. 标题点击仍 `router.push('/doc-collections/doc-1')`，并补断言不写预览 URL。

`DocPreviewRail` 桩件只消费 `doc` prop，T8-G 新增的 `open/onOpenChange/mobileOpen/onMobileClose` 被桩件自然忽略，无需跟进；断言均不依赖 CSS 布局。

**未运行声明**：本人按边界未执行任何测试/构建/lint 命令；上述失败证据来自 Codex 实跑转述，迁移后的六项用例为静态编写，尚未由本人验证通过。
