# T9-A / P16 文档阅读详情 实施报告（K3，仅桌面）

- 分支：`feat/202607192147-kimi-uiux-lane-a-t9a-document-reader-r2`（实施前已核验，未切换）
- 范围：P16 `/doc-collections/[documentId]` 全部 T9-A 条目（#1—#7），桌面专项；最终状态未新增任何移动端断点/抽屉/专属交互，既有窄视口行为（`hidden lg:flex` 侧轨、单栏 fallback）原样保留。审计返修：初版 loading 骨架曾误增 `sm:`/`lg:` 窄视口布局，已按 Codex 独立验收意见全部撤回（见文末「审计返修记录」）。
- 依据：`agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` T9-A 行；`agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md` P16 实施表 #1—#7；共享件真实契约（`PaneRailChrome`、`ConfirmDialog`、`ui/dialog`）。

## 逐条完成映射

### #1 标题编辑入口可发现 + 准确 aria-label

- `page.tsx` titleNode（owner 分支）：输入框外包一层 `group` 容器——hover 显示底框（`hover:border-gray-200`）、focus-within 边框 + `ring-2` 焦点环、尾部 `Pencil` 铅笔图标（`aria-hidden`，hover 加深）。
- 输入框 `aria-label={t('docReader.titleInputLabel')}`（六语 key），`title={t('docReader.titleInputHint')}` 提示"回车保存，Esc 取消"。
- 测试：`aria-label` 可达 + Enter 提交（`document-reader-page.test.tsx` "标题编辑：aria-label 可发现…"）。

### #2 Enter 提交 / Esc 取消显式语义

- `commitTitle(draft)`（`page.tsx`）：draft 置空 → trim 为空或与现标题相同则不写；否则 `saveMutation.mutate({title})` + 成功 toast（`docReader.titleSaved`）。
- Enter：`preventDefault` → `commitTitle(titleDraft)` → `blur()`；blur 再触发时 draft 已为 null，不会二次写（测试断言 `update` 恰好调用 1 次）。
- Esc：`preventDefault` → `setTitleDraft(null)` → `blur()`；输入值还原为 `doc.title`，零写请求（测试覆盖）。
- blur：仅在 dirty 时保存并 toast（与原意图一致，改为显式 commit 路径）。

### #3 阅读窗格迁移 PaneRailChrome（consumer，不重造共享件）

- `document-reader-panes.tsx`：`ReaderCollapsedRail` 重写为 `PaneRailChrome` 包装（与 P07 `ProfileCollapsedRail` 同一消费模式），`aria-expanded`/`aria-controls`（`doc-reader-{side}-panel`）由共享件保证；`toggleLabel` 必填、由调用方按 locale 提供（`docReader.expandPane/collapsePane` 带 `{title}` 插值），无英文默认拼接。
- `ReaderPaneHeader` 保留展开态头部（图标 + 标题 + meta 计数，能力不降级），`collapseLabel` 改为必填 prop，消除原硬编码英文 `'Collapse outline'/'Collapse side panel'`。
- `document-reader-workspace.tsx`：左/右双轨接入新签名；折叠列宽 `44px → 36px` 与共享件 `w-9` 轨道对齐；大纲标题 `Outline` 硬编码改走 `docReader.outlineTitle`。
- 测试：折叠/展开往返 + `aria-expanded=false` + `aria-controls` 断言。

### #4 正文 max-w-[820px] + 响应式骨架

- 正文宽度：既有实现已满足（`articleWidthClassName` 默认 `max-w-[820px]`，偏好 fullWidth 放宽 `max-w-[1120px]`，居中），未动。
- 骨架（`page.tsx` loading 分支）重写为与真实桌面阅读结构一致：header 条（标题 + 控件位）→ 桌面三栏栅格 `grid-cols-[260px_minmax(0,1fr)_360px]`（恒定三栏，无任何响应式断点、无单栏切换、无隐藏侧栏）→ 中栏含 center-header 条 + `max-w-[820px]` 居中的标题/正文行骨架；`main aria-busy="true"` + `sr-only` 加载文案（`docReader.loading`）。
- 测试：桌面三栏栅格 + `max-w-[820px]` 行骨架存在 + `aria-busy`，并显式否定 loading 分支 DOM 出现任何响应式断点前缀（`sm:`/`md:`/`lg:`/`xl:`/`2xl:`/`max-*:`）。

### #5 Monaco dirty 保护（ConfirmDialog，不吞内容）

- dirty 判定：`liveMarkdown !== null && liveMarkdown !== (savedMarkdown ?? doc.markdown ?? '')`；`savedMarkdown` 在每次 markdown 保存成功（含编辑器 1.5s debounce 自动保存、对话框保存）后更新基线。
- 守卫点：`requestViewModeChange`（edit→read 切换，含大纲跳转触发的切换）、header 返回链接 `handleBackClick`（`preventDefault` + 挂起导航）、`beforeunload`（关闭/刷新硬导航原生兜底）。
- 对话框（共享 `ConfirmDialog`，未修改）：标题/描述/按钮全走 i18n；确认 = "保存并继续"（`mutateAsync({markdown: liveMarkdown})` 成功后执行挂起动作，`pending` 期间共享件屏蔽 ESC/overlay/取消）；取消 = "继续编辑"留在编辑态；保存失败时对话框保持打开可重试或取消（mutation onError 已呈现 pill error + toast）。用户内容任何路径都不被丢弃。
- 测试：确认路径（保存且仅保存一次 → 切回阅读态）、取消路径（零写请求、留在编辑态）。

### #6 SaveStatusPill 绝对时间 + error 可操作可重试

- `document-header-controls.tsx`：`SaveStatusPill` 新签名 `{status, savedAt, onRetry}`；saved 态显示 `docReader.savedAtTime`（`已保存 · HH:mm`，本地绝对时间，不漂移、不用相对时间），移除原 2s 自动消失（保存证据持续可见至下一次状态变化）。
- error 态改为 `<button>`（`aria-label`/`title` = `docReader.retrySave`，红色可操作样式，无 retry 时禁用）：点击真实重放最近一次失败的保存 payload（mutation onError 捕获 `variables` 存入 `failedRetry`）或失败的抽取类型。
- 测试：标题保存失败 → error 按钮出现 + toast → 点击重试 → 同 payload 第二次调用 → 成功后 pill 显示 `savedAtTime` 且含 `HH:mm`。

### #7 runExtraction 长任务反馈 + 失败真实重试

- `page.tsx` `runExtraction`：页级状态机 `{type, status: 'running'|'failed'}`；在途时忽略新触发（防重复，卡片自身按钮另由 `DocSideModules` 内部 `running` 禁用）。
- 右轨顶部行内横幅（`role="status" aria-live="polite"`）：running 显示 spinner + "Agent 正在处理，耗时取决于文档长度…"（`docReader.extractionRunning`）；failed 显示错误文案 + 行内"重试"按钮（`docReader.retry`），点击按原类型真实重调 `api.documents.runExtraction`；同时 pill error + toast（`docReader.extractionFailed`），pill 重试同样可达。
- 成功：横幅清除、pill `saved · HH:mm`、文档查询失效刷新。
- 测试：running 反馈 → 注入失败 → 行内重试 → 断言第二次调用同类型 → 成功清横幅；以及纯成功路径。

## 状态与无障碍细节

- 键盘：标题 Enter/Esc/blur 三路径语义明确；ViewModeSwitch 容器补 `role="group" aria-label` + 双按钮 `aria-pressed`（评审 P16 定案，顺手落在本批写域内）；error pill 为原生 `<button>` 可聚焦可回车。
- ARIA：折叠轨 `aria-expanded`/`aria-controls`（共享件）；抽取横幅 `role="status" aria-live="polite"`；骨架 `aria-busy` + sr-only 文案；装饰图标全部 `aria-hidden`。
- 对比度：error 按钮 `red-600 on red-50`（light）、`red-400 on red-950/40`（dark），焦点环 `focus-visible:ring-2`；其余沿用既有灰阶语言。
- reduced-motion：未新增任何动画/过渡（仅沿用既有 `animate-spin`/`animate-pulse`/`transition-colors` 站点模式），无退化。
- i18n：新增 `docReader.*` 23 个 key，六语（zh/en/ja/ko/ru/zh-TW）同构（脚本校验 key 集合一致）；本批所有新增/改动的用户可见字符串均走 messages，无新增硬编码；既有未触及的 `locale === 'zh'` 行内串保持原样（非本批新增）。

## 测试命令与结果

- `npx vitest run src/__tests__/doc-collections/document-reader-page.test.tsx` → 11/11 通过（新建页面测试：初始加载骨架（桌面契约）、缺失文档、标题 Enter/Esc、ViewModeSwitch aria、折叠轨 aria、dirty 确认/取消、保存失败重试+绝对时间、抽取反馈/重试/成功）。
- `npx vitest run src/__tests__/doc-collections src/__tests__/hf` → 11 文件 98/98 通过（含既有 `pane-rail-chrome`/`confirm-dialog` 共享件测试，无回归）。
- `npm run typecheck`（`tsc --noEmit`）→ 通过，0 错误。
- `git diff --check` → 通过。
- 六语同构脚本校验 → `docReader` 23 keys × 6 locales 一致。
- 占位扫描（`TODO|TBD|PLACEHOLDER|待补|同上|略|后续再说`，本批写域）→ 无匹配。
- 环境注记：`node_modules` 缺失，以 `npm ci --offline`（本地 npm 缓存）安装，未访问外部网络。

## 阻塞与风险

- 无阻塞、无越界修改（共享 `PaneRailChrome`/`ConfirmDialog`/全局 CSS/路由契约均未动）。
- 风险（低）：软导航守卫覆盖页内出口（视图切换 + 返回链接）与 `beforeunload`；`ParadigmSoulStrip` 条内深链属共享组件内部导航，不在本批写域，未拦截——dirty 时经该条离开仍受 `beforeunload` 兜底（仅硬导航）。`DocSideModules`（写域外）的 per-card run 按钮禁用依赖其内部 `running`，页级已加并发守卫兜底。
- P07 `ProfilePaneChrome` 的同款 collapse label 硬编码属 T7 写域，本批未触碰。

## 写入文件清单

- `src/app/(dashboard)/doc-collections/[documentId]/page.tsx`（重写：标题编辑、骨架、dirty 保护、保存/抽取状态机、ConfirmDialog 接入）
- `src/app/(dashboard)/doc-collections/[documentId]/_components/document-reader-panes.tsx`（重写：PaneRailChrome 消费 + label 外提）
- `src/app/(dashboard)/doc-collections/[documentId]/_components/document-reader-workspace.tsx`（i18n 标签、折叠列宽 36px）
- `src/app/(dashboard)/doc-collections/[documentId]/_components/document-header-controls.tsx`（重写：SaveStatusPill 绝对时间/可重试 error、ViewModeSwitch aria）
- `src/__tests__/doc-collections/document-reader-page.test.tsx`（新建，11 用例；审计返修中将骨架用例改为桌面契约断言）
- `messages/{zh,en,ja,ko,ru,zh-TW}.json`（各 +`docReader` 23 keys，同构）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t9a-document-reader-implementation.md`（本报告，含审计返修更正）

## 审计返修记录（2026-07-26，Codex 独立验收后返修）

- 偏差：初版 loading 骨架新增了窄视口专项布局——header 控件骨架 `hidden ... sm:block`、栅格 `grid-cols-[minmax(0,1fr)]` + `lg:grid-cols-[260px_minmax(0,1fr)_360px]` 列切换、两侧骨架 `hidden ... lg:block`、中栏 `lg:px-8`；与"不做移动端"约束及本报告原"未新增任何移动端断点"表述矛盾，且测试将新增响应式行为写成了预期。
- 处置：全部撤回。骨架现为纯桌面三栏——`grid-cols-[260px_minmax(0,1fr)_360px]` 恒定、header 控件骨架与两侧骨架常显、中栏 `px-5 py-8`，不含任何 `sm:`/`md:`/`lg:`/`max-*:` 断点；保留 `max-w-[820px]`、`aria-busy="true"` 与 `sr-only` 加载可达性。骨架用例同步改为验证桌面骨架契约并显式否定任何响应式断点前缀。
- 返修写域：仅 `src/app/(dashboard)/doc-collections/[documentId]/page.tsx`、`src/__tests__/doc-collections/document-reader-page.test.tsx`、本报告。
- 验证（返修后实测）：`git diff --check` → 通过；`npx vitest run src/__tests__/doc-collections/document-reader-page.test.tsx` → 11/11 通过。
