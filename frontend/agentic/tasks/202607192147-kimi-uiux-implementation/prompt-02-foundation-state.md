# F-STATE 实施 packet（Kimi K3）

你是受 Codex 监督的前端实施者。本 session 只建立「状态诚实/危险操作」共享底座，不迁移任何页面消费者。

## 1. 强制环境护栏

- 唯一工作目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-foundation-state`
- 唯一允许分支：`feat/202607192147-kimi-uiux-foundation-state`
- 基线必须包含 task-id `202607192147-kimi-uiux-implementation`。
- 开始时只可用 `pwd`、`git branch --show-current`、`git status --short`、`git rev-parse HEAD` 做只读护栏。路径/分支不符立即停止，不写任何文件。
- 禁止任何 Git 写操作（add/commit/switch/rebase/merge/push 等）。
- 禁止运行 lint、typecheck、Vitest、Playwright、ST、build、Docker、dev server，禁止网络访问和子 agent。Codex 会串行验证。

## 2. 只读输入白名单

只可读下列文件，不可读完整评审文档、其他 task 目录或其他 worktree：

- `package.json`、`tsconfig.json`、`vitest.config.ts`
- `src/components/tack/Pill.tsx`
- `src/components/viz/Donut.tsx`、`src/components/viz/theme.ts`
- `src/components/ui/dialog.tsx`、`src/components/ui/button.tsx`
- `src/lib/utils.ts`
- `src/__tests__/components/paradigm-detail-edit-confirmation.test.tsx`
- `src/__tests__/tasks/services-i18n.test.tsx`

## 3. 唯一写入白名单

除下列文件外不得写任何东西：

- `src/components/hf/ErrorState.tsx`（新建）
- `src/components/hf/ConfirmDialog.tsx`（新建）
- `src/lib/use-reduced-motion.ts`（新建）
- `src/components/tack/Pill.tsx`
- `src/components/viz/Donut.tsx`
- `src/__tests__/hf/error-state.test.tsx`（新建）
- `src/__tests__/hf/confirm-dialog.test.tsx`（新建）
- `src/__tests__/lib/use-reduced-motion.test.tsx`（新建）
- `src/__tests__/tack/pill.test.tsx`（新建）
- `src/__tests__/viz/donut.test.tsx`（新建）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-state.md`（新建）

## 4. 必须实施的 canonical 契约

### ErrorState

- 建立单一 canonical 组件，核心 props 为 `title`、`description?`、`error?`、`onRetry?`、`variant?: 'page' | 'inline'`；可增加只为可访问性/国际化所需的小型可选 prop，不可扩成页面容器。
- 错误面必须 `role="alert"`；有 `onRetry` 才显示可键盘达的重试 Button。
- `page` 是独立卡片/容器态，`inline` 是紧凑嵌入态；都只用现有 shadcn token，不引入新灰阶/暗色全屏设计。
- `error` 只显示可安全归一化的 `Error.message` 或 string，不渲染 stack/任意对象。

### ConfirmDialog

- 基于现有 `src/components/ui/dialog.tsx`，不手写 overlay/focus trap/ESC。
- 核心 props：`open`、`title`、`description?`、`confirmLabel`、`danger?`、`onConfirm`、`onCancel`、`pending?`；可加 `cancelLabel?`。
- 确认键用 `ui/Button`；`danger` 使用 destructive variant；`pending` 时显示 loading、禁止重复确认，且不能经 overlay/ESC 意外取消正在提交的操作。
- 关闭/ESC/overlay/取消键都收敛到 `onCancel`（pending 保护除外），确认只调一次 `onConfirm`。

### useReducedMotion

- 围绕 `window.matchMedia('(prefers-reduced-motion: reduce)')` 提供 SSR-safe hook，首次客户端结果和 media query 变更都正确。
- 兼容标准 `addEventListener/removeEventListener` 与旧式 `addListener/removeListener`；清理 listener，不在渲染期写 state。

### Pill / Donut

- `Pill` 的选中态必须有 `aria-pressed={active}`；纯色 dot 不作为唯一语义，装饰点对读屏隐藏。
- `Donut` 的 `svg role="img"` 可访问名不能再只是 `centerLabel`；必须包含总量和每个分布项的 label/value/百分比。保留现有视觉、图例、折线逻辑和 `formatNumber`。
- Donut 的多消费者语义不得倒退；`centerLabel` 缺失时仍必须有完整可访问名。

## 5. 测试与完成标准

- 写 Vitest + Testing Library 定向测试：ErrorState 两 variant/错误归一/重试；ConfirmDialog 确认/取消/danger/pending/关闭契约；hook 的 SSR-safe、media 变更与 cleanup；Pill `aria-pressed`；Donut 完整 aria-label。
- 不改任何页面消费者，不改 messages、globals.css、package 或 lockfile。
- 完成后只用 `git status --short` 和 `git diff -- <上述白名单>` 自查 scope，不运行测试。
- 写 `reports/foundation-state.md`：华文简述实施契约、文件、未运行的验证、风险/需 Codex 特别 review 之处。
- 最终回复只报：完成状态、写入文件、报告路径、是否有越界/阻塞。
