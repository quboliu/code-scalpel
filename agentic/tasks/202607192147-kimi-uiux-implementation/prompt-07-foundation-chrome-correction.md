# F-CHROME Codex 审计纠偏（续接原 Kimi session）

这是原 F-CHROME session 的定向纠偏。不要重新调研、不要长篇规划，按 Codex 的真实运行证据立即编辑。

护栏：cwd 必须是 `/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-foundation-chrome`，branch 必须是 `feat/202607192147-kimi-uiux-foundation-chrome`。只先执行 `pwd`、`git branch --show-current`、`git status --short`、`git rev-parse HEAD`；不符即停。禁止 Git 写操作、测试、lint、typecheck、build、Docker、网络、子 agent。

只可读写原 F-CHROME 的 5 个组件、5 个测试与 `reports/foundation-chrome.md`；不得改 `globals.css` 或其他文件。

Codex 已真实验证：5 test files / 34 tests 全绿，typecheck 全绿，定向 ESLint 全绿；以下是功能/设计审计缺陷，不得因现有测试绿而忽略。

## 必修 1：共享组件不得硬编码英语

- `PaneRailChrome.toggleLabel` 改为必填，不再内部拼 `Expand/Collapse`。
- `SearchInput.clearLabel` 改为必填，不再默认 `Clear search`。
- `SelectionActionBar` 的 `label`、`clearLabel` 改为必填；新增必填 `formatCount: (count: number) => ReactNode`，可见 live 文案渲染 `formatCount(count)`，删除 `selected` 硬编码。该组件已有 `onClear` 客户端回调，formatter 不会新增 server/client 边界。
- 同步所有测试调用；测试英文只作为调用方样例，不得回流为生产默认。补断言 formatter 收到真实 count。

## 必修 2：Drawer 动画不能继承居中 dialog 的位移

Codex 用本机 `tailwind-merge` 复算后确认：当前三种 side 最终 class 仍残留 `slide-*-left-1/2`、`slide-*-top-[48%]` 与 `zoom-*95`，会让边缘抽屉按居中 dialog 轨迹动画。

- 在每个 `SIDE_CLASSES` 项明确覆盖 open/closed 的 x/y slide 与 zoom：left 从左侧 full，right 从右侧 full，bottom 从底部 full；另一轴归零；zoom 归 100。
- 加 `motion-reduce` 的 open/closed `animate-none` 与零 duration，落实评审 reduced-motion 护栏。
- 测试三种 side 的最终 class：包含正确方向，且不再包含居中 dialog 的 `left-1/2`、`top-[48%]`、`zoom-*-95`；至少一条断言 reduced-motion 类存在。
- description 有/无测试补强：有 description 时 `aria-describedby` 指向真实元素；无 description 时属性不存在，不能悬空。

## 必修 3：CodeBlock 的 accessible name 必须落在可命名 role

- 评审原文契约是 `tabIndex={0} role="region" aria-label`。给 `<pre>` 增加 `role="region"`，保留 `<pre><code>` 语义与键盘滚动。
- 测试用 `getByRole('region', { name: '...' })` 证明可访问名有效，不只检查属性字符串。
- 有 language 角标时给代码内容保留顶部空间，避免角标覆盖首行；无 language 时不增加该空间，并补 class 契约测试。

更新报告，明确记录 Codex 的运行验证与本轮纠偏、待复验项；同时把原报告中“children 始终挂载”等陈述保持与实现一致。完成后只执行 `git status --short` 与限定上述文件的 `git diff`，不运行门禁。最终只列写入文件、越界/阻塞。
