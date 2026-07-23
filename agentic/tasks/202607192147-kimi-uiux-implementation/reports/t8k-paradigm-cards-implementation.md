# T8-K / P21—P23 Paradigm 卡件精修（仅桌面）— 实施报告

- worktree：`code-scalpel-wt-uiux-a-t8k-paradigm-cards`
- branch：`feat/202607192147-kimi-uiux-lane-a-t8k-paradigm-cards`
- 基线：`8ecdbf7c763f46b7bfae947a4b20823a043b26c6`
- 范围：desktop-only；未新增/改动任何移动端断点、抽屉、触摸或窄屏行为。

## 一、源码事实核对（实施前已逐条读源码确认）

1. 三个 `/paradigms/{codeset,diagram,document}` route 共用 `ParadigmSpacePage`；本批未触碰 `space-page.tsx` 与筛选 hook。
2. `ParadigmSpaceCard` 非圈选模式卡头打开 `ParadigmPeekDrawer`，展开区以 `useQuery({ queryKey: ['paradigms','links',paradigm.id], enabled: expanded })` 懒加载；圈选模式整卡 button。该 N+1 规避/懒加载契约原样保留（仅给展开控制与容器补 aria 关系、改错误态渲染，未动 query 配置）。
3. `ParadigmShelfCardContent` 确实被 `ParadigmShelfCard` 与 `ParadigmSpaceCard` 共用（另经 `index.ts` 再导出，签名未变）。摘要净化与 disclosure 只改该共享内容的内部渲染，两消费者行为同步获得；圈选/速览行为由既有测试 + 新增测试双向锁定。
4. `PARADIGM_KIND_ICONS`（`ParadigmKindBadge.tsx`）、`ParadigmKindBadge`、`ParadigmOriginBadge`、`paradigmAssetHref`（`paradigm-ui.ts`）均已存在并继续复用；未新建任何近似 badge/icon/href。`paradigmAssetHref` 映射：codeset→`/codesets/{id}`、document→`/doc-collections/{id}`、diagram→`/diagram-sets/{id}`。
5. 既有测试 `src/__tests__/components/paradigm-space-card.test.tsx` 的两条断言（懒加载 + 真链接、卡头速览）原样保留，仅在此基础上扩展。
6. 事实外的发现（非冲突，仅记录）：六个 messages 文件中 `paradigms.space/shelf` 键本就不同构——zh-TW/ja/ko/ru 缺少大量既有 key（运行时走 fallback）。按契约"只可加本批 key"，未回填任何既有缺失键，仅保证本批新增键六语严格同构。

## 二、逐条对应

### P21 / codeset space

1. **aria-controls 全局唯一且指向真实容器**：`ParadigmSpaceCard.tsx` 引入 `useId()` 生成 `linksRegionId`；展开控制 `aria-expanded={expanded} aria-controls={linksRegionId}`；展开内容容器 `<div id={linksRegionId}>`。收起时容器不在 DOM（契约允许），展开后 id 真实存在且包含实例链接。测试覆盖：controls/id 对应、展开/收起同步、同页两卡 id 互不相同。
2. **诚实可访问的内联错误块**：`isError` 分支由单行 `<p>` 改为 `<div role="alert">`，内含错误说明（既有 key `paradigms.space.linksError`）与真实 `<button>` Retry，`onClick={() => linkedAssetsQuery.refetch()}` 调用同一 query 的 refetch。失败不伪装为空（error 与 empty 分支互斥），不重置 `expanded`。测试覆盖：`role="alert"` 出现、`linksEmpty` 不出现、展开态与容器保留、点击 Retry 后 `listLinks` 第二次调用并成功出链接、alert 消失。

### P22 / diagram space

3. **badge 语言统一 + 真实深链**：卡面继续复用共享内容中的 `ParadigmKindBadge`/`ParadigmOriginBadge`；展开区实例行继续用 `PARADIGM_KIND_ICONS[asset.link.asset_kind]` 与 `asset.href`（`hydrateLinkedAsset` 内 `paradigmAssetHref` 产出，`linked-assets.ts` 逻辑未改）。本批无 badge/icon/href 新造。测试覆盖：codeset/document/diagram 三类链接同卡渲染，href 分别为 `/codesets/{id}`、`/doc-collections/{id}`、`/diagram-sets/{id}`（diagram 深链达标）。

### P23 / document space（共享卡内容）

4. **摘要 markdown 净化**：`ParadigmShelfCard.tsx` 新增导出 `stripParadigmSummaryMarkdown(summary)`，剥离代码围栏标记、图片/链接语法（保留 alt/锚文本）、inline code 反引号、行首标题 `#`、引用 `>`、无序/有序列表符号、整行水平线、删除线与 `**/__/*/_` 强调（`_` 强调要求非词边界，避免误伤 snake_case），最后折叠空白为单行。仅在渲染层转换，不改 `paradigm.summary` 原值；作为 React 文本子节点渲染，不存在 HTML 注入。
5. **行数校准 + 可发现 disclosure**：净化后长度 ≤110 字符（`SUMMARY_DISCLOSURE_MIN_LENGTH`）保持原 `line-clamp-2` 紧凑渲染、无 disclosure；超过则渲染原生 `<button type="button">` disclosure，带 `aria-expanded` 与 `useId()` 生成的全局唯一 `aria-controls`（指向摘要 `<p id>`）。完整净化摘要始终在 DOM；收起时 `line-clamp-2` 截断不占主高度，展开时移除 clamp。卡面 action 采用覆盖层（stretched action）模式：视觉内容全部在普通文档流，原生 action button 以 `absolute inset-0` 覆盖（货架卡/圈选空间卡覆盖整卡；默认空间卡只覆盖卡头区，不碰下方"关联实例"展开 button 与展开内容），disclosure 以 `relative z-10` 浮于覆盖层之上——disclosure 与 action button 互为同级而非后代，其事件不冒泡进 action，未使用 stopPropagation、pointer-event hack、取消焦点或降低键盘可达性。
6. **空摘要不渲染**：净化结果为空字符串时（含纯装饰如 `** **`）不渲染摘要段落与 disclosure。

## 三、白名单 diff 清单

| 文件 | 变更 |
| --- | --- |
| `src/components/paradigms/ParadigmSpaceCard.tsx` | `useId` + `aria-controls`；`isError` 分支改 `role="alert"` 内联块 + Retry（refetch）；卡头速览 action 重构为覆盖层（圈选模式整卡覆盖层、默认模式卡头区覆盖层） |
| `src/components/paradigms/ParadigmShelfCard.tsx` | 新增 `stripParadigmSummaryMarkdown` 导出；摘要块净化渲染 + 原生 button 长摘要 disclosure；整卡 action 重构为覆盖层（消除交互嵌套） |
| `src/components/paradigms/linked-assets.ts` | 未改（核对后无需变更） |
| `messages/{en,zh,zh-TW,ja,ko,ru}.json` | 各加 3 个本批 key（见下），JSON 已用 python 解析验证合法且六语同构 |
| `src/__tests__/components/paradigm-space-card.test.tsx` | 保留既有 2 条，扩展 mock（documents/diagramSets）与 9 条新用例（含 disclosure 结构性与圈选模式证据） |
| `src/__tests__/components/paradigm-shelf-card-uiux.test.tsx` | 新增（白名单允许），6 条用例 |

未触碰：routes、`space-page.tsx`、filter hook、`paradigm-ui.ts`、API client/model、FilterRail、全局 CSS、配置/锁文件/Docker、T9、`commands.md`、其它既有测试。未做任何 git 操作。

## 四、测试覆盖

`paradigm-space-card.test.tsx`（共 11 条）：

- 既有：展开前不请求 links、展开后实例真链接、卡头速览（原样保留）。
- 新增：三类实例真实 href；aria-controls/id 对应与 `aria-expanded` 同步（含收起时容器出 DOM）；同页多卡 controls id 唯一；loading 骨架且无 alert/空态；error `role="alert"` + Retry 真实 refetch（`listLinks` 调用 2 次、恢复出链接、alert 消失、展开态保留）；markdown 摘要净化；长摘要 disclosure（原生 `<button type="button">` 断言、父链 `closest('button')` 为 null、aria 关系、完整文本、line-clamp 切换、click 与 Enter/Space 均不触发速览）；圈选模式 action 覆盖层仍触发 `onSelect` 且同级 disclosure 不触发圈选；短摘要无 disclosure；净化后为空无段落无 disclosure。

`paradigm-shelf-card-uiux.test.tsx`（共 8 条）：

- 默认模式整卡打开速览、Picker 模式整卡回填（既有行为锁定）；无 `onSelect` 时忽略 `selectAriaLabel` 保持 open label（返修二回归钉子）、Picker 模式使用 select label；摘要净化语义与空间卡一致；长摘要 disclosure（原生 button、父链无 button 祖先、aria 关系、click 与 Enter/Space 不触发速览）；Picker 下 disclosure 不触发回填而 action 覆盖层仍回填；短摘要无 disclosure、空摘要无段落。

白名单外既有 `paradigm-shelf-card.test.tsx`（2 条，未改动）已人工核对兼容：其按 aria-label 查询的 `getByRole('button', …)` 命中覆盖层 action button，短摘要无 disclosure，断言路径不受影响。

mock 仅用于 `ParadigmPeekDrawer`、`useI18n`、API 端点（既有模式），卡行为均为真实组件渲染，未用实现细节 mock 替代。

## 五、i18n 键（六语严格同构）

| key | en | zh | zh-TW | ja | ko | ru |
| --- | --- | --- | --- | --- | --- | --- |
| `paradigms.space.linksRetry` | Retry | 重试 | 重試 | 再試行 | 다시 시도 | Повторить |
| `paradigms.shelf.summaryShowMore` | Show full summary | 展开完整摘要 | 展開完整摘要 | 概要をすべて表示 | 요약 전체 보기 | Показать сводку полностью |
| `paradigms.shelf.summaryShowLess` | Show less | 收起摘要 | 收合摘要 | 概要を折りたたむ | 요약 접기 | Свернуть сводку |

无硬编码 UI 文本、无 locale 三元。复用既有键：`paradigms.space.linksError`、`expandLinks`、`linksEmpty`、`shelf.open`。

## 六、风险与回滚

- **卡面 action 为覆盖层（stretched action）**：action button 是 `absolute inset-0` 的空标签覆盖层（aria-label 命名），绘制在静态内容之上；disclosure 以 `relative z-10` 浮于其上方。摘要文字本身的点击仍落入 action（与首轮整卡 button 行为一致）。焦点顺序变为：disclosure（若有）→ action 覆盖层 → 空间卡展开 button，均为原生可聚焦元素；action 焦点环为卡缘内圈 `focus-visible:ring`（空间卡因覆盖层只盖卡头区，焦点环位于卡内边距处，属刻意取舍）。
- **"长摘要"判定为字符阈值（110）**而非实测行高：确定性强、可测试，但极端宽字符下截断行数与阈值可能略不吻合；视觉截断始终由 `line-clamp-2` 兜底。
- **摘要净化为正则剥离**：覆盖契约列举的常见装饰，非完整 CommonMark 解析；嵌套/病态 markdown 可能残留个别符号，但不渲染 HTML、无注入风险。
- **回滚**：按上表逐文件 `git checkout` 白名单内文件即可；六语 messages 各删 3 个 key；无跨模块耦合、无 schema/配置变更。

## 七、实际执行命令声明

按执行纪律，未运行 Git、npm、Vitest、lint、typecheck、build、Docker、服务/端口、浏览器、网络请求，未使用 subagent。唯一执行的 shell 命令为两类只读校验：

1. `python3 -c "json.load(...)"`：解析六个 messages 文件，验证 JSON 合法与本批键六语同构（非 lint/test/build）。
2. `ls` / `wc -l`：确认报告与 prompt 目录位置。

测试文件已按可运行标准编写，但**未实际执行 Vitest**；测试通过与否待 Codex 独立验收运行确认。

## 八、偏差

- `linked-assets.ts` 在白名单内但未改动（P22 的真实 href 已由现有 `paradigmAssetHref` 满足，无需变更）。
- prompt 文件 `prompt-105-t8k-paradigm-cards-desktop.md` 未改动（无需要回写的契约变更）。
- zh-TW/ja/ko/ru 四语言 `paradigms` 命名空间既有的键缺失未回填（超出"只可加本批 key"授权，见事实核对第 6 条）。
- 其余无偏差。

## 九、审计返修记录（第二轮：disclosure 交互嵌套根治）

**被修复的根因**：首轮 `ParadigmShelfCardContent` 将 `span role="button" tabIndex={0}` 的摘要 disclosure 渲染在 `ParadigmShelfCard` 整卡原生 `<button>` 与 `ParadigmSpaceCard` 卡头原生 `<button>` 之内。虽非嵌套 `<button>`，但它是可聚焦的 ARIA interactive descendant，构成交互元素嵌套，无法通过严格无障碍审计。

**返修方案（结构性，非 workaround）**：卡面 action 改为覆盖层（stretched action）模式——

- `ParadigmShelfCard`：根元素由原生 `<button>` 改为卡壳 `<div>`（沿用 `PARADIGM_CARD_CLASS`，含 `relative`），视觉内容（`ParadigmShelfCardContent`）全部回到普通文档流，原生 `<button type="button">` action 以 `absolute inset-0` 覆盖整卡并位于内容之后，携带原 `aria-label` 与原 onClick（默认 `openParadigm(paradigm.id)`，Picker `onSelect`）。
- `ParadigmSpaceCard`：圈选模式同货架卡（整卡覆盖层）；默认模式新增 `relative flex min-h-0 flex-1 flex-col` 卡头区容器，action 覆盖层只盖卡头区——下方"关联实例"展开 button 与展开内容保持独立 sibling，`linksRegionId`/懒加载/Retry 零改动。
- disclosure：由 `span role="button"` 改为原生 `<button type="button">`，删除全部 `stopPropagation` 与手写 keyDown（action 不是其祖先，事件自然不会冒泡进 action；Enter/Space 由原生 button 行为激活）；以 `relative z-10` 浮于覆盖层之上保证指针/键盘可达。`aria-expanded`/`aria-controls`/全文 DOM/line-clamp 语义不变。
- 未引入任何其它可聚焦/interactive descendant；未新增或修改移动端规则、断点、触摸/窄屏行为；messages、linked-assets、路由/页面/API/共享原语/全局 CSS/配置均未改。

**功能零损失核对**：原先可点击区域（货架卡整卡、空间卡卡头内容区）仍触发同一 `openParadigm`/`onSelect`；摘要文字点击仍落入 action（与首轮一致）；白名单外既有 `paradigm-shelf-card.test.tsx` 经人工核对兼容（按 aria-label 查询 action button，短摘要无 disclosure）。

**返修新增测试证据**：两个消费者测试均断言 disclosure `tagName === 'BUTTON'` 且 `type="button"`、`disclosure.parentElement.closest('button') === null`（父链无 action button）；默认与 Picker 两模式 action 仍可触发；disclosure 的 click 与 Enter/Space keyDown/keyUp 均不触发 action；既有 summary/links 断言全部保留未降级。

**本轮执行命令声明**：与首轮相同，未运行 Git/npm/Vitest/lint/typecheck/build/Docker/服务/端口/浏览器/网络请求，未使用 subagent；本轮连只读校验命令也未执行（仅文件读写）。测试已按可运行标准编写，通过与否待 Codex 独立验收运行确认。

## 十、审计返修二记录（非圈选卡 aria-label 回归）

**根因**：覆盖层重构将 `ParadigmShelfCard` 的 action label 合并为 `selectAriaLabel ?? t('paradigms.shelf.open', …)`。但父页面（list-page）始终传 `selectAriaLabel`，仅 `onSelect` 在非圈选模式为 `undefined`；旧实现只在 `onSelect` 存在时使用 `selectAriaLabel`。结果非圈选卡的可访问名称错误变成 select label，`paradigm-list-uiux.test.tsx` 的 `getByRole('button', { name: 'Open paradigm Alpha' })` 回归钉子失败（全量 gate 真实复现）。

**修复**：恢复分支语义——`onSelect` 不存在时 action `aria-label` 恒为 `t('paradigms.shelf.open', { title })` 且点击调用 `openParadigm(id)`；`onSelect` 存在时才使用 `selectAriaLabel ?? openLabel` 并调用 `onSelect`。改动仅 `ParadigmShelfCard.tsx` 两行（label 计算 + 注释），onClick 的 `onSelect ?? openParadigm` 分支原本即正确。覆盖层根治成果（disclosure 原生 button、无 action 祖先、无 stopPropagation/pointer-event workaround）原样保留。

**新增测试证据**（`paradigm-shelf-card-uiux.test.tsx`，共 8 条）：

- 提供 `selectAriaLabel` 但不提供 `onSelect`：select label 不存在，open label 存在，点击调用 `openParadigm(id)`；
- Picker 模式（`onSelect` + `selectAriaLabel`）：可访问名称为 select label，点击调用 `onSelect` 且不打开速览。

**本轮执行命令声明**：未运行任何命令（含 Git/npm/Vitest/lint/typecheck/build/Docker/网络），未使用 subagent；仅文件读写。测试通过与否待 Codex 独立验收运行确认。
