# F-STATE 机械纠偏执行（Kimi K3）

不要复述、规划或推演依赖内部实现；立即编辑。Codex 已读取本机 `@radix-ui/react-dialog@1.1.15` 源码并给出事实，你只执行。

护栏：cwd 必须是 `/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-foundation-state`，branch 必须是 `feat/202607192147-kimi-uiux-foundation-state`。只先执行 `pwd`、`git branch --show-current`、`git status --short`、`git rev-parse HEAD`；不符即停。禁止 Git 写操作、测试、lint、typecheck、build、Docker、网络、子 agent。

只读/写以下 6 文件，禁止其他文件：

- `src/components/hf/ConfirmDialog.tsx`
- `src/components/viz/Donut.tsx`
- `src/__tests__/hf/confirm-dialog.test.tsx`
- `src/__tests__/tack/pill.test.tsx`
- `src/__tests__/viz/donut.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-state.md`

执行四项：

1. `ConfirmDialog`：description 缺失时才给 `DialogContent` 条件展开 `{ 'aria-describedby': undefined }`；有 description 时不要传该 prop，保留 Radix 自动关联。本机 Radix 的 `contentProps` 后置覆盖与 warning 判断已由 Codex确认，无须再推演。
2. Confirm 测试：Radix 的 document `pointerdown` listener 在 `setTimeout(0)` 后注册。overlay 与 pending-overlay 测试都改为 async，并在 `act` 内等待一次 `setTimeout(0)` 后再 `fireEvent.pointerDown(document.body)`；分别断言 `onCancel` 恰好 1 次/0 次。新增：无 description 时 dialog 无 `aria-describedby`；有 description 时该属性指向真实 DOM 元素。不得屏蔽 warning。
3. Pill 测试：不要查询带浏览器推测空格的名称；取得唯一 button，准确断言 `textContent === '待处理12'`，并保留 aria-pressed、click 断言。不要改 `Pill.tsx`。
4. Donut：删除 aria-label 中硬编码英文 `Total`。有 centerLabel 时仍为 `<label>: <total> — ...`；无 label 时以 `<total> — ...` 开头，继续包含每项 label/value/百分比。同步测试。视觉不变。

更新报告，注明这是 Codex 运行证据驱动纠偏、仍待 Codex 复验。完成后仅执行 `git status --short` 和限定这 6 文件的 `git diff` 自查。最终回复仅列写入文件与越界/阻塞；不要长篇解释。
