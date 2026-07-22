# T7-H — P09 文件浏览器：可调侧栏、移动抽屉与发现性

你是 Kimi K3，本次独立负责一个**已冻结范围**的前端实现批次。当前 worktree 与正式整合分支同基线 `c33e06cc179271efed352c9910e2eb337d85fbca`；永远不得触碰 `main`。

## 任务与完成边界

只实施 P09 `/codesets/[id]/files` 的 #2、#3、#4、#7、#8；不要开始 T7-I 或任何下一批。

本批验收目标：

1. **桌面（`md` 及以上）**：文件侧栏能以鼠标/键盘可发现的 resize handle 在 **200px—420px** 间调整，初值约 260px；刷新页面后尺寸仍保留。使用仓库已经安装的 `react-resizable-panels@^4.11.1`，实际 v4 API 是 `Group`、`Panel`、`Separator`，Panel 支持像素单位的 `minSize`/`maxSize`/`defaultSize`。
2. **移动（`<md`）**：不显示挤压代码区的桌面侧栏；在 `FilesTopbarControls` 中提供只在移动显示的明确入口，打开已有 `ResponsivePaneDrawer` 的 left drawer，内含同一侧栏内容。复用该原语提供的遮罩、ESC、focus trap 与 focus return，绝不自写 overlay 或 Dialog。移动抽屉状态必须与桌面 `sidebarVisible` 分离：默认关闭，不影响 Ctrl/Cmd+B 的既有桌面语义。
3. **沉浸模式**：退出动作固定在 `FilesTopbarControls`，按钮要有正确的动态 `aria-pressed`、本地化可见/无障碍名称；删除文件页内会与 TabBar 重叠的浮动退出按钮。文件页在沉浸模式时，`Escape` 先让已打开的命令面板/Quick Open 自己关闭；二者都未打开才退出沉浸模式。
4. **主题**：仅在文件浏览器页根建立 `--fb-*` 到现有 shadcn token 的映射（例如 `hsl(var(--background))`、`hsl(var(--muted))`、`hsl(var(--border))`、`hsl(var(--foreground))`、`hsl(var(--primary))`）。不可改动共享 `src/components/file-browser/constants.ts` 的 `FILE_BROWSER_THEME_VARS`，因为 Profile 阅读器也使用它；文件页的映射必须可在暗主题继承，并保持当前亮色基础设计语言。
5. **空态**：未选文件的图标必须 `aria-hidden="true"`；保留快捷键教学，并提供可点击的「打开命令面板」入口，让鼠标用户也能到达，调用已有 `setCommandPaletteOpen(true)`，而不是伪装一个无效按钮。
6. 不改变文件树语义/roving tabindex、标签现场恢复、加载/错误骨架、API/query/router 的现有契约（这些是 T7-I 或已完成批次的所有权）。不改变 Profile 阅读器视觉与行为。

## 先读、后改

先完整阅读下列源码，再进行实现；以它们的真实接口为准：

- `src/app/(dashboard)/codesets/[id]/files/page.tsx`
- `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserSidebar.tsx`
- `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserViewport.tsx`
- `src/components/codeset-workspace/FilesTopbarControls.tsx`
- `src/stores/useFilesTopbarControlsStore.ts`
- `src/app/(dashboard)/codesets/[id]/files/_components/use-file-browser-page.ts`（只读，**不得修改**）
- `src/components/hf/ResponsivePaneDrawer.tsx`（只读，必须消费）
- `src/components/file-browser/constants.ts`（只读，**不得修改**）
- `src/app/globals.css`（只读，确认 token 表达式）
- `node_modules/react-resizable-panels/dist/react-resizable-panels.d.ts`（只读，确认 v4 API）
- `src/__tests__/file-browser-loading-error.test.tsx`
- `src/__tests__/hf/responsive-pane-drawer.test.tsx`

## 严格写入白名单

只可以改动或新建以下文件；没有列出的任何文件都是禁止写入区：

- `src/app/(dashboard)/codesets/[id]/files/page.tsx`
- `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserSidebar.tsx`
- `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserViewport.tsx`
- `src/components/codeset-workspace/FilesTopbarControls.tsx`
- `src/stores/useFilesTopbarControlsStore.ts`（只允许增加一个窄的移动侧栏开关桥接；不得改变既有字段语义）
- `src/__tests__/file-browser-loading-error.test.tsx`
- `src/__tests__/codesets/file-browser-uiux.test.tsx`（可新建）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7h-file-browser.md`（可新建，中文报告）

实现约束：

- `FileBrowserSidebar` 必须能作为 desktop Panel 与 mobile Drawer 的同一内容使用；不要复制树/搜索/大纲的业务逻辑。
- desktop 使用 `Group`/`Panel`/`Separator`；handle 必须有可及的 `aria-label`/`title` 与足够命中区。通过 v4 的 `useDefaultLayout` 或同等受保护的本地存储机制持久化；不要在 render 阶段直接读写 `localStorage`，不可引入 hydration 闪烁或 SSR 访问 `window`。
- 移动桥接若需要 Zustand，只增加 `mobileSidebarOpen` 与对应 setter，并让 topbar 和页面受控消费；路由离开时原有 `reset()` 必须也令它复位。不要修改 `use-file-browser-page.ts`。
- 避免 `matchMedia` 的全局 mock、私有 Next 导入、全局事件覆盖、手写遮罩以及 JSX 中硬编码未本地化的新用户可见文本。此组件既有 `locale === 'zh' ? ... : ...` 的本地化模式，可在同一模式下补齐中英文。
- `Escape` listener 必须在 effect 中注册、在 cleanup 中移除，并在 command palette/quick open 打开时不退出沉浸模式。
- 所有新增动画都需 `motion-reduce` 安全；本批不新增不必要的动效。
- 不修改 `messages/*.json`，除非你证明不修改就无法保持现有本地化模式；若确需改，立即停止并在最终总结说明阻塞原因，等待 Codex 明确授权（本轮不授予该写权限）。

## 测试要求（只写，不运行）

为本批关键可观测行为加或扩展 Vitest/RTL 测试；不要只做 class-string 快照。至少覆盖：

1. desktop 容器使用实际 v4 `Group`/`Panel`/`Separator`，侧栏约束为 200px—420px，且持久化键/回调真实接入；
2. 移动 topbar 入口能打开左侧 `ResponsivePaneDrawer`，关闭回调会复位桥接状态；
3. 沉浸按钮的 `aria-pressed` 状态；页面 Escape 在 palette/quick open 打开时不退出、两者关闭时退出；
4. 空态图标 `aria-hidden` 与「打开命令面板」按钮真实调用现有 setter；
5. 页面局部主题映射含 shadcn token，不修改全局 `FILE_BROWSER_THEME_VARS`。

可以为测试做必要、最小的模块 mock；维持现有测试风格与清理纪律。

## 禁止项

- 不运行 `npm`、`npx`、`node`、`vitest`、build、dev server、Playwright、Docker 或任何服务；不触碰端口（尤其 `:3000`）。
- 不运行任何 Git 写操作（commit/rebase/merge/push/checkout/reset/stash）；不改分支、不修改 remote。也不要运行 Git 读取命令，最终由 Codex 审计状态。
- 不调用子 agent，不访问网络，不部署，不修改后端，不处理凭证。
- 不修改 `main`，不越过上述写白名单，不进行下一批。

## 报告与自检

完成后只写入报告白名单，使用华文（新加坡中文），并包含：

1. 已读的关键源码与实际接口证据；
2. 每个 P09 #2/#3/#4/#7/#8 的实现位置与可验证行为；
3. 每个改动文件及原因；
4. 写入的测试及断言重点（说明你**没有运行**它们）；
5. 明确列出未触碰的 T7-I / 已完成项与禁止项遵守情况；
6. 简短人工自检：TypeScript 接口、可访问性、localStorage/SSR、深色 token 继承、移动 375px、ESC 优先级、Profile 共享变量回归。

结束时在回复中只给出：完成摘要、改动文件清单、未运行的验证清单、以及「请 Codex 审计」；不要继续主动扩范围。
