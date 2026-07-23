# T8-K 审计返修：摘要 disclosure 的交互嵌套根治

这是 Codex 基于你首轮源码的**确定性审计缺陷**，请只完成本返修后停止。不要重做其它功能，不要进入 T9。

## 已通过的部分（必须保留）

- 目标 Vitest 3 files / 19 tests 已通过，TypeScript typecheck 已通过。
- `linksRegionId`/Retry、三类真实实例 href、摘要净化、六语 key、懒加载 query、空态和现有速览/圈选测试均须保留。

## 根因（不是风格建议）

`ParadigmShelfCardContent` 当前将一个 `span role="button" tabIndex={0}` 放在 `ParadigmShelfCard` 的整卡原生 `<button>` 与 `ParadigmSpaceCard` 的卡头原生 `<button>` 之内。即便不是嵌套 `<button>`，它仍是可聚焦的 ARIA interactive descendant：会形成交互元素嵌套，无法通过严格无障碍审计，不能交付。

## 必须达成的结构性结果

1. 摘要 disclosure 必须是原生 `<button type="button">`（不可用 `span/div role="button"` 或其它 ARIA 伪按钮）。
2. disclosure 在 DOM 中必须是卡片速览/圈选 action 原生 button 的**同级元素**，不可是其后代；也不可引入任意其它可聚焦/interactive descendant。
3. 保持既有功能零损失：
   - 非圈选模式：卡片原先可点击区域仍打开同一 `openParadigm`；
   - 圈选模式：卡片原先可点击区域仍调用同一 `onSelect`；
   - 点击/键盘触发 disclosure 仅展开或收起摘要，不打开速览、不圈选；
   - `aria-expanded` / `aria-controls` / 全文 DOM / clamp 语义保持；
   - Space 卡已有“关联实例”展开 button 仍是独立 sibling，懒加载与 Retry 不退化。
4. 选择符合以上语义的根本布局重构（例如把可点击卡片 action 改成与可交互摘要同级的覆盖层，或拆分视觉内容与 action 区）。禁止以 `stopPropagation`、pointer-event hack、取消焦点或降低键盘可达性作 workaround。
5. 不新增或修改任何移动端规则、断点、触摸/窄屏行为。

## 写入范围（仅这些）

- `src/components/paradigms/ParadigmShelfCard.tsx`
- `src/components/paradigms/ParadigmSpaceCard.tsx`
- `src/__tests__/components/paradigm-space-card.test.tsx`
- `src/__tests__/components/paradigm-shelf-card-uiux.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t8k-paradigm-cards-implementation.md`

不改 messages、linked-assets、任何路由/页面/API/共享原语/全局 CSS/配置/commands。请在报告附上本次返修事实和被修复的根因。

## 必补的测试证据（只写不运行命令）

在两个消费者测试中，证明：

- disclosure 是原生 button；
- disclosure 的 parent chain 中不存在 card 速览/圈选 action button；
- 默认与 picker 两个模式的卡片 action 仍可触发；
- disclosure click 与 Enter/Space 都不会触发 card action；
- 原本的 summary/links 测试不降级。

不运行 Git/npm/Vitest/lint/typecheck/build/Docker/服务/端口/浏览器/网络，不使用 subagent。完成后停止并说明未运行命令。
