# Lane C · T7-G：Codeset 详情页 P07 #1/#3/#4/#6/#7/#8 实施报告

- 批次：T7-G（prompt-77）
- 工作目录：`code-scalpel-wt-uiux-c-ops`
- 分支：`feat/202607192147-kimi-uiux-lane-c-t7g-codeset-detail`（基线 `3894909864e7704b31d4cea9f5693e7b61f4fa20`，已核对 HEAD 一致；未触碰 `main`/`origin/main`）
- 范围：仅 P07 #1/#3/#4/#6/#7/#8。P07 #2（三栏 loading shell）与 #5（ProfileCardReader 移动 disclosure／PaneRailChrome）未重做、未改动（证据见 §4）。

## 1. 逐项产物与证据

### #1 主切换：发现性 + 键盘 roving tabindex

- `src/components/codeset-workspace/AnimatedSegmentedSwitch.tsx`
  - 新增可选 prop `responsiveLabels`（仅 topbar 变体消费）。开启后：标签 `<span>` 为 `sr-only lg:not-sr-only lg:ml-1.5 lg:max-w-24 lg:truncate lg:text-[11px] lg:font-semibold`——<lg 纯图标、名称仍在可访问名称（`aria-label`/`title`/sr-only 文本）中，≥lg 图标+文字；宽度由内联 `style.width` 改为 `w-[30px]/w-[38px] lg:w-auto lg:px-3` 类。**纯 CSS 响应式，无客户端窗口测量，无 hydration/首帧跳变**。`responsiveLabels=false` 时渲染与旧版逐字节等价（Link 内联宽度保留、button 仍无内联样式）。
  - tablist 实现 roving tabindex（topbar 与 grid 两变体均生效）：仅 `currentIndex` 项 `tabIndex=0`，其余 `-1`；`ArrowLeft`/`ArrowRight` 循环移动、`Home`/`End` 跳首尾（均跳过 `disabled` 项）。焦点经 ref 数组 `element.focus()` 直接移动，**不触发路由跳转或 `onChange`**；Link 与 button 两种 item 同一处理。其它按键在进入 handler 前即被放行（只拦截四个键），不吞键。可见 focus ring（`focus-visible:ring-2`）保留；`motion-reduce:transition-none` 保留；五段合并为一个 Tab 停靠点。
- `src/app/(dashboard)/codesets/[id]/layout.tsx`：主切换由 `showLabels={false}` 改为 `responsiveLabels`，href/Chat toggle（`onChange` → `setChatOpen`）业务语义不变。
- 测试证据：`codeset-detail-uiux.test.tsx` "#1 主切换" 5 例（tab 结构/单 Tab 停靠、方向键循环+Home/End+不触发 onChange、其它键不吞、Chat 点击语义、响应式标签类与无内联宽度）+ "#1/#7 layout" 顶栏结构例。

### #3 Empty State

- `ProfileEmptyState.tsx`
  - 外层容器去掉 `border border-gray-100`（消除白底框中框），居中布局、图标 chip、标题/描述、生成与 Space 按钮原样保留。
  - Space 按钮行下方新增说明句 `{t('projectOverview.spaceIntro')}`（六语真实文案，说明 Space 是项目文件工作区），不再是裸词。
  - 失败状态：`variant="neutral"` 的 Tag 替换为语义 danger 徽标 span（`border-red-200 bg-red-50 text-red-700` + dark 变体）；错误正文补 `role="alert"`。status Tag 保持 neutral（状态本身非错误）。
- 测试证据：4 例（容器无 border、Space 说明+链接 href、danger 类+role=alert、zh 真实中文文案）。

### #4 上传卡

- `SourceUploadCard.tsx`
  - 拖入高亮由近黑 `border-gray-950 bg-gray-50` 改为产品蓝 `border-[var(--cs-accent)] bg-blue-50/60 dark:border-[var(--cs-accent)] dark:bg-blue-950/40`（深色态蓝底+accent 边框保持对比）。
  - 错误三阶段区分：本地校验（沿用既有 zh/en 校验文案，`.zip`/100MB 前置检查与"上传成功后才 create job"时序不变）；新增 `SourceUploadStageError`（本文件内私有类）把 `uploadSourceArchive` 失败标为 `upload`、`jobs.create` 失败标为 `analyze`。主文案走新 i18n key（`uploadStageUploadFailed`/`uploadStageAnalyzeFailed`），服务端 `err.message` 仅作补充行展示（与主文案相同时不重复）。错误块加 `role="alert"`。未添加任何"重试"假按钮（重试路径仍为重新选择文件）。
- 测试证据：4 例（蓝 accent 类+无 `border-gray-950`、校验失败零请求+role=alert、upload 阶段主文案+细节+不建 job、analyze 阶段独立文案且两请求各一次）。

### #6 reduced motion

- `src/components/doc-collection/markdown-scroll-sync.ts`：新增文件内私有 `prefersReducedMotion()`——`typeof window === 'undefined'`（SSR）或 `window.matchMedia` 非函数（jsdom/旧 WebView）时安全回退 `false`；不写全局、不打桩、未改 `use-reduced-motion.ts`。`scrollMarkdownHeadingIntoContainer` 仅在调用方请求 `smooth` 且命中偏好时降级为 `auto`，滚动目标计算不变。
- 测试证据：`markdown-scroll-sync.test.ts` 既有 smooth 例保留（jsdom 无 matchMedia → smooth 直通），新增 2 例：`vi.stubGlobal('matchMedia', …)` 无偏好 → 保持 `smooth`；命中 reduce → 降为 `auto` 且 `top` 不变。afterEach 增加 `vi.unstubAllGlobals()`，测试间零全局残留。

### #7 壳顶栏全局进度

- `layout.tsx`：新增与 page.tsx **同一 queryKey、同一 API 合约**的 `useQuery(['space-profile-card', codesetId, locale])`（`staleTime: 60_000`，与 page 一致；**无 refetchInterval**——轮询仍只由 page.tsx 的既有观察者驱动，频率与条件未变）。顶栏弹性区渲染 `role="status"` 徽章：`analysis_status==='analyzing'` → `progressAnalyzing`；profile `generating` → `progressProfileGenerating`；`queued` → `progressProfileQueued`；终态（无匹配状态）不渲染。徽章含文字（说明进度类型）+ `aria-hidden` 的 `Loader2 motion-reduce:animate-none`，非装饰 spinner。徽章位于 layout，切 Code/Visual/Space 后仍显示缓存状态，缓存推进到终态即消失。
- 测试证据：4 例（analyzing/queued/generating 徽章文案；generating 经 `setQueryData` 推到 ready 后徽章消失；终态无徽章）。

### #8 Not found 与网络错误

- `page.tsx`：`useQuery` 增取 `error/isFetching/refetch`。`!project` 分支按 `projectError instanceof ApiError && status === 404` 分流——404：中性卡 + `notFound`/`notFoundDesc` + 返回 `/codesets` 的 Link CTA（`backToList`）；其余（网络/5xx/未知）：`role="alert"` danger 卡 + `loadFailedTitle`/`loadFailedDesc` + 服务端 message 补充行 + 重试 Button（`refetchProject()`，fetching 时禁用）。**任何非 404 错误都不会渲染"项目不存在"**。加载中仍是既有 `CodesetDetailLoadingShell`；成功/上传/Profile 生成三分支未动。
- 测试证据：2 例（404：notFound+描述+返回 CTA+无重试；500：loadFailed+无 notFound 文案+alert 含细节+点击重试后 `getProject` 调用 ≥2）。

## 2. 写入文件清单（闭集白名单内）

修改：
- `src/app/(dashboard)/codesets/[id]/layout.tsx`
- `src/app/(dashboard)/codesets/[id]/page.tsx`
- `src/app/(dashboard)/codesets/[id]/_components/ProfileEmptyState.tsx`
- `src/app/(dashboard)/codesets/[id]/_components/SourceUploadCard.tsx`
- `src/components/codeset-workspace/AnimatedSegmentedSwitch.tsx`
- `src/components/doc-collection/markdown-scroll-sync.ts`
- `src/__tests__/components/markdown-scroll-sync.test.ts`
- `messages/{en,zh,zh-TW,ja,ko,ru}.json`（仅在 `projectOverview` 块尾追加 11 个 key，未重排既有内容）

新建：
- `src/__tests__/codesets/codeset-detail-uiux.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7g-codeset-detail.md`（本文件）

`git status --short` 实证除上述与既有未跟踪 prompt 文件外无其它改动。

## 3. i18n key 与六语同构自检

新增 `projectOverview.*` 11 key：`backToList`、`notFoundDesc`、`loadFailedTitle`、`loadFailedDesc`、`retry`、`spaceIntro`、`uploadStageUploadFailed`、`uploadStageAnalyzeFailed`、`progressAnalyzing`、`progressProfileQueued`、`progressProfileGenerating`。六语均为真实语言文案（zh/zh-TW/ja/ko/ru 非英文占位，含 Profile/Space 品牌词按各语言惯例处理）。

自检（只读）：python3 `json.load` 逐一解析六个 messages 文件成功（JSON 合法），并对 `projectOverview` key 集排序后两两 diff——六语均为 37 key 且完全一致。测试内另含同构断言（key 集一致 + 新增 key 非空 + 非英文占位）供 Codex 执行。

## 4. 未触碰 #2/#5 的证据

- `CodesetDetailLoadingShell.tsx`、`loading.tsx`、`ProfileCardReader.tsx`、`ProfilePaneChrome.tsx` 及 `src/components/hf/**`、`src/lib/use-reduced-motion.ts`、`src/lib/api/**` 均不在 `git status --short` 改动列表中。
- `page.tsx` 的 loading 分支仍 `return <CodesetDetailLoadingShell />`（#2 产物原样消费）；ProfileCardReader 分支与 props 未动（#5 产物原样）。
- 既有测试 `codeset-detail-loading.test.tsx`、`profile-card-reader-rails.test.tsx` 未修改。

## 5. 建议 Codex 执行的验证

1. `npx vitest run src/__tests__/codesets/codeset-detail-uiux.test.tsx src/__tests__/components/markdown-scroll-sync.test.ts src/__tests__/codeset-detail-loading.test.tsx src/__tests__/codesets/profile-card-reader-rails.test.tsx`
2. 全量 vitest + tsc/eslint（本批未运行，类型与 lint 未经机器验证）。
3. e2e：`golden-path.spec.ts`（上传→分析→profile 流）、`nav-alignment.spec.ts`（顶栏切换 roving tabindex 后的对齐断言）。
4. 手工矩阵：≥1024 主切换图标+文字 / <1024 纯图标；键盘 Tab 一次进切换、方向键循环；reduced-motion 下大纲跳转瞬时；分析/生成中切 Tab 徽章持续、终态消失；404 与非 404 两种错误面。

## 6. 风险与偏差

- **未运行任何测试/构建**（本批禁止）：所有测试为静态编写，可能存在需 Codex 修正的执行期问题。重点存疑处：
  - roving tabindex 使非激活 tab `tabIndex=-1`，若既有测试/e2e 依赖五段皆可 Tab 到达会红（未发现本批可读范围内的此类断言，但 `AnimatedSegmentedSwitch` 其它消费方未逐一核查——读域受限）。
  - 新测试对 `hf/Tag`、`ParadigmSoulStrip`、`CodesetChatSidebar`、`FilesTopbarControls`、`immersive-mode`、`useCodyPageContextStore` 做了模块桩；若这些模块的导出形状与桩不符（如缺少具名导出），mock 需调整。
  - jsdom 中 Next `<Link>` 无 router provider 渲染与程序 `.focus()` 行为沿用既有测试的既有事实（rails 测试已渲染 Link），预期可行。
- **#7 徽章在非概览页的新鲜度**：layout 不引入轮询（遵守约束），用户离开概览页后轮询观察者卸载，徽章展示的是最后缓存状态；回到概览页轮询恢复、终态自动消失。这是"不变更轮询频率/不新增人工轮询"约束下的取舍，非缺陷但请验收时知悉。
- **#4 深色态对比**：拖拽高亮深色为 `dark:bg-blue-950/40` + accent 边框（`--cs-accent` 变量值未读 globals.css 核验，依据 prompt 给定"可用"事实），若 accent 在深色下偏暗需视觉复核。
- 偏差：无（写域、禁改清单、禁止操作均遵守；未运行 Git 变更/构建/测试/网络/端口操作，未使用 subagent）。
