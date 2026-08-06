# F-CHROME 实施 packet（Kimi K3）

你是受 Codex 监督的前端实施者。本 session 只建立多 lane 共用的 UI chrome canonical 组件和三个 CSS token，不迁移任何页面消费者。

## 1. 强制环境护栏

- 唯一工作目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-foundation-chrome`
- 唯一允许分支：`feat/202607192147-kimi-uiux-foundation-chrome`
- 开始时只用 `pwd`、`git branch --show-current`、`git status --short`、`git rev-parse HEAD` 做只读护栏；不符立即停止。
- 禁止任何 Git 写操作；禁止 lint/typecheck/Vitest/Playwright/ST/build/Docker/dev server/网络/子 agent。

## 2. 只读输入白名单

- `package.json`、`tsconfig.json`、`vitest.config.ts`、`tailwind.config.js`
- `src/app/globals.css`
- `src/components/ui/dialog.tsx`、`button.tsx`、`input.tsx`
- `src/components/hf/FilterRail.tsx`、`PageHeader.tsx`、`EmptyState.tsx`
- `src/lib/utils.ts`
- `src/__tests__/components/top-navbar.test.tsx`
- `src/__tests__/components/paradigm-detail-edit-confirmation.test.tsx`

不可读完整评审文档、其他 task 目录、页面消费者或其他 worktree。

## 3. 唯一写入白名单

- `src/components/hf/ResponsivePaneDrawer.tsx`（新建）
- `src/components/hf/PaneRailChrome.tsx`（新建）
- `src/components/hf/SearchInput.tsx`（新建）
- `src/components/hf/SelectionActionBar.tsx`（新建）
- `src/components/hf/CodeBlock.tsx`（新建）
- `src/app/globals.css`（仅 token）
- `src/__tests__/hf/responsive-pane-drawer.test.tsx`（新建）
- `src/__tests__/hf/pane-rail-chrome.test.tsx`（新建）
- `src/__tests__/hf/search-input.test.tsx`（新建）
- `src/__tests__/hf/selection-action-bar.test.tsx`（新建）
- `src/__tests__/hf/code-block.test.tsx`（新建）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-chrome.md`（新建）

## 4. canonical 契约

### ResponsivePaneDrawer

- 必须复用现有 Radix `ui/dialog`，overlay、ESC、focus trap、focus return 不得手写。
- 受控 props 至少包含 `open`、`onOpenChange`、`title`、`description?`、`side?: 'left' | 'right' | 'bottom'`、`children`、`className?`；如需可加小型可选 prop，但不得绑定 Studio/Files 业务。
- 左/右为定宽全高抽屉，bottom 为移动端宽屏底抽；有可见 focus ring、合理 max-size 与 overflow，保持亮色基调。

### PaneRailChrome

- 单一 canonical 折叠轨，核心 props：`side: 'left' | 'right'`、`title`、`expanded`、`onToggle`、`aria-controls`，可加 `children?`、`className?`、标签/图标可选位。
- toggle 必须有 `aria-expanded`、`aria-controls` 和明确 accessible name；不把 `title` 当唯一可访问名。
- 只负责 chrome/切换契约，不管消费者宽度持久化和业务状态。

### SearchInput

- 核心 props：`value`、`onChange`、`placeholder?`、`aria-label`；复用 `ui/Input`，带装饰搜索图标。
- 可选 clear 行为需有独立 accessible name，空值时不显示；支持 ref、disabled、className，不强绑 debounce。
- 只用 shadcn token/focus-visible 契约，不新增第三套搜索框视觉。

### SelectionActionBar

- 核心 props：`count`、`primaryAction`、`onClear`；可加 `label?`、`clearLabel?`、`className?`。`primaryAction` 必须能容纳消费者的 Button/Link，不把领域动作写死。
- 容器 `role="region"` 且有 accessible name；可见显示选中数，清除操作可键盘达，在 375px 不溢出。
- 这一底座不做 fixed/sticky 定位决策，由页面消费者决定。

### CodeBlock

- 核心 props：`content: string`、`language?`、`maxHeight?`、`ariaLabel`；可加 `className?`。
- 语义为 `<pre><code>`，可键盘滚动，长行不撑破容器，使用 `var(--code-bg)` / `var(--code-fg)`；不引入 syntax-highlight 依赖。
- language 标签为辅助信息，`ariaLabel` 是必填可访问名。保持亮页内局部暗色代码面，不改全页基调。

### globals.css

- 只在 `:root` 增加 `--code-bg: #1e1e2e`、可读的 `--code-fg`、`--topbar-h: 4rem`（对应既有 `TopNavbar h-16`）。
- 如 dark 主题确有必要，只可覆盖 `--code-*`，不改既有图谱/全站 token。
- 不增加/删除 `.btn`、`.cs-select`、`.form-input` 等兼容类，不做消费者迁移。

## 5. 测试与完成标准

- 每个 canonical 组件有定向 Vitest/Testing Library 契约测试；Drawer 覆盖受控开关/标题/方向/ESC 取消契约，Rail 覆盖 aria，Search 覆盖 change/clear/ref，ActionBar 覆盖 region/count/clear，CodeBlock 覆盖语义/token/maxHeight。
- 不改 messages、页面、package/lockfile，不建立 AuthCard（属 Content lane）。
- 完成后只用只读 `git status --short` 和限定路径 `git diff` 自查，不运行门禁。
- 写 `reports/foundation-chrome.md`：华文说明 API、文件、未运行验证、消费者迁移时注意点。
- 最终只报完成状态、写入文件、报告路径、越界/阻塞。
