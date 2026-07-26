# foundation-state 实施报告（F-STATE / Kimi K3）

> 本轮为 **Codex 运行证据驱动的机械纠偏**（ConfirmDialog aria-describedby、overlay 测试时序、Pill 断言、Donut 去硬编码英文），依据 Codex 对本机 `@radix-ui/react-dialog@1.1.15` 源码的事实确认执行；纠偏后已由 Codex 定向复验通过。

## 环境护栏

- 工作目录、分支 `feat/202607192147-kimi-uiux-foundation-state`、工作树 clean 均已核验；基线含 task 目录 `agentic/tasks/202607192147-kimi-uiux-implementation`（reports/README.md 存在）。
- 全程无任何 Git 写操作；未运行 lint/typecheck/Vitest/Playwright/build/dev server；无网络访问、无子 agent。

## 实施的 canonical 契约

### ErrorState — `src/components/hf/ErrorState.tsx`（新建）
- 单一 canonical 错误态组件。props：`title`、`description?`、`error?: unknown`、`onRetry?`、`variant?: 'page' | 'inline'`（默认 page）、`retryLabel?`（默认 "Retry"，契约允许的小型 i18n prop）。
- 错误面固定 `role="alert"`；仅当传入 `onRetry` 时渲染重试按钮，按钮为 ui/Button（原生 `<button>`，可键盘聚焦/激活），`type="button"`。
- `error` 归一化：string 原样渲染、`Error` 只取 `.message`，其余类型一律忽略；不渲染 stack/任意对象。
- `page` = 独立卡片态（border/bg-background/shadow-sm），`inline` = 紧凑嵌入态（text-sm/px-3 py-2）；只用现有 shadcn token，无新灰阶、无暗色全屏。组件非页面容器。

### ConfirmDialog — `src/components/hf/ConfirmDialog.tsx`（新建）
- 完全基于 `src/components/ui/dialog.tsx`（Radix）：未手写 overlay/focus trap/ESC。
- props：`open`、`title`、`description?`、`confirmLabel`、`cancelLabel?`（默认 "Cancel"）、`danger?`、`pending?`、`onConfirm`、`onCancel`。
- 确认键为 ui/Button，`danger` → `destructive` variant；每次点击只调一次 `onConfirm`。
- 关闭路径收敛：ESC / overlay 外部点击 / 右上角 X / 取消键 → 全部落到 `onCancel`（X 经 Radix Close → `onOpenChange(false)` 守卫）。
- `pending` 保护：确认键 `isLoading`（spinner + disabled，禁止重复确认）、取消键 disabled、隐藏右上角 X、`onEscapeKeyDown`/`onPointerDownOutside` preventDefault + `handleOpenChange` 守卫双保险，在途操作不会被意外取消。
- `aria-describedby` 纠偏（Codex 证据驱动）：无 `description` 时向 `DialogContent` 条件展开 `{ 'aria-describedby': undefined }` 抑制 Radix 警告；有 `description` 时不传该 prop，保留 Radix 对 `DialogDescription` 的自动关联（本机 Radix 的 `contentProps` 后置覆盖与 warning 判断已由 Codex 源码确认）。

### useReducedMotion — `src/lib/use-reduced-motion.ts`（新建）
- `useSyncExternalStore` 实现：SSR 走 `getServerSnapshot`（false，不触碰 window）；客户端首次渲染即取 `matchMedia('(prefers-reduced-motion: reduce)').matches`；media 变更经 subscription 同步更新。
- 标准 `addEventListener/removeEventListener` 优先，旧式 `addListener/removeListener` 兜底；unmount 清理 listener；无渲染期 setState。

### Pill — `src/components/tack/Pill.tsx`（修改）
- 按钮新增 `aria-pressed={active}`（true/false 均显式暴露）；装饰 dot span 新增 `aria-hidden="true"`。
- 视觉类名（tag/tag-active/tag-white）、count、onClick 行为均未动。

### Donut — `src/components/viz/Donut.tsx`（修改）
- `svg role="img"` 的 `aria-label` 为自包含文案：有 `centerLabel` 时 `` `${centerLabel}: ${formatNumber(total)} — ${label}: ${value} (${pct}%)…` ``；包含总量与每项 label/value/百分比（百分比沿用图例同款 `Math.round` 口径）。
- 纠偏（Codex 证据驱动）：删除 aria-label 中硬编码英文兜底词 `Total`；`centerLabel` 缺失时以 `` `${formatNumber(total)} — …` `` 开头，仍有完整可访问名，不退化。
- 视觉（尺寸/12px stroke/2px 白缝/中心合计文本）、图例、折线 dasharray/offset 逻辑、`formatNumber`、空态（total<=0 → 「—」）均未动；每段 `<title>` 保留。

## 写入文件清单

新建：
- `src/components/hf/ErrorState.tsx`
- `src/components/hf/ConfirmDialog.tsx`
- `src/lib/use-reduced-motion.ts`
- `src/__tests__/hf/error-state.test.tsx`
- `src/__tests__/hf/confirm-dialog.test.tsx`
- `src/__tests__/lib/use-reduced-motion.test.tsx`
- `src/__tests__/tack/pill.test.tsx`
- `src/__tests__/viz/donut.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-state.md`

修改：`src/components/tack/Pill.tsx`、`src/components/viz/Donut.tsx`（均仅契约要求的增量改动）。

未触碰：任何页面消费者、messages/*、globals.css、package.json、lockfile。

## 测试覆盖

- ErrorState：page/inline 两 variant、`role="alert"`、重试按钮存在性与点击、无 onRetry 无按钮、error 归一化（Error.message/string/对象忽略/stack 不渲染）。
- ConfirmDialog：确认一次调用、danger→destructive、取消/ESC/右上角 X/overlay 全收敛 onCancel、open=false 不渲染、pending 下确认键 disabled + 隐藏 X + ESC/overlay 不取消；overlay 与 pending 用例为 async，先在 `act` 内等待一次 `setTimeout(0)`（Radix 的 document `pointerdown` listener 延时注册）再 `fireEvent.pointerDown(document.body)`，分别断言 `onCancel` 恰好 1 次/0 次；新增无 description 时 dialog 无 `aria-describedby`、有 description 时该属性指向真实 DOM 元素两例，不屏蔽 warning。
- useReducedMotion：SSR 回退（jsdom 无 matchMedia 下 renderToString 不抛错）、首次客户端结果、变更响应（act 内触发）、标准/旧式两种 API 的订阅与卸载清理。
- Pill：`aria-pressed` true/false、dot `aria-hidden`、计数与点击回归；计数用例取唯一 button 并断言 `textContent === '待处理12'`，不依赖带浏览器推测空格的 accessible name。
- Donut：有/无 centerLabel 两种完整 aria-label（总量 + 每项 label/value/百分比；无 label 时以 `<total> — …` 开头且不含 `Total`）、图例与空态回归。

## Codex 定向验证

- 首轮定向 Vitest：5 files / 22 tests，20 过、2 败；失败点为 Pill 测试错误预期及 Radix overlay listener 尚未注册即发事件，并出现无 description warning。
- 纠偏后复跑同一测试集合：5 files / 24 tests 全绿，stderr 无 Radix description warning。
- 纠偏后 `npm run typecheck` 全绿；10 个生产/测试目标文件定向 ESLint 全绿。
- 全量 `npm run test` 与 `npm run gate` 留到三个基础 lane 合并后的集成分支统一执行，避免重复 CPU 重门禁。

## 风险 / 需 Codex 特别 review

1. ~~overlay 外部点击测试时序~~（已纠偏）：Codex 运行证据确认 Radix 的 document `pointerdown` listener 在 `setTimeout(0)` 后才注册；overlay 与 pending 用例已改为 async 并在 `act` 内等待一次 `setTimeout(0)` 后再派发，断言 `onCancel` 恰好 1 次/0 次。
2. ~~Donut 无 centerLabel 时兜底词 'Total' 为英文硬编码~~（已纠偏）：硬编码英文已删除；无 `centerLabel` 时 aria-label 以 `<total> — …` 开头，多语言消费者可传 `centerLabel` 本地化。
3. **retryLabel/cancelLabel 默认英文**（"Retry"/"Cancel"）：契约允许的小型 i18n prop，页面接入时按语言传入。
4. **ConfirmDialog pending 期间取消键 disabled**：契约「pending 保护除外」的实现方式；若产品期望 pending 中仍允许主动取消，需改契约。
5. **ErrorState 的视觉规格为最小 token 组合**（border/bg-background/text-muted-foreground/text-destructive），inline 间距取 px-3 py-2，如需对齐具体设计稿属视觉 review 范围。
