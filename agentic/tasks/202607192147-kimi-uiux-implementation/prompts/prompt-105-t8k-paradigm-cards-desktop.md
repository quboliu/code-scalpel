# T8-K / P21—P23 Paradigm 卡件精修（仅桌面）— K3 自主实施契约

你是本批的**唯一实施者**。请在当前隔离 worktree、当前 branch 上完成 T8-K；完成后停止，等待 Codex 独立验收。不要进入 T9，也不要顺手改任何其它页面。

## 已冻结的边界

- worktree：`code-scalpel-wt-uiux-a-t8k-paradigm-cards`
- branch：`feat/202607192147-kimi-uiux-lane-a-t8k-paradigm-cards`
- 基线：`8ecdbf7c763f46b7bfae947a4b20823a043b26c6`
- `main`/`origin/main` 均为 `1e61a82a0959e99349fcc75ad23395fdf8ce41a6`，不得改动。
- 本批是 **desktop-only**：不得新增或改变移动端断点、抽屉、触摸或窄屏布局行为。若文件现有移动相关 class，只可原样保留，不能扩展。

## 只读事实（必须先核对源码，若与下列事实冲突即停止并报告）

1. 三个 `/paradigms/{codeset,diagram,document}` route 共用 `ParadigmSpacePage`；T8-J 已完成顶部工具行、FilterRail、选择条和空态。本批**不得改 `space-page.tsx` 或筛选 hook**。
2. `ParadigmSpaceCard` 是空间页卡；非圈选模式卡头打开现有 `ParadigmPeekDrawer`，展开区懒加载 `['paradigms','links',paradigm.id]` 并已有实例真实深链；圈选模式整卡是 button。这个 N+1 避免/懒加载契约必须保持。
3. `ParadigmShelfCardContent` 被货架卡与空间卡共用，现有 Kind/Origin badge、标题、摘要、footer。任何共享内容调整必须同时兼容两个消费者，不能改变圈选/速览行为。
4. `PARADIGM_KIND_ICONS`、`ParadigmKindBadge`、`ParadigmOriginBadge`、`paradigmAssetHref` 都已存在；不新建近似 badge 或假的 href。
5. 当前卡测试 `src/__tests__/components/paradigm-space-card.test.tsx` 已覆盖展开前不请求 links、展开后实例真链接、卡头速览。必须保留并扩展，不得删除或降级这些断言。

## 仅允许写入的白名单

- `src/components/paradigms/ParadigmSpaceCard.tsx`
- `src/components/paradigms/linked-assets.ts`
- `src/components/paradigms/ParadigmShelfCard.tsx`
- `messages/en.json`、`messages/zh.json`、`messages/zh-TW.json`、`messages/ja.json`、`messages/ko.json`、`messages/ru.json`（只可加本批 `paradigms.*` key；六语严格同构）
- `src/__tests__/components/paradigm-space-card.test.tsx`
- 如确有共享卡覆盖必要，**仅可新增** `src/__tests__/components/paradigm-shelf-card-uiux.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/prompts/prompt-105-t8k-paradigm-cards-desktop.md`（本文件）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t8k-paradigm-cards-implementation.md`

严禁改：routes、`space-page.tsx`、filter hook、`paradigm-ui.ts`、任何 API client/model、共享 FilterRail、全局 CSS、配置/锁文件/Docker、T9 文件、`commands.md`、已有不在白名单的测试。若正确性需要越界，停止并报告，不能 workaround。

## 必须完成的产品要求

### P21 / codeset space

1. 展开“关联实例”控制必须有全局唯一的 `aria-controls`，该 id 必须实际指向展开内容容器；收起时该容器可不在 DOM，但 `aria-expanded` 与 controls 对应关系必须正确。
2. 关联实例加载失败必须是诚实的、可访问的内联错误块：`role="alert"`、错误说明、真实 Retry 按钮调用现有 query 的 `refetch`。不得把失败伪装为空，也不得重置/清空已展开状态。

### P22 / diagram space

3. 统一卡面 badge 语言：继续复用现有 `ParadigmKindBadge` / `ParadigmOriginBadge` 和 icon 来源；不得造第二套图标或 badge。diagram 关联实例仍必须以 `paradigmAssetHref` 的真实 `/diagram-sets/{id}` 深链抵达，并对 codeset/document 同样保持真实 href。

### P23 / document space（同时影响共享卡内容）

4. 摘要是普通文字预览，不可直接露出 markdown 标记：在卡面展示前剥离常见 markdown 装饰（标题符号、强调/删除线、链接语法、inline code、列表符号等），保留人类可读文本；不得渲染 HTML、不得改变后端原始 summary。
5. 行数视觉校准：短摘要保持紧凑；长摘要默认**截断**（可使用 line-clamp），但必须提供可发现的 disclosure。disclosure 要有 `aria-expanded`、全局唯一 `aria-controls`，展开后完整已净化摘要必须在 DOM 中，收起后不再占卡面主高度。交互不得触发卡头的速览/圈选。
6. 摘要为空时，不渲染无意义 disclosure 或空段。

## 测试与可验收证据（你只写测试，不运行命令）

扩展真实组件测试，至少覆盖：

- 既有懒加载与三类真实实例 href 不退化；
- 展开 controls/id、`aria-expanded`、loading、error `role=alert` 与 Retry 真正重试；
- markdown 摘要净化、长摘要 disclosure 的 aria 关系和完整文本、空摘要无 disclosure；
- shelf 与 space 两消费者同享卡面摘要语义，圈选与卡头速览既有行为保持；
- 不用实现细节 mock 替代实际 card 行为。

## 执行纪律

- 不执行 Git、npm、Vitest、lint、typecheck、build、Docker、服务/端口、浏览器、网络请求，也不使用 subagent。
- 不创建临时调试文件；不读任何凭证。
- 不硬编码新增 UI 文本，不写 locale 三元；需要文本一律加六语 key。
- 不做移动端工作。

## 交付报告

写入 `reports/t8k-paradigm-cards-implementation.md`，用华文，包含：源码事实、逐条 P21/P22/P23 对应、白名单 diff、测试覆盖、i18n 键、风险/回滚、实际执行命令声明（若无即明确无）、任何偏差。

完成后仅总结写入内容和未运行命令，停止。
