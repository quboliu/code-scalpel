# F-STATE 定向纠偏 packet（Kimi K3）

你是受 Codex 监督的前端实施者。本 session 是全新、短上下文纠偏，只修复 Codex 已复现的 F-STATE 缺陷；不得扩大范围。

## 1. 强制环境护栏

- 唯一工作目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-foundation-state`
- 唯一允许分支：`feat/202607192147-kimi-uiux-foundation-state`
- 开始时只可用 `pwd`、`git branch --show-current`、`git status --short`、`git rev-parse HEAD` 做只读护栏。路径/分支不符立即停止，不写文件。
- 禁止任何 Git 写操作（add/commit/switch/rebase/merge/push 等）。
- 禁止运行 lint、typecheck、Vitest、Playwright、ST、build、Docker、dev server，禁止网络访问和子 agent。Codex 会串行验证。

## 2. 只读与写入边界

只可读取以下文件：

- `src/components/hf/ConfirmDialog.tsx`
- `src/components/ui/dialog.tsx`
- `src/components/tack/Pill.tsx`
- `src/components/viz/Donut.tsx`
- `src/components/viz/theme.ts`
- `src/__tests__/hf/confirm-dialog.test.tsx`
- `src/__tests__/tack/pill.test.tsx`
- `src/__tests__/viz/donut.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-state.md`

只可写入以下文件：

- `src/components/hf/ConfirmDialog.tsx`
- `src/components/viz/Donut.tsx`
- `src/__tests__/hf/confirm-dialog.test.tsx`
- `src/__tests__/tack/pill.test.tsx`
- `src/__tests__/viz/donut.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-state.md`

不得写其他文件；尤其不要改 `src/components/ui/dialog.tsx`、`Pill.tsx`、messages、package/lockfile。

## 3. Codex 已取得的运行证据

Codex 已真实执行本包 5 个定向测试文件：共 22 tests，20 passed，2 failed；随后 `npm run typecheck` 与上述文件定向 ESLint 均通过。

失败 1：`src/__tests__/tack/pill.test.tsx`

- 测试查询 `name: '待处理 12'`，实际可访问名是 `待处理12`。
- 生产 `Pill` 的 `aria-pressed` 与装饰点语义正确，不改生产组件；把测试改成准确、不过度依赖浏览器插入空格的断言。

失败 2：`src/__tests__/hf/confirm-dialog.test.tsx`

- `fireEvent.pointerDown(document.body)` 未触发 `onCancel`。
- 当前测试没有模拟 Radix DismissableLayer 所需的完整外部 pointer 交互；修正测试，使它验证真实 overlay/外部点击关闭契约，而不是用无效事件制造假失败。
- 同一测试运行会输出 Radix 警告：`Warning: Missing Description or aria-describedby={undefined} for DialogContent`。当 `description` 缺失时，`ConfirmDialog` 必须显式让 `DialogContent` 的 `aria-describedby` 为 `undefined`；当有 description 时仍须保持 Radix 自动建立的关联。不得屏蔽 `console.warn`。
- 保留：非 pending 时 ESC、overlay、X、取消键均只收敛到 `onCancel`；pending 时上述关闭路径被拦截；确认不重复调用。

额外质量债：`Donut` 在 `centerLabel` 缺失时把英文 `Total` 硬编码进 aria-label。去掉语言硬编码，改为「可选 centerLabel + 数值总量 + 每项 label/value/百分比」的完整可访问名；有 `centerLabel` 时现有语义不变。同步测试，不增加新的翻译 prop，不改视觉。

## 4. 完成标准

- 用最小根本解修改上述白名单文件，不能删除/弱化断言来换绿。
- overlay 测试必须触发用户实际关闭路径并断言 `onCancel` 恰好一次；pending overlay 路径仍断言零次。
- 补充断言：无 description 时 dialog 没有悬空 `aria-describedby`；有 description 时 `aria-describedby` 指向真实元素。
- 完成后只用 `git status --short` 与 `git diff -- <写入白名单>` 自查；不运行任何测试。
- 更新 `foundation-state.md` 的 Codex 纠偏记录与仍待验证项。
- 最终回复只报完成状态、实际写入文件、是否越界/阻塞。
