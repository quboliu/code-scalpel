# Foundation Chrome 实施报告（F-CHROME / Kimi K3）

## 范围与护栏

- 分支 `feat/202607192147-kimi-uiux-foundation-chrome`，起始 HEAD `8c872ac43b780838c118d02ca77738d9af512d30`，开工时工作树干净。
- 本 lane 只交付多 lane 共用的 UI chrome canonical 组件 + 3 个 CSS token；未迁移任何页面消费者，未触碰 messages、package/lockfile，未建立 AuthCard（属 Content lane）。
- 全程只读白名单内文件；未执行 lint/typecheck/Vitest/Playwright/门禁/构建/dev server/网络/子 agent。
- 第二轮（Codex 裁决后的机械纠偏）同样只改 5 组件、5 测试与本报告，无 Git 写操作；随后已由 Codex 定向复验。

## 产出文件

| 文件 | 说明 |
| --- | --- |
| `src/components/hf/ResponsivePaneDrawer.tsx` | 新建，canonical 受控抽屉（第二轮：动画变量内联化 + reduced-motion） |
| `src/components/hf/PaneRailChrome.tsx` | 新建，canonical 折叠轨（第二轮：toggleLabel 必填化） |
| `src/components/hf/SearchInput.tsx` | 新建，canonical 搜索框（第二轮：clearLabel 必填化） |
| `src/components/hf/SelectionActionBar.tsx` | 新建，canonical 选中操作条（第二轮：label/clearLabel/formatCount 必填化） |
| `src/components/hf/CodeBlock.tsx` | 新建，canonical 代码块（第二轮：role="region" + pt-8） |
| `src/app/globals.css` | 仅 `:root` 追加 3 个 token（见下；第二轮未改） |
| `src/__tests__/hf/responsive-pane-drawer.test.tsx` | 新建，契约测试（第二轮同步改写） |
| `src/__tests__/hf/pane-rail-chrome.test.tsx` | 新建，契约测试（第二轮同步改写） |
| `src/__tests__/hf/search-input.test.tsx` | 新建，契约测试（第二轮同步改写） |
| `src/__tests__/hf/selection-action-bar.test.tsx` | 新建，契约测试（第二轮同步改写） |
| `src/__tests__/hf/code-block.test.tsx` | 新建，契约测试（第二轮同步改写） |
| `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-chrome.md` | 本报告 |

## 组件 API 与契约

### ResponsivePaneDrawer

- Props：`open`、`onOpenChange(open: boolean)`、`title: ReactNode`、`description?: ReactNode`、`side?: 'left' | 'right' | 'bottom'`（缺省 `right`）、`children`、`className?`。
- 完全复用 `ui/dialog`（Radix）：overlay、ESC、focus trap、focus return、右上角关闭按钮（accessible name "Close"）均为原实现，零手写。
- 定位/尺寸/圆角仍由 `SIDE_CLASSES` 经 `cn`/twMerge 覆盖居中弹层：left/right 为 `w-80 max-w-[85vw] h-full` 定宽全高侧抽；bottom 为全宽 `max-h-[85vh]` 底抽、顶部圆角；内容区 `min-h-0 flex-1 overflow-y-auto` 独立滚动；content 带 `focus-visible:ring-2 ring-inset` 可见焦点环；配色保持 `bg-background` 亮色基调。
- 【纠偏②】进出动画方向不再用相反方向 slide utility 与基类竞争：按 side 建立 `SIDE_ANIMATION_VARS` 常量表，对 `DialogContent.style` 内联写 tailwindcss-animate 的 6 个 CSS 变量——left：enter/exit x=`-100%`、y=`0`；right：x=`100%`、y=`0`；bottom：x=`0`、y=`100%`；三者 enter/exit scale 恒 `1`。inline specificity 确定覆盖基类 utility 设定的同名变量；`SIDE_CLASSES` 只管静态位置尺寸，未新增 slide/zoom utility。类型为 `React.CSSProperties & Record<'--tw-enter-translate-x' | ... , string>` 交叉，无 `any`。
- 【纠偏③】common class 追加 `motion-reduce:data-[state=open]:animate-none motion-reduce:data-[state=closed]:animate-none motion-reduce:duration-0`，reduced-motion 用户关闭进出动画与过渡时长。
- 无 `description` 时显式传 `aria-describedby={undefined}`（Radix 认可的「无描述」写法），避免 dev 警告；有 description 时 aria-describedby 指向真实 `DialogDescription` 元素。

### PaneRailChrome

- Props：`side: 'left' | 'right'`、`title: string`、`expanded`、`onToggle(expanded)`、`'aria-controls'`、`toggleLabel`（**必填**）、`toggleIcon?`、`children?`、`className?`。
- 【纠偏①】`toggleLabel` 改为必填，移除内部 `Expand <title>` / `Collapse <title>` 英文拼接；toggle 可访问名完全由消费者按 locale 提供，title 不单独当可访问名。
- toggle 必带 `aria-expanded`、`aria-controls`；组件把 `aria-controls` 赋给内部面板容器：children 始终挂载（保住消费者状态），折叠时 `hidden` 脱离 a11y 树与 tab 序。宽度持久化、业务状态归消费者。

### SearchInput

- Props：`value`、`onChange(value: string)`、`placeholder?`、`'aria-label'`、`onClear?`、`clearLabel`（**必填**）、`disabled?`、`className?`；`forwardRef<HTMLInputElement>` 直达底层 input。
- 【纠偏①】移除 `clearLabel = 'Clear search'` 英文默认，必填化，由消费者按 locale 提供。
- 复用 `ui/Input`（shadcn token / focus-visible 契约不变），左侧 lucide Search 图标为装饰（`aria-hidden`）；`type="search"` → 隐式 `searchbox` role，已用 `[&::-webkit-search-cancel-button]:appearance-none` 抑制浏览器原生清除钮，避免双清除。
- 清除按钮仅在非空且非 disabled 时出现，可访问名独立于输入框；`onClear` 缺省时回退 `onChange('')`。不内置 debounce。

### SelectionActionBar

- Props：`count`、`primaryAction: ReactNode`、`onClear`、`label`（**必填**）、`clearLabel`（**必填**）、`formatCount: (count: number) => ReactNode`（**必填**）、`className?`。
- 【纠偏①】移除 `label`/`clearLabel` 英文默认与 `{count} selected` 硬编码；live 区（`aria-live="polite"`）只渲染 `formatCount(count)`，保证 formatter 收到真实 count、计数文案完全归消费者 locale。
- 容器 `role="region"` + `aria-label`；清除用 `ui/Button ghost sm`，原生 button 可键盘达；`flex-wrap + min-w-0` 保证 375px 不溢出。
- 只做流内 chrome，不做 fixed/sticky 定位决策，定位由页面消费者决定。

### CodeBlock

- Props：`content: string`、`language?`、`maxHeight?: number | string`（number 按 px）、`ariaLabel`（必填）、`className?`。
- 语义 `<pre><code>`；`pre` 带 `tabIndex={0}` + `aria-label`，键盘可滚动；`max-w-full overflow-auto` 长行不撑破容器；配色 `bg-[var(--code-bg)] text-[var(--code-fg)]`；`language` 只渲染 `aria-hidden` 辅助角标与 `language-*` 类，无 syntax-highlight 依赖。
- 【纠偏④】`pre` 增加 `role="region"`，与 `aria-label` 组成命名地标（测试可按 `getByRole('region', { name })` 查询）；有 `language` 角标时 pre 加 `pt-8` 防角标覆盖首行，无 language 时不加。

## globals.css token

`:root` 仅追加：`--code-bg: #1e1e2e`、`--code-fg: #cdd6f4`（与既有 tiptap 代码面色值一致，亮/暗主题下都保持局部暗面，故 `.dark` 未覆盖）、`--topbar-h: 4rem`（对应既有 TopNavbar `h-16`）。未增删 `.btn`/`.cs-select`/`.form-input` 等兼容类，未改图谱/全站 token。第二轮未改动本文件。

## Codex 纠偏清单（第二轮）

| # | Codex 指出的问题 | 处置 | 状态 |
| --- | --- | --- | --- |
| ① | 硬编码英语：Rail `Expand/Collapse <title>` 拼接、SearchInput `Clear search` 默认、ActionBar `Selection actions`/`Clear selection` 默认与 `{count} selected` 硬编码 | 相关 props 全部必填化（含新增 `formatCount`），组件内零英文文案 | Codex 定向复验通过 |
| ② | Drawer 试图用相反方向 slide utility 与基类竞争，特异性不确定 | 改为 side→inline CSS animation variables 常量表写 `DialogContent.style` | Codex 定向复验通过 |
| ③ | Drawer 无 reduced-motion 降级 | common class 追加 motion-reduce 三件套 | Codex 定向复验通过 |
| ④ | CodeBlock `pre` 仅 tabIndex+aria-label，非地标；角标可覆盖首行 | `role="region"`；language 时 `pt-8` | Codex 定向复验通过 |

## Codex 定向验证

- 首轮 5 个测试文件 / 34 tests 全绿，typecheck 与定向 ESLint 全绿；其后 Codex 静态审计发现英语默认、Drawer 动画变量冲突与 CodeBlock role 缺口，故未直接接纳。
- 纠偏后复跑：5 个测试文件 / 37 tests 全绿；`npm run typecheck` 全绿；5 组件 + 5 测试定向 ESLint 全绿。
- 测试覆盖 formatter 收到真实 count、三 side 的 6 个 animation custom properties、reduced-motion class、aria-describedby 有/无两态、CodeBlock `region` accessible name 与 pt-8 两态。
- 全量 gate 与 production CSS 生成验证由该 lane 提交后的 pre-push hook 执行；结果在命令日志记录。

## 消费者迁移注意点

- **Drawer**：是受控组件，页面持 `open` 状态并传 `onOpenChange`；不要再在外层包 `Dialog`/`DialogTrigger`；`title` 必填（Radix 无障碍要求）；底抽用于移动端宽屏场景，侧抽定宽 `w-80`，如需其它宽度用 `className` 覆盖而非改组件；动画方向由组件按 side 内联控制，消费者不要自行追加 slide/zoom utility；reduced-motion 降级已内置。
- **Rail**：`toggleLabel` 必填，按页面 locale 提供；`aria-controls` 的 id 由组件内部赋给面板容器，消费者不要再给 children 包一层带 id 的面板，以免 id 重复；`expanded` 与宽度持久化（localStorage 等）归消费者；side=right 时轨道自动镜像（flex-row-reverse）。
- **SearchInput**：`onChange` 回传字符串而非事件对象；需要清空副作用（如重置分页）时传 `onClear`；`aria-label`/`clearLabel`/`placeholder` 全部由页面本地化后传入（`clearLabel` 必填）。
- **ActionBar**：`label`/`clearLabel`/`formatCount` 均必填；计数文案经 `formatCount(count)` 本地化（如 zh：`` (n) => `已选 ${n} 项` ``）；fixed/sticky/吸附定位、z-index、出现时机（如 count>0 才渲染）全部由页面决定。
- **CodeBlock**：`ariaLabel` 必填（现同时作为 region 地标名）；`maxHeight` 之外的高度/宽度由消费者经 `className`（外层容器）控制；代码面恒为暗色（两主题一致），不要在外层再叠 `dark:` 覆盖。
- **token**：sticky 偏移/布局计算统一用 `var(--topbar-h)`，不要再硬编码 `64px`/`4rem`。

## 越界 / 阻塞

- 无越界写入（两轮全部产出均在写入白名单内），无 Git 写操作，无阻塞项。
