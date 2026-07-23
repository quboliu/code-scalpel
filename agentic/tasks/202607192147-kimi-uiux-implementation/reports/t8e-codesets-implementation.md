# T8-E / P05 + P06：Codeset 列表与新建流程体验精修 — 实施报告

## 完成项逐条映射

1. **工具栏**（`codeset-toolbar.tsx`）
   - 手写 `<input type="search">` 替换为共享 `SearchInput`：`aria-label={t('projects.searchAriaLabel')}`、必传的 `clearLabel={t('projects.clearSearch')}`、占位仍走 `picker('filterByName')`，外层保留 `min-w-0 flex-1 sm:max-w-xs` 布局位。
   - 移动端筛选按钮改为 `Button variant="outline" size="sm"`（保留 `rounded-full lg:hidden` 与激活计数徽章）。
   - 排序 `<select>` 改用 token 化 Tailwind class（`border-input bg-background text-foreground focus-visible:ring-ring/30` 等），四种排序（updated/size/name/language）全部保留。
   - 工具栏内不再出现 `.btn` / `.cs-select`；计数（`ParadigmViewTitle` instanceCount）与新建/提炼按钮行为未动。
2. **错误恢复**（`page.tsx`）
   - `useQuery` 解构出 `refetch`；错误态由手写红条替换为共享 `ErrorState`（固定 `role="alert"`）：`title={t('projects.failedToLoad')}`、`description={t('projects.loadErrorDescription')}`、`error={error}`（组件内部只做 string/Error.message 安全归一化）、`retryLabel={t('common.retry')}`，`onRetry={() => refetch()}` 真实触发重新查询。
3. **卡片**（`codeset-card.tsx`）
   - 状态点旁文字由 `text-[10px] text-gray-400` 提升为 `text-xs text-gray-600 dark:text-gray-400`。
   - button（选择态）与 Link（正常态）两个包装均加 `h-full min-h-36`，网格内卡片最小高度一致；description 的 `line-clamp-2` 与 tags 行的 `overflow-hidden/truncate` 未动，截断语义不受影响。
   - 选择态 `<button aria-pressed>` 与正常态 `<Link aria-label={project.name}>` 语义保持原样。
4. **圈选**（`page.tsx`）
   - 进入圈选模式即渲染可见横幅：`<p role="status" aria-live="polite">`，文案 `projects.selectionModeHint`（六语），明确「点击卡片选择，再次点击取消，ESC 退出」。
   - `useEffect` 挂 `window.keydown`：ESC → `setSelectionMode(false)` 并清空 `selectedIds`，恢复常规模式；退出模式时清理监听器。
   - 原手写 fixed 条替换为共享 `SelectionActionBar`：`label={t('projects.selectionBarLabel')}`、`clearLabel={t('cards.common.clearSelection')}`（六语已有 key）、`formatCount` 用新 key `projects.selectedCount`（带 `{count}`）、`onClear` 清空选择、primaryAction 为原「提炼」按钮。
   - fixed 挂点由页面决定：`fixed inset-x-0 bottom-0 z-30`，`pb-[max(1.25rem,env(safe-area-inset-bottom))]` 覆盖 safe area；`SelectionActionBar` 以 `w-fit shadow-lg` 居中。`main` 的 `pb-28` 仍严格绑定 `selectionBarVisible`（圈选中有选择时），与条的可见状态一致，移动端不遮内容。
   - `buildDraftHref`、已选资产形状（`asset_kind/id/name/description`）、`storage-unavailable` 只报错不导航的错误处理均未改动。
5. **分批渲染**（`page.tsx`）
   - `VISIBLE_BATCH_SIZE = 60`；受控 `visibleCount`，首屏 `filtered.slice(0, visibleCount)`，「显示更多」每次 +60，全部项目仍可到达。
   - `filterSignature = query + sort + chips key 集合`（chips key 完整覆盖全部 facet/尺寸区间选择），其变化经 `useEffect` 重置 `visibleCount` 到 60；轮询数据刷新不影响签名、不会误重置。
   - `remainingCount <= 0`（无过滤结果或项目数不足）不渲染「显示更多」；按钮文案 `projects.showMore`（带 `{count}` 剩余量语义，六语）。`AssetGrid` 保留。
6. **FilterRail**（`page.tsx`）
   - sticky 偏移与最大高度改消费顶栏 token：`lg:top-[var(--topbar-h)]`、`lg:max-h-[calc(100vh_-_var(--topbar-h))]`（Tailwind 任意值用 `_` 产出 calc 必需的空白），`7rem` 魔数已移除；仅页面 class 变更，未动全局。
7. **详情预取**（`codeset-card.tsx`）
   - `useQueryClient()` + `prefetchQuery({ queryKey: ['project', project.id], queryFn: () => api.projects.get(project.id) })`，与详情 layout（`src/app/(dashboard)/codesets/[id]/layout.tsx`）同一 queryKey/同一 API 合约，命中真实缓存。
   - 仅正常态 Link 挂 `onMouseEnter`/`onFocus`；选择态 button 不挂任何预取。href 与点击行为未改。
8. **新建 dialog**（`new-codeset-dialog.tsx`）
   - 错误容器加 `role="alert"`；name 首字段加 `autoFocus`。
   - Git URL 条件字段由仅 `aria-label` 改为可视 `label={t('newProject.sourceUrl')}`（Input 自带 htmlFor 关联），并以 `ref + useEffect` 在切换到 `git_url` 时聚焦（字段此时才挂载，autoFocus 不可靠）。
   - 提交前 `name.trim()`：空 → `newProject.nameRequired`；超过 `NAME_MAX_LENGTH = 255`（对齐 openapi 中同类 name 字段 maxLength 255）→ `newProject.nameTooLong`（带 `{max}`）；两种拦截都只展示本地化错误、不发请求。`mutationFn` 接收 trim 后值，payload `name` 必为 trim 结果。
   - Git 输入下新增说明性提示 `newProject.gitUrlProtocolHint`（建议使用 `https://` 完整地址），不新增任何 URL 限制。
   - `onSuccess` 先 `toast.success(t('newProject.createSuccess'))`，再 `router.push('/codesets/${id}')`；提交中禁关闭（`handleOpenChange` + `showCloseButton={!isPending}` + 取消按钮 disabled）保持原样。
9. **P06**（`codesets/new/page.tsx`）
   - 仅补充注释：明确保留服务端 `redirect()`（307 临时跳转）是刻意语义，不可改 `permanentRedirect` 或客户端跳转。代码行为零改动；配合 #8 的 `autoFocus`，`?new=1` 自动开弹窗后 name 即为焦点（有测试覆盖）。
10. **测试**（`src/__tests__/codesets/codesets-list-uiux.test.tsx`，新建单文件）
    - 页面级（真实 QueryClientProvider + 最小 mock：api/sonner/next-navigation/i18n/next-intl/draft-navigation/FilterRail/FilterChips/ParadigmViewTitle/AnimatedSegmentedSwitch）：
      - SearchInput 的本地化 aria label 与清除键出现/清空/消失；
      - 错误态 `role="alert"` 含本地化标题/说明/安全 error message，重试按钮真实触发第二次 `listAll`；
      - 130 条数据：初始 60 条 → 「显示更多」（剩余量 70）→ 120 条（剩余量 10）→ 搜索变化重置为 41 条且按钮消失（41 ≤ 60）；另附 3 条时不出现「显示更多」；
      - 圈选横幅（`role="status"`/`aria-live="polite"`/本地化文案）、点卡出 `region` 与本地化计数、清除键、ESC 退出并恢复 Link 列表；
      - Link 的 mouseEnter 与 focus 各触发一次 `api.projects.get` 预取，圈选模式 mouseEnter 不预取；
      - `?new=1` 自动开弹窗、`router.replace('/codesets', { scroll: false })`、name 字段成为焦点。
    - Dialog 级：空白 name 拦截（`role="alert"` + 本地化错误 + 不发请求）、超长 name 拦截、trim 后 payload（`'  my-project  '` → `'my-project'`）、成功先 `toast.success` 再 push 详情、切 Git 后 URL 字段可视 label/自动聚焦/https 提示。
    - 断言全部走 role/label/text 语义，未堆砌 class 字符串。
    - 返修补记：「超过 60 条分批渲染」用例初版断言搜索 `project-1` 匹配 21 条，系手算错误（漏算 `project-100` 至 `project-129` 的 30 条），且初版未经运行。Codex 首次真实运行 Vitest 实测为 41 条（`project-1`、`project-10` 至 `project-19` 共 10 条、`project-100` 至 `project-129` 共 30 条），遂将断言与说明由 21 修正为 41；「显示更多」消失断言保持不变（41 ≤ 60）。

## 改动文件

- `src/app/(dashboard)/codesets/page.tsx`
- `src/app/(dashboard)/codesets/_components/codeset-toolbar.tsx`
- `src/app/(dashboard)/codesets/_components/codeset-card.tsx`
- `src/app/(dashboard)/codesets/_components/new-codeset-dialog.tsx`
- `src/app/(dashboard)/codesets/new/page.tsx`（仅注释）
- `messages/en.json`、`messages/zh.json`、`messages/ja.json`、`messages/ko.json`、`messages/ru.json`、`messages/zh-TW.json`（新增 key 六语完全对齐：`projects.{loadErrorDescription,searchAriaLabel,clearSearch,showMore,selectionModeHint,selectionBarLabel,selectedCount}`、`newProject.{nameRequired,nameTooLong,gitUrlProtocolHint,createSuccess}`）
- `src/__tests__/codesets/codesets-list-uiux.test.tsx`（新建）
- `agentic/tasks/202607192147-kimi-uiux-implementation/prompts/prompt-94-t8e-codesets.md`（追加实施记录）
- 本报告（新建）

`src/app/globals.css` **未改动**：`.btn` / `.cs-select` 仍被 diagram-sets、paradigms space、studio CanvasPane、tasks routines/all、tack llm/models、doc-collections 等页面消费，不属于「本页不再使用」的情形，删除会扩大改动面。

## 用户路径与可访问性

- `/codesets`：搜索框现为带统一 focus ring、本地化可访问名与清除键的 `SearchInput`；加载失败出现 `role="alert"` 的错误卡片与可键盘达的本地化「重试」；大列表分批渲染，「显示更多」按钮读出剩余量。
- 圈选：点「提炼」进入模式即见（并被读屏播报）操作提示；卡片变为 `aria-pressed` 按钮；底部 `role="region"` 操作条带 live 计数与本地化清除键；ESC 一步退出并清空选择；safe area 内安全落位。
- 卡片：状态文字对比度提升（gray-600 / dark:gray-400）；hover 或键盘 focus 卡片即预取详情，进入 `/codesets/[id]` 即时命中缓存。
- `/codesets/new` 与「新建代码集」按钮：弹窗打开 name 自动聚焦；错误以 `role="alert"` 播报；Git 模式 URL 字段有真实 label、自动聚焦与 `https://` 提示；创建成功有 toast 反馈再跳转。

## 测试案例与未运行声明

测试案例见上节 #10（共 10 个 it）。**未运行声明**：按任务约束，本人未运行 Vitest、typecheck、lint、build 或任何 shell 测试/构建命令，以上测试均未被本人执行过，是否存在环境性失败（如 Radix Dialog 在 jsdom 的细枝末节）未经实证，需 Codex 验收运行。实施过程中的文件排查以只读工具完成；期间曾用只读 shell 命令（`ls`、`tail`、python 读取校验 JSON 对齐）辅助检查，未做任何写入、未执行测试/构建/Git/网络命令。

## 已知风险与未改动边界

- **jsdom 焦点断言风险**：`?new=1` 与 Git 切换两个用例依赖 React autoFocus / Radix Dialog 焦点管理在 jsdom 中的行为，已用 `waitFor` 缓一时序，但未经实际运行验证；若环境不支持，属测试环境限制而非实现缺陷（实现为标准的 `autoFocus` 属性与 mount 后 `ref.focus()`）。
- **NAME_MAX_LENGTH = 255 为客户端自选上限**：openapi 未检索到 ProjectCreate 的显式 name maxLength，取规范中同类 name 字段的 255；仅前端拦截，后端若更宽松不影响既有行为。
- **filterSignature 代理**：以 `query|sort|chips keys` 表征「筛选或排序变化」。chips key 覆盖全部 facet 与尺寸区间，等价变化（同一选择集）不会误重置；轮询数据更新不触碰签名。
- **六语对齐范围**：仅保证本次新增 key 六语对齐；`paradigms.*` 等历史 key 在 ja/ko/ru/zh-TW 的既有缺失属存量问题，未在本批回填（操作条计数因此改用六语齐全的新 key `projects.selectedCount`，不再依赖缺失的 `paradigms.canvas.selectedAssets`）。
- **未改动边界**：`api.projects.listAll({ page_size: 100 })`、`shouldPollCodesetsList`、`buildDraftHref`、`?new=1` 消费后 `router.replace('/codesets')`、提炼资产形状与错误处理、`/codesets/new` 的服务端 `redirect()`、全部共享组件（SearchInput/ErrorState/SelectionActionBar/Button/Input/FilterRail/AssetGrid 等）、其它页面与全局样式，均未改动。
