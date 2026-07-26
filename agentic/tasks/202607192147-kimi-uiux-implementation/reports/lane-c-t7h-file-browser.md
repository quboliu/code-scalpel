# Lane C · T7-H P09 文件浏览器改造报告

- 任务：T7-H「P09 文件浏览器」#2 可调侧栏、#3 移动抽屉、#4 沉浸模式、#7 页面局部主题映射、#8 空态发现性（task 202607192147-kimi-uiux-implementation）
- 执行：Kimi Code（K3），只实施本批冻结范围；未开始 T7-I 或任何下一批
- 日期：2026-07-22（本地）
- 基线：worktree 与整合分支同基线 `c33e06cc`；未触碰 `main`，未运行任何 Git 读/写命令

## 1. 已读关键源码与接口证据

| 源码 | 关键事实（实现依据） |
|---|---|
| `files/page.tsx` | 改造前：根 div 直接铺 `FILE_BROWSER_THEME_VARS`；`immersive` 时渲染 `absolute right-3 top-3 z-30` 浮动退出按钮（与 TabBar 重叠）；侧栏固定 `w-[260px]` 直排，移动端同样挤压代码区 |
| `FileBrowserSidebar.tsx` | 根 `w-[260px] shrink-0 border-r`；树/搜索/大纲三个视图的业务逻辑全在内部，适合作为桌面 Panel 与移动抽屉的同一份内容 |
| `FileBrowserViewport.tsx` | 空态 `<Code2 className="h-12 w-12 opacity-20" />` 无 `aria-hidden`；快捷键教学只列组合键，无鼠标入口 |
| `FilesTopbarControls.tsx` | 沉浸按钮原 `aria-pressed={active}` 恒为 false（`active` 未传）；`TopbarActionButton` 有 `revealWhenActive`（active 时展开可见文字）的既有模式 |
| `useFilesTopbarControlsStore.ts` | zustand 快照 + `setControls`/`reset`；hook（只读）在卸载时调 `reset()`，因此 `reset()` 覆盖的字段天然具备「路由离开复位」语义 |
| `use-file-browser-page.ts`（只读，未改） | Ctrl/Cmd+B → `toggleSidebar()`（桌面 `sidebarVisible`）；Esc 在 window 冒泡阶段关 palette/quick open；`toggleImmersive` 来自 `useImmersive()` |
| `immersive-mode.tsx`（只读） | `ImmersiveProvider` 在 window 冒泡阶段注册「Esc 且 immersive → setImmersive(false)」；父组件 effect 晚于页面 effect 注册 |
| `ResponsivePaneDrawer.tsx`（只读，已消费） | `side="left"` 提供 `left-0 top-0 h-full w-80 max-w-[85vw]`；遮罩/ESC/focus trap/focus return 全部来自 `ui/dialog`（Radix）；无 description 时传 `aria-describedby: undefined` |
| `file-browser/constants.ts`（只读，未改） | `FILE_BROWSER_THEME_VARS` 为字面 hex；ProfileCardReader / profile-source-utils 也在消费，故不能改 |
| `globals.css`（只读） | shadcn token 齐全：`--background/--muted/--accent/--border/--foreground/--muted-foreground/--warning` 等；`.dark` 与 `[data-theme="dark-luxury"]` 会覆盖同名 token，`hsl(var(--token))` 表达式天然随暗主题继承 |
| `react-resizable-panels.d.ts` + dist 实现 | v4 API：`Group`/`Panel`/`Separator`；Panel 数值尺寸即像素；`useDefaultLayout({id, storage})` 返回 `{defaultLayout, onLayoutChanged}`，内部 `useSyncExternalStore` 读 storage、存储键为 `react-resizable-panels:<id>`；v4 把 `id` prop 写到 `data-testid` 与 DOM `id`，`data-panel`/`data-group` 为存在性标记；运行时需要 `ResizeObserver`（jsdom 需补空实现，仓库已有同款先例 `space-studio-view.test.tsx`） |
| `StudioShell.tsx`（参照惯例） | `useNarrowViewport`（matchMedia 缺失按桌面兜底）、桌面/移动**互斥渲染分支**（避免双实例）、fail-open localStorage、折叠时不写回布局——本批全部沿用 |

## 2. 各验收项实现位置与可验证行为

### #2 桌面可调侧栏（md 及以上）—— 完成

- 位置：`files/page.tsx`（桌面分支 `Group`）+ `FileBrowserSidebar.tsx`（去固定宽度）。
- 桌面分支用真实 v4 `Group orientation="horizontal"`：侧栏 `Panel id="files-sidebar" minSize={200} maxSize={420} defaultSize={260}`（像素），`groupResizeBehavior="preserve-pixel-size"`；视口 `Panel id="files-viewport"`（保留默认 `preserve-relative-size`，满足库「至少一个 relative」约束）。
- `Separator id="files-sidebar-resizer"` 带本地化 `aria-label`/`title`（「调整文件侧栏宽度」/「Resize file sidebar」），v4 自动给 `role="separator"`、`tabIndex=0` 与方向键调整；可视 1px 条（`w-1`），命中区由 `resizeTargetMinimumSize={{ fine: 12, coarse: 28 }}` 放大。
- 持久化：v4 `useDefaultLayout({ id: 'cs:files:page-layout:v1', storage })`；`storage` 是 SSR/隐私模式安全的 `LayoutStorage`（`typeof window` 守卫 + try/catch fail-open），不在 render 阶段直接碰 `localStorage`；`sidebarVisible=false` 时不写回（防止单栏布局污染双栏存档，StudioShell 同款守卫）。刷新后由库在同一 storage key 恢复。
- `sidebarVisible`（Ctrl/Cmd+B、topbar 隐藏侧栏）语义不变：隐藏时连 Panel+Separator 一起从 Group 撤下。

### #3 移动抽屉（<md）—— 完成

- 位置：`page.tsx`（`useMobileViewport()` + 互斥分支 + `ResponsivePaneDrawer`）、`FilesTopbarControls.tsx`（移动入口）、`useFilesTopbarControlsStore.ts`（桥接）。
- `useMobileViewport()`：`matchMedia('(max-width: 767px)')`，effect 内注册/清理，初始 false（SSR/ hydration 安全；jsdom 无 matchMedia 按桌面处理——StudioShell 同款惯例）。
- 移动分支只渲染视口，桌面侧栏整体不渲染（互斥分支，无双实例）；侧栏内容经页面级 `ResponsivePaneDrawer side="left"` 进入，children 与桌面 Panel 用的是**同一个** `sidebar` JSX（`FileBrowserSidebar` 未复制任何业务逻辑），遮罩/ESC/focus trap/focus return 全部由该原语承担，零手写 overlay。
- topbar 新增仅移动可见（`md:hidden`）的入口按钮（`PanelLeftOpen` 图标、本地化 aria-label/title、`aria-expanded` 随桥接状态），点击 `setMobileSidebarOpen(true)`；原桌面侧栏 toggle 改 `hidden md:inline-flex`，移动端不再出现无效控件。
- 桥接：store 只新增 `mobileSidebarOpen`（默认 false）+ `setMobileSidebarOpen`，既有字段语义未动；hook 卸载时原有的 `reset()` 一并复位它（路由离开语义）。Ctrl/Cmd+B 仍只切桌面 `sidebarVisible`，与抽屉完全分离。

### #4 沉浸模式 —— 完成

- 退出动作固定在 `FilesTopbarControls`：按钮 `active={immersive}`（`aria-pressed` 动态）、图标 `Maximize2`/`Minimize2` 切换、名称本地化且 `revealWhenActive`（沉浸时展开可见文字「退出沉浸模式」/「Exit immersive mode」）。
- 删除文件页内与 TabBar 重叠的浮动退出按钮（原 `page.tsx` 的 `absolute` 圆形按钮整块移除）。
- Esc 优先级（`page.tsx` 新 effect）：仅沉浸时在 window **捕获阶段**注册；`commandPaletteOpen || quickOpenOpen` 时 `stopImmediatePropagation()` 并就地带既存 setter 关闭浮层，使 `ImmersiveProvider` 的全局 Esc 监听（冒泡阶段）收不到事件——浮层先关、沉浸不退；二者都未打开时不拦截，Provider 正常退出沉浸。effect cleanup 移除监听，非沉浸时不注册。

### #7 页面局部主题映射 —— 完成

- `page.tsx` 模块私有常量 `FILES_PAGE_THEME_VARS`：以 `FILE_BROWSER_THEME_VARS` 为底色展开，仅在本页根把中性色 15 键覆盖为 shadcn token 表达式（`--fb-bg→background`、`--fb-bg-secondary→muted`、`--fb-bg-tertiary/--fb-bg-hover/--fb-bg-ctx-hover→accent`、`--fb-bg-input→background`、`--fb-border/--fb-text-divider→border`、`--fb-text*/--fb-text-heading→foreground`、`--fb-text-muted/--fb-text-inactive→muted-foreground`、`--fb-bg-warning→warning/0.08`、`--fb-text-warning→warning`）。`.dark` / `dark-luxury` 覆盖同名 token 时本页自动继承。
- 彩色语义键（选中蓝 `--fb-bg-selection`、焦点蓝 `--fb-border-focus`、指示蓝 `--fb-indicator/--fb-drop-indicator`、滚动条）保留字面值，维持当前亮色设计语言。
- 共享 `FILE_BROWSER_THEME_VARS` 一字未改，Profile 阅读器（ProfileCardReader / profile-source-utils）不受影响。

### #8 空态发现性 —— 完成

- `FileBrowserViewport.tsx`：`Code2` 图标补 `aria-hidden="true"`；快捷键教学（Ctrl+P/Ctrl+B/Ctrl+Shift+P）原样保留；新增「打开命令面板」/「Open Command Palette」按钮，经新 prop `onOpenCommandPalette` 由页面接 `() => setCommandPaletteOpen(true)`——调用的是既存真实 setter，不是无效按钮。

## 3. 改动文件及原因

| 文件 | 原因 |
|---|---|
| `src/app/(dashboard)/codesets/[id]/files/page.tsx` | #2 Group/Panel/Separator 桌面布局 + `useDefaultLayout` 持久化；#3 移动互斥分支 + 抽屉；#4 删浮动退出按钮 + Esc 捕获阶段优先级；#7 `FILES_PAGE_THEME_VARS` 页面根映射；#8 接线 `onOpenCommandPalette` |
| `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserSidebar.tsx` | #2/#3：根去 `w-[260px] shrink-0 border-r`，改 `h-full w-full`，宽度/边框交给宿主（桌面 Panel 包边、抽屉自适应），同一份内容两处复用 |
| `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserViewport.tsx` | #8：图标 `aria-hidden` + 「打开命令面板」按钮（新 prop `onOpenCommandPalette`） |
| `src/components/codeset-workspace/FilesTopbarControls.tsx` | #3：移动入口按钮（md:hidden）+ 桌面 toggle 移动隐藏；#4：沉浸按钮动态 `aria-pressed`/图标/本地化名称（`TopbarActionButton` 增 `className` 透传） |
| `src/stores/useFilesTopbarControlsStore.ts` | #3：只加 `mobileSidebarOpen`（initial 快照默认 false，`reset()` 覆盖）+ `setMobileSidebarOpen`；既有字段与 `setControls` 语义未动 |
| `src/__tests__/file-browser-loading-error.test.tsx` | 补 `onOpenCommandPalette` prop、ResizeObserver 空实现（真实 Group 渲染路径需要，仓库同款先例）、2 个真实 v4 结构用例 |
| `src/__tests__/codesets/file-browser-uiux.test.tsx` | 新建：#2/#3/#4/#7/#8 关键可观测行为 18 例 |
| `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7h-file-browser.md` | 本报告 |

## 4. 测试与断言重点（未运行，如实声明）

**本批测试只写未跑**（任务禁令：不运行 vitest/npm/node）。断言均为可观测行为，非 class 快照：

- `file-browser-loading-error.test.tsx`（扩展）：
  - 真实 v4 渲染路径：`[data-group]` 存在、`getByTestId('files-sidebar'/'files-viewport')` 带 `data-panel` 标记、`getByRole('separator')` 的 `aria-label`/`title`/`tabindex=0`；`sidebarVisible=false` 时侧栏 Panel 与 separator 消失、视口 Panel 仍在。
- `file-browser-uiux.test.tsx`（新建）：
  - #2：捕获侧栏 Panel 的 `minSize/maxSize/defaultSize` === 200/420/260；Group 拿到真实 `useDefaultLayout` 的 `defaultLayout`/`onLayoutChanged`；调 `onLayoutChanged` 后 `localStorage['react-resizable-panels:cs:files:page-layout:v1']` 真实写入；预置存储后下一渲染 `defaultLayout` 读回；侧栏隐藏时不写回。（视图层 Group/Panel/Separator 用忠实 v4 DOM 契约的桩捕获 props，`useDefaultLayout` 保持库真实实现。）
  - #3：topbar 移动入口 `md:hidden` + 点击置 `mobileSidebarOpen=true` + `aria-expanded` 翻转；桌面 toggle 带 `hidden md:inline-flex`；页面抽屉开启后出现 `role=dialog`（`left-0` 锚定）且内含同一 `file-tree`，ESC 经原语回调复位桥接并关闭；`reset()` 复位桥接。
  - #4：沉浸按钮 `aria-pressed` false/true 与名称切换；页面不再渲染浮动退出按钮；Esc 在 palette 打开 / quick open 打开时只调对应 setter 且模拟的 Provider 监听收不到事件；两者都关时事件落到 Provider 监听、setter 均不调。
  - #7：页面根元素 `style` 上 `--fb-bg`/`--fb-bg-secondary`/`--fb-border`/`--fb-text`/`--fb-text-muted` 为 `hsl(var(--...))` token 表达式；共享 `FILE_BROWSER_THEME_VARS` 原值未变（Profile 回归保护）。
  - #8：空态 svg `aria-hidden="true"`、快捷键文案保留、「Open Command Palette」按钮点击真实调用 `setCommandPaletteOpen(true)`。
- mock 纪律：沿用既有测试风格（mock `@/components/file-browser` 重组件、mock 页面 hook）；仅补 `ResizeObserver` 空实现这一最小环境桩；未 mock `matchMedia`、未引入私有 Next 导入；afterEach 统一 cleanup/clearAllMocks/localStorage.clear/store reset。

## 5. 未触碰项与禁止项遵守

- T7-I / 已完成批次所有权一律未动：文件树语义与 roving tabindex、标签现场恢复、加载/错误骨架、`use-file-browser-page.ts`（快捷键、API/query/router 契约）、`ResponsivePaneDrawer`、`file-browser/constants.ts`、Profile 阅读器全部文件。
- `messages/*.json` 未改——新可见文案全部沿用组件内既有 `locale === 'zh' ? ... : ...` 模式补齐中英文，无需新增消息键，未触发授权阻塞。
- 未运行 `npm/npx/node/vitest/build/dev server/Playwright/Docker`，未触碰端口；未运行任何 Git 读/写命令；未调用子 agent、未访问网络、未动后端与凭证；写入范围严格限于白名单 8 个文件。

## 6. 人工自检

- **TypeScript 接口**：v4 数值尺寸即像素（d.ts 明示）；`Layout`/`LayoutStorage`/`ThemeVars` 类型均从库与既有模块导入；`onOpenCommandPalette` 为必填 prop，两个测试 helper 已同步；store 新字段进 `FilesTopbarControlsSnapshot`，`setControls(Partial)` 兼容。
- **可访问性**：Separator 具 `role=separator`+键盘可调+本地化命名；移动入口 `aria-expanded`；沉浸按钮动态 `aria-pressed`+可见/无障碍名称；空态图标 `aria-hidden`；抽屉 a11y 全由 Radix 原语承担。
- **localStorage/SSR**：持久化只经 `useDefaultLayout` + 守卫 storage（`typeof window` + try/catch），render 阶段不直接读写；`useMobileViewport` 初始 false，无 hydration 分支闪烁。
- **深色 token 继承**：映射键全部 `hsl(var(--token))`，`.dark`/`dark-luxury` 覆盖 token 即继承；未映射的彩色键在深色下仍可读（浅蓝选中底配近黑 active 文字）。
- **移动 375px**：`max-width: 767px` 命中，单栏视口无挤压；抽屉 `w-80 max-w-[85vw]`（375px 时约 300px）；topbar 仅移动入口可见。
- **Esc 优先级**：捕获阶段 + `stopImmediatePropagation`，不依赖监听注册顺序；浮层开→只关浮层，浮层关→Provider 退出沉浸；非沉浸不注册该监听。
- **Profile 共享变量回归**：`FILE_BROWSER_THEME_VARS` 零改动，有测试断言其原值；ProfileCardReader 不在本批依赖链上被触碰。
- **已知取舍（如实披露）**：`useDefaultLayout` 恢复的布局经 `useSyncExternalStore` 在挂载后校准，极端情况下首帧为 260px 默认再校正为存档宽度（库文档明示的轻微 layout shift，非 hydration 错误）；恢复的是 flexGrow 比例而非绝对像素，跨窗口宽度变化时宽度按比例近似还原。

## 7. 修正记录（Codex 验证后）

- **Next App Router page export 约束**：初版为测试从 `page.tsx` 导出 5 个普通常量（`FILES_SIDEBAR_MIN_PX/MAX_PX/DEFAULT_PX`、`FILES_PAGE_LAYOUT_GROUP_ID`、`FILES_PAGE_THEME_VARS`），`npm run typecheck` 在 `.next/types/.../files/page.ts` 报 TS2344（App Router page 只允许 default 与 route segment exports）。
- 修正：上述常量全部改为模块私有（去 `export`），行为、数值、主题映射与布局存储机制不变；`file-browser-uiux.test.tsx` 改为不再 import 页面常量——侧栏约束改以捕获到的真实 Panel props 对字面值 200/420/260 断言，group id 与 `useDefaultLayout` 存储键以契约字面值 `cs:files:page-layout:v1` / `react-resizable-panels:cs:files:page-layout:v1` 断言，主题映射一律经页面根元素 `style` 可观测验证，未退化为 class 快照。
- Codex 已验证（修正前）：目标三个测试文件 35/35 通过、目标 ESLint 通过；本次修正后未再运行任何验证（禁令），等复验。
